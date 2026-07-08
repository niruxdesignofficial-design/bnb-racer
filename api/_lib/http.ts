import type { VercelRequest, VercelResponse } from "@vercel/node";

export function cors(res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,x-cron-secret,x-admin-secret");
}

// Returns true if the request was a preflight (already answered).
export function preflight(req: VercelRequest, res: VercelResponse): boolean {
  cors(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

export function json(res: VercelResponse, status: number, body: unknown) {
  // BigInt is not JSON-serialisable by default
  res.status(status).setHeader("Content-Type", "application/json");
  res.send(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}

export function bad(res: VercelResponse, msg: string, status = 400) {
  json(res, status, { ok: false, error: msg });
}

export function getIp(req: VercelRequest): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string") return fwd.split(",")[0].trim();
  if (Array.isArray(fwd)) return fwd[0];
  return req.socket?.remoteAddress ?? "unknown";
}

export function body<T = Record<string, unknown>>(req: VercelRequest): T {
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body) as T;
    } catch {
      return {} as T;
    }
  }
  return (req.body ?? {}) as T;
}

export function truncate(pubkey: string): string {
  return pubkey.length > 8 ? `${pubkey.slice(0, 4)}...${pubkey.slice(-4)}` : pubkey;
}
