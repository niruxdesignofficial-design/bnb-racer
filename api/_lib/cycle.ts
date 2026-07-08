import { prisma } from "./db";
import { CONFIG } from "./config";
import { getBalanceLamports } from "./solana";

const cycleMs = () => CONFIG.cycleMinutes * 60_000;

// The cycle whose fixed wall-clock window contains "now" (created on demand).
export async function getOpenCycle() {
  const now = Date.now();
  const start = new Date(Math.floor(now / cycleMs()) * cycleMs());
  const end = new Date(start.getTime() + cycleMs());
  const existing = await prisma.cycle.findUnique({ where: { startsAt: start } });
  if (existing) return existing;
  try {
    return await prisma.cycle.create({ data: { startsAt: start, endsAt: end } });
  } catch {
    // lost a race to create it — fetch the winner
    return (await prisma.cycle.findUnique({ where: { startsAt: start } }))!;
  }
}

export interface BoardRow {
  wallet: string;
  points: number;
  races: number;
  rank: number;
}

// Live leaderboard for a cycle from validated races (flagged wallets excluded).
export async function leaderboard(cycleId: string): Promise<BoardRow[]> {
  const grouped = await prisma.race.groupBy({
    by: ["wallet"],
    where: { cycleId, validated: true },
    _sum: { points: true },
    _count: { _all: true },
  });
  const flagged = new Set(
    (await prisma.wallet.findMany({ where: { flagged: true }, select: { pubkey: true } })).map((w) => w.pubkey),
  );
  return grouped
    .filter((g) => !flagged.has(g.wallet))
    .map((g) => ({ wallet: g.wallet, points: g._sum.points ?? 0, races: g._count._all }))
    .sort((a, b) => b.points - a.points)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

export async function cyclePointsForWallet(cycleId: string, wallet: string): Promise<number> {
  const r = await prisma.race.aggregate({
    where: { cycleId, wallet, validated: true },
    _sum: { points: true },
    _count: { _all: true },
  });
  return r._sum.points ?? 0;
}

// Split a pool across ranks using the configured percentages + min floor.
export function computeRewards(pool: bigint, board: BoardRow[]): Map<string, bigint> {
  const rewards = new Map<string, bigint>();
  const qualified = board.filter((r) => r.races >= CONFIG.minRacesPerCycle && r.points > 0).slice(0, CONFIG.payoutTopN);
  for (let i = 0; i < qualified.length; i++) {
    const pct = CONFIG.payoutSplit[i] ?? 0;
    if (pct <= 0) continue;
    const reward = (pool * BigInt(Math.round(pct * 100))) / 10000n;
    if (reward >= BigInt(CONFIG.minPayoutLamports)) rewards.set(qualified[i].wallet, reward);
  }
  return rewards;
}

// Close + pay every cycle whose window has ended. Idempotent: only 'open'
// cycles are processed and each is flipped to 'paid'.
export async function rollupDueCycles(): Promise<{ closed: number; cycles: string[] }> {
  const now = new Date();
  const due = await prisma.cycle.findMany({
    where: { status: "open", endsAt: { lte: now } },
    orderBy: { startsAt: "asc" },
  });

  const closed: string[] = [];
  for (const cycle of due) {
    const balance = await getBalanceLamports(CONFIG.treasuryPubkey);
    const pool = (balance * BigInt(Math.round(CONFIG.poolPercentPerCycle * 100))) / 10000n;
    const board = await leaderboard(cycle.id);
    const rewards = computeRewards(pool, board);

    await prisma.$transaction(async (tx) => {
      const fresh = await tx.cycle.findUnique({ where: { id: cycle.id } });
      if (!fresh || fresh.status !== "open") return; // someone else closed it
      for (const row of board.slice(0, CONFIG.payoutTopN)) {
        const reward = rewards.get(row.wallet) ?? 0n;
        await tx.cycleStanding.upsert({
          where: { cycleId_wallet: { cycleId: cycle.id, wallet: row.wallet } },
          update: { points: row.points, rank: row.rank, rewardLamports: reward },
          create: { cycleId: cycle.id, wallet: row.wallet, points: row.points, rank: row.rank, rewardLamports: reward },
        });
        if (reward > 0n) {
          await tx.payout.upsert({
            where: { cycleId_wallet: { cycleId: cycle.id, wallet: row.wallet } },
            update: {},
            create: { cycleId: cycle.id, wallet: row.wallet, lamports: reward, status: "pending" },
          });
        }
      }
      await tx.cycle.update({ where: { id: cycle.id }, data: { poolLamports: pool, status: "paid" } });
    });
    closed.push(cycle.id);
  }

  // make sure the current window exists so submissions have a home
  await getOpenCycle();
  return { closed: closed.length, cycles: closed };
}
