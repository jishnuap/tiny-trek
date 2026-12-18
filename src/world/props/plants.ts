/**
 * Signature plants and props for the stream scene: clover (instanced), floating clover pads,
 * a giant dandelion (flower + seed puff), the acorn lamp post and the leaf raft.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../render/noise';
import { palette } from '../../render/palette';

const col = (hex: string) => new THREE.Color(hex);

function paint(g: THREE.BufferGeometry, fn: (p: THREE.Vector3, c: THREE.Color) => void) {
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    fn(p, c);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

// ───────────────────────────── clover ─────────────────────────────

/**
 * A leaf built as a subdivided grid (so it can cup, curl and carry vein colours).
 * u runs base → tip (0..1), v runs across (-1..1). The callbacks shape it.
 */
export function leafGrid(o: {
  segU: number;
  segV: number;
  /** Half-width at u. */
  width: (u: number) => number;
  /** Position along the leaf (default u). */
  along?: (u: number, v: number) => number;
  /** Height above the leaf plane. */
  lift: (u: number, v: number, w: number) => number;
  color: (u: number, v: number, c: THREE.Color) => void;
}): THREE.BufferGeometry {
  const pos: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= o.segU; i++) {
    const u = i / o.segU;
    const w = o.width(u);
    for (let k = 0; k <= o.segV; k++) {
      const v = (k / o.segV) * 2 - 1;
      pos.push(o.along ? o.along(u, v) : u, o.lift(u, v, w), v * w);
      o.color(u, v, c);
      colors.push(c.r, c.g, c.b);
    }
  }
  const row = o.segV + 1;
  for (let i = 0; i < o.segU; i++) {
    for (let k = 0; k < o.segV; k++) {
      const a = i * row + k;
      idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const CLOVER = {
  base: col('#4f7f2c'),
  light: col('#b3d27a'),
  dark: col('#2f5a1c'),
  rim: col('#3c6a22'),
};

/** One heart-shaped leaflet, base at the origin, pointing +x, length 1, cupped. */
function leafletGeometry(): THREE.BufferGeometry {
  return leafGrid({
    segU: 7,
    segV: 4,
    width: (u) => 0.52 * Math.sin(Math.PI * u ** 1.9) ** 0.55 + 0.01,
    // Pull the centre of the tip back to make the heart notch.
    along: (u, v) => u - 0.2 * (1 - Math.abs(v)) * u ** 7,
    lift: (u, v, w) => 0.16 * v * v * w + 0.12 * u - 0.1 * u * u + 0.05 * Math.abs(v) * u,
    color: (u, v, c) => {
      const av = Math.abs(v);
      c.copy(CLOVER.base).lerp(CLOVER.dark, 0.25 * (1 - u));
      // Pale chevron watermark.
      const chevron = Math.max(0, 1 - Math.abs(u - (0.42 + 0.18 * av)) / 0.07);
      c.lerp(CLOVER.light, chevron * 0.7 * (1 - av * 0.3));
      // Midrib and rim.
      c.lerp(CLOVER.light, Math.max(0, 1 - av / 0.12) * 0.35);
      c.lerp(CLOVER.rim, THREE.MathUtils.smoothstep(av, 0.7, 1) * 0.45);
    },
  });
}

/** Clover with stem: leaflet span ≈ 2 × leaf, height h. */
export function cloverGeometry(leaf = 1, h = 2, withStem = true): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = leafletGeometry();
    g.scale(leaf, leaf, leaf);
    g.rotateZ(0.12);
    g.rotateY((i * Math.PI * 2) / 3 + 0.3);
    g.translate(0, h, 0);
    parts.push(g);
  }
  if (withStem) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.2, 0),
      new THREE.Vector3(0.1, h * 0.5, 0.05),
      new THREE.Vector3(0, h, 0),
    ]);
    const stem = new THREE.TubeGeometry(curve, 4, 0.05 * leaf + 0.02, 4, false);
    paint(stem, (p, c) =>
      c.set('#5e8436').lerp(col('#8fb25a'), Math.max(0, p.y / Math.max(h, 0.01))),
    );
    stem.deleteAttribute('uv');
    return mergeGeometries([...parts, stem])!;
  }
  return mergeGeometries(parts)!;
}

export const plantMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.65,
  metalness: 0,
  side: THREE.DoubleSide,
});
// Undersides are paler-yellow and darker, like real leaves.
plantMaterial.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    `#include <color_fragment>
    if (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.78, 0.8, 0.62);`,
  );
};

