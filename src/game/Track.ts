// A track is a smooth closed loop built from control points via Catmull-Rom.
// The centerline doubles as the bot racing line and the source of truth for
// on-road tests, checkpoints and lap logic. No tilemaps, no external assets.

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrackDef {
  id: string;
  name: string;
  halfWidth: number; // road half-width in px
  controls: Vec2[]; // loop control points (not closed; loop is implied)
  startIndex: number; // which sample the grid sits on
  bgColor: number;
  roadColor: number;
  edgeColor: number;
}

export class Track {
  readonly def: TrackDef;
  readonly points: Vec2[]; // dense centerline samples (closed loop)
  readonly cumLen: number[]; // cumulative length at each sample
  readonly total: number; // total loop length
  readonly halfWidth: number;
  readonly startPos: Vec2;
  readonly startAngle: number; // heading along the track at start
  readonly checkpointCount: number;

  constructor(def: TrackDef, samplesPerSeg = 24) {
    this.def = def;
    this.halfWidth = def.halfWidth;
    this.points = catmullRomLoop(def.controls, samplesPerSeg);
    this.cumLen = [];
    let acc = 0;
    for (let i = 0; i < this.points.length; i++) {
      this.cumLen.push(acc);
      const a = this.points[i];
      const b = this.points[(i + 1) % this.points.length];
      acc += dist(a, b);
    }
    this.total = acc;
    // 12 evenly-spaced checkpoints around the loop; index 0 is the finish line.
    this.checkpointCount = 12;

    const si = Math.floor((def.startIndex / def.controls.length) * this.points.length);
    this.startPos = this.points[si % this.points.length];
    const nxt = this.points[(si + 1) % this.points.length];
    this.startAngle = Math.atan2(nxt.y - this.startPos.y, nxt.x - this.startPos.x);
  }

  // Progress in [0,1) along the loop for the nearest point on the centerline,
  // plus signed lateral offset (for on-road tests) and the local heading.
  project(p: Vec2): { t: number; lateral: number; heading: number; index: number } {
    let best = Infinity;
    let bestIdx = 0;
    let bestProj: Vec2 = this.points[0];
    let bestSeg = 0;
    const n = this.points.length;
    for (let i = 0; i < n; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % n];
      const proj = closestOnSeg(p, a, b);
      const d = dist2(p, proj.point);
      if (d < best) {
        best = d;
        bestIdx = i;
        bestProj = proj.point;
        bestSeg = proj.s;
      }
    }
    const a = this.points[bestIdx];
    const b = this.points[(bestIdx + 1) % n];
    const heading = Math.atan2(b.y - a.y, b.x - a.x);
    // signed lateral: positive to the left of travel direction
    const nx = -Math.sin(heading);
    const ny = Math.cos(heading);
    const lateral = (p.x - bestProj.x) * nx + (p.y - bestProj.y) * ny;
    const along = this.cumLen[bestIdx] + bestSeg * dist(a, b);
    return { t: along / this.total, lateral, heading, index: bestIdx };
  }

  checkpointForT(t: number): number {
    return Math.floor(((t % 1) + 1) % 1 * this.checkpointCount) % this.checkpointCount;
  }

  // A point on the racing line a given distance ahead of progress t.
  lookahead(t: number, aheadPx: number): Vec2 {
    const target = (t * this.total + aheadPx) % this.total;
    return this.pointAtLength(target);
  }

  pointAtLength(len: number): Vec2 {
    const L = ((len % this.total) + this.total) % this.total;
    const n = this.points.length;
    // binary-ish linear scan (n is small enough)
    for (let i = 0; i < n; i++) {
      const segLen = this.cumLen[(i + 1) % n] === 0 ? this.total - this.cumLen[i] : this.cumLen[(i + 1) % n] - this.cumLen[i];
      const start = this.cumLen[i];
      if (L >= start && L < start + segLen) {
        const s = segLen > 0 ? (L - start) / segLen : 0;
        const a = this.points[i];
        const b = this.points[(i + 1) % n];
        return { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s };
      }
    }
    return this.points[0];
  }

  bounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of this.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const pad = this.halfWidth + 80;
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }
}

// ---- geometry helpers -----------------------------------------------------

function dist(a: Vec2, b: Vec2) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function dist2(a: Vec2, b: Vec2) {
  const dx = a.x - b.x, dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function closestOnSeg(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; s: number } {
  const abx = b.x - a.x, aby = b.y - a.y;
  const len2 = abx * abx + aby * aby || 1e-6;
  let s = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  s = Math.max(0, Math.min(1, s));
  return { point: { x: a.x + abx * s, y: a.y + aby * s }, s };
}

function catmullRomLoop(ctrl: Vec2[], perSeg: number): Vec2[] {
  const n = ctrl.length;
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < perSeg; j++) {
      const t = j / perSeg;
      out.push(catmull(p0, p1, p2, p3, t));
    }
  }
  return out;
}

function catmull(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

// ---- track library --------------------------------------------------------

export const TRACKS: TrackDef[] = [
  {
    id: "bnb-speedway",
    name: "BNB Chain Speedway",
    halfWidth: 78,
    startIndex: 0,
    bgColor: 0x0b0e11,
    roadColor: 0x23262c,
    edgeColor: 0xf3ba2f,
    controls: [
      { x: 300, y: 200 },
      { x: 800, y: 160 },
      { x: 1250, y: 250 },
      { x: 1400, y: 600 },
      { x: 1150, y: 900 },
      { x: 700, y: 950 },
      { x: 520, y: 700 },
      { x: 260, y: 720 },
      { x: 150, y: 450 },
    ],
  },
  {
    id: "binance-boulevard",
    name: "Binance Boulevard",
    halfWidth: 70,
    startIndex: 0,
    bgColor: 0x0e0b05,
    roadColor: 0x2b2820,
    edgeColor: 0xffd964,
    controls: [
      { x: 260, y: 260 },
      { x: 700, y: 300 },
      { x: 900, y: 140 },
      { x: 1240, y: 300 },
      { x: 1300, y: 640 },
      { x: 980, y: 720 },
      { x: 1080, y: 980 },
      { x: 640, y: 1000 },
      { x: 520, y: 720 },
      { x: 220, y: 640 },
    ],
  },
];
