/**
 * The steep sides of the hill, the ridge and the plateau (concept_05): earth in layers with
 * stones stuck in it, moss spilling over the top and creeping up from the foot, and mossy
 * boulders along the bottom. Visual only; the exact walls are colliders in graybox.ts, and
 * nothing here sticks out further than she'd notice walking along it.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, glslNoise, mulberry32 } from '../../render/noise';
import { getRockMaterial, rockGeometry } from './rocks';
import { heightAt, MUSHROOM_HILL, MUSHROOMS, PLATEAU, RIDGE } from '../layout';

interface Wall {
  /** Point on the wall at distance s along it, and which way is out. */
  at: (s: number, p: THREE.Vector2, out: THREE.Vector2) => void;
  length: number;
  bottom: number;
  top: number;
  /** Parts buried in another hill. */
  hidden?: (x: number, z: number) => boolean;
  seed: number;
}

const inRidge = (x: number, z: number) =>
  Math.abs(x - RIDGE.cx) < RIDGE.halfWidth - 0.2 && z < RIDGE.zMax && z > RIDGE.zMin;

function walls(): Wall[] {
  const list: Wall[] = [];
  const { cx, cz, edges, step } = MUSHROOM_HILL;
  edges.forEach((R, i) =>
    list.push({
      at(s, p, out) {
        const a = s / R;
        out.set(Math.cos(a), Math.sin(a));
        p.set(cx + out.x * R, cz + out.y * R);
      },
      length: R * Math.PI * 2,
      bottom: step * i - 0.9,
      top: step * (i + 1),
      hidden: inRidge,
      seed: i + 1,
    }),
  );
  const line = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    ox: number,
    oz: number,
    top: number,
    seed: number,
    hidden?: Wall['hidden'],
  ) => {
    const length = Math.hypot(bx - ax, bz - az);
    list.push({
      at(s, p, out) {
        const t = s / length;
        p.set(ax + (bx - ax) * t, az + (bz - az) * t);
        out.set(ox, oz);
      },
      length,
      bottom: -0.9,
      top,
      hidden,
      seed,
    });
  };
  const inHill = (x: number, z: number) => Math.hypot(x - cx, z - cz) < edges[2] - 0.5;
  const { halfWidth: w, zMin, zMax } = RIDGE;
  line(RIDGE.cx + w, zMin, RIDGE.cx + w, zMax, 1, 0, RIDGE.height, 4, inHill);
  line(RIDGE.cx - w, zMax, RIDGE.cx - w, zMin, -1, 0, RIDGE.height, 5, inHill);
  line(PLATEAU.xMin, PLATEAU.zMax, PLATEAU.xMin, PLATEAU.zMin, -1, 0, PLATEAU.height, 6);
  line(PLATEAU.xMax, PLATEAU.zMax, PLATEAU.xMin, PLATEAU.zMax, 0, 1, PLATEAU.height, 7);
  return list;
}

