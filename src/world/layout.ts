/**
 * World layout for the graybox: one height function for the whole garden plus the
 * positions of every landmark. Pure data and maths (no Three.js), so tests can check
 * that every jump route is possible and every gate is closed.
 *
 * Coordinates: x = east, z = south (towards the front edge), y = up.
 * 1 unit = Yamika's height. Playable area is [-HALF, HALF] on x and z.
 *
 *          fence (z = -180)
 *   TREEHOUSE (back-left)   ~  POT PEAKS plateau (back-right, 13.8 high)
 *            |              ~        ▲ ledge (double jump)
 *   PEBBLE PATH             ~     ridge
 *            |              ~        |
 *            └──── bridge ═══─► MUSHROOM HILL (terraces)
 *                           ~
 *          stream runs north → south, splitting the garden in two
 */

export const HALF = 180;

export const WORLD = {
  waterLevel: -1,
  bedHeight: -3,
  /** Stream bed is flat out to this distance from the centreline… */
  channelInner: 3.5,
  /** …and rises to the bank top here (both scaled by streamWidthAt). */
  channelOuter: 7,
  /** Largest streamWidthAt value, for anything that must cover the whole channel. */
  maxWidthScale: 1.32,
} as const;

// ───────────────────────────── helpers ─────────────────────────────

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Hermite smoothstep; e0 > e1 gives a falling edge. */
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 1 inside [lo, hi], 0 outside, with a smooth edge of ±edge. */
function band(v: number, lo: number, hi: number, edge: number): number {
  return smoothstep(lo - edge, lo + edge, v) * smoothstep(hi + edge, hi - edge, v);
}

// ───────────────────────────── stream ─────────────────────────────

/** Control points, ordered north → south (z increasing). The bridge crosses at z = 90. */
export const STREAM_POINTS: readonly [number, number][] = [
  [10, -200],
  [0, -120],
  [18, -60],
  [-2, 0],
  [8, 50],
  [5, 90],
  [0, 130],
  [12, 200],
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/** Dense samples of the stream centreline, z strictly increasing. */
export const STREAM_SAMPLES: readonly [number, number][] = (() => {
  const pts = STREAM_POINTS;
  const out: [number, number][] = [];
  const PER_SEGMENT = 40;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < PER_SEGMENT; s++) {
      const t = s / PER_SEGMENT;
      out.push([
        catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        catmullRom(p0[1], p1[1], p2[1], p3[1], t),
      ]);
    }
  }
  out.push([...pts[pts.length - 1]]);
  return out;
})();

/** Distance-query cutoff: anything further than this returns exactly this value. */
export const STREAM_FAR = 40;

/** Horizontal distance from (x, z) to the stream centreline, capped at STREAM_FAR. */
export function streamDistance(x: number, z: number): number {
  const s = STREAM_SAMPLES;
  // Samples are sorted by z: binary search for the first sample within reach.
  let lo = 0;
  let hi = s.length - 1;
  const zMin = z - STREAM_FAR - 6;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid][1] < zMin) lo = mid + 1;
    else hi = mid;
  }
  let best = STREAM_FAR * STREAM_FAR;
  for (let i = Math.max(0, lo - 1); i < s.length - 1; i++) {
    const [ax, az] = s[i];
    const [bx, bz] = s[i + 1];
    if (az > z + STREAM_FAR + 6) break;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1) : 0;
    const px = ax + dx * t - x;
    const pz = az + dz * t - z;
    best = Math.min(best, px * px + pz * pz);
  }
  return Math.sqrt(best);
}

/** Stream centreline x at a given z (linear between samples). */
export function streamCenterX(z: number): number {
  const s = STREAM_SAMPLES;
  for (let i = 0; i < s.length - 1; i++) {
    if (z <= s[i + 1][1]) {
      const t = clamp((z - s[i][1]) / (s[i + 1][1] - s[i][1]), 0, 1);
      return s[i][0] + (s[i + 1][0] - s[i][0]) * t;
    }
  }
  return s[s.length - 1][0];
}

// ───────────────────────────── landforms ─────────────────────────────

/** Terraced hill: each edge is a cliff too tall to jump; mushrooms bridge them. */
export const MUSHROOM_HILL = {
  cx: 90,
  cz: 30,
  /** Terrace edge radii, outermost first. */
  edges: [42, 30, 18],
  step: 3.5,
  /**
   * Half-width of the terrain slope just inside each edge. The real cliff is a vertical
   * collider wall at exactly R (see graybox.ts); the terrain only rises inside it.
   */
  edgeHalf: 1,
} as const;

/** Narrow ridge from the hilltop north to the Pot Peaks ledge. */
export const RIDGE = { cx: 90, halfWidth: 6, zMin: -41, zMax: 14, height: 10.5, edge: 1 } as const;

/** Raised plateau carrying the flowerpot pile; reachable only from the ridge with a double jump. */
export const PLATEAU = {
  xMin: 35,
  xMax: 220,
  zMin: -220,
  zMax: -40,
  height: 13.3,
  edge: 1,
} as const;

