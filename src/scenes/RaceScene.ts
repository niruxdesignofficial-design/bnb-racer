import Phaser from "phaser";
import { PHYSICS, RACE, CARS } from "../config";
import { COLORS, CSS, FONT, fmtTime } from "../ui/theme";
import { Track, TRACKS, type Vec2 } from "../game/Track";
import { Car, resolveCarCollision, type CarInput } from "../game/Car";
import { BotDriver, type BotProfile } from "../game/BotDriver";
import { Racer } from "../game/Racer";
import { carTextureKey } from "../game/textures";
import { State } from "../state/GameState";
import { randomRacerName, randomWallet, makeRng } from "../web3/wallet";

interface RaceSprites {
  shadow: Phaser.GameObjects.Image;
  body: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

export interface RaceResultRow {
  name: string;
  wallet: string;
  isPlayer: boolean;
  carTextureKey: string;
  finished: boolean;
  timeMs: number | null;
  bestLapMs: number | null;
  place: number;
}

export class RaceScene extends Phaser.Scene {
  private track!: Track;
  private racers: Racer[] = [];
  private player!: Racer;
  private sprites = new Map<Racer, RaceSprites>();

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<string, Phaser.Input.Keyboard.Key>;
  private boostKey!: Phaser.Input.Keyboard.Key;
  private escKey!: Phaser.Input.Keyboard.Key;

  private raceActive = false;
  private raceStartMs = 0;
  private elapsedMs = 0;
  private finishing = false;

  private smoke!: Phaser.GameObjects.Particles.ParticleEmitter;
  private boostFx!: Phaser.GameObjects.Particles.ParticleEmitter;

  // HUD
  private hud!: {
    lap: Phaser.GameObjects.Text;
    pos: Phaser.GameObjects.Text;
    time: Phaser.GameObjects.Text;
    speed: Phaser.GameObjects.Text;
    boostBar: Phaser.GameObjects.Graphics;
    center: Phaser.GameObjects.Text;
    minimap: Phaser.GameObjects.Graphics;
  };
  private minimapDots!: Phaser.GameObjects.Graphics;

  constructor() {
    super("Race");
  }

  create() {
    this.raceActive = false;
    this.finishing = false;
    this.elapsedMs = 0;
    this.racers = [];
    this.sprites.clear();

    const trackIndex = (this.registry.get("trackIndex") as number) ?? 0;
    this.track = new Track(TRACKS[trackIndex % TRACKS.length]);

    this.drawTrack();
    this.createParticles();
    this.createRacers();
    this.createHud();
    this.setupInput();
    this.startCountdown();

    const b = this.track.bounds();
    this.cameras.main.setBounds(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    this.cameras.main.setZoom(0.9);
    this.cameras.main.startFollow(this.sprites.get(this.player)!.body, true, 0.12, 0.12);
  }

  // ---- setup --------------------------------------------------------------

  private drawTrack() {
    const t = this.track;
    const def = t.def;
    this.cameras.main.setBackgroundColor(def.bgColor);

    // faint starfield-ish backdrop grid
    const bg = this.add.graphics().setDepth(-10);
    const b = t.bounds();
    bg.fillStyle(def.bgColor, 1);
    bg.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    bg.lineStyle(1, 0xffffff, 0.03);
    for (let x = b.minX; x < b.maxX; x += 80) bg.lineBetween(x, b.minY, x, b.maxY);
    for (let y = b.minY; y < b.maxY; y += 80) bg.lineBetween(b.minX, y, b.maxX, y);

    const g = this.add.graphics().setDepth(0);
    const pts = t.points;
    const path = (width: number, color: number, alpha = 1) => {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i <= pts.length; i++) {
        const p = pts[i % pts.length];
        g.lineTo(p.x, p.y);
      }
      g.strokePath();
    };
    // outer glow rim
    path((t.halfWidth + 10) * 2, def.edgeColor, 0.18);
    // rim
    path((t.halfWidth + 4) * 2, def.edgeColor, 0.9);
    // road
    path(t.halfWidth * 2, def.roadColor, 1);
    // center dashes
    g.lineStyle(3, 0xffffff, 0.12);
    for (let i = 0; i < pts.length; i += 4) {
      const a = pts[i];
      const c = pts[(i + 2) % pts.length];
      g.lineBetween(a.x, a.y, c.x, c.y);
    }

    // start / finish checkered band
    this.drawStartLine(g);
  }

