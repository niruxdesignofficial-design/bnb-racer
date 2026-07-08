// Arcade car: velocity-vector model with a separate facing angle so we get a
// light, controllable drift. Delta-time based, so feel is identical at any FPS.
// Player and bots share this exact model; only the control inputs differ.

import { PHYSICS, type CarStats } from "../config";
import type { Track, Vec2 } from "./Track";

export interface CarInput {
  throttle: number; // -1 (brake/reverse) .. 1 (accelerate)
  steer: number; // -1 (left) .. 1 (right)
  boost: boolean;
}

const REF_TURN_SPEED = 130; // speed at which steering reaches full authority

export class Car {
  x: number;
  y: number;
  angle: number; // facing, radians
  vx = 0;
  vy = 0;
  boostTank = PHYSICS.boost.capacity;
  boosting = false;
  driftAmount = 0; // 0..1, how sideways we are (for smoke/fx)
  offRoad = false;

  // transient effects driven by boost pads / items / ultis / spin-outs
  overdrive = 0; // seconds of raised speed cap + extra thrust
  overdriveMult = 1;
  shield = 0; // seconds of hazard / collision immunity
  spin = 0; // seconds spun out (loss of control)
  spinDir = 1;
  catchup = 1; // rubber-band top-speed multiplier (set by the race each frame)

  constructor(
    public stats: CarStats,
    start: Vec2,
    angle: number,
  ) {
    this.x = start.x;
    this.y = start.y;
    this.angle = angle;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  get forwardSpeed(): number {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }

  update(dt: number, input: CarInput, track: Track) {
    dt = Math.min(dt, 1 / 30); // clamp huge frames so physics can't explode
    const s = this.stats;

    // --- transient effects --------------------------------------------------
    const overActive = this.overdrive > 0;
    if (overActive) this.overdrive = Math.max(0, this.overdrive - dt);
    if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);
    if (this.spin > 0) {
      this.spin = Math.max(0, this.spin - dt);
      this.angle += this.spinDir * 8 * dt;
      input = { throttle: input.throttle * 0.2, steer: 0, boost: false };
    }

    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const fwd = this.vx * fx + this.vy * fy;

    // --- steering: authority scales with speed, inverts in reverse ----------
    const authority = Math.min(1, Math.abs(fwd) / REF_TURN_SPEED);
    const dir = fwd >= 0 ? 1 : -1;
    const turn = input.steer * PHYSICS.baseTurnRate * s.handling * authority * dir;
    this.angle += turn * dt;

    // --- throttle -----------------------------------------------------------
    let ax = 0;
    let ay = 0;
    if (input.throttle > 0) {
      const a = PHYSICS.baseAccel * s.accel * input.throttle;
      ax += fx * a;
      ay += fy * a;
    } else if (input.throttle < 0) {
      if (fwd > 5) {
        // braking
        const a = PHYSICS.baseBrake * -input.throttle;
        ax -= fx * a;
        ay -= fy * a;
      } else {
        // reversing
        const a = PHYSICS.baseAccel * 0.7 * s.accel * -input.throttle;
        ax -= fx * a;
        ay -= fy * a;
      }
    }

    // --- boost --------------------------------------------------------------
    this.boosting = false;
    if (input.boost && this.boostTank > 0.02 && input.throttle >= 0) {
      const b = PHYSICS.boost.force * (0.7 + 0.3 * s.boost);
      ax += fx * b;
      ay += fy * b;
      this.boostTank = Math.max(0, this.boostTank - PHYSICS.boost.drainPerSec * dt);
      this.boosting = true;
    } else {
      this.boostTank = Math.min(
        PHYSICS.boost.capacity * s.boost,
        this.boostTank + PHYSICS.boost.rechargePerSec * s.boost * dt,
      );
    }

    // --- overdrive thrust (boost pads / rocket / dash) ----------------------
    if (overActive) {
      const b = PHYSICS.boost.force * 1.3 * this.overdriveMult;
      ax += fx * b;
      ay += fy * b;
    }

    this.vx += ax * dt;
    this.vy += ay * dt;

    // --- friction + grip ----------------------------------------------------
    // Decompose velocity into forward (along facing) and lateral components.
    let fComp = this.vx * fx + this.vy * fy;
    const px = -fy; // lateral (left) unit
    const py = fx;
    let lComp = this.vx * px + this.vy * py;

    const coastDrag = Math.pow(PHYSICS.drag, dt);
    fComp *= coastDrag;
    const latRetain = Math.pow(1 - PHYSICS.lateralGrip * s.handling * 0.9, dt);
    this.driftAmount = Math.min(1, Math.abs(lComp) / 140);
    lComp *= Math.max(0, latRetain);

    // top-speed cap (boost / overdrive raise the ceiling)
    const cap =
      PHYSICS.baseTopSpeed *
      s.speed *
      this.catchup *
      (this.boosting ? PHYSICS.boost.maxTopSpeedMult : 1) *
      (overActive ? this.overdriveMult : 1);
    if (fComp > cap) fComp = cap;
    const revCap = PHYSICS.reverseTopSpeed;
    if (fComp < -revCap) fComp = -revCap;

    this.vx = fx * fComp + px * lComp;
    this.vy = fy * fComp + py * lComp;

    // --- integrate ----------------------------------------------------------
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // --- track / wall resolution -------------------------------------------
    this.resolveTrack(track, dt);
  }

  private resolveTrack(track: Track, dt: number) {
    const proj = track.project(this);
    const limit = track.halfWidth - PHYSICS.carRadius;
    const over = Math.abs(proj.lateral) - limit;
    if (over > 0) {
      this.offRoad = true;
      // strong drag when the tyres bite dirt/wall
      const dragF = Math.pow(PHYSICS.offRoadDrag, dt);
      this.vx *= dragF;
      this.vy *= dragF;
      // if we punch clearly past the edge, shove back onto the road (a wall).
      if (over > 6) {
        const sign = Math.sign(proj.lateral);
        const nx = -Math.sin(proj.heading) * sign;
        const ny = Math.cos(proj.heading) * sign;
        // push position back to the edge
        this.x -= nx * over;
        this.y -= ny * over;
        // reflect the outward velocity component (knock)
        const vn = this.vx * nx + this.vy * ny;
        if (vn > 0) {
          this.vx -= (1 + PHYSICS.wallBounce) * vn * nx;
          this.vy -= (1 + PHYSICS.wallBounce) * vn * ny;
        }
      }
    } else {
      this.offRoad = false;
    }
  }

  // Respawn onto the racing line (stuck recovery / off-track rescue).
  respawnAt(pos: Vec2, angle: number) {
    this.x = pos.x;
    this.y = pos.y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
  }
}

// Circle-circle knock between two cars. Mutates both.
export function resolveCarCollision(a: Car, b: Car) {
  const r = PHYSICS.carRadius * 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d >= r || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const overlap = r - d;
  // separate
  a.x -= nx * overlap * 0.5;
  a.y -= ny * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.y += ny * overlap * 0.5;
  // exchange the normal component of velocity (elastic-ish knock)
  const avn = a.vx * nx + a.vy * ny;
  const bvn = b.vx * nx + b.vy * ny;
  const k = PHYSICS.carBounce;
  const impulse = (avn - bvn) * k;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
}
