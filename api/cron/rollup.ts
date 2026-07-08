import type { VercelRequest, VercelResponse } from "@vercel/node";
import { preflight, json, bad } from "../_lib/http";
import { rollupDueCycles } from "../_lib/cycle";

// The 30-minute job. Protect with a secret header (x-cron-secret) or Vercel Cron.
// Closes due cycles, ranks validated points, snapshots the pool and creates
// PENDING payouts (manual-assisted mode). It never sends SOL itself.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;

  const secret = process.env.CRON_SECRET ?? "";
  const provided = (req.headers["x-cron-secret"] as string) ?? String(req.query.secret ?? "");
  // Vercel Cron sends an Authorization: Bearer <CRON_SECRET> header
  const authOk =
    (secret && provided === secret) ||
    (secret && req.headers.authorization === `Bearer ${secret}`);
  if (!authOk) return bad(res, "unauthorized", 401);

  const result = await rollupDueCycles();
  json(res, 200, { ok: true, ...result });
}
