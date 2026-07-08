import * as THREE from "three";

// Stylized low-poly "driver" busts that sit in the cockpit, readable from the
// angled overhead camera (top of the head / hat / ears carries the identity).
// Caricatures of well-known crypto figures — a game gag, not likenesses.

export type DriverId = "cz" | "palu" | "doge" | "elon";

export const DRIVER_ORDER: DriverId[] = ["cz", "palu", "doge", "elon"];
export const DRIVER_NAMES: Record<DriverId, string> = {
  cz: "CZ",
  palu: "Palu",
  doge: "Doge",
  elon: "Elon",
};

const box = (w: number, h: number, d: number, color: number, cast = true) => {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 }),
  );
  m.castShadow = cast;
  return m;
};
const emissiveBox = (w: number, h: number, d: number, color: number, intensity = 1) => {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.5 }),
  );
  return m;
};

// Builds a driver bust facing +X (same as the car), origin at the hips (y=0).
export function buildCharacter(id: DriverId): THREE.Group {
  const g = new THREE.Group();

  const palette = {
    cz: { skin: 0xe8b98a, cloth: 0x101f4a, hair: 0x0a0a0a, accent: 0xf3ba2f },
    palu: { skin: 0xe6b487, cloth: 0x6d33c7, hair: 0x1a1a1a, accent: 0x36c9ff },
    doge: { skin: 0xd9a441, cloth: 0xcaa04a, hair: 0xe8c874, accent: 0x2a2a2a },
    elon: { skin: 0xf0c9a8, cloth: 0x2a2d33, hair: 0x3a2416, accent: 0xd63b3b },
  }[id];

  // torso (pokes out of the cockpit)
  const torso = box(9, 9, 11, palette.cloth);
  torso.position.y = 4.5;
  g.add(torso);

  // forward arms on the wheel
  for (const z of [-5.5, 5.5]) {
    const arm = box(8, 2.6, 2.6, palette.cloth);
    arm.position.set(3.5, 5.2, z);
    arm.rotation.z = -0.25;
    g.add(arm);
  }

  // neck + head
  const neck = box(3.5, 2.5, 3.5, palette.skin, false);
  neck.position.y = 9.3;
  g.add(neck);
  const head = box(7, 7, 7, palette.skin);
  head.position.y = 12.5;
  g.add(head);

  // eyes (front, +X face)
  const eyeColor = 0x11131a;
  for (const z of [-1.9, 1.9]) {
    const eye = box(1, 1.3, 1.4, eyeColor, false);
    eye.position.set(3.55, 12.7, z);
    g.add(eye);
  }

  // ---- per-driver identity -------------------------------------------------
  if (id === "doge") {
    // Shiba: snout, nose, pointy ears, no hair
    const snout = box(3.5, 3.5, 4.5, palette.hair, false);
    snout.position.set(4.3, 11.6, 0);
    g.add(snout);
    const nose = box(1.4, 1.4, 2, 0x1a1a1a, false);
    nose.position.set(6.1, 11.9, 0);
    g.add(nose);
    for (const z of [-2.6, 2.6]) {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(2.4, 5.5, 4),
        new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.8 }),
      );
      ear.castShadow = true;
      ear.position.set(-0.5, 16.4, z);
      ear.rotation.x = z > 0 ? 0.2 : -0.2;
      g.add(ear);
    }
  } else if (id === "palu") {
    // degen cap + shades
    const crown = box(7.4, 2.6, 7.4, palette.cloth);
    crown.position.y = 15.6;
    g.add(crown);
    const brim = box(4.5, 1, 7.5, palette.cloth);
    brim.position.set(4.6, 14.9, 0);
    g.add(brim);
    const shades = emissiveBox(1, 1.8, 7, 0x0a0a0a, 0.2);
    shades.position.set(3.6, 12.7, 0);
    g.add(shades);
  } else {
    // CZ / Elon: hair cap
    const hair = box(7.3, 2.4, 7.3, palette.hair);
    hair.position.y = 15.4;
    g.add(hair);
    const fringe = box(1.6, 2.4, 7.3, palette.hair, false);
    fringe.position.set(3.1, 14.4, 0);
    g.add(fringe);
    if (id === "cz") {
      // Binance-gold collar accent
      const collar = emissiveBox(2, 2, 11, palette.accent, 0.8);
      collar.position.set(3.6, 8.6, 0);
      g.add(collar);
    } else {
      // Elon: dark jacket collar accent (Tesla red)
      const collar = emissiveBox(1.6, 2, 11, palette.accent, 0.7);
      collar.position.set(3.6, 8.6, 0);
      g.add(collar);
    }
  }

  return g;
}

