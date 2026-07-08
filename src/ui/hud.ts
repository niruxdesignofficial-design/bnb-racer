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
  private coins: HTMLElement;
  private item: HTMLElement;
  private ultiWrap: HTMLElement;
  private ultiFill: HTMLElement;
  private ultiLabel: HTMLElement;
  private memeEl: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "hidden";
    this.root.innerHTML = `
      <div id="hud-lap" class="hud-item"></div>
      <div id="hud-coins" class="hud-item"></div>
      <div id="hud-standings"></div>
      <div id="hud-pos" class="hud-item"></div>
      <div id="hud-time" class="hud-item"></div>
      <div id="hud-score" class="hud-item"></div>
      <div id="hud-combo"><span class="ctxt"></span><div class="cbar"><div class="cf"></div></div></div>
      <div id="hud-popups"></div>
      <div id="hud-speed" class="hud-item"></div>
      <div id="hud-boost"><div class="bf"></div></div>
      <div id="hud-ulti"><div class="ulabel"></div><div class="utrack"><div class="uf"></div></div></div>
      <div id="hud-item" class="hidden"></div>
      <div id="hud-speedlines"></div>
      <canvas id="hud-minimap" width="200" height="140"></canvas>
      <div id="hud-center"></div>
      <div id="hud-meme"></div>
      <div id="hud-help">WASD drive &nbsp;•&nbsp; SPACE boost &nbsp;•&nbsp; E item &nbsp;•&nbsp; Q ulti &nbsp;•&nbsp; ESC menu</div>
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
    this.coins = this.q("#hud-coins");
    this.item = this.q("#hud-item");
    this.ultiWrap = this.q("#hud-ulti");
    this.ultiFill = this.q("#hud-ulti .uf");
    this.ultiLabel = this.q("#hud-ulti .ulabel");
    this.memeEl = this.q("#hud-meme");
    this.speedlines = this.q("#hud-speedlines");
    this.scoreEl = this.q("#hud-score");
    this.comboTxt = this.q("#hud-combo .ctxt");
    this.comboBar = this.q("#hud-combo .cf");
    this.comboWrap = this.q("#hud-combo");
    this.popups = this.q("#hud-popups");
    this.standings = this.q("#hud-standings");
  }

  private standings!: HTMLElement;

  setStandings(rows: { rank: number; name: string; color: number; isPlayer: boolean; gap?: boolean }[], total: number) {
    const hx = (c: number) => "#" + c.toString(16).padStart(6, "0");
    const esc = (s: string) => s.replace(/</g, "&lt;");
    this.standings.innerHTML =
      `<div class="st-title">${total} RACERS</div>` +
      rows
        .map(
          (r) =>
            `<div class="st-row${r.isPlayer ? " me" : ""}${r.gap ? " gap" : ""}">` +
            `<span class="st-rank">${r.rank}</span>` +
            `<span class="st-chip" style="background:${hx(r.color)}"></span>` +
            `<span class="st-name">${esc(r.name)}</span></div>`,
        )
        .join("");
  }

  private speedlines!: HTMLElement;
  private scoreEl!: HTMLElement;
  private comboTxt!: HTMLElement;
  private comboBar!: HTMLElement;
  private comboWrap!: HTMLElement;
  private popups!: HTMLElement;
  private shownScore = 0;

  setScore(points: number) {
    // ease the displayed number toward the target for a "ticking up" feel
    this.shownScore += (points - this.shownScore) * 0.3;
    if (Math.abs(points - this.shownScore) < 1) this.shownScore = points;
    this.scoreEl.textContent = Math.round(this.shownScore).toLocaleString("en-US");
  }

  setCombo(mult: number, frac: number) {
    if (mult > 1.01) {
      this.comboWrap.style.opacity = "1";
      this.comboTxt.textContent = `x${mult.toFixed(1).replace(/\.0$/, "")}`;
      this.comboBar.style.width = `${Math.round(frac * 100)}%`;
      const hot = mult >= 5;
      this.comboTxt.style.color = hot ? "#ff6bd0" : "var(--gold)";
      this.comboBar.style.background = hot ? "#ff6bd0" : "var(--gold)";
    } else {
      this.comboWrap.style.opacity = "0";
    }
  }

  popup(text: string, sx: number, sy: number, color: string) {
    const p = document.createElement("div");
    p.className = "popup";
    p.textContent = text;
    p.style.left = `${sx}px`;
    p.style.top = `${sy}px`;
    p.style.color = color;
    this.popups.appendChild(p);
    setTimeout(() => p.remove(), 1000);
  }

  setCoins(n: number) {
    this.coins.textContent = `◈ ${n}`;
  }

  setItem(label: string, color: string) {
    if (!label) {
      this.item.classList.add("hidden");
      return;
    }
    this.item.classList.remove("hidden");
    this.item.textContent = label;
    this.item.style.color = color;
    this.item.style.borderColor = color;
  }

  setUlti(frac: number, ready: boolean, label: string, color: string) {
    this.ultiLabel.textContent = ready ? `${label}  ⚡ READY` : label;
    this.ultiLabel.style.color = ready ? color : "var(--dim)";
    this.ultiFill.style.width = `${Math.round(Math.min(1, frac) * 100)}%`;
    this.ultiFill.style.background = color;
    this.ultiWrap.style.borderColor = ready ? color : "var(--panel-edge)";
    this.ultiWrap.style.boxShadow = ready ? `0 0 16px ${color}` : "none";
  }

  meme(text: string) {
    this.memeEl.textContent = text;
    this.memeEl.classList.remove("play");
    void this.memeEl.offsetWidth; // restart animation
    this.memeEl.classList.add("play");
  }

  private q(sel: string): HTMLElement {
    return this.root.querySelector(sel) as HTMLElement;
  }

  show() {
    this.root.classList.remove("hidden");
    this.setCoins(0);
    this.setItem("", "");
    this.memeEl.classList.remove("play");
    this.shownScore = 0;
    this.setScore(0);
    this.setCombo(1, 0);
    this.popups.innerHTML = "";
    this.standings.innerHTML = "";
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

    // speed lines intensify with pace / boost
    const speedI = Math.max(0, Math.min(0.55, (d.speedKph - 130) / 160));
    this.speedlines.style.opacity = String(d.boosting ? Math.max(0.85, speedI) : speedI);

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