  private drawStartLine(g: Phaser.GameObjects.Graphics) {
    const t = this.track;
    const pos = t.startPos;
    const ang = t.startAngle;
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const half = t.halfWidth;
    const cell = half / 3;
    for (let row = 0; row < 6; row++) {
      for (let col = -3; col < 3; col++) {
        const dark = (row + col) % 2 === 0;
        g.fillStyle(dark ? 0xffffff : 0x0a0f14, 0.85);
        const cx = pos.x + nx * (col * cell + cell / 2) + Math.cos(ang) * (row * 5 - 12);
        const cy = pos.y + ny * (col * cell + cell / 2) + Math.sin(ang) * (row * 5 - 12);
        g.fillRect(cx - cell / 2, cy - 2.5, cell, 5);
      }
    }
  }

  private createParticles() {
    this.smoke = this.add
      .particles(0, 0, "smoke", {
        speed: { min: 8, max: 40 },
        scale: { start: 0.55, end: 0 },
        alpha: { start: 0.3, end: 0 },
        lifespan: 420,
        tint: 0xb9c4d4,
        emitting: false,
      })
      .setDepth(3);
    this.boostFx = this.add
      .particles(0, 0, "spark", {
        speed: { min: 30, max: 120 },
        scale: { start: 0.9, end: 0 },
        alpha: { start: 0.8, end: 0 },
        lifespan: 300,
        tint: [0x36c9ff, 0xffcf4d, 0xffffff],
        emitting: false,
      })
      .setDepth(4);
  }

  private gridSlot(index: number): { pos: Vec2; angle: number } {
    const t = this.track;
    const ang = t.startAngle;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    const row = Math.floor(index / 2);
    const col = index % 2;
    const along = -34 - row * 44;
    const lat = col === 0 ? -22 : 22;
    return {
      pos: { x: t.startPos.x + fx * along + nx * lat, y: t.startPos.y + fy * along + ny * lat },
      angle: ang,
    };
  }

  private createRacers() {
    // player
    const playerCarId = State.selectedCarId;
    const pStats = State.effectiveStats(playerCarId);
    const pSlot = this.gridSlot(0);
    const pCar = new Car(pStats, pSlot.pos, pSlot.angle);
    this.player = new Racer(pCar, {
      name: "YOU",
      wallet: State.wallet,
      isPlayer: true,
      carTextureKey: carTextureKey(playerCarId),
    }, null);
    this.player.lastLapStart = 0;
    this.racers.push(this.player);
    this.makeSprites(this.player, CARS.find((c) => c.id === playerCarId)!.bodyColor);

    // bots
    const seed = (this.registry.get("sessionSeed") as number) ?? 12345;
    const rng = makeRng(seed + Math.floor(Math.random() * 1000));
    const skillPool = shuffle([0.62, 0.78, 0.92, 0.7, 0.85], rng);
    const otherCars = CARS.filter((c) => c.id !== playerCarId);
    for (let i = 0; i < RACE.bots; i++) {
      const carDef = otherCars[i % otherCars.length];
      const skill = clamp(skillPool[i] + (rng() - 0.5) * 0.08, 0.5, 0.98);
      const slot = this.gridSlot(i + 1);
      // bots get baseline (un-upgraded) stats scaled a touch by skill for pace variety
      const stats = {
        speed: carDef.base.speed * (0.9 + skill * 0.16),
        accel: carDef.base.accel * (0.9 + skill * 0.14),
        handling: carDef.base.handling * (0.92 + skill * 0.12),
        boost: carDef.base.boost,
      };
      const car = new Car(stats, slot.pos, slot.angle);
      const profile: BotProfile = {
        name: randomRacerName(rng),
        wallet: randomWallet(rng),
        skill,
        cornering: clamp(0.5 + skill * 0.5 + (rng() - 0.5) * 0.1, 0.3, 1),
        errorRate: clamp(0.06 * (1 - skill) + 0.01, 0.005, 0.09),
        bodyColor: carDef.bodyColor,
        accentColor: carDef.accentColor,
        carTextureKey: carTextureKey(carDef.id),
      };
      const racer = new Racer(car, {
        name: profile.name,
        wallet: profile.wallet,
        isPlayer: false,
        carTextureKey: profile.carTextureKey,
      }, new BotDriver(car, profile));
      this.racers.push(racer);
      this.makeSprites(racer, carDef.bodyColor);
    }
  }

  private makeSprites(racer: Racer, bodyColor: number) {
    const shadow = this.add
      .image(racer.car.x, racer.car.y + 4, racer.info.carTextureKey)
      .setTint(0x000000)
      .setAlpha(0.28)
      .setDepth(4);
    const body = this.add.image(racer.car.x, racer.car.y, racer.info.carTextureKey).setDepth(5);
    const label = this.add
      .text(racer.car.x, racer.car.y - 26, racer.info.name, {
        fontFamily: FONT,
        fontSize: "13px",
        color: racer.info.isPlayer ? CSS.gold : "#cdd8e8",
        fontStyle: racer.info.isPlayer ? "bold" : "normal",
      })
      .setOrigin(0.5)
      .setDepth(6);
    body.setData("bodyColor", bodyColor);
    this.sprites.set(racer, { shadow, body, label });
  }

