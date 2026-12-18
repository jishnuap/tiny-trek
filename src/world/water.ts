/**
 * Stream water: a ribbon along the stream with a custom shader. Shallow edges are nearly
 * clear (the pebbly bed shows through), deeper water takes a green-brown tint; two flowing
 * ripple layers drive fresnel reflections of the sky, sharp sun sparkles (bright enough
 * to bloom) and soft foam where the water meets the banks.
 */
import * as THREE from 'three';
import { SUN_DIRECTION } from '../render/lighting';
import { glslNoise } from '../render/noise';
import { palette } from '../render/palette';
import { heightAt, STREAM_SAMPLES, WORLD } from './layout';

export const waterUniforms = {
  uTime: { value: 0 },
};

const vertex = /* glsl */ `
  attribute float aDepth;
  attribute vec2 aFlow;
  varying float vDepth;
  varying vec2 vFlow;
  varying vec3 vWorld;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vDepth = aDepth;
    vFlow = aFlow;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSun;
  uniform vec3 uSunDir;
  varying float vDepth;
  varying vec2 vFlow;
  varying vec3 vWorld;
  #include <common>
  #include <fog_pars_fragment>
  ${glslNoise}

  float height(vec2 p) {
    vec2 f1 = vec2(p.x * 0.9, p.y * 0.55 - uTime * 0.9);
    vec2 f2 = vec2(p.x * 1.7 + 4.0, p.y * 1.3 - uTime * 1.45);
    return tt_noise(f1) * 0.6 + tt_noise(f2) * 0.4 + tt_noise(p * 4.1 - vec2(0.0, uTime * 2.2)) * 0.12;
  }

  void main() {
    // Ripple normal in flow space (x across, y along), rotated to world by the flow tangent.
    vec2 p = vFlow;
    float e = 0.08;
    float h0 = height(p);
    float hx = height(p + vec2(e, 0.0)) - h0;
    float hy = height(p + vec2(0.0, e)) - h0;
    vec3 rip = normalize(vec3(-hx / e * 0.22, 1.0, -hy / e * 0.22));
    vec3 n = normalize(vec3(rip.x, rip.y, rip.z));

    vec3 v = normalize(cameraPosition - vWorld);
    float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    vec3 r = reflect(-v, n);
    vec3 sky = mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.6, r.y));
    // The banks reflect green near the horizon.
    sky = mix(sky, vec3(0.42, 0.5, 0.24), 0.45 * (1.0 - smoothstep(0.0, 0.35, r.y)));

    float depth = clamp(vDepth, 0.0, 3.0);
    vec3 body = mix(uShallow, uDeep, smoothstep(0.3, 2.2, depth));
    float alpha = mix(0.03, 0.4, smoothstep(0.0, 2.0, depth));

    // Sun glints: a broad sheen plus tiny sparkles on the high-frequency ripples.
    vec3 hlf = normalize(uSunDir + v);
    float spec = pow(max(dot(n, hlf), 0.0), 220.0) * 4.0;
    float twinkle = step(0.8, tt_noise(vWorld.xz * 6.0 + vec2(0.0, -uTime * 3.0)));
    float sparkle = pow(max(dot(n, hlf), 0.0), 30.0) * twinkle * 12.0;

    // Foam where it is very shallow, broken up by noise.
    float foamNoise = tt_noise(vWorld.xz * 2.2 + vec2(0.0, -uTime * 0.6));
    float foam = smoothstep(0.35, 0.05, depth) * smoothstep(0.35, 0.7, foamNoise) * 0.6;

    vec3 col = mix(body, sky, fres * 0.6);
    col += uSun * (spec + sparkle);
    col = mix(col, vec3(0.95, 0.96, 0.9), foam);
    alpha = clamp(alpha + fres * 0.35 + foam + (spec + sparkle) * 0.3, 0.0, 0.95);

    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

/** Ribbon following the stream centreline at water level, subdivided across for depth. */
export function createWater(): THREE.Mesh {
  const s = STREAM_SAMPLES;
  const halfWidth = WORLD.channelOuter * WORLD.maxWidthScale + 0.5;
  const across = 16;
  const positions: number[] = [];
  const depth: number[] = [];
  const flow: number[] = [];
  const indices: number[] = [];
  let along = 0;
  for (let i = 0; i < s.length; i++) {
    const [x, z] = s[i];
    if (i > 0) along += Math.hypot(x - s[i - 1][0], z - s[i - 1][1]);
    const [ax, az] = s[Math.max(0, i - 1)];
    const [bx, bz] = s[Math.min(s.length - 1, i + 1)];
    let tx = bx - ax;
    let tz = bz - az;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const px = tz;
    const pz = -tx;
    for (let k = 0; k <= across; k++) {
      const o = (k / across) * 2 - 1;
      const wx = x + px * halfWidth * o;
      const wz = z + pz * halfWidth * o;
      positions.push(wx, WORLD.waterLevel, wz);
      depth.push(WORLD.waterLevel - heightAt(wx, wz));
      flow.push(o * halfWidth, along);
    }
    if (i > 0) {
      const row = across + 1;
      const a0 = (i - 1) * row;
      const b0 = i * row;
      for (let k = 0; k < across; k++) {
        indices.push(a0 + k, b0 + k, a0 + k + 1, a0 + k + 1, b0 + k, b0 + k + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uShallow: { value: new THREE.Color('#b4cbb6') },
        uDeep: { value: new THREE.Color('#4a6650') },
        uSkyTop: { value: new THREE.Color(palette.skyTop) },
        uSkyHorizon: { value: new THREE.Color(palette.hazeWarm) },
        uSun: { value: new THREE.Color(palette.sunWarm) },
        uSunDir: { value: SUN_DIRECTION.clone() },
      },
    ]),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  material.uniforms.uTime = waterUniforms.uTime;

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'water';
  mesh.renderOrder = 1;
  return mesh;
}