export function createClovers(
  spots: { x: number; y: number; z: number; size: number; yaw: number }[],
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(cloverGeometry(0.85, 0.55), plantMaterial, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach((s, i) => {
    q.setFromAxisAngle(up, s.yaw);
    m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.size, s.size, s.size));
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'clovers';
  return mesh;
}

/** A clover leaf floating flat on the water (stepping pad). */
export function createCloverPad(radius: number, yaw: number): THREE.Mesh {
  const g = cloverGeometry(radius * 0.95, 0, false);
  const mesh = new THREE.Mesh(g, plantMaterial);
  mesh.rotation.y = yaw;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'cloverPad';
  return mesh;
}

// ───────────────────────────── dandelion ─────────────────────────────

function serratedLeaf(length: number, width: number): THREE.BufferGeometry {
  const teeth = 7;
  const g = leafGrid({
    segU: 28,
    segV: 6,
    width: (u) => {
      // Backward-pointing teeth (dandelion = "lion's tooth").
      const saw = (u * teeth) % 1;
      return (
        width *
          Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.7 *
          (1 - 0.25 * u) *
          (1 - 0.45 * saw) +
        0.01
      );
    },
    along: (u) => u * length,
    lift: (u, v, w) => length * (0.5 * u - 0.48 * u * u) + Math.abs(v) * w * 0.35,
    color: (u, v, c) => {
      c.set('#3f6e25').lerp(col('#7da848'), u * 0.6);
      c.lerp(col('#c2d98a'), Math.max(0, 1 - Math.abs(v) / 0.15) * 0.6);
      c.lerp(col('#2f5219'), THREE.MathUtils.smoothstep(Math.abs(v), 0.7, 1) * 0.3);
    },
  });
  return g.toNonIndexed();
}

export function createDandelion(height: number, seed: number): THREE.Group {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'dandelion';
  const parts: THREE.BufferGeometry[] = [];

  // Leaf rosette.
  for (let i = 0; i < 8; i++) {
    const g = serratedLeaf(height * (0.42 + rand() * 0.2), height * 0.085);
    g.rotateY((i / 8) * Math.PI * 2 + rand() * 0.4);
    parts.push(g);
  }
  // Flower stem with a gentle lean.
  const flowerTop = new THREE.Vector3(-height * 0.06, height * 0.82, height * 0.04);
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-height * 0.02, height * 0.4, 0.02 * height),
    flowerTop,
  ]);
  const stem = new THREE.TubeGeometry(stemCurve, 16, height * 0.012, 6, false);
  paint(stem, (p, c) => c.set('#7fa152').lerp(col('#a8c06a'), p.y / height));
  stem.deleteAttribute('uv');
  parts.push(stem);

  // Seed-head stem, taller.
  const puffTop = new THREE.Vector3(height * 0.1, height * 1.08, -height * 0.05);
  const puffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0, 0),
    new THREE.Vector3(height * 0.05, height * 0.55, -0.02 * height),
    puffTop,
  ]);
  const puffStem = new THREE.TubeGeometry(puffCurve, 16, height * 0.01, 6, false);
  paint(puffStem, (p, c) => c.set('#86a45a').lerp(col('#b8c486'), p.y / height));
  puffStem.deleteAttribute('uv');
  parts.push(puffStem);

  // Sepals under the flower.
  const sepal = new THREE.ConeGeometry(height * 0.065, height * 0.08, 12, 1, true);
  sepal.rotateX(Math.PI);
  sepal.translate(flowerTop.x, flowerTop.y - height * 0.005, flowerTop.z);
  paint(sepal, (_p, c) => c.set('#6c9442'));
  sepal.deleteAttribute('uv');
  parts.push(sepal);

  const green = new THREE.Mesh(mergeGeometries(parts.map((p) => p.toNonIndexed()))!, plantMaterial);
  green.castShadow = true;
  green.receiveShadow = true;
  group.add(green);

  // Flower head: rings of thin petals.
  const petals: THREE.BufferGeometry[] = [];
  const pr = height * 0.105;
  for (let ring = 0; ring < 4; ring++) {
    const n = 34 - ring * 5;
    const len = pr * (1 - ring * 0.2);
    const tilt = 0.25 + ring * 0.32;
    for (let i = 0; i < n; i++) {
      const p = new THREE.PlaneGeometry(len * 0.16, len);
      p.translate(0, len / 2, 0);
      p.rotateX(Math.PI / 2 - tilt);
      p.rotateY((i / n) * Math.PI * 2 + ring * 0.3 + rand() * 0.1);
      p.translate(flowerTop.x, flowerTop.y + ring * 0.03 * height * 0.3, flowerTop.z);
      paint(p, (q, c) => {
        const d = q.distanceTo(flowerTop) / pr;
        c.set('#e0a00e').lerp(col('#ffd52e'), Math.min(1, d * 1.3));
      });
      p.deleteAttribute('uv');
      petals.push(p);
    }
  }
  const flowerMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    side: THREE.DoubleSide,
    emissive: '#b07800',
    emissiveIntensity: 0.45,
  });
  const flower = new THREE.Mesh(mergeGeometries(petals)!, flowerMat);
  flower.castShadow = true;
  group.add(flower);

  // Seed puff: radiating filaments with soft tips.
  const r = height * 0.17;
  const lines: number[] = [];
  const tips: number[] = [];
  const n = 520;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const th = i * 2.39996;
    const d = new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
    const a = puffTop.clone().addScaledVector(d, r * 0.12);
    const b = puffTop.clone().addScaledVector(d, r * (0.92 + rand() * 0.12));
    lines.push(a.x, a.y, a.z, b.x, b.y, b.z);
    tips.push(b.x, b.y, b.z);
  }
  // Filaments as real (thin) geometry so they survive distance and blur.
  const fil: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const qd = new THREE.Quaternion();
  for (let i = 0; i < lines.length; i += 6) {
    const a = new THREE.Vector3(lines[i], lines[i + 1], lines[i + 2]);
    const b = new THREE.Vector3(lines[i + 3], lines[i + 4], lines[i + 5]);
    const len = a.distanceTo(b);
    const c = new THREE.CylinderGeometry(height * 0.0016, height * 0.0022, len, 3, 1, true);
    c.deleteAttribute('uv');
    qd.setFromUnitVectors(up, b.clone().sub(a).normalize());
    c.applyQuaternion(qd);
    c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    fil.push(c);
  }
  const filaments = new THREE.Mesh(
    mergeGeometries(fil)!,
    new THREE.MeshStandardMaterial({
      color: '#fffaf0',
      emissive: '#fff4dc',
      emissiveIntensity: 0.35,
      roughness: 0.6,
      transparent: true,
      opacity: 0.85,
    }),
  );
  group.add(filaments);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tips, 3));
  const tipPoints = new THREE.Points(
    tg,
    new THREE.PointsMaterial({
      color: '#ffffff',
      size: height * 0.022,
      map: softDot(),
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    }),
  );
  group.add(tipPoints);
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.14, 12, 8),
    new THREE.MeshStandardMaterial({ color: '#8a6a3a', roughness: 0.9 }),
  );
  core.position.copy(puffTop);
  group.add(core);
  return group;
}