  private createHud() {
    const mk = (x: number, y: number, size: number, color: string, origin = 0) =>
      this.add
        .text(x, y, "", {
          fontFamily: FONT,
          fontSize: `${size}px`,
          color,
          fontStyle: "bold",
        })
        .setScrollFactor(0)
        .setDepth(100)
        .setOrigin(origin, 0);

    const lap = mk(24, 20, 30, CSS.text);
    const pos = mk(GAME_W() - 24, 20, 30, CSS.gold, 1);
    const time = mk(GAME_W() / 2, 18, 24, CSS.cyan, 0.5);
    const speed = mk(24, GAME_H() - 46, 20, CSS.textDim);
    const boostBar = this.add.graphics().setScrollFactor(0).setDepth(100);
    const center = this.add
      .text(GAME_W() / 2, GAME_H() / 2 - 30, "", {
        fontFamily: FONT,
        fontSize: "90px",
        color: CSS.gold,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(120);
    const minimap = this.add.graphics().setScrollFactor(0).setDepth(99);
    this.minimapDots = this.add.graphics().setScrollFactor(0).setDepth(101);
    this.hud = { lap, pos, time, speed, boostBar, center, minimap };
    this.drawMinimapStatic();
  }

  private drawMinimapStatic() {
    const g = this.hud.minimap;
    const box = this.minimapBox();
    g.fillStyle(0x05060d, 0.7);
    g.fillRoundedRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16, 8);
    g.lineStyle(1.5, COLORS.cyan, 0.5);
    g.strokeRoundedRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16, 8);
    const pts = this.track.points;
    g.lineStyle(3, COLORS.cyan, 0.55);
    g.beginPath();
    for (let i = 0; i <= pts.length; i++) {
      const p = this.toMinimap(pts[i % pts.length]);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.strokePath();
  }

  private minimapBox() {
    const w = 180;
    const h = 120;
    return { x: GAME_W() - w - 24, y: GAME_H() - h - 24, w, h };
  }
  private toMinimap(p: Vec2): Vec2 {
    const b = this.track.bounds();
    const box = this.minimapBox();
    return {
      x: box.x + ((p.x - b.minX) / (b.maxX - b.minX)) * box.w,
      y: box.y + ((p.y - b.minY) / (b.maxY - b.minY)) * box.h,
    };
  }

  private setupInput() {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys("W,A,S,D") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.boostKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.escKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
  }

  private startCountdown() {
    this.hud.center.setText("");
    let n = RACE.countdownSeconds;
    this.hud.center.setText(String(n)).setColor(CSS.gold);
    this.tweens.add({ targets: this.hud.center, scale: { from: 1.6, to: 1 }, duration: 500 });
    const tick = () => {
      n -= 1;
      if (n > 0) {
        this.hud.center.setText(String(n));
        this.tweens.add({ targets: this.hud.center, scale: { from: 1.6, to: 1 }, duration: 500 });
        this.time.delayedCall(1000, tick);
      } else {
        this.hud.center.setText("GO!").setColor(CSS.green);
        this.tweens.add({ targets: this.hud.center, scale: { from: 1.8, to: 1 }, alpha: { from: 1, to: 0 }, duration: 900 });
        this.raceActive = true;
        this.raceStartMs = this.time.now;
        for (const r of this.racers) r.lastLapStart = this.time.now;
      }
    };
    this.time.delayedCall(1000, tick);
  }

  // ---- update -------------------------------------------------------------

  update(_time: number, deltaMs: number) {
    const dt = Math.min(deltaMs / 1000, 1 / 20);

    if (Phaser.Input.Keyboard.JustDown(this.escKey)) {
      this.scene.start("Menu");
      return;
    }

    if (this.raceActive) this.elapsedMs = this.time.now - this.raceStartMs;

    for (const r of this.racers) {
      const input = r.info.isPlayer ? this.playerInput() : r.bot!.computeInput(dt, this.track);
      if (!this.raceActive) input.throttle = 0, (input.boost = false);
      r.car.update(dt, input, this.track);
    }

    // car-car collisions
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        resolveCarCollision(this.racers[i].car, this.racers[j].car);
      }
    }

    // progress + stuck recovery
    if (this.raceActive) {
      for (const r of this.racers) {
        r.advance(this.track, this.elapsedMs, RACE.laps);
        r.checkStuck(this.track, dt, this.raceActive);
      }
    }

