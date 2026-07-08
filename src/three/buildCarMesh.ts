import * as THREE from "three";

// A stylized low-poly car, built to face +X (matches the physics heading).
// Returns a Group; group.userData.accent holds the emissive trim material so
// the race loop can pulse it while boosting.

export interface CarMesh extends THREE.Group {
  userData: { accent: THREE.MeshStandardMaterial; wheels: THREE.Mesh[] };
}

export function buildCarMesh(bodyColor: number, accentColor: number): CarMesh {
  const g = new THREE.Group() as CarMesh;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    metalness: 0.45,
    roughness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.4,
    metalness: 0.2,
    roughness: 0.5,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0a1018,
    metalness: 0.6,
    roughness: 0.15,
    emissive: 0x0a2a3a,
    emissiveIntensity: 0.3,
  });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.85 });

  // lower body
  const lower = new THREE.Mesh(new THREE.BoxGeometry(34, 7, 18), bodyMat);
  lower.position.y = 6;
  lower.castShadow = true;
  g.add(lower);

  // nose wedge (front, +X)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 15), bodyMat);
  nose.position.set(18, 5.5, 0);
  nose.castShadow = true;
  g.add(nose);

  // cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(15, 6.5, 14), bodyMat);
  cabin.position.set(-2, 12, 0);
  cabin.castShadow = true;
  g.add(cabin);

  // windshield glass wrap
  const glass = new THREE.Mesh(new THREE.BoxGeometry(15.5, 5, 12.5), glassMat);
  glass.position.set(-1.5, 12.5, 0);
  g.add(glass);

  // accent stripe along the top
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 3.5), accentMat);
  stripe.position.set(0, 9.7, 0);
  g.add(stripe);

  // rear spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 18), accentMat);
  spoiler.position.set(-17, 12.5, 0);
  spoiler.castShadow = true;
  g.add(spoiler);
  const spoilerL = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 1.6), bodyMat);
  spoilerL.position.set(-16, 10.5, 6);
  g.add(spoilerL);
  const spoilerR = spoilerL.clone();
  spoilerR.position.z = -6;
  g.add(spoilerR);

  // headlights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xfff4c8,
    emissive: 0xfff0b0,
    emissiveIntensity: 2,
  });
  for (const z of [-5.5, 5.5]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 3), hlMat);
    hl.position.set(21.5, 5.5, z);
    g.add(hl);
  }
  // tail lights
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xff3355,
    emissive: 0xff2244,
    emissiveIntensity: 1.6,
  });
  for (const z of [-6, 6]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2, 3), tlMat);
    tl.position.set(-17.2, 6, z);
    g.add(tl);
  }

  // wheels (axis along Z)
  const wheels: THREE.Mesh[] = [];
  const wGeo = new THREE.CylinderGeometry(5, 5, 4, 14);
  for (const [x, z] of [
    [11, 10],
    [11, -10],
    [-11, 10],
    [-11, -10],
  ] as const) {
    const w = new THREE.Mesh(wGeo, tyreMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(x, 5, z);
    w.castShadow = true;
    g.add(w);
    wheels.push(w);
  }

  g.userData = { accent: accentMat, wheels };
  return g;
}
