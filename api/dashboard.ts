import type { VercelRequest, VercelResponse } from "@vercel/node";
import { preflight, json, truncate } from "./_lib/http";
import { getOpenCycle, leaderboard, computeRewards } from "./_lib/cycle";
import { getBalanceLamports } from "./_lib/solana";
import { CONFIG } from "./_lib/config";

// GET -> live pool, countdown, current-cycle leaderboard with projected rewards.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;
  const cycle = await getOpenCycle();
  const balance = await getBalanceLamports(CONFIG.treasuryPubkey);
  const pool = (balance * BigInt(Math.round(CONFIG.poolPercentPerCycle * 100))) / 10000n;
  const board = await leaderboard(cycle.id);
  const rewards = computeRewards(pool, board);

  json(res, 200, {
    ok: true,
    network: CONFIG.network,
    treasuryLamports: balance,
    cyclePoolLamports: pool,
    poolPercentPerCycle: CONFIG.poolPercentPerCycle,
    cycle: { id: cycle.id, endsAt: cycle.endsAt, minutes: CONFIG.cycleMinutes },
    minRacesPerCycle: CONFIG.minRacesPerCycle,
    leaderboard: board.slice(0, 50).map((r) => ({
      rank: r.rank,
      wallet: truncate(r.wallet),
      points: r.points,
      races: r.races,
      projectedLamports: rewards.get(r.wallet) ?? 0n,
      qualified: r.races >= CONFIG.minRacesPerCycle,
    })),
  });
}
