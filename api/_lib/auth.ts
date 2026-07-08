import crypto from "node:crypto";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { PublicKey } from "@solana/web3.js";

// Message the wallet signs to prove ownership.
export function signInMessage(nonce: string): string {
  return `BNB Racer sign-in\nnonce: ${nonce}`;
}

export function newNonce(): string {
  return crypto.randomBytes(16).toString("hex");
}

// Verify an ed25519 signature (base58) of the sign-in message for a wallet.
export function verifySignature(pubkey: string, message: string, signatureB58: string): boolean {
  try {
    const pk = new PublicKey(pubkey); // throws on invalid base58 pubkey
    const msg = new TextEncoder().encode(message);
    const sig = bs58.decode(signatureB58);
    return nacl.sign.detached.verify(msg, sig, pk.toBytes());
  } catch {
    return false;
  }
}

// Stateless session token: base64url(payload).hmac — no DB lookup needed.
const SECRET = () => process.env.SESSION_SECRET ?? "";

export function issueToken(wallet: string, ttlMs = 1000 * 60 * 60 * 12): string {
  const payload = Buffer.from(JSON.stringify({ w: wallet, exp: Date.now() + ttlMs })).toString("base64url");
  const mac = crypto.createHmac("sha256", SECRET()).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function verifyToken(token: string | undefined): string | null {
  if (!token || !SECRET()) return null;
  const raw = token.startsWith("Bearer ") ? token.slice(7) : token;
  const [payload, mac] = raw.split(".");
  if (!payload || !mac) return null;
  const expected = crypto.createHmac("sha256", SECRET()).update(payload).digest("base64url");
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { w: string; exp: number };
    if (data.exp < Date.now()) return null;
    return data.w;
  } catch {
    return null;
  }
}
