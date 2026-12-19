/**
 * Toadstools (concept_05): domed cap with raised spots and a slightly split rim, gills
 * underneath, and a fluted stem with a ruffled skirt.
 */
import * as THREE from 'three';
import { mulberry32, valueNoise3 } from '../../render/noise';
import { Bag, grid, place } from './kit';

export type MushroomStyle = 'red' | 'tan' | 'brown';

const STYLES: Record<MushroomStyle, { top: string; rim: string; spots: number }> = {
  red: { top: '#cf3a2b', rim: '#e8703f', spots: 17 },
  tan: { top: '#d9963f', rim: '#f0c27a', spots: 4 },
  brown: { top: '#8d5a38', rim: '#b98655', spots: 0 },
};

export interface MushroomOptions {
  /** Cap radius and full height; the cap's top is at `height`, the foot at 0. */
  radius: number;
  height: number;
  style: MushroomStyle;
  seed: number;
  /** 1 = the ones she stands on; lower for little ones. */
  detail?: number;
  /** Under 1: a flatter cap (a table). */
  dome?: number;
}

const TAU = Math.PI * 2;

/** How far the rim hangs below the top: low enough to look domed, high enough to show the stem. */
const capHeight = (R: number) => Math.min(0.62, R * 0.4);

/** Cap only (top, rim, spots), centred on the stem. Used on its own by the mushroom lamps. */
export function addCap(bag: Bag, o: MushroomOptions, m?: THREE.Matrix4): void {
  const { radius: R, height: H, style, seed, detail = 1 } = o;
  const s = STYLES[style];
  const capH = capHeight(R) * (o.dome ?? 1);
  const rand = mulberry32(seed * 97 + 5);
  const splits = Array.from({ length: 3 }, () => rand() * TAU);
  const radius = (a: number) => {
    let k = 1 + 0.035 * Math.sin(a * 3 + seed) + 0.02 * Math.sin(a * 7 + seed * 2);
    for (const c of splits) {
      const d = Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c)));
      k -= 0.09 * Math.max(0, 1 - d / 0.09);
    }
    return R * k;
  };
  // Flat enough in the middle to stand on, then rolling over.
  const drop = (t: number) => capH * (0.12 * t * t + 0.88 * t ** 5);
  const segs = Math.round(22 + 26 * detail);
  const top = new THREE.Color(s.top);
  const rim = new THREE.Color(s.rim);
  const cap = grid(Math.round(6 + 5 * detail), segs, (u, v, out) => {
    const a = v * TAU;
    // The last ring tucks under the rim.
    const t = Math.min(1, u * 1.1);
    const under = Math.max(0, u * 1.1 - 1) * 10;
    const r = radius(a) * (t - under * 0.05);
    out.set(Math.cos(a) * r, H - drop(t) - under * 0.09 * R, Math.sin(a) * r);
  });
  bag.add(
    cap,
    (p, _n, c) => {
      const t = Math.hypot(p.x, p.z) / R;
      const a = Math.atan2(p.z, p.x);
      const streak = valueNoise3(Math.cos(a) * 9, t * 1.5, Math.sin(a) * 9, seed);
      c.copy(top).lerp(rim, THREE.MathUtils.smoothstep(t, 0.55, 1.05) * 0.85);
      c.multiplyScalar(0.82 + streak * 0.34);
    },
    m,
  );
  // Raised spots, spread like sunflower seeds.
  const tilt = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const nrm = new THREE.Vector3();
  for (let i = 0; i < s.spots; i++) {
    const t = Math.sqrt((i + 0.6) / s.spots) * 0.9;
    const a = i * 2.399 + seed + rand() * 0.35;
    const size = R * (0.14 - 0.06 * t) * (0.7 + rand() * 0.6);
    const slope = (drop(t + 0.02) - drop(t - 0.02)) / (0.04 * R);
    nrm.set(Math.cos(a) * slope, 1, Math.sin(a) * slope).normalize();
    tilt.setFromUnitVectors(up, nrm);
    const dot = new THREE.SphereGeometry(1, detail < 1 ? 7 : 10, 2, 0, TAU, 0, Math.PI / 2);
    const at = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(a) * t * R, H - drop(t) - 0.006 * R, Math.sin(a) * t * R),
      tilt,
      new THREE.Vector3(size, size * 0.3, size * (0.8 + rand() * 0.35)),
    );
    bag.add(dot, '#f8ecd2', m ? m.clone().multiply(at) : at);
  }
}

/** Gills, stem and skirt. */
export function addStem(bag: Bag, o: MushroomOptions, m?: THREE.Matrix4): void {
  const { radius: R, height: H, seed, detail = 1 } = o;
  const capH = capHeight(R) * (o.dome ?? 1);
  const rimY = H - capH - 0.05 * R;
  const gills = Math.round(22 + 22 * detail);
  const under = grid(2, gills * 2, (u, v, out) => {
    const a = v * TAU;
    const ridge = Math.round(v * gills * 2) % 2;
    const r = R * (0.96 - u * 0.68);
    const y = rimY + (0.02 + 0.2 * Math.sin(u * Math.PI * 0.5) - ridge * 0.06 * (1 - u * 0.5)) * R;
    out.set(Math.cos(a) * r, y, Math.sin(a) * r);
  });
  const row = gills * 2 + 1;
  let i = 0;
  bag.add(
    under,
    (_p, _n, c) => {
      const ridge = (i % row) % 2;
      const u = Math.floor(i / row) / 2;
      i++;
      c.set(ridge ? '#f2dfb9' : '#b08d60').multiplyScalar(1 - u * 0.25);
    },
    m,
  );
  const stemTop = rimY + 0.2 * R;
  const sr = R * 0.24;
  const stem = grid(
    8,
    Math.round(12 + 8 * detail),
    (u, v, out) => {
      const a = v * TAU;
      const y = -0.25 + (stemTop + 0.25) * u;
      const k =
        (1 + 0.55 * (1 - u) ** 4 + 0.22 * u ** 6) * (1 + 0.05 * Math.sin(a * 6 + seed + u * 2));
      out.set(Math.cos(a) * sr * k + Math.sin(u * 2.4 + seed) * 0.03 * R, y, Math.sin(a) * sr * k);
    },
    { flip: true },
  );
  bag.add(
    stem,
    (p, _n, c) => {
      const t = p.y / stemTop;
      const grain = valueNoise3(p.x * 9, p.y * 0.8, p.z * 9, seed);
      c.set('#f3e6cb').lerp(new THREE.Color('#a98a5c'), Math.max(0, 0.75 - t * 1.6));
      c.multiplyScalar(0.8 + grain * 0.32);
    },
    m,
  );
  // Ruffled skirt, hanging from two thirds up.
  const n = Math.round(18 + 14 * detail);
  const skirt = grid(3, n, (u, v, out) => {
    const a = v * TAU;
    const wave = Math.sin(a * 9 + seed) * 0.07 * u + Math.sin(a * 4) * 0.04 * u;
    const r = sr * (1.02 + u * 0.75 + wave * 2);
    out.set(Math.cos(a) * r, stemTop * 0.74 - u * 0.17 * R + wave * 0.35 * R, Math.sin(a) * r);
  });
  bag.add(skirt, (p, _n, c) => void c.set('#fbf0d8').multiplyScalar(0.86 + (p.y % 0.1)), m);
}

export function addMushroom(
  bag: Bag,
  o: MushroomOptions & { x: number; y: number; z: number; lean?: number },
): void {
  const m = place([o.x, o.y, o.z], [o.lean ?? 0, o.seed * 1.7, 0]);
  addCap(bag, o, m);
  addStem(bag, o, m);
}
