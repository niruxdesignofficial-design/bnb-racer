// Client side of the airdrop system. Off unless VITE_ENABLE_AIRDROP="1".
// Only the human player ever signs in and submits — bots never touch this.
import bs58 from "bs58";

const API = (import.meta.env.VITE_API_BASE as string) || "";
const ENABLED = (import.meta.env.VITE_ENABLE_AIRDROP as string) === "1";

let token: string | null = safeGet("bnbracer.token");
let wallet: string | null = safeGet("bnbracer.wallet");

function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function safeSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
}

export function airdropEnabled(): boolean {
  return ENABLED;
}
export function currentWallet(): string | null {
  return wallet;
}
export function signedIn(): boolean {
  return !!token && !!wallet;
}

interface PhantomProvider {
  isPhantom?: boolean;
  connect(): Promise<{ publicKey: { toString(): string } }>;
  signMessage(msg: Uint8Array, display?: string): Promise<{ signature: Uint8Array }>;
}
function phantom(): PhantomProvider | null {
  const w = window as unknown as { solana?: PhantomProvider };
  return w.solana?.isPhantom ? w.solana : null;
}

// Connect Phantom, prove ownership with a signature, get a session token.
export async function connectAndSignIn(): Promise<string> {
  const p = phantom();
  if (!p) throw new Error("Phantom wallet not found");
  const { publicKey } = await p.connect();
  const pub = publicKey.toString();

  const nonceRes = await postJson("/api/auth/nonce", { wallet: pub });
  if (!nonceRes.ok) throw new Error(nonceRes.error || "nonce failed");

  const signed = await p.signMessage(new TextEncoder().encode(nonceRes.message as string), "utf8");
  const signature = bs58.encode(signed.signature);

  const verifyRes = await postJson("/api/auth/verify", { wallet: pub, signature });
  if (!verifyRes.ok) throw new Error(verifyRes.error || "verify failed");

  token = verifyRes.token as string;
  wallet = pub;
  safeSet("bnbracer.token", token);
  safeSet("bnbracer.wallet", wallet);
  return pub;
}

export interface SubmitResult {
  placement: number;
  fieldSize: number;
  laps: number;
  bestLapMs: number;
  totalMs: number;
  clientScore: number;
  carId: string;
}

// Fire-and-forget submit of the player's own validated-facts result.
export async function submitRace(result: SubmitResult): Promise<{ granted?: number; error?: string } | null> {
  if (!ENABLED || !token) return null;
  try {
    const res = await fetch(`${API}/api/race/submit`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(result),
    });
    return await res.json();
  } catch {
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function postJson(path: string, data: unknown): Promise<any> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}