let dot: THREE.CanvasTexture | null = null;
export function softDot(): THREE.CanvasTexture {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  dot = new THREE.CanvasTexture(c);
  return dot;
}

// ───────────────────────────── acorn lamp ─────────────────────────────

export function createAcornLamp(height: number): { group: THREE.Group; light: THREE.PointLight } {
  const group = new THREE.Group();
  group.name = 'acornLamp';
  const hang = new THREE.Vector3(height * 0.32, height * 0.97, 0);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.3, 0),
    new THREE.Vector3(-0.08, height * 0.45, 0),
    new THREE.Vector3(0.05, height * 0.9, 0),
    new THREE.Vector3(height * 0.15, height * 1.08, 0),
    new THREE.Vector3(hang.x + 0.05, hang.y + 0.12, 0),
  ]);
  const twig = new THREE.TubeGeometry(curve, 24, 0.075, 7, false);
  const pos = twig.getAttribute('position');
  // Taper towards the hook.
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const seg = Math.floor(i / 8) / 24;
    const pt = curve.getPoint(Math.min(1, seg), tmp);
    const k = 1 - seg * 0.45;
    pos.setXYZ(
      i,
      pt.x + (pos.getX(i) - pt.x) * k,
      pt.y + (pos.getY(i) - pt.y) * k,
      pt.z + (pos.getZ(i) - pt.z) * k,
    );
  }
  twig.computeVertexNormals();
  const twigMesh = new THREE.Mesh(
    twig,
    new THREE.MeshStandardMaterial({ color: palette.bark, roughness: 0.9 }),
  );
  twigMesh.castShadow = true;
  group.add(twigMesh);
  // A short fork low on the twig, so it reads as a found branch.
  const fork = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05, height * 0.38, 0),
      new THREE.Vector3(-0.25, height * 0.5, 0.05),
      new THREE.Vector3(-0.32, height * 0.6, 0.08),
    ]),
    6,
    0.035,
    5,
    false,
  );
  const forkMesh = new THREE.Mesh(fork, twigMesh.material);
  forkMesh.castShadow = true;
  group.add(forkMesh);

  // String, cap, glowing glass body.
  const string = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.16, 5),
    new THREE.MeshStandardMaterial({ color: palette.bark, roughness: 0.9 }),
  );
  string.position.copy(hang).add(new THREE.Vector3(0, 0.03, 0));
  group.add(string);
  // Deep acorn cup with a scaly cross-hatch (vertex colours) and a rolled rim.
  const capGeo = new THREE.SphereGeometry(0.36, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const cp = capGeo.getAttribute('position');
  const capCol = new Float32Array(cp.count * 3);
  const scaleDark = col('#5e3a1c');
  const scaleLight = col('#a8743e');
  const cc = new THREE.Color();
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i);
    const y = cp.getY(i);
    const z = cp.getZ(i);
    const th = Math.atan2(z, x);
    const ph = Math.acos(Math.min(1, Math.max(-1, y / 0.36)));
    const scale = Math.sin(th * 14 + ph * 22) * Math.sin(th * 14 - ph * 22);
    const bump = 1 + 0.045 * scale + (ph > 1.6 ? 0.06 : 0);
    cp.setXYZ(i, x * bump, y * 0.95, z * bump);
    cc.copy(scaleDark).lerp(scaleLight, 0.5 + 0.5 * scale);
    capCol.set([cc.r, cc.g, cc.b], i * 3);
  }
  capGeo.setAttribute('color', new THREE.BufferAttribute(capCol, 3));
  capGeo.computeVertexNormals();
  const cap = new THREE.Mesh(
    capGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
  );
  cap.position.copy(hang).add(new THREE.Vector3(0, -0.3, 0));
  cap.castShadow = true;
  group.add(cap);
  const nub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.06, 0.12, 6),
    new THREE.MeshStandardMaterial({ color: '#5e3a1c', roughness: 0.9 }),
  );
  nub.position.copy(hang).add(new THREE.Vector3(0, 0.0, 0));
  group.add(nub);
  const glassGeo = new THREE.SphereGeometry(0.27, 18, 12);
  glassGeo.scale(1, 1.25, 1);
  const tipPos = glassGeo.getAttribute('position');
  for (let i = 0; i < tipPos.count; i++) {
    const y = tipPos.getY(i);
    if (y < -0.15) {
      const k = 1 - (-0.15 - y) * 1.6;
      tipPos.setX(i, tipPos.getX(i) * k);
      tipPos.setZ(i, tipPos.getZ(i) * k);
    }
  }
  glassGeo.computeVertexNormals();
  const glass = new THREE.Mesh(
    glassGeo,
    new THREE.MeshStandardMaterial({
      color: '#ffc773',
      emissive: '#ffb347',
      emissiveIntensity: 3,
      roughness: 0.3,
    }),
  );
  glass.position.copy(hang).add(new THREE.Vector3(0, -0.52, 0));
  group.add(glass);
  const light = new THREE.PointLight('#ffb347', 10, 6, 1.6);
  light.position.copy(glass.position);
  group.add(light);
  return { group, light };
}

