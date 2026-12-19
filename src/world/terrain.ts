import * as THREE from 'three';
import type { Physics } from '../core/physics';
import { glslNoise } from '../render/noise';
import { palette } from '../render/palette';
import type { TextureLibrary } from '../render/textures';
import { HALF, heightAt, PATH_POINTS, ROOT_HOLLOW, streamDistance, WORLD } from './layout';

/** Distance from (x, z) to the pebble-path polyline. */
export function pathDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < PATH_POINTS.length - 1; i++) {
    const [ax, az] = PATH_POINTS[i];
    const [bx, bz] = PATH_POINTS[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

export interface TerrainOptions {
  /** Grid spacing in world units. */
  step?: number;
  /** Half-size of the rendered terrain (extends beyond the playable area for scenery). */
  extent?: number;
}

/** Shared uniforms (time drives the caustics). */
export const terrainUniforms = {
  uTime: { value: 0 },
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Surface masks for a ground point: x = path soil, y = stream bed, z = cliff, w = wet bank.
 * Exported so scatter systems (grass, clover) can avoid the same areas.
 */
export function groundMask(x: number, z: number, y: number, normalY: number): THREE.Vector4 {
  const pd = pathDistance(x, z);
  // Trodden earth: along the path, and on the floor of the root hollow.
  const H = ROOT_HOLLOW;
  const hollow =
    (1 - smooth(H.depth / 2, H.depth / 2 + 2.5, Math.abs(x - H.x))) *
    (1 - smooth(H.width / 2, H.width / 2 + 1.5, Math.abs(z - H.z)));
  const path = Math.max(1 - smooth(1.6, 3.2, pd), hollow);
  const bed = smooth(WORLD.waterLevel + 0.5, WORLD.waterLevel - 0.3, y);
  // (The far ends of the land, beyond the fence, stay green.)
  const beyond = Math.max(Math.abs(x), Math.abs(z)) > HALF;
  const cliff = beyond ? 0 : smooth(0.82, 0.55, normalY);
  const sd = streamDistance(x, z);
  const wet =
    smooth(WORLD.waterLevel + 1.3, WORLD.waterLevel + 0.2, y) *
    (sd < WORLD.channelOuter * WORLD.maxWidthScale + 2 ? 1 : 0);
  return new THREE.Vector4(path, bed, cliff, wet);
}

function createTerrainMaterial(textures: TextureLibrary): THREE.MeshStandardMaterial {
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  flat.needsUpdate = true;
  const uniforms = {
    uMoss: { value: white as THREE.Texture },
    uMossN: { value: flat as THREE.Texture },
    uStone: { value: white as THREE.Texture },
    uMossA: { value: new THREE.Color('#6e8f2e') },
    uMossB: { value: new THREE.Color('#9db04a') },
    uMossC: { value: new THREE.Color('#5f7f2a') },
    uSoil: { value: new THREE.Color(palette.soil) },
    uSoilLight: { value: new THREE.Color('#8a6a45') },
    uBed: { value: new THREE.Color('#8f7a5c') },
    uWater: { value: WORLD.waterLevel },
    uHasTex: { value: 0 },
    uTime: terrainUniforms.uTime,
  };

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  void Promise.all([textures.surface('moss'), textures.surface('stone_path')]).then(
    ([moss, stone]) => {
      uniforms.uMoss.value = moss.map;
      uniforms.uMossN.value = moss.normalMap;
      uniforms.uStone.value = stone.map;
      uniforms.uHasTex.value = 1;
    },
  );

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aMask;
        varying vec4 vMask;
        varying vec3 vWorld;
        varying vec3 vWorldNormal;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vMask = aMask;
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uMoss;
        uniform sampler2D uMossN;
        uniform sampler2D uStone;
        uniform vec3 uMossA;
        uniform vec3 uMossB;
        uniform vec3 uMossC;
        uniform vec3 uSoil;
        uniform vec3 uSoilLight;
        uniform vec3 uBed;
        uniform float uWater;
        uniform float uHasTex;
        uniform float uTime;
        varying vec4 vMask;
        varying vec3 vWorld;
        varying vec3 vWorldNormal;
        ${glslNoise}
        // Rounded pebbles with sandy gaps: Worley F1/F2 with a colour per cell.
        vec4 tt_pebbles(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          float f1 = 8.0;
          float f2 = 8.0;
          vec2 id = vec2(0.0);
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec2 g = vec2(float(x), float(y));
              vec2 o = vec2(tt_hash(i + g), tt_hash(i + g + 19.7));
              o = 0.5 + 0.38 * (o - 0.5) * 2.0;
              float d = length(g + o - f);
              if (d < f1) { f2 = f1; f1 = d; id = i + g; }
              else if (d < f2) { f2 = d; }
            }
          }
          float edge = f2 - f1;
          float stone = smoothstep(0.06, 0.2, edge);
          float dome = clamp(1.0 - f1 * 1.4, 0.0, 1.0);
          return vec4(stone, dome, tt_hash(id + 3.1), tt_hash(id + 7.7));
        }
        float tt_caustic(vec2 p) {
          float a = 1.0 - abs(tt_noise(p) * 2.0 - 1.0);
          float b = 1.0 - abs(tt_noise(p * 1.37 + 5.2) * 2.0 - 1.0);
          return pow(min(a, b), 7.0);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec2 wuv = vWorld.xz;
        float macro = tt_fbm(wuv * 0.025);
        float macro2 = tt_fbm(wuv * 0.07 + 3.0);
        // Moss texture only as low-contrast detail at two scales (no visible tiling).
        float t1 = dot(texture2D(uMoss, wuv * 0.031).rgb, vec3(0.333));
        float t2 = dot(texture2D(uMoss, wuv * 0.13 + 0.37).rgb, vec3(0.333));
        float detail = mix(1.0, clamp(t2 / max(t1, 0.02), 0.6, 1.45), 0.45 * uHasTex);
        vec3 mossTint = mix(uMossA, uMossB, smoothstep(0.3, 0.72, macro));
        mossTint = mix(mossTint, uMossC, smoothstep(0.5, 0.8, macro2) * 0.5);
        // Soft bare-earth patches.
        mossTint = mix(mossTint, uSoilLight, smoothstep(0.62, 0.78, tt_fbm(wuv * 0.05 + 11.0)) * 0.55);
        vec3 mossCol = mossTint * detail;
        float grain = tt_fbm(wuv * 1.3);
        vec3 soilCol = mix(uSoil, uSoilLight, smoothstep(0.3, 0.8, grain));
        soilCol *= 0.85 + 0.3 * tt_noise(wuv * 9.0);
        vec3 sand = vec3(0.62, 0.52, 0.36) * (0.85 + 0.3 * tt_noise(wuv * 3.0));
        vec4 pb = tt_pebbles(wuv * 1.6);
        vec4 pb2 = tt_pebbles(wuv * 3.7 + 9.0);
        vec3 pc = mix(vec3(0.55, 0.53, 0.5), vec3(0.72, 0.58, 0.36), step(0.35, pb.z));
        pc = mix(pc, vec3(0.6, 0.36, 0.25), step(0.78, pb.z));
        pc = mix(pc, vec3(0.42, 0.45, 0.42), step(0.9, pb.z));
        pc *= 0.75 + 0.45 * pb.w;
        pc *= 0.7 + 0.45 * pb.y;
        vec3 pc2 = mix(vec3(0.6, 0.57, 0.52), vec3(0.7, 0.55, 0.38), step(0.5, pb2.z)) * (0.7 + 0.4 * pb2.y);
        vec3 bedCol = mix(sand, pc2, pb2.x * 0.8);
        bedCol = mix(bedCol, pc, pb.x * step(0.25, pb.w));
        vec3 col = mossCol;
        col = mix(col, soilCol, vMask.x);
        col = mix(col, uSoil * 0.8 * (0.8 + 0.4 * grain), vMask.z);
        col = mix(col, bedCol, vMask.y);
        col *= 1.0 - 0.38 * vMask.w * (1.0 - vMask.y);
        float under = clamp((uWater - vWorld.y) * 1.5, 0.0, 1.0);
        vec2 cp = wuv * 0.55 + vec2(0.0, uTime * 0.35);
        float caustic = tt_caustic(cp) + tt_caustic(cp * 1.9 - vec2(uTime * 0.2, 0.0)) * 0.6;
        col *= 1.0 + caustic * 1.4 * under;
        diffuseColor.rgb *= col;
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.5, vMask.w * (1.0 - vMask.y));
        roughnessFactor = mix(roughnessFactor, 0.7, vMask.y);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 tn = texture2D(uMossN, vWorld.xz * 0.13 + 0.37).xyz * 2.0 - 1.0;
          float k = 0.45 * uHasTex * (1.0 - vMask.y) * (1.0 - vMask.x * 0.7);
          vec3 wn = normalize(normalize(vWorldNormal) + vec3(tn.x, 0.0, -tn.y) * k);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      );
  };
  return mat;
}

