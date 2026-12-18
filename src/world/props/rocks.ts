/**
 * Rounded river rocks and pebbles. Rocks are noise-displaced icospheres with a flattened,
 * buried base, ambient occlusion baked into vertex colours and moss on their upper faces.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, glslNoise, mulberry32 } from '../../render/noise';
import { palette } from '../../render/palette';

export interface RockOptions {
  seed: number;
  /** 0..1 how much of the top is mossy. */
  moss?: number;
  detail?: number;
  /** Base stone colour. */
  color?: string;
}

/** Unit-ish rock (radius ≈ 1) sitting on y = 0 with ~25% below. */
export function rockGeometry({
  seed,
  moss = 0.5,
  detail = 5,
  color = '#8e897d',
}: RockOptions): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const so = seed * 7.31;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const big = fbm3(v.x * 0.9 + so, v.y * 0.9, v.z * 0.9, 3, seed);
    const small = fbm3(v.x * 3.5 + so, v.y * 3.5, v.z * 3.5, 3, seed + 99);
    v.multiplyScalar(1 + big * 0.28 + small * 0.05);
    // Flatten the bottom and slightly squash: river rocks are worn and sit flat.
    v.y *= 0.72;
    if (v.y < -0.25) v.y = -0.25 + (v.y + 0.25) * 0.25;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();

  const nrm = g.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(color);
  const dark = new THREE.Color(palette.barkShade);
  const mossA = new THREE.Color(palette.moss);
  const mossB = new THREE.Color('#9aa84a');
  const lichen = new THREE.Color('#c9c3a2');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ny = nrm.getY(i);
    const n1 = fbm3(v.x * 2.2 + so, v.y * 2.2, v.z * 2.2, 3, seed + 5);
    const n2 = fbm3(v.x * 6 + so, v.y * 6, v.z * 6, 2, seed + 11);
    c.copy(base).multiplyScalar(0.82 + n1 * 0.25 + n2 * 0.08);
    c.lerp(lichen, Math.max(0, n2 - 0.35) * 0.8);
    // Moss on upward faces, patchy.
    const m = THREE.MathUtils.smoothstep(ny + n1 * 0.6, 0.45, 0.85) * moss;
    c.lerp(n2 > 0 ? mossB : mossA, m);
    // Contact darkening near the ground.
    const ao = THREE.MathUtils.smoothstep(v.y, -0.25, 0.35);
    c.lerp(dark, (1 - ao) * 0.55);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

let rockMaterial: THREE.MeshStandardMaterial | null = null;
export function getRockMaterial(): THREE.MeshStandardMaterial {
  if (rockMaterial) return rockMaterial;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRockPos;\nvarying vec3 vRockN;',
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          mat4 m = modelMatrix;
          #ifdef USE_INSTANCING
            m = modelMatrix * instanceMatrix;
          #endif
          vRockPos = (m * vec4(transformed, 1.0)).xyz;
          vRockN = normalize(mat3(m) * objectNormal);
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRockPos;
        ${glslNoise}
        varying vec3 vRockN;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 b = pow(abs(normalize(vRockN)), vec3(4.0));
          b /= dot(b, vec3(1.0));
          vec3 p = vRockPos * 1.3;
          float l = tt_fbm(p.yz) * b.x + tt_fbm(p.xz) * b.y + tt_fbm(p.xy) * b.z;
          float speck = tt_noise(p.xz * 9.0) * b.y + tt_noise(p.xy * 9.0) * b.z + tt_noise(p.yz * 9.0) * b.x;
          diffuseColor.rgb *= 0.72 + l * 0.5 + (speck - 0.5) * 0.12;
        }`,
      );
  };
  rockMaterial = mat;
  return mat;
}

export interface RockPlacement {
  x: number;
  z: number;
  /** Ground height at the placement. */
  y: number;
  size: number;
  yaw?: number;
  moss?: number;
  seed: number;
  /** Non-uniform stretch (x, y, z). */
  stretch?: [number, number, number];
}

export function createRock(p: RockPlacement): THREE.Mesh {
  const mesh = new THREE.Mesh(rockGeometry({ seed: p.seed, moss: p.moss }), getRockMaterial());
  const [sx, sy, sz] = p.stretch ?? [1, 1, 1];
  mesh.scale.set(p.size * sx, p.size * sy, p.size * sz);
  mesh.position.set(p.x, p.y - p.size * 0.12, p.z);
  mesh.rotation.y = p.yaw ?? 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'rock';
  return mesh;
}

/** Instanced pebbles scattered by a placement callback. */
export function createPebbles(
  count: number,
  seed: number,
  place: (rand: () => number) => { x: number; y: number; z: number; size: number } | null,
): THREE.InstancedMesh {
  const rand = mulberry32(seed);
  const geo = rockGeometry({ seed: 3, moss: 0, detail: 1, color: '#ffffff' });
  const mesh = new THREE.InstancedMesh(geo, getRockMaterial(), count);
  const tints = ['#9a958b', '#84807a', '#a89f90', '#8a7b6c', '#7c8073', '#b3ad9f', '#6b665f'];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const c = new THREE.Color();
  let n = 0;
  for (let tries = 0; n < count && tries < count * 8; tries++) {
    const p = place(rand);
    if (!p) continue;
    e.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
    q.setFromEuler(e);
    const flat = 0.5 + rand() * 0.4;
    m.compose(
      new THREE.Vector3(p.x, p.y + p.size * 0.08, p.z),
      q,
      new THREE.Vector3(p.size * (0.8 + rand() * 0.5), p.size * flat, p.size),
    );
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, c.set(tints[Math.floor(rand() * tints.length)]));
    n++;
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'pebbles';
  return mesh;
}
