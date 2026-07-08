import * as THREE from "three";
import { RACE, CARS, CHAOS, ITEMS, ULTI, MEMES, type ItemId } from "../config";
import { Track, TRACKS, type Vec2 } from "../game/Track";
import { Car, resolveCarCollision, type CarInput } from "../game/Car";
import { BotDriver, type BotProfile } from "../game/BotDriver";
import { Racer } from "../game/Racer";
import { State } from "../state/GameState";
import { randomRacerName, randomWallet, makeRng } from "../web3/wallet";
import { World } from "../three/World";
import { buildTrackWorld } from "../three/buildTrackMesh";
import { buildCarMesh } from "../three/buildCarMesh";
import { attachCharacter, DRIVER_ORDER, DRIVER_NAMES, type DriverId } from "../three/buildCharacter";
import { Particles } from "../three/Particles";
import { TrackChaos, type CarRef, type ChaosEvent } from "./TrackChaos";
import type { Audio } from "../audio/Audio";
import type { Hud } from "../ui/hud";

export interface RaceResultRow {
  name: string;
  wallet: string;
  isPlayer: boolean;
  bodyColor: number;
  accentColor: number;
  finished: boolean;
  timeMs: number | null;
  bestLapMs: number | null;
  place: number;
}

interface Entry {
  racer: Racer;
  mesh: THREE.Group;
}

export class RaceController {
  private track!: Track;
  private entries: Entry[] = [];
  private player!: Racer;
  private particles!: Particles;

  private chaos!: TrackChaos;
  private playerCoins = 0;
  private playerItem: ItemId | null = null;
  private ultiCharge = 0; // 0..1
  private ultiActiveTime = 0; // seconds remaining
  private playerDriver: DriverId = "cz";

  private keys: Record<string, boolean> = {};
  private raceActive = false;
  private finishing = false;
  private startTime = 0;
  private elapsedMs = 0;
  private countdownLeft = RACE.countdownSeconds;
  private lastT = 0;
  private raf = 0;
  private shakeTime = 0;
  private shakeMag = 0;

  private camPos = new THREE.Vector3();

  constructor(
    private world: World,
    private hud: Hud,
    private audio: Audio,
    private onFinish: (rows: RaceResultRow[], coinBonus: number) => void,
    private onQuit: () => void,
  ) {}

