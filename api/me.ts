import type { VercelRequest, VercelResponse } from "@vercel/node";
import { preflight, json, bad } from "./_lib/http";
import { getOpenCycle, leaderboard, computeRewards } from "./_lib/cycle";
import { getBalanceLamports } from "./_lib/solana";
import { CONFIG } from "./_lib/config";

// GET ?wallet= -> your rank, points, projected reward this cycle.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;
  const wallet = String(req.query.wallet ?? "");
  if (!wallet) return bad(res, "wallet required");

  const cycle = await getOpenCycle();
  const balance = await getBalanceLamports(CONFIG.treasuryPubkey);
  const pool = (balance * BigInt(Math.round(CONFIG.poolPercentPerCycle * 100))) / 10000n;
  const board = await leaderboard(cycle.id);
  const rewards = computeRewards(pool, board);
  const me = board.find((r) => r.wallet === wallet);

  json(res, 200, {
    ok: true,
    found: !!me,
    rank: me?.rank ?? null,
    points: me?.points ?? 0,
    races: me?.races ?? 0,
    qualified: (me?.races ?? 0) >= CONFIG.minRacesPerCycle,
    projectedLamports: me ? (rewards.get(wallet) ?? 0n) : 0n,
    cycleEndsAt: cycle.endsAt,
  });
}
