import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prisma } from "../_lib/db";
import { newNonce, signInMessage } from "../_lib/auth";
import { preflight, json, bad, body } from "../_lib/http";
import { PublicKey } from "@solana/web3.js";

// POST { wallet } -> { nonce, message } to sign
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;
  if (req.method !== "POST") return bad(res, "method", 405);
  const { wallet } = body<{ wallet?: string }>(req);
  if (!wallet) return bad(res, "wallet required");
  try {
    new PublicKey(wallet);
  } catch {
    return bad(res, "invalid wallet");
  }

  const nonce = newNonce();
  const nonceExp = new Date(Date.now() + 5 * 60_000);
  await prisma.wallet.upsert({
    where: { pubkey: wallet },
    update: { nonce, nonceExp },
    create: { pubkey: wallet, nonce, nonceExp },
  });
  json(res, 200, { ok: true, nonce, message: signInMessage(nonce) });
}