// A generic "player" bust with a seeded look (skin / clothing / hair or cap),
// so a big field of simulated players all look distinct.
const SKINS = [0xe8b98a, 0xd9a066, 0xf0c9a8, 0xc68642, 0x8d5524, 0xffdbac, 0xa0682e];
const HAIRS = [0x1a1a1a, 0x3a2416, 0x5a3a1a, 0x0a0a0a, 0x6b6b6b, 0xa8501e, 0x2a2a2a, 0xd8c090];
const CLOTHS = [0x2a6df0, 0xd23b3b, 0x27c07a, 0x9b6bff, 0xf3ba2f, 0xff6bd0, 0x36c9ff, 0xe0552a, 0x1f8f5f];
const CAPS = [0xd23b3b, 0x2a6df0, 0x27c07a, 0x111111, 0xf3ba2f, 0x9b6bff, 0xff6bd0];

export function buildGenericDriver(seed: number): THREE.Group {
  const g = new THREE.Group();
  const pick = <T>(arr: T[], salt: number) => arr[Math.abs((seed * 2654435761 + salt * 40503) >>> 0) % arr.length];
  const skin = pick(SKINS, 1);
  const cloth = pick(CLOTHS, 2);
  const hair = pick(HAIRS, 3);
  const wearsCap = (seed & 1) === 0;

  const torso = box(9, 9, 11, cloth);
  torso.position.y = 4.5;
  g.add(torso);
  for (const z of [-5.5, 5.5]) {
    const arm = box(8, 2.6, 2.6, cloth);
    arm.position.set(3.5, 5.2, z);
    arm.rotation.z = -0.25;
    g.add(arm);
  }
  const neck = box(3.5, 2.5, 3.5, skin, false);
  neck.position.y = 9.3;
  g.add(neck);
  const head = box(7, 7, 7, skin);
  head.position.y = 12.5;
  g.add(head);
  for (const z of [-1.9, 1.9]) {
    const eye = box(1, 1.3, 1.4, 0x11131a, false);
    eye.position.set(3.55, 12.7, z);
    g.add(eye);
  }
  if (wearsCap) {
    const capCol = pick(CAPS, 4);
    const crown = box(7.4, 2.6, 7.4, capCol);
    crown.position.y = 15.6;
    g.add(crown);
    const brim = box(4.5, 1, 7.5, capCol);
    brim.position.set(4.6, 14.9, 0);
    g.add(brim);
  } else {
    const h = box(7.3, 2.4, 7.3, hair);
    h.position.y = 15.4;
    g.add(h);
    const fringe = box(1.6, 2.4, 7.3, hair, false);
    fringe.position.set(3.1, 14.4, 0);
    g.add(fringe);
  }
  return g;
}

// Places a character bust into a car group's cockpit. Slightly oversized so the
// driver reads clearly from the overhead camera (meme "big-head" look).
export function attachCharacter(carGroup: THREE.Group, id: DriverId) {
  placeBust(carGroup, buildCharacter(id));
}

export function attachGenericCharacter(carGroup: THREE.Group, seed: number) {
  placeBust(carGroup, buildGenericDriver(seed));
}

function placeBust(carGroup: THREE.Group, bust: THREE.Group) {
  bust.scale.setScalar(0.95);
  bust.position.set(-3, 9, 0);
  carGroup.add(bust);
}
