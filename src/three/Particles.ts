import * as THREE from "three";

// A small pool of camera-facing soft sprites for boost flames and drift smoke.

interface P {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}

export class Particles {
  readonly group = new THREE.Group();
  private pool: P[] = [];
  private cursor = 0;

  constructor(count = 80) {
    const tex = softTexture();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.group.add(sprite);
      this.pool.push({ sprite, mat, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, size: 1 });
    }
  }

  emit(x: number, y: number, z: number, color: number, opts?: { spread?: number; size?: number; life?: number; rise?: number }) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    const spread = opts?.spread ?? 20;
    p.life = p.maxLife = opts?.life ?? 0.4;
    p.size = opts?.size ?? 10;
    p.vx = (Math.random() - 0.5) * spread;
    p.vz = (Math.random() - 0.5) * spread;
    p.vy = opts?.rise ?? 20;
    p.mat.color.setHex(color);
    p.mat.opacity = 0.9;
    p.sprite.position.set(x, y, z);
    p.sprite.scale.setScalar(p.size);
    p.sprite.visible = true;
  }

  update(dt: number) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      const k = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      p.mat.opacity = 0.9 * k;
      p.sprite.scale.setScalar(p.size * (0.4 + 0.6 * k));
    }
  }
}

function softTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
