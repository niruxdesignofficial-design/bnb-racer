import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import { CONFIG, rpcEndpoint } from "./config";

export { LAMPORTS_PER_SOL };

let conn: Connection | null = null;
export function connection(): Connection {
  if (!conn) conn = new Connection(rpcEndpoint(), "confirmed");
  return conn;
}

export async function getBalanceLamports(pubkey: string): Promise<bigint> {
  if (!pubkey) return 0n;
  try {
    const lamports = await connection().getBalance(new PublicKey(pubkey));
    return BigInt(lamports);
  } catch {
    return 0n;
  }
}

// The signer is a DEDICATED low-balance hot wallet (NOT the main treasury).
// Only loaded when actually sending a payout.
export function getSigner(): Keypair {
  const secret = process.env.SIGNER_SECRET ?? "";
  if (!secret) throw new Error("SIGNER_SECRET not set");
  return Keypair.fromSecretKey(bs58.decode(secret));
}

export async function sendSol(toPubkey: string, lamports: bigint): Promise<string> {
  if (CONFIG.killSwitch) throw new Error("payouts_disabled");
  const signer = getSigner();
  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: signer.publicKey,
      toPubkey: new PublicKey(toPubkey),
      lamports: Number(lamports),
    }),
  );
  return sendAndConfirmTransaction(connection(), tx, [signer], { commitment: "confirmed" });
}