/** aCliff = (distance along, height, depth below the top, height above the foot). */
function wallGeometry(w: Wall): THREE.BufferGeometry {
  const rows = [
    // Down the face, then over the mossy lip onto the top.
    ...[0, 0.12, 0.26, 0.42, 0.58, 0.74, 0.88].map((t) => ({ t, lip: 0 })),
    { t: 1, lip: 0.3 },
    { t: 1, lip: 0.75 },
    { t: 1, lip: 1 },
  ];
  const n = Math.ceil(w.length / 1.3);
  const pos: number[] = [];
  const cliff: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector2();
  const out = new THREE.Vector2();
  const high = w.top - w.bottom;
  const skip: boolean[] = [];
  for (let i = 0; i <= n; i++) {
    // Close rings exactly.
    const s = (i / n) * w.length;
    w.at(s, p, out);
    skip.push(w.hidden?.(p.x, p.y) ?? false);
    const n3 = (y: number, f: number, seed: number) => fbm3(p.x * f, y * f, p.y * f, 2, seed);
    for (const { t, lip } of rows) {
      const y = w.bottom + high * t;
      let push = 0.14 + 0.16 * n3(y, 0.45, w.seed) + 0.1 * (1 - t) ** 3;
      let yy = y;
      if (lip > 0) {
        const bulge = 0.16 + 0.12 * n3(0, 0.6, 20);
        push = lip === 0.3 ? bulge + 0.1 : lip === 0.75 ? bulge - 0.1 : -0.9;
        yy = w.top + (lip === 0.3 ? -0.14 : lip === 0.75 ? 0.04 : 0.0);
      }
      pos.push(p.x + out.x * push, yy, p.y + out.y * push);
      cliff.push(s, yy, w.top - yy, yy - (w.bottom + 0.9));
    }
  }
  const R = rows.length;
  for (let i = 0; i < n; i++) {
    if (skip[i] && skip[i + 1]) continue;
    for (let k = 0; k < R - 1; k++) {
      const a = i * R + k;
      const b = a + R;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCliff', new THREE.Float32BufferAttribute(cliff, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function cliffMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.93 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCliff;\nvarying vec4 vC;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aCliff;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec4 vC;
        float ttBump;
        ${glslNoise}
        // Stones stuck in the earth: x = how much stone, y = dome, z = a number per stone.
        vec3 tt_stones(vec2 p, float share) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          float f1 = 8.0;
          vec2 id = vec2(0.0);
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec2 g = vec2(float(x), float(y));
              vec2 c = i + g;
              vec2 o = 0.5 + 0.5 * (vec2(tt_hash(c), tt_hash(c + 19.7)) - 0.5);
              vec2 q = g + o - f;
              q.x *= 0.75 + 0.5 * tt_hash(c + 5.3);
              float d = length(q);
              if (d < f1) { f1 = d; id = c; }
            }
          }
          float r = 0.3 + 0.16 * tt_hash(id + 2.2);
          float on = step(tt_hash(id + 8.8), share);
          float wob = (tt_noise(p * 3.0) - 0.5) * 0.12;
          return vec3(smoothstep(r, r - 0.07, f1 + wob) * on, clamp(1.0 - f1 / r, 0.0, 1.0), tt_hash(id + 3.1));
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec2 q = vC.xy;
        float n1 = tt_fbm(q * vec2(0.35, 0.8));
        float n2 = tt_noise(q * 5.5);
        float fine = tt_noise(q * 15.0);
        // Earth in wavy layers.
        float layer = q.y * 1.15 + (n1 - 0.5) * 2.2;
        float band = smoothstep(0.25, 0.75, abs(fract(layer * 0.5) * 2.0 - 1.0));
        vec3 earth = mix(vec3(0.17, 0.085, 0.04), vec3(0.36, 0.21, 0.1), band);
        earth = mix(earth, vec3(0.42, 0.28, 0.15), smoothstep(0.6, 0.8, n1) * 0.6);
        earth *= 0.72 + 0.35 * n2 + 0.25 * fine;
        // Big stones low down, little ones all over.
        vec3 big = tt_stones(q * vec2(0.34, 0.5) + 3.7, 0.62);
        vec3 small = tt_stones(q * vec2(1.25, 1.6), 0.38);
        vec3 grey = mix(vec3(0.3, 0.28, 0.25), vec3(0.46, 0.4, 0.32), big.z);
        grey *= 0.65 + 0.5 * big.y + 0.3 * (tt_fbm(q * 2.6) - 0.5);
        vec3 grey2 = mix(vec3(0.34, 0.31, 0.27), vec3(0.5, 0.38, 0.26), small.z) * (0.6 + 0.6 * small.y);
        vec3 col = mix(earth, grey2, small.x);
        col = mix(col, grey, big.x);
        // Fine roots hanging down from the turf.
        float strand = 1.0 - smoothstep(0.0, 0.05, abs(fract(q.x * 0.9 + (tt_noise(q * vec2(0.7, 1.3)) - 0.5) * 0.9) - 0.5));
        strand *= step(0.55, tt_hash(vec2(floor(q.x * 0.9), 4.0))) * smoothstep(2.6, 0.6, vC.z);
        col = mix(col, vec3(0.3, 0.19, 0.1), strand * 0.8 * (1.0 - big.x));
        // Moss: over the top edge in tongues, on ledges and stones, and up from the foot.
        float tongues = 0.35 + 2.3 * pow(tt_fbm(vec2(q.x * 0.5, 7.0)), 1.6) + 0.5 * tt_noise(vec2(q.x * 2.7, 1.0));
        float over = smoothstep(tongues, tongues - 0.3, vC.z + (n2 - 0.5) * 0.35);
        float foot = smoothstep(0.35 + 1.1 * tt_fbm(vec2(q.x * 0.4, 2.0)), -0.15, vC.w + (n2 - 0.5) * 0.3);
        float patchy = smoothstep(0.6, 0.72, tt_fbm(q * vec2(0.5, 0.7) + 21.0)) * 0.9;
        float moss = clamp(max(max(over, foot), patchy), 0.0, 1.0);
        float tuft = n2 * 0.5 + fine * 0.5;
        vec3 mossCol = mix(vec3(0.1, 0.17, 0.025), vec3(0.34, 0.43, 0.09), tuft);
        mossCol = mix(mossCol, mossCol * 1.25, smoothstep(0.3, 0.0, vC.z));
        // Shade just under the mossy edge.
        col *= 1.0 - 0.45 * smoothstep(0.6, 0.0, vC.z - tongues) * (1.0 - moss);
        col = mix(col, mossCol, moss);
        ttBump = max(big.x * (0.25 + big.y * 0.3), small.x * (0.08 + 0.1 * small.y));
        ttBump = mix(ttBump, 0.2 + tuft * 0.1, moss) + n2 * 0.03 + strand * 0.04;
        diffuseColor.rgb *= col;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          // Fades with distance, where it would only shimmer.
          float k = 0.9 * smoothstep(60.0, 12.0, length(vViewPosition));
          vec3 grad = sign(det) * (dFdx(ttBump) * r1 + dFdy(ttBump) * r2) * k;
          normal = normalize(abs(det) * normal - grad);
        }`,
      );
  };
  return mat;
}

/** Mossy boulders sunk into the foot of a wall. */
function boulders(list: Wall[], seed: number): THREE.InstancedMesh {
  const rand = mulberry32(seed);
  const m = new THREE.Matrix4();
  const at: THREE.Matrix4[] = [];
  const p = new THREE.Vector2();
  const out = new THREE.Vector2();
  for (const w of list) {
    for (let s = rand() * 6; s < w.length; s += 3 + rand() * 9) {
      w.at(s, p, out);
      if (w.hidden?.(p.x, p.y) || Math.abs(p.x) > 175 || Math.abs(p.y) > 175) continue;
      // Keep the hopping spots clear.
      if (MUSHROOMS.some((q) => Math.hypot(q.x - p.x, q.z - p.y) < 3.6)) continue;
      const size = 0.45 + rand() * 0.85;
      // Sunk in, so at most a hand's width sticks out.
      const inset = size - 0.5;
      const x = p.x - out.x * inset;
      const z = p.y - out.y * inset;
      const y = heightAt(p.x + out.x * 1.2, p.y + out.y * 1.2);
      m.compose(
        new THREE.Vector3(x, y - 0.05, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * 6.3, 0)),
        new THREE.Vector3(size, size * (0.75 + rand() * 0.5), size),
      );
      at.push(m.clone());
    }
  }
  const mesh = new THREE.InstancedMesh(
    rockGeometry({ seed: seed + 3, moss: 0.95, detail: 2 }),
    getRockMaterial(),
    at.length,
  );
  at.forEach((x, i) => mesh.setMatrixAt(i, x));
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = 'boulders';
  return mesh;
}

export function createCliffs(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'cliffs';
  const all = walls();
  const mat = cliffMaterial();
  // The hill with its ridge, and the plateau: culled apart.
  for (const [i, part] of [all.slice(0, 5), all.slice(5)].entries()) {
    const mesh = new THREE.Mesh(mergeGeometries(part.map(wallGeometry)), mat);
    mesh.receiveShadow = true;
    mesh.castShadow = i === 0;
    mesh.name = 'cliff';
    group.add(mesh, boulders(part, 40 + i));
  }
  return group;
}