export function terraceLevel(x: number, z: number): number {
  const r = Math.hypot(x - MUSHROOM_HILL.cx, z - MUSHROOM_HILL.cz);
  let level = 0;
  for (const R of MUSHROOM_HILL.edges) {
    level += MUSHROOM_HILL.step * smoothstep(R, R - 2 * MUSHROOM_HILL.edgeHalf, r);
  }
  return level;
}

function gentleNoise(x: number, z: number): number {
  return (
    0.18 * Math.sin(x * 0.071) * Math.cos(z * 0.053) +
    0.12 * Math.sin((x + z) * 0.113) +
    0.06 * Math.cos(x * 0.31 - z * 0.27)
  );
}

/** Bridge crossing z (the stream narrows there so the bridge stays short). */
const BRIDGE_Z = 90;

/**
 * Local width scale of the stream: it meanders between narrow riffles and wider pools,
 * and narrows where the bridge crosses. Never below 0.75 so it can't be jumped.
 */
export function streamWidthAt(z: number): number {
  const k = 1 + 0.2 * Math.sin(z * 0.043 + 1.3) + 0.1 * Math.sin(z * 0.11 + 0.4);
  const b = smoothstep(16, 5, Math.abs(z - BRIDGE_Z));
  return k + (0.85 - k) * b;
}

/** Small irregularity in the bank line (in channel units). */
function bankWobble(x: number, z: number): number {
  return (
    0.55 * Math.sin(x * 0.31 + z * 0.17) * Math.sin(z * 0.23 - x * 0.11) +
    0.25 * Math.sin(z * 0.7 + x * 0.5)
  );
}

/** Terrain height at (x, z). */
export function heightAt(x: number, z: number): number {
  const ridge =
    RIDGE.height *
    band(Math.abs(x - RIDGE.cx), -100, RIDGE.halfWidth - RIDGE.edge, RIDGE.edge) *
    band(z, RIDGE.zMin + RIDGE.edge, RIDGE.zMax - RIDGE.edge, RIDGE.edge);
  const plateau =
    PLATEAU.height *
    band(x, PLATEAU.xMin + PLATEAU.edge, PLATEAU.xMax - PLATEAU.edge, PLATEAU.edge) *
    band(z, PLATEAU.zMin + PLATEAU.edge, PLATEAU.zMax - PLATEAU.edge, PLATEAU.edge);
  const structure = Math.max(terraceLevel(x, z), ridge, plateau);

  // Noise only on low ground, so raised platforms have exact, testable heights.
  let h = structure + gentleNoise(x, z) * (1 - clamp(structure / 2, 0, 1));

  // Rolling hills beyond the playable edge (south, east, west), purely scenic.
  const edgeDist = Math.max(Math.abs(x), z);
  h += 18 * smoothstep(HALF - 4, HALF + 20, edgeDist);

  // Carve the stream channel: width varies along the stream and the bank line wobbles.
  const k = streamWidthAt(z);
  const raw = streamDistance(x, z) / k;
  const d = raw + bankWobble(x, z) * smoothstep(WORLD.channelInner * 0.6, WORLD.channelOuter, raw);
  if (d < WORLD.channelOuter) {
    const t = smoothstep(WORLD.channelInner, WORLD.channelOuter, d);
    h = WORLD.bedHeight + (h - WORLD.bedHeight) * t;
  }
  return h;
}

// ───────────────────────────── treehouse hollow ─────────────────────────────

export const TREE = { x: -115, z: -140, radius: 24, height: 90 } as const;

const STAIR_COUNT = 17;
const STAIR_RISE = 0.42;

/** Porch platform in front of the trunk, carrying the cabin. Top = top stair. */
export const PORCH = {
  xMin: -108,
  xMax: -92,
  zMin: -116,
  zMax: -100,
  top: STAIR_COUNT * STAIR_RISE,
} as const;

/** Bark-step stairs from the porch's front edge down to the ground, heading south. */
export const STAIRS = {
  x: -100,
  zTop: PORCH.zMax,
  count: STAIR_COUNT,
  rise: STAIR_RISE,
  run: 0.7,
  width: 3.2,
} as const;

export const CABIN = { xMin: -104, xMax: -96, zMin: -116, zMax: -109, height: 6 } as const;

/** Dark hollow under a root beside the pebble path (first lantern spot). */
export const ROOT_HOLLOW = { x: -90, z: -30, width: 5, height: 3, depth: 9 } as const;

// ───────────────────────────── pebble path ─────────────────────────────

export const PATH_POINTS: readonly [number, number][] = [
  [-100, -86],
  [-82, -40],
  [-62, 10],
  [-46, 58],
  [-24, 86],
  [-9, 90],
];

/** Mr. Snail rests beside the pebble path, a short walk from the root hollow. */
export const SNAIL_SPOT = { x: -64, z: -16, facing: -2.2 } as const;

// ───────────────────────────── twinkle stream ─────────────────────────────

export const BRIDGE = {
  cx: 5,
  z: BRIDGE_Z,
  halfLength: 8,
  width: 3.2,
  deckTop: 0.4,
  /** Half-width of the missing-plank gap while broken. */
  gapHalf: 3,
} as const;

