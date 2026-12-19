/**
 * Twinkle Stream set dressing (concept_04): the bridge, mossy rocks along the banks, pebbles on
 * the bed, clover on the banks and floating on the water, a giant dandelion, the acorn lamp
 * and the leaf raft. Gameplay colliders live in graybox.ts.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../render/noise';
import type { TextureLibrary } from '../../render/textures';
import { BRIDGE, CLOVER_PADS, heightAt, streamCenterX, streamWidthAt, WORLD } from '../layout';

/** Converts a bank distance tuned for the old 10-unit channel to the local channel. */
const bankD = (d: number, z: number) => d * 0.675 * streamWidthAt(z);
import { createBridgeArt } from '../props/bridge';
import {
  createAcornLamp,
  createCloverPad,
  createClovers,
  createDandelion,
  createLeafRaft,
} from '../props/plants';
import { ITEMS } from '../../content/world';
import { mergeStatic } from '../props/merge';
import { createPebbles, createRock } from '../props/rocks';
import { pathDistance } from '../terrain';

/** Expanding ring ripples around things standing in the water (one draw call). */
function createRipples(spots: { x: number; z: number; r: number }[], uTime: { value: number }) {
  const pos: number[] = [];
  const data: number[] = [];
  const idx: number[] = [];
  spots.forEach(({ x, z, r }, i) => {
    const R = r * 3.2;
    const v0 = i * 4;
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(x + dx * R, WORLD.waterLevel + 0.02, z + dz * R);
      data.push(dx * R, dz * R, r, i * 1.7);
    }
    idx.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aData', new THREE.Float32BufferAttribute(data, 4));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: /* glsl */ `
      attribute vec4 aData;
      varying vec4 vData;
      void main() {
        vData = aData;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec4 vData;
      void main() {
        float d = length(vData.xy) / vData.z;
        float ang = atan(vData.y, vData.x);
        float broken = 0.55 + 0.45 * sin(ang * 5.0 + vData.w * 3.0 + uTime * 0.7) * sin(ang * 3.0 - uTime * 0.4);
        float a = 0.0;
        for (int k = 0; k < 3; k++) {
          float ph = fract(uTime * 0.35 + float(k) / 3.0 + vData.w);
          float ring = 1.0 + ph * 2.0;
          a += smoothstep(0.12, 0.0, abs(d - ring)) * (1.0 - ph);
        }
        a += smoothstep(1.25, 1.0, d) * smoothstep(0.9, 1.0, d) * 0.8;
        gl_FragColor = vec4(vec3(1.0, 0.98, 0.9), a * 0.22 * broken);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 2;
  mesh.name = 'ripples';
  return mesh;
}

export interface StreamArt {
  group: THREE.Group;
  setBridgeFixed(fixed: boolean): void;
  update(t: number, camera: THREE.Camera): void;
}

/** [side (-1 west / +1 east), distance from the centreline, z, size, moss, stretch] */
const ROCKS: [number, number, number, number, number, [number, number, number]?][] = [
  // Around the bridge.
  [-1, 9.4, 83.5, 2.3, 0.7],
  [-1, 12.5, 79, 3.1, 0.8, [1.2, 0.9, 1]],
  [-1, 8.2, 96.5, 1.5, 0.5],
  [-1, 7.4, 101, 1.9, 0.4, [1.3, 0.8, 1]],
  [-1, 10.8, 104, 1.1, 0.6],
  [1, 9.2, 96.5, 2.1, 0.6, [1.2, 0.9, 1.1]],
  [1, 11.5, 82.5, 3.4, 0.8, [1.3, 0.95, 1]],
  [1, 7.6, 101.5, 1.5, 0.3],
  [1, 12.5, 106, 1.8, 0.7],
  [1, 8.4, 78, 1.3, 0.5],
  // Tucked into the shoreline, half in the water.
  [-1, 8.6, 88.5, 1.3, 0.35],
  [-1, 8.9, 92.5, 1.0, 0.3],
  [1, 8.8, 87.5, 1.4, 0.35],
  [1, 9.0, 92.0, 1.1, 0.3],
  [-1, 8.8, 72, 1.6, 0.4],
  [1, 8.7, 75, 1.2, 0.35],
  [-1, 8.9, 110, 1.4, 0.4],
  [1, 9.1, 116, 1.7, 0.45],
  // In the water.
  [-1, 5.6, 76, 1.7, 0.2],
  [1, 6.2, 109, 1.6, 0.25],
  [-1, 6.4, 114, 2.0, 0.3, [1.4, 0.8, 1]],
  // Further along both banks.
  [-1, 11, 62, 2.6, 0.7],
  [1, 10, 66, 2.2, 0.6],
  [1, 10.5, 122, 2.8, 0.7],
  [-1, 9.5, 130, 2.0, 0.5],
];

export function createStreamArt(textures: TextureLibrary): StreamArt {
  const group = new THREE.Group();
  group.name = 'streamArt';
  const rand = mulberry32(2024);

  const bridge = createBridgeArt(textures);
  group.add(bridge.group);

  // ── rocks ──
  ROCKS.forEach(([side, d, z, size, moss, stretch], i) => {
    const x = streamCenterX(z) + side * bankD(d, z);
    const y = heightAt(x, z);
    group.add(
      createRock({ x, y, z, size, moss, seed: 100 + i, yaw: rand() * Math.PI * 2, stretch }),
    );
  });

  // ── pebbles on the stream bed and the bank edges ──
  const pebbles = [
    createPebbles(600, 5, (r) => {
      const z = 30 + r() * 120;
      const x = streamCenterX(z) + (r() * 2 - 1) * (WORLD.channelOuter * streamWidthAt(z) - 0.3);
      const y = heightAt(x, z);
      if (y > WORLD.waterLevel + 0.4) return null;
      const big = r() < 0.12;
      return { x, y, z, size: big ? 0.5 + r() * 0.5 : 0.25 + r() * 0.3 };
    }),
    // Little stones scattered along the path up to the bridge.
    createPebbles(220, 6, (r) => {
      const x = BRIDGE.cx - BRIDGE.halfLength - 2 - r() * 26;
      const z = BRIDGE.z - 12 + r() * 24;
      const pd = pathDistance(x, z);
      if (pd > 3.5) return null;
      return { x, y: heightAt(x, z), z, size: 0.12 + r() * 0.22 };
    }),
  ];
  group.add(...pebbles);

  // ── clover on the banks: clumps of a few plants, low to the ground ──
  const spots: { x: number; y: number; z: number; size: number; yaw: number }[] = [];
  const okClover = (x: number, z: number, y: number) =>
    y > WORLD.waterLevel + 0.25 &&
    pathDistance(x, z) > 2.4 &&
    !(
      Math.abs(z - BRIDGE.z) < BRIDGE.width / 2 + 1 &&
      Math.abs(x - BRIDGE.cx) < BRIDGE.halfLength + 1
    );
  for (let tries = 0; spots.length < 380 && tries < 3000; tries++) {
    const z = 55 + rand() * 75;
    const side = rand() < 0.5 ? -1 : 1;
    const d = WORLD.channelOuter * streamWidthAt(z) - 1 + rand() * 15;
    const cx = streamCenterX(z) + side * d;
    if (!okClover(cx, z, heightAt(cx, z))) continue;
    const n = 3 + Math.floor(rand() * 6);
    const clumpScale = 0.7 + rand() * 0.9;
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 1.6 * clumpScale;
      const x = cx + Math.cos(a) * r;
      const zz = z + Math.sin(a) * r;
      const y = heightAt(x, zz);
      if (!okClover(x, zz, y)) continue;
      spots.push({
        x,
        y,
        z: zz,
        size: clumpScale * (0.6 + rand() * 0.7) * (1.15 - r / 3),
        yaw: rand() * Math.PI * 2,
      });
    }
  }
  // A few big foreground clumps for the concept framing.
  for (const [fx, fz] of [
    [-7.5, 95.5],
    [-5.5, 98],
    [-10.5, 94],
  ]) {
    for (let k = 0; k < 6; k++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * 1.5;
      const x = fx + Math.cos(a) * r;
      const zz = fz + Math.sin(a) * r;
      spots.push({ x, y: heightAt(x, zz), z: zz, size: 1.0 + rand() * 0.5, yaw: rand() * 6.28 });
    }
  }
  // None over a quest item: it has to be seen.
  const clovers = createClovers(
    spots.filter((s) => ITEMS.every((i) => Math.hypot(s.x - i.home.x, s.z - i.home.z) > 3)),
  );
  group.add(clovers);

  // ── clover pads on the water ──
  for (const [x, z] of CLOVER_PADS) {
    const pad = createCloverPad(1.3, rand() * 6);
    pad.position.set(x, WORLD.waterLevel + 0.06, z);
    group.add(pad);
  }
  const floaters: [number, number, number][] = [
    [-1, 6.8, 98],
    [-1, 6.2, 106],
    [1, 7.2, 104],
    [1, 6.6, 112],
    [-1, 7.4, 86],
    [1, 7.0, 92.5],
  ];
  const pads: THREE.Mesh[] = [];
  for (const [side, d, z] of floaters) {
    const pad = createCloverPad(0.6 + rand() * 0.45, rand() * 6);
    const x = streamCenterX(z) + side * bankD(d, z);
    if (heightAt(x, z) > WORLD.waterLevel - 0.15) continue;
    pad.position.set(x, WORLD.waterLevel + 0.04, z);
    pads.push(pad);
    group.add(pad);
  }

  // ── hero dandelion on the east bank, behind the bridge (right third of the shot) ──
  {
    const z = 94;
    const x = streamCenterX(z) + 8.5;
    const d = createDandelion(11, 7);
    d.position.set(x, heightAt(x, z) - 0.1, z);
    d.rotation.y = -0.9;
    group.add(d);
  }
  // A second, smaller one further back on the west bank.
  {
    const z = 64;
    const x = streamCenterX(z) - 15;
    const d = createDandelion(9, 9);
    d.position.set(x, heightAt(x, z) - 0.1, z);
    d.rotation.y = 1.4;
    group.add(d);
  }

  // ── acorn lamp at the west end of the bridge ──
  const lamp = createAcornLamp(3.3);
  {
    const x = BRIDGE.cx - BRIDGE.halfLength - 1.6;
    const z = BRIDGE.z - BRIDGE.width / 2 - 1.3;
    lamp.group.position.set(x, heightAt(x, z), z);
    lamp.group.rotation.y = -0.3;
    group.add(lamp.group);
  }

  // ── leaf raft drifting below the bridge ──
  const raft = createLeafRaft(3.2);
  const raftZ = 101;
  const raftX = streamCenterX(raftZ) + 2.2;
  raft.position.set(raftX, WORLD.waterLevel + 0.05, raftZ);
  raft.rotation.y = 0.7;
  group.add(raft);

  // Ripples around the raft and rocks that stand in the water.
  const rippleSpots: { x: number; z: number; r: number }[] = [];
  for (const o of group.children) {
    if (o.name !== 'rock') continue;
    const g = heightAt(o.position.x, o.position.z);
    if (g < WORLD.waterLevel - 0.2)
      rippleSpots.push({ x: o.position.x, z: o.position.z, r: o.scale.x * 0.9 });
  }
  rippleSpots.push({ x: raftX, z: raftZ, r: 1.2 });
  const rippleTime = { value: 0 };
  group.add(createRipples(rippleSpots, rippleTime));

  // What never moves becomes a handful of draw calls.
  mergeStatic(group, { cell: 200, keep: new Set<THREE.Object3D>([raft, ...pads]) });

  // Small things, only drawn when she's near enough to make them out.
  const reach = (o: THREE.Object3D, far: number) => {
    const s = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());
    return { o, centre: s.center, far: far + s.radius };
  };
  const small = [
    ...pebbles.map((p) => reach(p, 60)),
    ...pads.map((p) => reach(p, 85)),
    reach(raft, 85),
    reach(clovers, 85),
  ];

  return {
    group,
    setBridgeFixed: bridge.setFixed,
    update(t, camera) {
      for (const { o, centre, far } of small) {
        o.visible = centre.distanceTo(camera.position) < far;
      }
      rippleTime.value = t;
      raft.position.y = WORLD.waterLevel + 0.05 + Math.sin(t * 1.3) * 0.03;
      raft.rotation.z = Math.sin(t * 0.9) * 0.03;
      raft.rotation.x = Math.sin(t * 1.1 + 1) * 0.025;
      pads.forEach((p, i) => {
        p.position.y = WORLD.waterLevel + 0.04 + Math.sin(t * 1.5 + i) * 0.015;
      });
      lamp.light.intensity = 10 + Math.sin(t * 7.3) * 0.5 + Math.sin(t * 13.1) * 0.3;
    },
  };
}