// ───────────────────────────── leaf raft ─────────────────────────────

export function createLeafRaft(length: number): THREE.Mesh {
  const w = length * 0.4;
  const g = leafGrid({
    segU: 32,
    segV: 12,
    width: (u) => {
      const saw = (u * 9) % 1;
      return w * Math.sin(Math.PI * u) ** 0.75 * (1 - 0.08 * saw) + 0.01;
    },
    along: (u) => (u - 0.5) * length,
    // Curl the edges and tip up so it floats like a little boat.
    lift: (u, v, hw) => 0.45 * hw * v * v + 0.14 * length * Math.max(0, (u - 0.55) / 0.45) ** 3,
    color: (u, v, c) => {
      const av = Math.abs(v);
      c.set('#b8641f').lerp(col('#e6a447'), av * 0.8);
      c.lerp(col('#f6cf78'), Math.max(0, 1 - av / 0.06) * 0.65);
      // Side veins sweeping out towards the tip.
      const vein = (u + av * 0.3) * 8;
      c.lerp(
        col('#f0c06a'),
        Math.max(0, 1 - Math.abs(vein - Math.round(vein)) / 0.07) * 0.45 * (1 - av),
      );
      c.lerp(col('#7a3e14'), THREE.MathUtils.smoothstep(av, 0.8, 1) * 0.55);
      c.lerp(col('#8a5a2a'), (1 - u) * 0.15);
    },
  });
  const stem = new THREE.CylinderGeometry(0.05, 0.07, length * 0.2, 6);
  stem.rotateZ(Math.PI / 2);
  stem.translate(-length / 2 - length * 0.08, 0.06, 0);
  paint(stem, (_p, c) => c.set('#6e4220'));
  stem.deleteAttribute('uv');
  const mesh = new THREE.Mesh(
    mergeGeometries([g.toNonIndexed(), stem.toNonIndexed()])!,
    plantMaterial,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'leafRaft';
  return mesh;
}