/** Clover pads floating near the west bank (they must never let her cross). */
export const CLOVER_PADS: readonly [number, number][] = [52, 58, 64].map((z) => [
  streamCenterX(z) - 3.6 * streamWidthAt(z),
  z,
]);

// ───────────────────────────── mushroom hill ─────────────────────────────

/** How high a stepping mushroom's cap sits above the ground it stands on. */
export const MUSHROOM_RISE = 1.8;
export const MUSHROOM_CAP_RADIUS = 1.6;

export interface MushroomSpec {
  x: number;
  z: number;
  /** Cap top height. */
  top: number;
  /** Height of the terrace this mushroom leads up to. */
  leadsTo: number;
}

/** One stepping mushroom at each terrace edge, spiralling up from the bridge side. */
export const MUSHROOMS: readonly MushroomSpec[] = (() => {
  const { cx, cz, edges, step } = MUSHROOM_HILL;
  const startAngle = Math.atan2(BRIDGE.z - cz, BRIDGE.cx + BRIDGE.halfLength - cx);
  return edges.map((R, i) => {
    const a = startAngle + (i * Math.PI) / 4;
    // Tucked against the cliff: the cap overhangs the slope, leaving a short hop up.
    const r = R + 1.2;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    return { x, z, top: heightAt(x, z) + MUSHROOM_RISE, leadsTo: step * (i + 1) };
  });
})();

// ───────────────────────────── pot peaks ─────────────────────────────

const G = PLATEAU.height;

export interface PotSpec {
  x: number;
  z: number;
  /** Base height (ground or the pot below). */
  base: number;
  radius: number;
  height: number;
}

/**
 * Climb: ramp → pot A top → spool S1 → pot B top → spool S2 → pot C top (succulent).
 * B and C sit off-centre (east) so each pot's top has a free ledge on its west side for a spool.
 */
export const POTS: readonly PotSpec[] = [
  { x: 115, z: -100, base: G, radius: 5, height: 6 }, // A
  { x: 119, z: -101, base: G + 6, radius: 3.5, height: 3.6 }, // B on A
  { x: 120, z: -101, base: G + 9.6, radius: 2.5, height: 3.4 }, // C on B (succulent top)
  { x: 132, z: -86, base: G, radius: 2.5, height: 3 },
  { x: 101, z: -131, base: G, radius: 2, height: 2.4 },
];

/** The pots that form the climbing route, bottom to top. */
export const POT_ROUTE = [0, 1, 2] as const;

/** Popsicle-stick ramps: top surface from [x0, y0, z0] to [x1, y1, z1]. */
export const RAMPS: readonly [[number, number, number], [number, number, number]][] = [
  [
    [98, G, -86],
    [111.4, G + 6.15, -97.1],
  ], // ground → pot A top (ends just inside A's rim)
];

export interface SpoolSpec {
  x: number;
  z: number;
  base: number;
  height: number;
  radius: number;
}

/** Spool steps, each standing on the pot below the next one up. */
export const SPOOLS: readonly SpoolSpec[] = [
  { x: 112.3, z: -100, base: G + 6, height: 1.9, radius: 1.2 }, // on A, up to B
  { x: 116.6, z: -101, base: G + 9.6, height: 1.7, radius: 0.9 }, // on B, up to C
];

/** Tipped-over pot lying on its side: dark tunnel with the glowworm. Axis along x. */
export const TUNNEL_POT = { x: 92, z: -125, radius: 4, length: 10 } as const;

// ───────────────────────────── spawns ─────────────────────────────

export type AreaId = 'treehouse' | 'pebblePath' | 'stream' | 'mushroomHill' | 'potPeaks';

export interface AreaSpawn {
  id: AreaId;
  name: string;
  x: number;
  z: number;
  /** Explicit standing height; otherwise placed on the terrain. */
  y?: number;
  /** Point she faces on arrival. */
  lookAt: [number, number];
}

export const AREAS: readonly AreaSpawn[] = [
  {
    id: 'treehouse',
    name: 'Treehouse Hollow',
    x: -100,
    z: -104,
    y: PORCH.top,
    lookAt: [-100, -80],
  },
  { id: 'pebblePath', name: 'Pebble Path', x: -62, z: 10, lookAt: [-46, 58] },
  { id: 'stream', name: 'Twinkle Stream', x: -14, z: 92, lookAt: [BRIDGE.cx, BRIDGE.z] },
  { id: 'mushroomHill', name: 'Mushroom Hill', x: 40, z: 75, lookAt: [90, 30] },
  { id: 'potPeaks', name: 'Pot Peaks', x: 95, z: -60, y: PLATEAU.height, lookAt: [115, -100] },
];

export function spawnFacing(a: AreaSpawn): number {
  return Math.atan2(a.lookAt[0] - a.x, a.lookAt[1] - a.z);
}

export function spawnHeight(a: AreaSpawn): number {
  return a.y ?? heightAt(a.x, a.z);
}