    this.updatePositions();
    this.syncSprites(dt);
    this.updateHud();
    this.updateMinimapDots();

    if (!this.finishing && this.player.finished) this.finishRace();
  }

  private playerInput(): CarInput {
    const left = this.cursors.left.isDown || this.wasd.A.isDown;
    const right = this.cursors.right.isDown || this.wasd.D.isDown;
    const up = this.cursors.up.isDown || this.wasd.W.isDown;
    const down = this.cursors.down.isDown || this.wasd.S.isDown;
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: left ? -1 : right ? 1 : 0,
      boost: this.boostKey.isDown,
    };
  }

  private updatePositions() {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((r, i) => (r.place = i + 1));
  }

  private syncSprites(dt: number) {
    for (const r of this.racers) {
      const s = this.sprites.get(r)!;
      s.body.setPosition(r.car.x, r.car.y).setRotation(r.car.angle);
      s.shadow.setPosition(r.car.x + 3, r.car.y + 4).setRotation(r.car.angle);
      s.label.setPosition(r.car.x, r.car.y - 28);

      // drift smoke
      if ((r.car.driftAmount > 0.45 || r.car.offRoad) && r.car.speed > 60 && Math.random() < 0.6) {
        const back = 18;
        this.smoke.emitParticleAt(
          r.car.x - Math.cos(r.car.angle) * back,
          r.car.y - Math.sin(r.car.angle) * back,
          1,
        );
      }
      // boost flames
      if (r.car.boosting && Math.random() < 0.9) {
        const back = 22;
        this.boostFx.emitParticleAt(
          r.car.x - Math.cos(r.car.angle) * back,
          r.car.y - Math.sin(r.car.angle) * back,
          2,
        );
      }
    }
    void dt;
  }

  private updateHud() {
    const lapDisplay = Math.min(this.player.lap + 1, RACE.laps);
    this.hud.lap.setText(`LAP ${lapDisplay}/${RACE.laps}`);
    this.hud.pos.setText(`${ordinal(this.player.place)} / ${this.racers.length}`);
    this.hud.time.setText(fmtTime(this.elapsedMs));
    const kph = Math.round((this.player.car.speed / PHYSICS.baseTopSpeed) * 220);
    this.hud.speed.setText(`${kph} KPH`);

    // boost bar
    const g = this.hud.boostBar;
    g.clear();
    const bw = 180;
    const bh = 14;
    const bx = 24;
    const by = GAME_H() - 24;
    g.fillStyle(0x0d1220, 0.85);
    g.fillRoundedRect(bx, by, bw, bh, 4);
    const frac = Phaser.Math.Clamp(
      this.player.car.boostTank / (PHYSICS.boost.capacity * this.player.car.stats.boost),
      0,
      1,
    );
    g.fillStyle(this.player.car.boosting ? COLORS.gold : COLORS.cyan, 0.95);
    g.fillRoundedRect(bx + 2, by + 2, (bw - 4) * frac, bh - 4, 3);
    g.lineStyle(1.5, COLORS.cyan, 0.6);
    g.strokeRoundedRect(bx, by, bw, bh, 4);
  }

  private updateMinimapDots() {
    const g = this.minimapDots;
    g.clear();
    for (const r of this.racers) {
      const p = this.toMinimap(r.car);
      g.fillStyle(r.info.isPlayer ? COLORS.gold : 0xd94f7a, 1);
      g.fillCircle(p.x, p.y, r.info.isPlayer ? 4 : 3);
    }
  }

  private finishRace() {
    this.finishing = true;
    this.raceActive = false;
    this.hud.center.setColor(CSS.green).setAlpha(1).setScale(1).setText("FINISH");
    this.tweens.add({ targets: this.hud.center, scale: { from: 1.4, to: 1 }, duration: 400 });

    this.time.delayedCall(1500, () => {
      // ensure everyone has a place; unfinished bots ranked by progress
      this.updatePositions();
      const rows: RaceResultRow[] = this.racers
        .map((r) => ({
          name: r.info.name,
          wallet: r.info.wallet,
          isPlayer: r.info.isPlayer,
          carTextureKey: r.info.carTextureKey,
          finished: r.finished,
          timeMs: r.finishTimeMs,
          bestLapMs: r.bestLapMs,
          place: r.place,
        }))
        .sort((a, b) => a.place - b.place);
      this.registry.set("raceResults", rows);
      this.scene.start("Results");
    });
  }
}

// small helpers -------------------------------------------------------------
function GAME_W() {
  return 1280;
}
function GAME_H() {
  return 720;
}
function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}
function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
