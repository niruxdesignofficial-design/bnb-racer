import type { Car } from "./Car";
import type { Track } from "./Track";
import type { BotDriver } from "./BotDriver";

export interface RacerInfo {
  name: string;
  wallet: string;
  isPlayer: boolean;
  carTextureKey: string;
}

export class Racer {
  lap = 0; // completed laps
  nextCp = 1; // checkpoint index we must reach next
  t = 0; // last progress fraction [0,1)
  finished = false;
  finishTimeMs: number | null = null;
  bestLapMs: number | null = null;
  lastLapStart = 0;
  place = 1;

  private stuckTime = 0;

  constructor(
    public car: Car,
    public info: RacerInfo,
    public bot: BotDriver | null,
  ) {}

  // Live ordering metric: higher = further ahead.
  get progress(): number {
    return this.lap + this.t;
  }

  // Update lap/checkpoint state; returns true on a finish-line crossing.
  advance(track: Track, nowMs: number, totalLaps: number): boolean {
    const proj = track.project(this.car);
    this.t = ((proj.t % 1) + 1) % 1;
    const cp = track.checkpointForT(this.t);
    let crossedFinish = false;
    if (cp === this.nextCp) {
      if (this.nextCp === 0) {
        // completed a lap
        this.lap += 1;
        const lapMs = nowMs - this.lastLapStart;
        this.lastLapStart = nowMs;
        if (this.bestLapMs == null || lapMs < this.bestLapMs) this.bestLapMs = lapMs;
        crossedFinish = true;
        if (this.lap >= totalLaps && !this.finished) {
          this.finished = true;
          this.finishTimeMs = nowMs;
        }
      }
      this.nextCp = (this.nextCp + 1) % track.checkpointCount;
    }
    return crossedFinish;
  }

  // Stuck recovery: if we crawl for too long, respawn on the racing line.
  checkStuck(track: Track, dt: number, raceActive: boolean) {
    if (!raceActive || this.finished) {
      this.stuckTime = 0;
      return;
    }
    if (this.car.speed < 22) {
      this.stuckTime += dt;
      if (this.stuckTime > 2.6) {
        const proj = track.project(this.car);
        const pos = track.pointAtLength(proj.t * track.total);
        this.car.respawnAt(pos, proj.heading);
        this.stuckTime = 0;
      }
    } else {
      this.stuckTime = 0;
    }
  }
}
