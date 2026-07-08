// Bot AI: follows the racing line with a speed-scaled lookahead, eases off for
// sharp corners, boosts on straights, and makes small, human-looking mistakes.
// The race scene owns stuck-detection + respawn; this only produces inputs.

import type { Car, CarInput } from "./Car";
import type { Track } from "./Track";

export interface BotProfile {
  name: string;
  wallet: string;
  skill: number; // 0..1 overall pace
  cornering: number; // 0..1 how well they judge corners
  errorRate: number; // chance/sec of a small mistake
  bodyColor: number;
  accentColor: number;
  carTextureKey: string;
}

export class BotDriver {
  private mistakeTimer = 0;
  private mistakeSteer = 0;
  private mistakeThrottle = 1;

  constructor(
    public car: Car,
    public profile: BotProfile,
  ) {}

  computeInput(dt: number, track: Track): CarInput {
    const p = track.project(this.car);

    // Aim point ahead on the racing line; faster cars look further.
    const speed = this.car.speed;
    const ahead = 90 + speed * 0.55 + this.profile.cornering * 40;
    const aim = track.lookahead(p.t, ahead);
    const desired = Math.atan2(aim.y - this.car.y, aim.x - this.car.x);
    let diff = wrapAngle(desired - this.car.angle);

    // Look further to judge the sharpness of the upcoming corner.
    const far = track.lookahead(p.t, ahead + 130);
    const farDir = Math.atan2(far.y - this.car.y, far.x - this.car.x);
    const corner = Math.abs(wrapAngle(farDir - this.car.angle));

    // Nudge the aim toward the inside on tight corners so they cut the apex.
    let steer = clamp(diff * 2.2, -1, 1);

    // Throttle: full on straights, ease into sharp corners based on cornering.
    const cornerLift = clamp(corner / 1.2, 0, 1) * (1 - this.profile.cornering * 0.7);
    let throttle = clamp(1 - cornerLift, 0.25, 1);

    // Pace scaling: weaker bots simply don't push as hard.
    throttle *= 0.72 + this.profile.skill * 0.28;

    // Recover if we somehow got pointed backwards / far off line.
    if (Math.abs(diff) > 2.0) {
      throttle = 0.4;
      steer = clamp(diff, -1, 1);
    }
    // If shoved off-road, aim hard back to the line.
    if (Math.abs(p.lateral) > track.halfWidth * 0.75) {
      steer = clamp(diff * 3, -1, 1);
      throttle = Math.min(throttle, 0.6);
    }

    // Boost: on straights, when there's tank, better bots use it more.
    const boost =
      corner < 0.25 &&
      this.car.boostTank > 0.6 &&
      Math.abs(diff) < 0.4 &&
      Math.random() < 0.02 + this.profile.skill * 0.06;

    // --- small mistakes -----------------------------------------------------
    this.mistakeTimer -= dt;
    if (this.mistakeTimer <= 0) {
      if (Math.random() < this.profile.errorRate * dt * 60) {
        // twitch: brief wrong steer or throttle lift
        this.mistakeSteer = (Math.random() - 0.5) * 0.8;
        this.mistakeThrottle = 0.5 + Math.random() * 0.4;
        this.mistakeTimer = 0.25 + Math.random() * 0.4;
      } else {
        this.mistakeSteer = 0;
        this.mistakeThrottle = 1;
        this.mistakeTimer = 0.2;
      }
    }
    steer = clamp(steer + this.mistakeSteer, -1, 1);
    throttle *= this.mistakeThrottle;

    return { throttle, steer, boost };
  }
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
