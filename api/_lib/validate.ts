import { CONFIG } from "./config";

export interface RaceResult {
  placement: number;
  fieldSize: number;
  laps: number;
  bestLapMs: number;
  totalMs: number;
  clientScore?: number;
  carId?: string;
}

// Reject physically-impossible or inconsistent results. The client is NOT
// trusted; these are sanity gates before the server grants points.
export function validateFacts(r: RaceResult): { ok: boolean; reason?: string } {
  const n = (v: unknown) => typeof v === "number" && isFinite(v);
  if (!n(r.placement) || !n(r.fieldSize) || !n(r.laps) || !n(r.bestLapMs) || !n(r.totalMs))
    return { ok: false, reason: "malformed" };
  if (r.fieldSize < 2 || r.fieldSize > 64) return { ok: false, reason: "field_size" };
  if (r.placement < 1 || r.placement > r.fieldSize) return { ok: false, reason: "placement_range" };
  if (r.laps < 1 || r.laps > 12) return { ok: false, reason: "laps_range" };
  if (r.bestLapMs < CONFIG.minLapMs) return { ok: false, reason: "lap_too_fast" };
  // total time must be at least the fastest lap * laps, minus a small slack
  if (r.totalMs < r.bestLapMs * r.laps * 0.9) return { ok: false, reason: "total_inconsistent" };
  if (r.totalMs > r.bestLapMs * r.laps * 12) return { ok: false, reason: "total_implausible" };
  return { ok: true };
}

// AUTHORITATIVE points: derived from validated facts only, never from the
// client's reported score. Higher placement in a bigger field pays more.
export function computePoints(r: RaceResult): number {
  const placementShare = (r.fieldSize - r.placement + 1) / r.fieldSize; // 1.0 for 1st
  const base = Math.round(placementShare * 900);
  const finishBonus = 60;
  const podium = r.placement <= 3 ? [180, 110, 60][r.placement - 1] : 0;
  return Math.min(CONFIG.maxPointsPerRace, base + finishBonus + podium);
}