  start(trackIndex: number) {
    this.track = new Track(TRACKS[trackIndex % TRACKS.length]);
    this.world.setEnvironment(this.track.def.bgColor);

    // reset per-race state
    this.raceActive = false;
    this.finishing = false;
    this.elapsedMs = 0;
    this.countdownLeft = RACE.countdownSeconds;
    this.entries = [];
    this.playerCoins = 0;
    this.playerItem = null;
    this.ultiCharge = 0;
    this.ultiActiveTime = 0;
    this.playerDriver = DRIVER_ORDER[0];

    // build world
    this.world.clearScene();
    const trackWorld = buildTrackWorld(this.track);
    this.world.scene.add(trackWorld);
    this.particles = new Particles(120);
    this.world.scene.add(this.particles.group);
    this.chaos = new TrackChaos(this.track);
    this.world.scene.add(this.chaos.group);

    this.createRacers();
    this.bindInput();

    this.hud.show();
    this.hud.setCenter(String(RACE.countdownSeconds), "#ffcf4d");

    // camera behind player at the grid
    const p = this.player.car;
    this.camPos.set(p.x, 340, p.y + 170);
    this.world.camera.position.copy(this.camPos);

    this.lastT = performance.now();
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min((t - this.lastT) / 1000, 1 / 20);
      this.lastT = t;
      this.tick(dt);
    };
    this.raf = requestAnimationFrame(loop);
    this.startTime = performance.now();
    this.runCountdown();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.audio.stopEngine();
  }

  // ---- setup ------------------------------------------------------------

  private gridSlot(index: number): { pos: Vec2; angle: number } {
    const t = this.track;
    const ang = t.startAngle;
    const fx = Math.cos(ang), fy = Math.sin(ang);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const row = Math.floor(index / 2), col = index % 2;
    const along = -40 - row * 50;
    const lat = col === 0 ? -26 : 26;
    return {
      pos: { x: t.startPos.x + fx * along + nx * lat, y: t.startPos.y + fy * along + ny * lat },
      angle: ang,
    };
  }

  private createRacers() {
    // player
    const carId = State.selectedCarId;
    const def = CARS.find((c) => c.id === carId)!;
    const slot = this.gridSlot(0);
    const pCar = new Car(State.effectiveStats(carId), slot.pos, slot.angle);
    this.player = new Racer(pCar, { name: "YOU", wallet: State.wallet, isPlayer: true, carTextureKey: "" }, null);
    this.addEntry(this.player, def.bodyColor, def.accentColor, DRIVER_ORDER[0]);

    // bots
    const seed = (Math.random() * 1e9) | 0;
    const rng = makeRng(seed);
    const skillPool = shuffle([0.62, 0.78, 0.92, 0.7, 0.85], rng);
    const others = CARS.filter((c) => c.id !== carId);
    for (let i = 0; i < RACE.bots; i++) {
      const cd = others[i % others.length];
      const skill = clamp(skillPool[i] + (rng() - 0.5) * 0.08, 0.5, 0.98);
      const s = this.gridSlot(i + 1);
      const stats = {
        speed: cd.base.speed * (0.9 + skill * 0.16),
        accel: cd.base.accel * (0.9 + skill * 0.14),
        handling: cd.base.handling * (0.92 + skill * 0.12),
        boost: cd.base.boost,
      };
      const car = new Car(stats, s.pos, s.angle);
      const profile: BotProfile = {
        name: randomRacerName(rng),
        wallet: randomWallet(rng),
        skill,
        cornering: clamp(0.5 + skill * 0.5 + (rng() - 0.5) * 0.1, 0.3, 1),
        errorRate: clamp(0.06 * (1 - skill) + 0.01, 0.005, 0.09),
        bodyColor: cd.bodyColor,
        accentColor: cd.accentColor,
        carTextureKey: "",
      };
      // each bot rides one of the named BNB drivers
      const driver = DRIVER_ORDER[(i + 1) % DRIVER_ORDER.length];
      const racer = new Racer(car, { name: DRIVER_NAMES[driver], wallet: profile.wallet, isPlayer: false, carTextureKey: "" }, new BotDriver(car, profile));
      this.addEntry(racer, cd.bodyColor, cd.accentColor, driver);
    }
  }

  private addEntry(racer: Racer, bodyColor: number, accentColor: number, driver: DriverId) {
    const mesh = buildCarMesh(bodyColor, accentColor);
    mesh.position.set(racer.car.x, 0, racer.car.y);
    mesh.rotation.y = -racer.car.angle;
    attachCharacter(mesh, driver);

    // SAFU shield bubble (hidden unless shielded)
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(26, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x36c9ff, emissive: 0x36c9ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
    );
    shield.position.y = 10;
    shield.visible = false;
    mesh.add(shield);

    this.world.scene.add(mesh);
    racer.info.carTextureKey = String(bodyColor);
    this.entries.push({ racer, mesh });
    const ud = mesh.userData as { bodyColor?: number; accentColor?: number; shield?: THREE.Mesh };
    ud.bodyColor = bodyColor;
    ud.accentColor = accentColor;
    ud.shield = shield;
  }

  private bindInput() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
  }
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    this.keys[e.code] = true;
    if (e.code === "Escape") this.quit();
    if (e.code === "KeyE") this.useItem();
    if (e.code === "KeyQ") this.activateUlti();
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private quit() {
    this.dispose();
    this.hud.hide();
    this.onQuit();
  }

  private runCountdown() {
    const step = () => {
      this.countdownLeft -= 1;
      if (this.countdownLeft > 0) {
        this.hud.setCenter(String(this.countdownLeft), "#ffcf4d");
        setTimeout(step, 1000);
      } else {
        this.hud.setCenter("GO!", "#27c07a");
        setTimeout(() => this.hud.setCenter("", ""), 800);
        this.raceActive = true;
        this.startTime = performance.now();
        this.audio.startEngine();
        this.audio.blip(880, 0.15);
        for (const e of this.entries) e.racer.lastLapStart = 0;
      }
    };
    this.audio.blip(440, 0.1);
    setTimeout(step, 1000);
  }

  // ---- loop -------------------------------------------------------------

  private tick(dt: number) {
    if (this.raceActive) this.elapsedMs = performance.now() - this.startTime;

    // rubber-band: stragglers get a little more top speed so the pack stays close
    if (this.raceActive) {
      let lead = -Infinity;
      for (const e of this.entries) lead = Math.max(lead, e.racer.progress);
      for (const { racer } of this.entries) {
        const behind = lead - racer.progress;
        racer.car.catchup = behind > 0.1 ? 1 + Math.min(0.18, (behind - 0.1) * 0.6) : 1;
      }
    }

    for (const { racer } of this.entries) {
      let input: CarInput = racer.info.isPlayer ? this.playerInput() : racer.bot!.computeInput(dt, this.track);
      if (!this.raceActive) input = { throttle: 0, steer: 0, boost: false };
      racer.car.update(dt, input, this.track);
    }

    for (let i = 0; i < this.entries.length; i++)
      for (let j = i + 1; j < this.entries.length; j++)
        resolveCarCollision(this.entries[i].racer.car, this.entries[j].racer.car);

    const timeSec = performance.now() / 1000;
    const refs: CarRef[] = this.entries.map((e) => ({ car: e.racer.car, isPlayer: e.racer.info.isPlayer }));
    const events = this.chaos.update(dt, this.raceActive ? refs : [], timeSec);
    for (const ev of events) this.handleChaos(ev);

    if (this.raceActive) {
      for (const { racer } of this.entries) {
        racer.advance(this.track, this.elapsedMs, RACE.laps);
        racer.checkStuck(this.track, dt, this.raceActive);
      }
      this.updateUlti(dt);
    }

    // engine pitch tracks player speed
    this.audio.setEngine(this.player.car.speed / 340, this.player.car.boosting || this.player.car.overdrive > 0);

    this.updateMeshes(dt);
    this.updatePositions();
    this.updateCamera(dt);
    this.particles.update(dt);
    this.updateHud();

    this.world.render();

    if (!this.finishing && this.player.finished) this.finish();
  }

  // ---- chaos / items / ultis --------------------------------------------

  private handleChaos(ev: ChaosEvent) {
    switch (ev.kind) {
      case "coin":
        this.playerCoins += 1;
        this.ultiCharge = Math.min(1, this.ultiCharge + ULTI.chargePerCoin);
        this.burst(ev.pos, 8, 0xf3ba2f, 6);
        this.hud.setCoins(this.playerCoins);
        this.audio.blip(1200, 0.06, "sine");
        break;
      case "pad":
        this.burst(ev.pos, 6, 0x27c07a, 8);
        if (ev.isPlayer) {
          this.hud.meme(pick(MEMES.boostPad));
          this.audio.whoosh();
          this.addShake(0.18, 5);
        }
        break;
      case "hazard":
        this.burst(ev.pos, 6, 0xe0552a, 12);
        if (ev.isPlayer) {
          this.hud.meme(pick(MEMES.hazard));
          this.audio.crash();
          this.addShake(0.35, 12);
        }
        break;
      case "item":
        if (!this.playerItem) {
          this.playerItem = rollItem();
          const it = ITEMS[this.playerItem];
          this.hud.setItem(it.label, "#" + it.color.toString(16).padStart(6, "0"));
          this.audio.blip(700, 0.12, "square");
        }
        break;
    }
  }

  private useItem() {
    if (!this.playerItem || !this.raceActive) return;
    const id = this.playerItem;
    this.playerItem = null;
    this.hud.setItem("", "");
    const car = this.player.car;
    switch (id) {
      case "shield":
        car.shield = ITEMS.shield.duration;
        this.hud.meme("SAFU");
        break;
      case "rocket":
        car.overdrive = ITEMS.rocket.duration;
        car.overdriveMult = 1.75;
        this.audio.whoosh();
        this.addShake(0.25, 8);
        break;
      case "pump":
        car.overdrive = ITEMS.pump.duration;
        car.overdriveMult = 1.4;
        this.audio.whoosh();
        break;
      case "missile":
        this.fireMissile();
        this.audio.blip(300, 0.2, "sawtooth");
        break;
    }
  }

  private fireMissile() {
    // hit the racer just ahead of the player on track
    let target: Racer | null = null;
    let bestGap = Infinity;
    for (const { racer } of this.entries) {
      if (racer.info.isPlayer) continue;
      const gap = racer.progress - this.player.progress;
      if (gap > 0 && gap < bestGap) {
        bestGap = gap;
        target = racer;
      }
    }
    if (target && target.car.shield <= 0) {
      target.car.spin = 1.0;
      target.car.spinDir = Math.random() < 0.5 ? 1 : -1;
      target.car.vx *= 0.5;
      target.car.vy *= 0.5;
      this.hud.meme("FUD!");
    }
  }

  private updateUlti(dt: number) {
    // charge from drifting + a passive trickle
    if (this.player.car.driftAmount > 0.4) this.ultiCharge += ULTI.chargePerDriftSec * dt;
    this.ultiCharge = Math.min(1, this.ultiCharge + ULTI.passivePerSec * dt);
    if (this.ultiActiveTime > 0) {
      this.ultiActiveTime -= dt;
      const c = this.player.car;
      // keep the effect topped up while active
      if (this.playerDriver === "cz") c.shield = Math.max(c.shield, 0.2);
      this.burst({ x: c.x - Math.cos(c.angle) * 20, y: c.y - Math.sin(c.angle) * 20 }, 6, 0xf3ba2f, 3);
    }
  }

  private activateUlti() {
    if (!this.raceActive || this.ultiCharge < 1 || this.ultiActiveTime > 0) return;
    this.ultiCharge = 0;
    const car = this.player.car;
    const dur = ULTI.duration[this.playerDriver] ?? 2;
    this.ultiActiveTime = dur;
    this.audio.ulti();
    this.addShake(0.3, 10);
    switch (this.playerDriver) {
      case "cz": // SAFU shield: invincible + ram
        car.shield = dur;
        car.overdrive = dur;
        car.overdriveMult = 1.35;
        this.hud.meme("FUNDS ARE SAFU");
        break;
      case "doge": // Much Speed dash
        car.overdrive = dur;
        car.overdriveMult = 1.7;
        this.hud.meme("MUCH SPEED");
        break;
      case "elon": // Rocket
        car.overdrive = dur;
        car.overdriveMult = 1.9;
        this.hud.meme("TO THE MOON");
        break;
      case "palu": // Degen Gamble
        car.overdrive = dur;
        car.overdriveMult = Math.random() < 0.5 ? 2.1 : 1.15;
        this.hud.meme(car.overdriveMult > 1.5 ? "PUMP IT" : "RUGGED");
        break;
    }
  }

  private burst(pos: Vec2, count: number, color: number, spread: number) {
    for (let i = 0; i < count; i++) {
      this.particles.emit(pos.x, 8, pos.y, color, { size: 10, life: 0.4, spread: spread * 3, rise: 20 });
    }
  }

  private addShake(time: number, mag: number) {
    this.shakeTime = Math.max(this.shakeTime, time);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private playerInput(): CarInput {
    const k = this.keys;
    const left = k["ArrowLeft"] || k["KeyA"];
    const right = k["ArrowRight"] || k["KeyD"];
    const up = k["ArrowUp"] || k["KeyW"];
    const down = k["ArrowDown"] || k["KeyS"];
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: left ? -1 : right ? 1 : 0,
      boost: !!k["Space"],
    };
  }

  private updateMeshes(_dt: number) {
    for (const { racer, mesh } of this.entries) {
      const c = racer.car;
      mesh.position.set(c.x, 0, c.y);
      mesh.rotation.y = -c.angle;
      const ud = mesh.userData as {
        accent: THREE.MeshStandardMaterial;
        accentColor: number;
        shield: THREE.Mesh;
      };
      const thrusting = c.boosting || c.overdrive > 0;
      ud.accent.emissiveIntensity = thrusting ? 3.4 : 1.4;
      if (ud.shield) ud.shield.visible = c.shield > 0;

      const bx = c.x - Math.cos(c.angle) * 20;
      const bz = c.y - Math.sin(c.angle) * 20;
      if (thrusting && Math.random() < 0.9) {
        const col = c.overdrive > 0 ? 0xf3ba2f : 0x36c9ff;
        this.particles.emit(bx, 7, bz, col, { size: 13, life: 0.35, spread: 26, rise: 12 });
        this.particles.emit(bx, 7, bz, ud.accentColor, { size: 8, life: 0.3, spread: 18, rise: 10 });
      }
      if (c.spin > 0 && Math.random() < 0.8) {
        this.particles.emit(bx, 4, bz, 0x9aa5b5, { size: 16, life: 0.5, spread: 40, rise: 22 });
      } else if ((c.driftAmount > 0.5 || c.offRoad) && c.speed > 60 && Math.random() < 0.5) {
        this.particles.emit(bx, 4, bz, 0x9aa5b5, { size: 14, life: 0.5, spread: 24, rise: 22 });
      }
    }
  }

  private updatePositions() {
    const sorted = [...this.entries].sort((a, b) => {
      const ra = a.racer, rb = b.racer;
      if (ra.finished && rb.finished) return (ra.finishTimeMs ?? 0) - (rb.finishTimeMs ?? 0);
      if (ra.finished) return -1;
      if (rb.finished) return 1;
      return rb.progress - ra.progress;
    });
    sorted.forEach((e, i) => (e.racer.place = i + 1));
  }

  private updateCamera(dt: number) {
    const c = this.player.car;
    const lead = 0.22;
    const desired = new THREE.Vector3(c.x + c.vx * lead, 340, c.y + 170 + c.vy * lead);
    const s = 1 - Math.pow(0.001, dt); // frame-rate independent smoothing
    this.camPos.lerp(desired, s);

    // screen shake
    let sx = 0, sz = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const m = this.shakeMag * Math.max(0, this.shakeTime) * 6;
      sx = (Math.random() - 0.5) * m;
      sz = (Math.random() - 0.5) * m;
    }
    this.world.camera.position.set(this.camPos.x + sx, this.camPos.y, this.camPos.z + sz);

    // FOV kick when thrusting
    const thrust = c.boosting || c.overdrive > 0;
    const targetFov = thrust ? 60 : 52;
    this.world.camera.fov += (targetFov - this.world.camera.fov) * Math.min(1, dt * 6);
    this.world.camera.updateProjectionMatrix();

    this.world.camera.lookAt(c.x + c.vx * 0.3, 6, c.y + c.vy * 0.3);
    this.world.focusSun(c.x, c.y);
  }

  private updateHud() {
    const lap = Math.min(this.player.lap + 1, RACE.laps);
    const frac = this.player.car.boostTank / (0.01 + this.player.car.stats.boost * 1.8);
    this.hud.update({
      lap,
      laps: RACE.laps,
      place: this.player.place,
      total: this.entries.length,
      timeMs: this.elapsedMs,
      speedKph: Math.round((this.player.car.speed / 340) * 220),
      boostFrac: clamp(frac, 0, 1),
      boosting: this.player.car.boosting,
      dots: this.entries.map((e) => ({
        x: e.racer.car.x,
        y: e.racer.car.y,
        isPlayer: e.racer.info.isPlayer,
      })),
      bounds: this.track.bounds(),
      trackPts: this.track.points,
    });

    const ult = ULTI_LABELS[this.playerDriver];
    this.hud.setUlti(this.ultiActiveTime > 0 ? 1 : this.ultiCharge, this.ultiCharge >= 1 || this.ultiActiveTime > 0, ult.label, ult.color);
  }

  private finish() {
    this.finishing = true;
    this.raceActive = false;
    this.hud.setCenter("FINISH", "#27c07a");
    setTimeout(() => {
      this.updatePositions();
      const rows: RaceResultRow[] = this.entries
        .map(({ racer, mesh }) => ({
          name: racer.info.name,
          wallet: racer.info.wallet,
          isPlayer: racer.info.isPlayer,
          bodyColor: (mesh.userData as { bodyColor: number }).bodyColor,
          accentColor: (mesh.userData as { accentColor: number }).accentColor,
          finished: racer.finished,
          timeMs: racer.finishTimeMs,
          bestLapMs: racer.bestLapMs,
          place: racer.place,
        }))
        .sort((a, b) => a.place - b.place);
      this.dispose();
      this.hud.hide();
      this.audio.stopEngine();
      if (this.player.place === 1) this.audio.fanfare();
      this.onFinish(rows, this.playerCoins * CHAOS.coinValue);
    }, 1600);
  }
}

const ULTI_LABELS: Record<DriverId, { label: string; color: string }> = {
  cz: { label: "SAFU SHIELD", color: "#36c9ff" },
  doge: { label: "MUCH SPEED", color: "#f3ba2f" },
  elon: { label: "ROCKET", color: "#e0552a" },
  palu: { label: "DEGEN GAMBLE", color: "#9b6bff" },
};

function pick<T>(a: T[]): T {
  return a[Math.floor(Math.random() * a.length)];
}
function rollItem(): ItemId {
  const bag: ItemId[] = ["shield", "rocket", "rocket", "pump", "pump", "missile"];
  return bag[Math.floor(Math.random() * bag.length)];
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
