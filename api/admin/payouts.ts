import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prisma } from "../_lib/db";
import { preflight, json, bad, body, truncate } from "../_lib/http";
import { sendSol } from "../_lib/solana";
import { CONFIG } from "../_lib/config";

// Admin (x-admin-secret header).
//   GET  -> list pending payouts to review.
//   POST { payoutId, action:"send" }              -> sign + send from the hot signer wallet.
//   POST { payoutId, action:"mark", txSignature } -> mark a manually-sent payout.
//   POST { action:"flag", wallet, reason }        -> exclude a wallet from payouts.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;
  const secret = process.env.ADMIN_SECRET ?? "";
  if (!secret || req.headers["x-admin-secret"] !== secret) return bad(res, "unauthorized", 401);

  if (req.method === "GET") {
    const pending = await prisma.payout.findMany({
      where: { status: "pending" },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return json(res, 200, {
      ok: true,
      mode: CONFIG.payoutMode,
      killSwitch: CONFIG.killSwitch,
      pending: pending.map((p) => ({ ...p, walletShort: truncate(p.wallet) })),
    });
  }

  if (req.method !== "POST") return bad(res, "method", 405);
  const { payoutId, action, txSignature, wallet, reason } = body<{
    payoutId?: string; action?: string; txSignature?: string; wallet?: string; reason?: string;
  }>(req);

  if (action === "flag") {
    if (!wallet) return bad(res, "wallet required");
    await prisma.wallet.upsert({
      where: { pubkey: wallet },
      update: { flagged: true, flagReason: reason ?? "manual" },
      create: { pubkey: wallet, flagged: true, flagReason: reason ?? "manual" },
    });
    return json(res, 200, { ok: true, flagged: wallet });
  }

  if (!payoutId) return bad(res, "payoutId required");
  const payout = await prisma.payout.findUnique({ where: { id: payoutId } });
  if (!payout) return bad(res, "not found", 404);
  if (payout.status === "sent") return bad(res, "already sent");

  if (action === "mark") {
    if (!txSignature) return bad(res, "txSignature required");
    await prisma.payout.update({ where: { id: payoutId }, data: { status: "sent", txSignature } });
    return json(res, 200, { ok: true, marked: payoutId });
  }

  if (action === "send") {
    if (CONFIG.killSwitch) return bad(res, "payouts_disabled");
    // enforce a per-cycle spend cap across already-sent payouts
    const sent = await prisma.payout.aggregate({
      where: { cycleId: payout.cycleId, status: "sent" },
      _sum: { lamports: true },
    });
    const spent = sent._sum.lamports ?? 0n;
    if (spent + payout.lamports > BigInt(CONFIG.perCycleSpendCapLamports)) {
      return bad(res, "per_cycle_spend_cap_exceeded");
    }
    try {
      const sig = await sendSol(payout.wallet, payout.lamports);
      await prisma.payout.update({ where: { id: payoutId }, data: { status: "sent", txSignature: sig } });
      return json(res, 200, { ok: true, sent: payoutId, tx: sig });
    } catch (e) {
      await prisma.payout.update({ where: { id: payoutId }, data: { status: "failed" } });
      return bad(res, `send_failed: ${(e as Error).message}`, 500);
    }
  }

  return bad(res, "unknown action");
}
