import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prisma } from "../_lib/db";
import { verifySignature, signInMessage, issueToken } from "../_lib/auth";
import { preflight, json, bad, body } from "../_lib/http";

// POST { wallet, signature } -> { token }  (signature of the sign-in message)
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;
  if (req.method !== "POST") return bad(res, "method", 405);
  if (!process.env.SESSION_SECRET) return bad(res, "server not configured", 500);

  const { wallet, signature } = body<{ wallet?: string; signature?: string }>(req);
  if (!wallet || !signature) return bad(res, "wallet and signature required");

  const w = await prisma.wallet.findUnique({ where: { pubkey: wallet } });
  if (!w || !w.nonce || !w.nonceExp || w.nonceExp < new Date()) return bad(res, "nonce expired, request a new one");

  if (!verifySignature(wallet, signInMessage(w.nonce), signature)) return bad(res, "bad signature", 401);

  // one-time nonce
  await prisma.wallet.update({ where: { pubkey: wallet }, data: { nonce: null, nonceExp: null } });
  json(res, 200, { ok: true, token: issueToken(wallet) });
}
