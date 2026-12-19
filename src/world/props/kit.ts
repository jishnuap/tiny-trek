/**
 * Small toolkit for props built in code: shape a grid, paint it, give it wood or bark UVs and
 * collect everything that shares a material into one mesh (one draw call).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3 } from '../../render/noise';

export type Paint = string | ((p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => void);
export type V3 = [number, number, number];

export const move = (x: number, y: number, z: number) =>
  new THREE.Matrix4().makeTranslation(x, y, z);

export function place(
  at: V3,
  rot: V3 = [0, 0, 0],
  scale: number | V3 = 1,
  order: THREE.EulerOrder = 'YXZ',
): THREE.Matrix4 {
  const s = typeof scale === 'number' ? ([scale, scale, scale] as V3) : scale;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, order)),
    new THREE.Vector3(...s),
  );
}

/** Parts that end up in one mesh. Paint runs in the part's own space, before `m`. */
export class Bag {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, paint: Paint, m?: THREE.Matrix4): this {
    const g = source.clone();
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const n = pos.count;
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (!g.index) g.setIndex([...Array(n).keys()]);
    const cols = new Float32Array(n * 3);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const c = new THREE.Color();
    if (typeof paint === 'string') c.set(paint);
    for (let i = 0; i < n; i++) {
      if (typeof paint !== 'string') {
        paint(p.fromBufferAttribute(pos, i), q.fromBufferAttribute(nrm, i), c);
      }
      c.toArray(cols, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    if (m) g.applyMatrix4(m);
    this.parts.push(g);
    return this;
  }

  geometry(): THREE.BufferGeometry {
    return mergeGeometries(this.parts);
  }

  mesh(material: THREE.Material, name: string, cast = true): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.name = name;
    return mesh;
  }
}

/**
 * Surface from a function of (u, v) in 0..1. `closed`: v = 0 and v = 1 are the same line (a
 * tube or a bowl), so its normals are joined there. UVs are (v, u), scaled by `uv`.
 */
export function grid(
  nu: number,
  nv: number,
  at: (u: number, v: number, out: THREE.Vector3) => void,
  { closed = true, flip = false, uv = [1, 1] as [number, number] } = {},
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) {
    for (let k = 0; k <= nv; k++) {
      at(i / nu, closed && k === nv ? 0 : k / nv, p);
      pos.push(p.x, p.y, p.z);
      uvs.push((k / nv) * uv[0], (i / nu) * uv[1]);
    }
  }
  const row = nv + 1;
  for (let i = 0; i < nu; i++) {
    for (let k = 0; k < nv; k++) {
      const a = i * row + k;
      const b = a + row;
      if (flip) idx.push(a, b, a + 1, a + 1, b, b + 1);
      else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (closed) {
    const n = g.getAttribute('normal');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let i = 0; i <= nu; i++) {
      const i0 = i * row;
      const i1 = i0 + nv;
      a.fromBufferAttribute(n, i0).add(b.fromBufferAttribute(n, i1)).normalize();
      n.setXYZ(i0, a.x, a.y, a.z);
      n.setXYZ(i1, a.x, a.y, a.z);
    }
  }
  return g;
}

/** A tapering tube along points: roots, twigs, ropes, antennae. Bark UVs (grain lengthways). */
export function tube(
  points: V3[],
  radius: number | ((t: number) => number),
  { segs = 12, radial = 8, knobbly = 0, seed = 1, grain = 0.12 } = {},
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(segs);
  const r = typeof radius === 'number' ? () => radius : radius;
  const centre = Array.from({ length: segs + 1 }, (_, i) => curve.getPointAt(i / segs));
  const len = curve.getLength();
  return grid(
    segs,
    radial,
    (u, v, out) => {
      const i = Math.round(u * segs);
      const a = v * Math.PI * 2;
      const c = centre[i];
      const k =
        r(u) * (1 + knobbly * fbm3(Math.cos(a) * 1.6, u * len * 0.7, Math.sin(a) * 1.6, 2, seed));
      out
        .copy(c)
        .addScaledVector(frames.normals[i], Math.cos(a) * k)
        .addScaledVector(frames.binormals[i], Math.sin(a) * k);
    },
    { uv: [Math.max(0.2, r(0.3) * 6.28 * grain), len * grain] },
  );
}

/** Straight round log from a to b. */
export function log(a: V3, b: V3, r: number, radial = 8): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.CylinderGeometry(r, r * 1.06, len, radial, 1);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * len * 0.12);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      vb.clone().sub(va).normalize(),
    ),
  );
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/**
 * One wooden board. The plank texture has ten boards stacked up its height, so each board
 * takes one of them (`row`), with the grain along `grain`.
 */
export function board(
  w: number,
  h: number,
  d: number,
  grain: 'x' | 'y' | 'z',
  row: number,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const size = { x: w, y: h, z: d };
  const across = (['x', 'y', 'z'] as const).filter((a) => a !== grain);
  const pos = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  const get = { x: 'getX', y: 'getY', z: 'getZ' } as const;
  const slot = Math.floor(row) % 10;
  for (let i = 0; i < pos.count; i++) {
    // The side to run across: the one that isn't this face's direction.
    const side = Math.abs(nrm[get[across[0]]](i)) > 0.5 ? across[1] : across[0];
    const t = pos[get[side]](i) / size[side] + 0.5;
    uv.setXY(i, pos[get[grain]](i) * 0.1 + row * 0.37, (slot + 0.12 + 0.76 * t) / 10);
  }
  return g;
}

/** Vertex-coloured paint with no texture (mushrooms, cake, buttons…). Shared. */
export const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
export const paintedTwoSided = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.75,
  side: THREE.DoubleSide,
});
