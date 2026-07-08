import * as THREE from "three";
import { CHAOS } from "../config";
import type { Track, Vec2 } from "../game/Track";
import type { Car } from "../game/Car";

export type ChaosKind = "coin" | "pad" | "hazard" | "item";
export interface ChaosEvent {
  kind: ChaosKind;
  isPlayer: boolean;
  car: Car;
  pos: Vec2;
}

interface Pickup {
  pos: Vec2;
  mesh: THREE.Object3D;
  active: boolean;
  respawn: number;
}

export interface CarRef {
  car: Car;
  isPlayer: boolean;
}

export class TrackChaos {
  readonly group = new THREE.Group();
  private coins: Pickup[] = [];
  private pads: Pickup[] = [];
  private hazards: Pickup[] = [];
  private boxes: Pickup[] = [];

  constructor(private track: Track) {
    this.spawnCoins();
    this.spawnPads();
    this.spawnHazards();
    this.spawnBoxes();
  }

  // ---- placement ---------------------------------------------------------

  private posAt(len: number, lateral: number): { pos: Vec2; heading: number } {
    const a = this.track.pointAtLength(len);
    const b = this.track.pointAtLength(len + 6);
    const h = Math.atan2(b.y - a.y, b.x - a.x);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    return { pos: { x: a.x + nx * lateral, y: a.y + ny * lateral }, heading: h };
  }

  private spawnCoins() {
    const total = this.track.total;
    const lanes = [-34, 0, 34];
    for (let i = 0; i < CHAOS.coinCount; i++) {
      const len = (i / CHAOS.coinCount) * total;
      const lat = lanes[i % lanes.length];
      const { pos } = this.posAt(len, lat);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(7, 7, 2, 18),
        new THREE.MeshStandardMaterial({ color: 0xf3ba2f, emissive: 0xf3ba2f, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 }),
      );
      mesh.position.set(pos.x, 9, pos.y);
      mesh.castShadow = true;
      this.group.add(mesh);
      this.coins.push({ pos, mesh, active: true, respawn: 0 });
    }
  }

  private spawnPads() {
    const total = this.track.total;
    const chevron = makeChevronTexture();
    for (let i = 0; i < CHAOS.boostPadCount; i++) {
      const len = ((i + 0.5) / CHAOS.boostPadCount) * total;
      const { pos, heading } = this.posAt(len, 0);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(70, 46),
        new THREE.MeshStandardMaterial({ map: chevron, emissive: 0x27c07a, emissiveIntensity: 0.9, emissiveMap: chevron, transparent: true }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = -heading + Math.PI / 2;
      mesh.position.set(pos.x, 0.45, pos.y);
      this.group.add(mesh);
      this.pads.push({ pos, mesh, active: true, respawn: 0 });
    }
  }

  private spawnHazards() {
    const total = this.track.total;
    for (let i = 0; i < CHAOS.hazardCount; i++) {
      const len = ((i + 0.35) / CHAOS.hazardCount) * total;
      const lat = i % 2 === 0 ? 30 : -30;
      const { pos } = this.posAt(len, lat);
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(CHAOS.hazardRadius, 20),
        new THREE.MeshStandardMaterial({ color: 0x5a1414, emissive: 0xe0552a, emissiveIntensity: 0.7, transparent: true, opacity: 0.9 }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, 0.5, pos.y);
      this.group.add(mesh);
      this.hazards.push({ pos, mesh, active: true, respawn: 0 });
    }
  }

  private spawnBoxes() {
    const total = this.track.total;
    for (let i = 0; i < CHAOS.itemBoxCount; i++) {
      const len = ((i + 0.2) / CHAOS.itemBoxCount) * total;
      const { pos } = this.posAt(len, 0);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(16, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0xf3ba2f, emissive: 0xf3ba2f, emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.4 }),
      );
      box.rotation.set(0.6, 0.8, 0);
      const holder = new THREE.Group();
      holder.add(box);
      holder.position.set(pos.x, 16, pos.y);
      holder.castShadow = true;
      this.group.add(holder);
      this.boxes.push({ pos, mesh: holder, active: true, respawn: 0 });
    }
  }

  // ---- per-frame ---------------------------------------------------------

  update(dt: number, cars: CarRef[], time: number): ChaosEvent[] {
    const events: ChaosEvent[] = [];

    // animate + respawn
    for (const c of this.coins) {
      c.mesh.rotation.y += dt * 3;
      this.tickRespawn(c, dt, CHAOS.coinRespawnSec);
    }
    for (const b of this.boxes) {
      b.mesh.rotation.y += dt * 1.5;
      b.mesh.position.y = 16 + Math.sin(time * 2 + b.pos.x) * 3;
      this.tickRespawn(b, dt, CHAOS.itemBoxRespawnSec);
    }
    for (const h of this.hazards) {
      const m = h.mesh as THREE.Mesh;
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.5 + 0.3 * (0.5 + 0.5 * Math.sin(time * 6 + h.pos.x));
    }

    for (const ref of cars) {
      const { car, isPlayer } = ref;

      // boost pads (everyone)
      for (const p of this.pads) {
        if (near(car, p.pos, CHAOS.boostPadRadius)) {
          if (car.overdrive < 0.35) {
            car.overdrive = Math.max(car.overdrive, 0.7);
            car.overdriveMult = 1.55;
            events.push({ kind: "pad", isPlayer, car, pos: p.pos });
          }
        }
      }

      // hazards (everyone, unless shielded / already spinning)
      for (const h of this.hazards) {
        if (h.active && near(car, h.pos, CHAOS.hazardRadius)) {
          if (car.shield <= 0 && car.spin <= 0 && car.overdrive <= 0) {
            car.spin = 0.9;
            car.spinDir = Math.random() < 0.5 ? 1 : -1;
            car.vx *= CHAOS.hazardSlow;
            car.vy *= CHAOS.hazardSlow;
            events.push({ kind: "hazard", isPlayer, car, pos: h.pos });
          }
        }
      }

      // coins + item boxes (player only)
      if (isPlayer) {
        for (const coin of this.coins) {
          if (coin.active && near(car, coin.pos, CHAOS.coinRadius)) {
            coin.active = false;
            coin.mesh.visible = false;
            coin.respawn = CHAOS.coinRespawnSec;
            events.push({ kind: "coin", isPlayer, car, pos: coin.pos });
          }
        }
        for (const box of this.boxes) {
          if (box.active && near(car, box.pos, CHAOS.itemBoxRadius)) {
            box.active = false;
            box.mesh.visible = false;
            box.respawn = CHAOS.itemBoxRespawnSec;
            events.push({ kind: "item", isPlayer, car, pos: box.pos });
          }
        }
      }
    }

    return events;
  }

  private tickRespawn(p: Pickup, dt: number, _full: number) {
    if (!p.active) {
      p.respawn -= dt;
      if (p.respawn <= 0) {
        p.active = true;
        p.mesh.visible = true;
      }
    }
  }
}

function near(car: Car, p: Vec2, r: number): boolean {
  const dx = car.x - p.x;
  const dy = car.y - p.y;
  return dx * dx + dy * dy < r * r;
}

function makeChevronTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 80;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 80);
  ctx.strokeStyle = "#7dffb0";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const x = 20 + i * 38;
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 22, 40);
    ctx.lineTo(x, 64);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.center.set(0.5, 0.5);
  tex.rotation = Math.PI / 2;
  return tex;
}
