/**
 * Grass. Two layers, both instanced and animated by wind in the vertex shader:
 *  - Tall grass: giant creased blades (7–20 u) scattered around the garden, denser at the
 *    edges and in clumps along the stream; they glow when backlit by the low sun.
 *  - Carpet: short tufts covering the ground near the camera. Instances live in a tile that
 *    wraps around the view; each one reads its height and density from a baked texture,
 *    so the whole carpet is one draw call with no CPU work per frame.
 */
import * as THREE from 'three';
import { SUN_DIRECTION } from '../render/lighting';
import { mulberry32, valueNoise3 } from '../render/noise';
import { palette } from '../render/palette';
import {
  BRIDGE,
  HALF,
  heightAt,
  MUSHROOM_HILL,
  PLATEAU,
  PORCH,
  ROOT_HOLLOW,
  SNAIL_SPOT,
  TUNNEL_POT,
  STAIRS,
  streamDistance,
  streamWidthAt,
  TREE,
  WORLD,
} from './layout';
import { groundMask, pathDistance } from './terrain';
import { CRITTERS } from '../content/critters';
import { DROP_OFFS, ITEMS, LAMPS, STARS, TRAILS } from '../content/world';

/** Clear patches (tall grass radius) so critters, lamps and quest items stay in sight. */
const CLEARINGS: readonly { x: number; z: number; r: number; carpet: boolean }[] = [
  ...CRITTERS.map((c) => ({ x: c.x, z: c.z, r: 6.5, carpet: true })),
  ...LAMPS.map((l) => ({ x: l.x, z: l.z, r: 3, carpet: false })),
  // Short lawn around items too: a plank lying flat would vanish in the carpet.
  ...ITEMS.map((i) => ({ x: i.home.x, z: i.home.z, r: 3.5, carpet: true })),
  ...DROP_OFFS.map((d) => ({ x: d.x, z: d.z, r: 3, carpet: false })),
];

export const grassUniforms = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uCenter: { value: new THREE.Vector2() },
  /** What the camera looks at (her feet), xz: blades between camera and it shrink away. */
  uFocus: { value: new THREE.Vector2(1e5, 1e5) },
};

/** GLSL: 0 for a blade on the camera→focus line (or right at the camera), 1 elsewhere. */
const clearViewChunk = /* glsl */ `
  // w: how wide the cleared lane is (big tall-grass blades need more room than the carpet).
  float tt_clearView(vec2 p, float w) {
    vec2 c = cameraPosition.xz;
    vec2 d = uFocus - c;
    float len2 = max(dot(d, d), 1e-4);
    float t = clamp(dot(p - c, d) / len2, 0.0, 1.0);
    float off = length(p - (c + d * t));
    // Only the part of the line before her (t < ~0.9), widest near the camera.
    float lane = smoothstep(0.6 * w, 1.6 * w, off / mix(1.0, 0.5, t));
    float before = smoothstep(0.95, 0.8, t);
    float nearCam = smoothstep(1.0 * w, 3.0 * w, length(p - c));
    return min(nearCam, max(lane, 1.0 - before));
  }
`;

const windChunk = /* glsl */ `
  vec3 ip = vec3(0.0);
  #ifdef USE_INSTANCING
    ip = vec3(instanceMatrix[3]);
  #endif
  float gust = sin(uTime * 0.7 + ip.x * 0.021 + ip.z * 0.013) * 0.5 + 0.5;
  float sway = (sin(uTime * 1.6 + ip.x * 0.11 + ip.z * 0.07) * 0.6
             + sin(uTime * 2.7 + ip.z * 0.19) * 0.25) * (0.4 + gust * 0.8) * uWind;
  float bendK = position.y * position.y;
  transformed.x += sway * bendK * 0.09;
  transformed.z += sway * bendK * 0.05;
`;

