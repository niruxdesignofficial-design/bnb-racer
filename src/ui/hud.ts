import { fmtTime } from "./theme";
import type { Vec2 } from "../game/Track";

export interface HudData {
  lap: number;
  laps: number;
  place: number;
  total: number;
  timeMs: number;
  speedKph: number;
  boostFrac: number;
  boosting: boolean;
  dots: { x: number; y: number; isPlayer: boolean }[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  trackPts: Vec2[];
}

export class Hud {
  private root: HTMLElement;
  private lap: HTMLElement;
  private pos: HTMLElement;
  private time: HTMLElement;
  private speed: HTMLElement;
  private boostFill: HTMLElement;
  private center: HTMLElement;
  private map: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "hidden";
    this.root.innerHTML = `
      <div id="hud-lap" class="hud-item"></div>
      <div id="hud-pos" class="hud-item"></div>
      <div id="hud-time" class="hud-item"></div>
      <div id="hud-speed" class="hud-item"></div>
      <div id="hud-boost"><div class="bf"></div></div>
      <canvas id="hud-minimap" width="200" height="140"></canvas>
      <div id="hud-center"></div>
      <div id="hud-help">WASD / Arrows to drive &nbsp;•&nbsp; SPACE boost &nbsp;•&nbsp; ESC menu</div>
    `;
    parent.appendChild(this.root);
    this.lap = this.q("#hud-lap");
    this.pos = this.q("#hud-pos");
    this.time = this.q("#hud-time");
    this.speed = this.q("#hud-speed");
    this.boostFill = this.q("#hud-boost .bf");
    this.center = this.q("#hud-center");
    this.map = this.q("#hud-minimap") as HTMLCanvasElement;
    this.mapCtx = this.map.getContext("2d")!;
  }

  private q(sel: string): HTMLElement {
    return this.root.querySelector(sel) as HTMLElement;
  }

  show() {
    this.root.classList.remove("hidden");
  }
  hide() {
    this.root.classList.add("hidden");
  }

  setCenter(text: string, color: string) {
    this.center.textContent = text;
    if (color) this.center.style.color = color;
  }

  update(d: HudData) {
    this.lap.textContent = `LAP ${d.lap}/${d.laps}`;
    this.pos.textContent = `${ordinal(d.place)} / ${d.total}`;
    this.time.textContent = fmtTime(d.timeMs);
    this.speed.textContent = `${d.speedKph} KPH`;
    this.boostFill.style.width = `${Math.round(d.boostFrac * 100)}%`;
    this.boostFill.style.background = d.boosting ? "var(--gold)" : "var(--cyan)";
    this.drawMap(d);
  }

  private drawMap(d: HudData) {
    const ctx = this.mapCtx;
    const W = 200, H = 140, pad = 14;
    ctx.clearRect(0, 0, W, H);
    const bw = d.bounds.maxX - d.bounds.minX;
    const bh = d.bounds.maxY - d.bounds.minY;
    const sx = (W - pad * 2) / bw;
    const sy = (H - pad * 2) / bh;
    const s = Math.min(sx, sy);
    const ox = pad + (W - pad * 2 - bw * s) / 2;
    const oy = pad + (H - pad * 2 - bh * s) / 2;
    const tx = (p: Vec2) => ox + (p.x - d.bounds.minX) * s;
    const ty = (p: Vec2) => oy + (p.y - d.bounds.minY) * s;

    ctx.strokeStyle = "rgba(54,201,255,0.6)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    d.trackPts.forEach((p, i) => {
      const x = tx(p), y = ty(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();

    for (const dot of d.dots) {
      ctx.beginPath();
      ctx.fillStyle = dot.isPlayer ? "#ffcf4d" : "#ff6bd0";
      ctx.arc(tx(dot), ty(dot), dot.isPlayer ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
