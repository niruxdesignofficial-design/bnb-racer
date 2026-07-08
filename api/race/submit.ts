import type { VercelRequest, VercelResponse } from "@vercel/node";
import { prisma } from "../_lib/db";
import { verifyToken } from "../_lib/auth";
import { preflight, json, bad, body, getIp } from "../_lib/http";
import { validateFacts, computePoints, type RaceResult } from "../_lib/validate";
import { getOpenCycle, cyclePointsForWallet } from "../_lib/cycle";
import { CONFIG } from "../_lib/config";

// POST (Bearer token) { placement, fieldSize, laps, bestLapMs, totalMs, clientScore, carId }
// Server validates, computes AUTHORITATIVE points, caps per race + per cycle.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (preflight(req, res)) return;
  if (req.method !== "POST") return bad(res, "method", 405);

  const wallet = verifyToken(req.headers.authorization);
  if (!wallet) return bad(res, "sign in required", 401);

  const result = body<RaceResult>(req);
  const cycle = await getOpenCycle();

  // rate-limit: minimum time between races per wallet
  const last = await prisma.race.findFirst({ where: { wallet }, orderBy: { submittedAt: "desc" } });
  if (last && Date.now() - last.submittedAt.getTime() < CONFIG.minSecondsBetweenRaces * 1000) {
    return bad(res, "too_fast", 429);
  }

  const check = validateFacts(result);
  if (!check.ok) {
    // record the rejected attempt for anomaly review, grant nothing
    await prisma.race.create({
      data: {
        wallet, cycleId: cycle.id, placement: result.placement | 0, fieldSize: result.fieldSize | 0,
        laps: result.laps | 0, bestLapMs: result.bestLapMs | 0, totalMs: result.totalMs | 0,
        points: 0, clientScore: (result.clientScore ?? 0) | 0, validated: false,
        reason: check.reason, ip: getIp(req),
      },
    });
    return bad(res, `rejected: ${check.reason}`);
  }

  // cap points per cycle per wallet
  const already = await cyclePointsForWallet(cycle.id, wallet);
  let points = computePoints(result);
  points = Math.max(0, Math.min(points, CONFIG.maxPointsPerCycle - already));

  await prisma.$transaction([
    prisma.race.create({
      data: {
        wallet, cycleId: cycle.id, placement: result.placement, fieldSize: result.fieldSize,
        laps: result.laps, bestLapMs: Math.round(result.bestLapMs), totalMs: Math.round(result.totalMs),
        points, clientScore: (result.clientScore ?? 0) | 0, validated: true, ip: getIp(req),
      },
    }),
    prisma.wallet.update({ where: { pubkey: wallet }, data: { pointsTotal: { increment: BigInt(points) } } }),
  ]);

  json(res, 200, { ok: true, granted: points, cyclePoints: already + points, cycleEndsAt: cycle.endsAt });
}