function patchTall(mat: THREE.Material, withLight: boolean) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.uniforms.uWind = grassUniforms.uWind;
    shader.uniforms.uSunDir = { value: SUN_DIRECTION };
    shader.uniforms.uFocus = grassUniforms.uFocus;
    shader.uniforms.uGlow = { value: new THREE.Color(palette.grassTip) };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWind;
        uniform vec3 uSunDir;
        uniform vec2 uFocus;
        varying float vBack;
        varying float vH;
        ${clearViewChunk}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${windChunk}
        vH = position.y;
        #ifdef USE_INSTANCING
        {
          // Blades right in front of the camera shrink away so they never hide her.
          vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          transformed *= max(0.02, tt_clearView(base.xz, 2.4));
        }
        #endif`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          #endif
          vBack = max(dot(normalize(wp.xyz - cameraPosition), uSunDir), 0.0);
        }`,
      );
    if (withLight) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uGlow;
          varying float vBack;
          varying float vH;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += uGlow * pow(vBack, 2.5) * (0.25 + vH * 0.9) * 1.1;`,
        );
    }
  };
}

/** A creased, curving blade 1 unit tall, base width 1, facing +z. Colour: dark base → light tip. */
function tallBladeGeometry(): THREE.BufferGeometry {
  const rows = 6;
  const pos: number[] = [];
  const colors: number[] = [];
  const base = new THREE.Color('#3f5a1c');
  const mid = new THREE.Color('#5f7f2a');
  const tip = new THREE.Color('#b5c95a');
  const c = new THREE.Color();
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const w = 0.5 * (1 - t) ** 0.75 + 0.01;
    const bend = 0.6 * t * t;
    const crease = w * 0.35;
    // A quarter twist along the blade so it catches light differently top to bottom.
    const tw = t * 0.7;
    const ct = Math.cos(tw);
    const st = Math.sin(tw);
    const rot = (x: number, z: number) => [x * ct - z * st, x * st + z * ct];
    const [lx, lz] = rot(-w, 0);
    const [mx, mz] = rot(0, crease);
    const [rx, rz] = rot(w, 0);
    pos.push(lx, t, lz + bend, mx, t, mz + bend, rx, t, rz + bend);
    c.copy(base).lerp(mid, Math.min(1, t * 1.8));
    if (t > 0.55) c.lerp(tip, ((t - 0.55) / 0.45) * 0.7);
    // Edges slightly lighter than the midrib groove.
    for (let k = 0; k < 3; k++) {
      const e = k === 1 ? 0.88 : 1.04;
      colors.push(c.r * e, c.g * e, c.b * e);
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < rows; r++) {
    const a = r * 3;
    idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Round the normals across the blade (edges lean outwards) so it doesn't shade flat.
  const nrm = g.getAttribute('normal');
  const p3 = g.getAttribute('position');
  for (let i = 0; i < nrm.count; i++) {
    const side = (i % 3) - 1;
    if (side === 0) continue;
    const n = new THREE.Vector3().fromBufferAttribute(nrm, i);
    const out = new THREE.Vector3(p3.getX(i), 0, 0).normalize().multiplyScalar(0.6);
    n.add(out).normalize();
    nrm.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

function polylineDistance(x: number, z: number, pts: readonly [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Inside the tipped-over pot (plus a margin). */
function inTunnel(x: number, z: number, margin: number): boolean {
  const T = TUNNEL_POT;
  return Math.abs(x - T.x) < T.length / 2 + margin && Math.abs(z - T.z) < T.radius + margin;
}

function blockedTall(x: number, z: number): boolean {
  if (streamDistance(x, z) < WORLD.channelOuter * streamWidthAt(z) + 0.5) return true;
  if (pathDistance(x, z) < 4) return true;
  // Root hollow and the clearing in front of it; Mr. Snail's spot; stars and footprint trails.
  const H = ROOT_HOLLOW;
  if (x > H.x - H.depth / 2 - 2 && x < H.x + H.depth / 2 + 7 && Math.abs(z - H.z) < H.width / 2 + 3)
    return true;
  if (Math.hypot(x - SNAIL_SPOT.x - 3, z - SNAIL_SPOT.z) < 10) return true;
  if (STARS.some((st) => Math.hypot(x - st.x, z - st.z) < 2.5)) return true;
  if (CLEARINGS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r)) return true;
  if (inTunnel(x, z, 1.5)) return true;
  if (TRAILS.some((t) => polylineDistance(x, z, t.points) < 3)) return true;
  if (Math.hypot(x - TREE.x, z - TREE.z) < TREE.radius + 2) return true;
  if (x > PORCH.xMin - 6 && x < PORCH.xMax + 6 && z > PORCH.zMin - 4 && z < PORCH.zMax + 16)
    return true;
  if (Math.abs(z - BRIDGE.z) < 7 && Math.abs(x - BRIDGE.cx) < BRIDGE.halfLength + 8) return true;
  if (Math.hypot(x - MUSHROOM_HILL.cx, z - MUSHROOM_HILL.cz) < MUSHROOM_HILL.edges[0] + 4)
    return true;
  if (x > PLATEAU.xMin - 2 && z < PLATEAU.zMax + 2 && x < 140 && z > -140) return true;
  // Keep the view onto the bridge open from the path side (south-west foreground).
  if (z > BRIDGE.z - 3 && x < BRIDGE.cx + 6 && Math.hypot(x - BRIDGE.cx, z - BRIDGE.z) < 30)
    return true;
  return false;
}

/** Split into squares, so only the grass in view (and in the sun's shadow view) is drawn. */
const TALL_CELL = 100;

export function createTallGrass(count = 4200): THREE.Group {
  const rand = mulberry32(1234);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  patchTall(material, true);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patchTall(depth, false);
  const cells = new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>();

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  let placed = 0;
  let tries = 0;
  // Clump centres along the stream banks.
  const clumps: [number, number][] = [];
  for (let z = -170; z < 170; z += 9) {
    for (const s of [-1, 1]) {
      const x0 =
        streamCenterXApprox(z) + s * (WORLD.channelOuter * streamWidthAt(z) + 2.5 + rand() * 4);
      if (rand() < 0.75) clumps.push([x0, z + rand() * 6]);
    }
  }
  while (placed < count && tries < count * 25) {
    tries++;
    let x: number;
    let z: number;
    const roll = rand();
    if (roll < 0.3 && clumps.length) {
      const [cx, cz] = clumps[Math.floor(rand() * clumps.length)];
      const a = rand() * Math.PI * 2;
      const r = rand() * 3.2;
      x = cx + Math.cos(a) * r;
      z = cz + Math.sin(a) * r;
    } else if (roll < 0.45) {
      // Backdrop band between the stream and Mushroom Hill.
      x = 16 + rand() * 28;
      z = 10 + rand() * 76;
    } else if (roll < 0.75) {
      const side = Math.floor(rand() * 3);
      const along = (rand() * 2 - 1) * HALF;
      const inset = HALF - rand() * 20;
      [x, z] = side === 0 ? [-inset, along] : side === 1 ? [inset, along] : [along, inset];
    } else {
      x = (rand() * 2 - 1) * HALF;
      z = (rand() * 2 - 1) * HALF;
    }
    if (blockedTall(x, z)) continue;
    const near = streamDistance(x, z) < WORLD.channelOuter * streamWidthAt(z) + 9;
    const h =
      (near ? 5 + rand() * 9 : 7 + rand() * 13) * (0.85 + valueNoise3(x * 0.05, 0, z * 0.05) * 0.4);
    const lean = (rand() - 0.5) * 0.5;
    e.set(lean * 0.6, rand() * Math.PI * 2, lean);
    q.setFromEuler(e);
    const w = h * (0.1 + rand() * 0.06);
    m.compose(new THREE.Vector3(x, heightAt(x, z) - 0.3, z), q, new THREE.Vector3(w, h, w));
    c.setHSL(0.22 + rand() * 0.05, 0.25 + rand() * 0.2, 0.75 + rand() * 0.3);
    const key = `${Math.floor(x / TALL_CELL)},${Math.floor(z / TALL_CELL)}`;
    const blades = cells.get(key) ?? [];
    if (!blades.length) cells.set(key, blades);
    blades.push({ m: m.clone(), c: c.clone() });
    placed++;
  }
  const group = new THREE.Group();
  group.name = 'tallGrass';
  const blade = tallBladeGeometry();
  for (const blades of cells.values()) {
    const mesh = new THREE.InstancedMesh(blade, material, blades.length);
    blades.forEach((b, i) => {
      mesh.setMatrixAt(i, b.m);
      mesh.setColorAt(i, b.c);
    });
    mesh.customDepthMaterial = depth;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'tallGrass';
    group.add(mesh);
  }
  return group;
}

function streamCenterXApprox(z: number): number {
  // Cheap search: the x where streamDistance is smallest along this row.
  let best = 0;
  let bd = Infinity;
  for (let x = -40; x <= 40; x += 2) {
    const d = streamDistance(x, z);
    if (d < bd) {
      bd = d;
      best = x;
    }
  }
  return best;
}

// ───────────────────────────── carpet ─────────────────────────────

const MAP_MIN = -(HALF + 40);
const MAP_SIZE = (HALF + 40) * 2;
const MAP_RES = 1;

/** Height (R) and grass density (G) baked on a 1 u grid. */
const smooth01 = (v: number, e0: number, e1: number) => THREE.MathUtils.smoothstep(v, e0, e1);

function bakeGroundTexture(): THREE.DataTexture {
  const n = Math.round(MAP_SIZE / MAP_RES) + 1;
  const data = new Uint16Array(n * n * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = MAP_MIN + i * MAP_RES;
      const z = MAP_MIN + j * MAP_RES;
      const y = heightAt(x, z);
      const e = 0.5;
      const gx = heightAt(x + e, z) - heightAt(x - e, z);
      const gz = heightAt(x, z + e) - heightAt(x, z - e);
      const ny = 1 / Math.hypot(gx, 1, gz);
      const mask = groundMask(x, z, y, ny);
      let d = 1;
      d *= 1 - mask.x; // path
      d *= 1 - Math.min(1, mask.y * 2); // stream bed
      d *= 1 - mask.z; // cliffs
      d *= 1 - mask.w * 0.55; // wet bank: sparser
      if (
        Math.abs(z - BRIDGE.z) < BRIDGE.width / 2 + 0.4 &&
        Math.abs(x - BRIDGE.cx) < BRIDGE.halfLength + 0.5
      )
        d = 0;
      if (
        Math.abs(x - STAIRS.x) < STAIRS.width &&
        z > PORCH.zMax - 1 &&
        z < PORCH.zMax + STAIRS.count * STAIRS.run + 2
      )
        d = 0;
      // Bare soil inside the root hollow; a clearing around Mr. Snail.
      const H = ROOT_HOLLOW;
      if (Math.abs(x - H.x) < H.depth / 2 + 0.5 && Math.abs(z - H.z) < H.width / 2 + 0.5) d = 0;
      if (inTunnel(x, z, 0)) d = 0;
      d *= smooth01(Math.hypot(x - SNAIL_SPOT.x - 3, z - SNAIL_SPOT.z + 1), 8, 14);
      // Short lawn around the other critters and the quest items.
      for (const c of CLEARINGS) {
        if (c.carpet) d *= 0.08 + 0.92 * smooth01(Math.hypot(x - c.x, z - c.z), 3, 7);
      }
      // Short, sparse moss along footprint trails so the prints show.
      for (const t of TRAILS) d *= 0.25 + 0.75 * smooth01(polylineDistance(x, z, t.points), 0.8, 2);
      // Patchy coverage.
      d *= 0.55 + 0.6 * valueNoise3(x * 0.08, 0, z * 0.08, 7);
      const o = (j * n + i) * 4;
      data[o] = toHalf(y);
      data[o + 1] = toHalf(Math.max(0, Math.min(1, d)));
      data[o + 2] = toHalf(0);
      data[o + 3] = toHalf(1);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function tuftGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const base = new THREE.Color(palette.mossShade).lerp(new THREE.Color(palette.moss), 0.4);
  const tip = new THREE.Color(palette.grassTip).lerp(new THREE.Color(palette.mossLit), 0.3);
  const blades = 4;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI + b * 0.4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lean = 0.12 + (b % 2) * 0.1;
    const h = 0.75 + (b % 3) * 0.15;
    const w = 0.045;
    const ox = Math.cos(a * 2.3) * 0.08;
    const oz = Math.sin(a * 1.7) * 0.08;
    const v0 = pos.length / 3;
    // Two rows + tip: base quad, mid quad, tip point.
    const rows: [number, number][] = [
      [0, w],
      [0.55 * h, w * 0.75],
    ];
    for (const [y, ww] of rows) {
      const fx = -sa * lean * (y / h) * 1.2;
      const fz = ca * lean * (y / h) * 1.2;
      pos.push(ox + ca * ww + fx, y, oz + sa * ww + fz, ox - ca * ww + fx, y, oz - sa * ww + fz);
    }
    pos.push(ox - sa * lean * 1.3, h, oz + ca * lean * 1.3);
    const cs = [base, base.clone().lerp(tip, 0.55), tip];
    for (const k of [0, 0, 1, 1, 2]) colors.push(cs[k].r, cs[k].g, cs[k].b);
    idx.push(v0, v0 + 2, v0 + 1, v0 + 1, v0 + 2, v0 + 3, v0 + 2, v0 + 4, v0 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  return g;
}

export interface Carpet {
  mesh: THREE.Mesh;
  /** Share of the tufts to draw (0..1). */
  setDensity(share: number): void;
  update(camera: THREE.Camera): void;
}

export function createCarpet(count: number, tile = 64): Carpet {
  const rand = mulberry32(99);
  const tuft = tuftGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = tuft.index;
  geo.setAttribute('position', tuft.getAttribute('position'));
  geo.setAttribute('color', tuft.getAttribute('color'));
  const offsets = new Float32Array(count * 2);
  const rnd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    offsets[i * 2] = rand() * tile;
    offsets[i * 2 + 1] = rand() * tile;
    rnd.set([rand(), rand(), rand(), rand()], i * 4);
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rnd, 4));
  geo.instanceCount = count;

  const ground = bakeGroundTexture();
  const uniforms = {
    uTime: grassUniforms.uTime,
    uWind: grassUniforms.uWind,
    uCenter: grassUniforms.uCenter,
    uFocus: grassUniforms.uFocus,
    uTile: { value: tile },
    uGround: { value: ground },
    uMapMin: { value: MAP_MIN },
    uMapSize: { value: MAP_SIZE },
    uSunDir: { value: SUN_DIRECTION },
    uGlow: { value: new THREE.Color(palette.grassTip) },
  };
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aOffset;
        attribute vec4 aRand;
        uniform float uTime;
        uniform float uWind;
        uniform vec2 uCenter;
        uniform vec2 uFocus;
        ${clearViewChunk}
        uniform float uTile;
        uniform sampler2D uGround;
        uniform float uMapMin;
        uniform float uMapSize;
        uniform vec3 uSunDir;
        varying float vBack;
        varying float vH;`,
      )
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace(
        '#include <begin_vertex>',
        `
        vec2 corner = uCenter - uTile * 0.5;
        vec2 wp = corner + mod(aOffset - corner, uTile);
        vec2 guv = (wp - uMapMin) / uMapSize;
        vec4 g = texture2D(uGround, guv);
        float dist = length(wp - uCenter);
        float fade = smoothstep(uTile * 0.5, uTile * 0.5 - 10.0, dist);
        float present = step(aRand.x, g.g);
        float s = present * fade * tt_clearView(wp, 1.0) * (0.55 + aRand.y * 0.9);
        float a = aRand.z * 6.2832;
        float ca = cos(a);
        float sa = sin(a);
        vec3 p = position * vec3(1.0, 0.8 + aRand.w * 0.7, 1.0) * s;
        p = vec3(ca * p.x - sa * p.z, p.y, sa * p.x + ca * p.z);
        float sway = sin(uTime * 1.9 + wp.x * 0.4 + wp.y * 0.3) * 0.5 * uWind;
        p.x += sway * p.y * p.y * 0.35;
        p.z += sway * p.y * p.y * 0.2;
        vec3 transformed = p + vec3(wp.x, g.r - 0.04, wp.y);
        vH = position.y;
        vBack = max(dot(normalize(transformed - cameraPosition), uSunDir), 0.0);
        `,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uGlow;
        varying float vBack;
        varying float vH;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += uGlow * pow(vBack, 3.0) * vH * 0.35;`,
      );
  };
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'carpet';

  const fwd = new THREE.Vector3();
  return {
    mesh,
    setDensity(share) {
      geo.instanceCount = Math.round(count * share);
    },
    update(camera) {
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() > 1e-6) fwd.normalize();
      grassUniforms.uCenter.value.set(
        camera.position.x + fwd.x * tile * 0.32,
        camera.position.z + fwd.z * tile * 0.32,
      );
    },
  };
}