/** Builds the terrain mesh and its trimesh collider. */
export function createTerrain(
  physics: Physics,
  textures: TextureLibrary,
  { step = 1.5, extent = HALF + 40 }: TerrainOptions = {},
): THREE.Group {
  const n = Math.ceil((extent * 2) / step) + 1;
  const positions = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -extent + i * step;
      const z = -extent + j * step;
      const o = (j * n + i) * 3;
      positions[o] = x;
      positions[o + 1] = heightAt(x, z);
      positions[o + 2] = z;
    }
  }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices.set([a, c, b, b, c, d], k);
      k += 6;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const normals = geometry.getAttribute('normal');
  const masks = new Float32Array(n * n * 4);
  for (let v = 0; v < n * n; v++) {
    const m = groundMask(
      positions[v * 3],
      positions[v * 3 + 2],
      positions[v * 3 + 1],
      normals.getY(v),
    );
    masks.set([m.x, m.y, m.z, m.w], v * 4);
  }
  geometry.setAttribute('aMask', new THREE.BufferAttribute(masks, 4));

  physics.addTrimesh(geometry);

  // Split into chunks for frustum culling. Chunks share the vertex attributes (uploaded
  // once) and each has its own index range and bounding sphere.
  const material = createTerrainMaterial(textures);
  const group = new THREE.Group();
  group.name = 'terrain';
  const cells = n - 1;
  const chunk = 84;
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (let cj = 0; cj < cells; cj += chunk) {
    for (let ci = 0; ci < cells; ci += chunk) {
      const idx: number[] = [];
      box.makeEmpty();
      for (let j = cj; j < Math.min(cj + chunk, cells); j++) {
        for (let i = ci; i < Math.min(ci + chunk, cells); i++) {
          const a = j * n + i;
          const b = a + 1;
          const c = a + n;
          const d = c + 1;
          idx.push(a, c, b, b, c, d);
          for (const v of [a, b, c, d]) box.expandByPoint(p.fromArray(positions, v * 3));
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', geometry.getAttribute('position'));
      g.setAttribute('normal', geometry.getAttribute('normal'));
      g.setAttribute('aMask', geometry.getAttribute('aMask'));
      g.setIndex(idx);
      box.expandByScalar(1);
      g.boundingBox = box.clone();
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
