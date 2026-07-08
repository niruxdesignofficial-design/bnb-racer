import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prisma } from "./_lib/db";
import { preflight, json, truncate } from "./_lib/http";
import { CONFIG } from "./_lib/config";

const explorer = (sig: string) =>
  `https://explorer.solana.com/tx/${sig}${CONFIG.network === "devnet" ? "?cluster=devnet" : ""}`;

// GET -> recent paid cycles with winners, amounts and tx links (transparency).
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;

  const cycles = await prisma.cycle.findMany({
    where: { status: "paid" },
    orderBy: { endsAt: "desc" },
    take: 12,
    include: {
      payouts: { orderBy: { lamports: "desc" } },
    },
  });

  json(res, 200, {
    ok: true,
    network: CONFIG.network,
    airdrops: cycles.map((c) => ({
      cycleId: c.id,
      endedAt: c.endsAt,
      poolLamports: c.poolLamports,
      winners: c.payouts.map((p) => ({
        wallet: truncate(p.wallet),
        lamports: p.lamports,
        status: p.status,
        tx: p.txSignature,
        txUrl: p.txSignature ? explorer(p.txSignature) : null,
      })),
    })),
  });
}
