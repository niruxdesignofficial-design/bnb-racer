import * as THREE from "three";
import type { Track, Vec2 } from "../game/Track";

// Builds the full 3D world for a track: ground grid, asphalt road ribbon,
// glowing neon curbs, centre dashes, a checkered start line and edge posts.
// All coordinates map 2D (x, y) -> world (x, z); Y is up.

export function buildTrackWorld(track: Track): THREE.Group {
  const group = new THREE.Group();
  const def = track.def;
  const pts = track.points;
  const n = pts.length;
  const hw = track.halfWidth;

  const normals = computeNormals(pts);

  // --- ground plane with grid texture ------------------------------------
  const b = track.bounds();
  const gw = b.maxX - b.minX + 600;
  const gh = b.maxY - b.minY + 600;
  const groundTex = makeGridTexture(def.edgeColor);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(gw / 120, gh / 120);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(gw, gh),
    new THREE.MeshStandardMaterial({
      color: def.bgColor,
      map: groundTex,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((b.minX + b.maxX) / 2, -0.2, (b.minY + b.maxY) / 2);
  ground.receiveShadow = true;
  group.add(ground);

  // --- road ribbon --------------------------------------------------------
  group.add(
    ribbon(pts, normals, -hw, hw, 0.3, {
      color: def.roadColor,
      roughness: 0.7,
      metalness: 0.1,
      receiveShadow: true,
    }),
  );

  // --- neon curbs (both edges) -------------------------------------------
  const curbMat = {
    color: def.edgeColor,
    emissive: def.edgeColor,
    emissiveIntensity: 1.5,
    roughness: 0.4,
  };
  group.add(ribbon(pts, normals, hw, hw + 4, 1.0, curbMat));
  group.add(ribbon(pts, normals, -hw - 4, -hw, 1.0, curbMat));

  // --- centre dashes ------------------------------------------------------
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xf2f2f2,
    emissive: 0x333333,
    roughness: 0.6,
  });
  const dashGeo = new THREE.BoxGeometry(2.5, 0.4, 14);
  for (let i = 0; i < n; i += 6) {
    const p = pts[i];
    const t = tangent(pts, i);
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(p.x, 0.55, p.y);
    dash.rotation.y = -Math.atan2(t.y, t.x);
    group.add(dash);
  }

  // --- start / finish line (flat quad across the road) --------------------
  const sp = track.startPos;
  const ang = track.startAngle;
  const ax = -Math.sin(ang), az = Math.cos(ang); // across the road
  const lx = Math.cos(ang), lz = Math.sin(ang); // along the road
  const band = 13;
  const corner = (a: number, b: number) => [
    sp.x + ax * hw * a + lx * band * b,
    0.55,
    sp.y + az * hw * a + lz * band * b,
  ];
  const c00 = corner(-1, -1), c10 = corner(1, -1), c11 = corner(1, 1), c01 = corner(-1, 1);
  const startGeo = new THREE.BufferGeometry();
  startGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([...c00, ...c10, ...c11, ...c00, ...c11, ...c01], 3),
  );
  startGeo.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2),
  );
  startGeo.computeVertexNormals();
  const start = new THREE.Mesh(
    startGeo,
    new THREE.MeshStandardMaterial({ map: makeCheckerTexture(14, 2), roughness: 0.6, side: THREE.DoubleSide }),
  );
  group.add(start);

  // --- edge posts (neon pylons) ------------------------------------------
  const postGeo = new THREE.CylinderGeometry(2.5, 3, 26, 8);
  const postMat = new THREE.MeshStandardMaterial({
    color: def.edgeColor,
    emissive: def.edgeColor,
    emissiveIntensity: 1.1,
    roughness: 0.5,
  });
  for (let i = 0; i < n; i += 10) {
    const p = pts[i];
    const nrm = normals[i];
    for (const side of [1, -1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(p.x + nrm.x * (hw + 16) * side, 12, p.y + nrm.y * (hw + 16) * side);
      post.castShadow = true;
      group.add(post);
    }
  }

  // --- trackside meme signage (flat, readable from overhead) --------------
  const words = ["WAGMI", "SAFU", "BUILD", "BNB", "LFG", "4", "PUMP", "HODL", "FEW"];
  let w = 0;
  for (let i = 6; i < n; i += 34) {
    const p = pts[i];
    const nrm = normals[i];
    const t = tangent(pts, i);
    const side = w % 2 === 0 ? 1 : -1;
    const dist = hw + 62;
    const cx = p.x + nrm.x * dist * side;
    const cz = p.y + nrm.y * dist * side;
    const tex = makeTextTexture(words[w % words.length]);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 34),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, emissive: 0xf3ba2f, emissiveIntensity: 0.35, emissiveMap: tex }),
    );
    sign.rotation.x = -Math.PI / 2;
    sign.rotation.z = -Math.atan2(t.y, t.x) + Math.PI / 2;
    sign.position.set(cx, 0.4, cz);
    group.add(sign);
    w++;
  }

  return group;
}

// ---- geometry helpers -----------------------------------------------------

interface RibbonMat {
  color: number;
  emissive?: number;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  receiveShadow?: boolean;
}

// A flat ribbon following the centreline between two lateral offsets.
function ribbon(
  pts: Vec2[],
  normals: Vec2[],
  offA: number,
  offB: number,
  y: number,
  mat: RibbonMat,
): THREE.Mesh {
  const n = pts.length;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= n; i++) {
    const idx = i % n;
    const p = pts[idx];
    const nrm = normals[idx];
    verts.push(p.x + nrm.x * offA, y, p.y + nrm.y * offA);
    verts.push(p.x + nrm.x * offB, y, p.y + nrm.y * offB);
    const v = i / n;
    uvs.push(0, v, 1, v);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    color: mat.color,
    emissive: mat.emissive ?? 0x000000,
    emissiveIntensity: mat.emissiveIntensity ?? 1,
    roughness: mat.roughness ?? 0.8,
    metalness: mat.metalness ?? 0,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = !!mat.receiveShadow;
  return mesh;
}

function computeNormals(pts: Vec2[]): Vec2[] {
  return pts.map((_, i) => {
    const t = tangent(pts, i);
    return { x: -t.y, y: t.x };
  });
}

function tangent(pts: Vec2[], i: number): Vec2 {
  const n = pts.length;
  const a = pts[(i - 1 + n) % n];
  const b = pts[(i + 1) % n];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

// ---- procedural textures --------------------------------------------------

function makeGridTexture(lineColor: number): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#070a12";
  ctx.fillRect(0, 0, 128, 128);
  const hex = "#" + lineColor.toString(16).padStart(6, "0");
  ctx.strokeStyle = hex;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.globalAlpha = 0.08;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 128);
  ctx.moveTo(0, 64);
  ctx.lineTo(128, 64);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function makeTextTexture(text: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 96);
  ctx.font = "bold 62px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(243,186,47,0.92)";
  ctx.fillText(text, 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function makeCheckerTexture(cols = 8, rows = 8): THREE.Texture {
  const s = 12;
  const c = document.createElement("canvas");
  c.width = cols * s;
  c.height = rows * s;
  const ctx = c.getContext("2d")!;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? "#f5f5f5" : "#10141c";
      ctx.fillRect(x * s, y * s, s, s);
    }
  }
  return new THREE.CanvasTexture(c);
}
