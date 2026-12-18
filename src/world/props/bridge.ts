/**
 * The rope-and-craft-stick bridge over Twinkle Stream (concept_04). Visual only: the deck
 * and rail colliders stay in graybox.ts. setFixed() shows or hides the planks in the gap.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../render/noise';
import { palette } from '../../render/palette';
import type { TextureLibrary } from '../../render/textures';
import { BRIDGE, heightAt, WORLD } from '../layout';

/** Rounded-end craft stick lying flat: length along z, width along x, top at y = 0. */
function stickGeometry(length: number, width: number, thick: number): THREE.BufferGeometry {
  const r = width / 2;
  const half = length / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-r, -half);
  s.lineTo(-r, half);
  s.absarc(0, half, r, Math.PI, 0, true);
  s.lineTo(r, -half);
  s.absarc(0, -half, r, 0, Math.PI, true);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thick - 0.06,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Shape XY → world XZ, extrusion → down.
  g.rotateX(Math.PI / 2);
  g.translate(0, -0.03, 0);
  // UVs: grain runs along the stick.
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.35 + 0.5, pos.getZ(i) * 0.12);
  }
  g.computeVertexNormals();
  return g;
}

/** Canvas texture of twisted rope strands (tiled along the tube). */
function ropeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b89463';
  g.fillRect(0, 0, 64, 64);
  for (let i = -2; i < 4; i++) {
    const grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, '#a5845a');
    grad.addColorStop(0.5, '#d9bf8e');
    grad.addColorStop(1, '#a5845a');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(i * 24, 0);
    g.lineTo(i * 24 + 16, 0);
    g.lineTo(i * 24 + 16 + 32, 64);
    g.lineTo(i * 24 + 32, 64);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

class SagCurve extends THREE.Curve<THREE.Vector3> {
  constructor(
    private readonly a: THREE.Vector3,
    private readonly b: THREE.Vector3,
    private readonly sag: number,
  ) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    target.lerpVectors(this.a, this.b, t);
    target.y -= this.sag * 4 * t * (1 - t);
    return target;
  }
}

/** How far the middle of the deck dips below the collider top (barely felt, clearly seen). */
const DECK_SAG = 0.12;

export interface BridgeArt {
  group: THREE.Group;
  setFixed(fixed: boolean): void;
}

export function createBridgeArt(textures: TextureLibrary): BridgeArt {
  const { cx, z, halfLength, width, deckTop, gapHalf } = BRIDGE;
  const group = new THREE.Group();
  group.name = 'bridge';
  const rand = mulberry32(42);

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.8,
    metalness: 0,
  });
  // Each stick samples a different part of the plank texture, so no two look alike.
  woodMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `vec2 ttUv = uv;
      #ifdef USE_INSTANCING
        ttUv += vec2(fract(float(gl_InstanceID) * 0.618) * 3.0, fract(float(gl_InstanceID) * 0.371) * 7.0);
      #endif
      #ifdef USE_MAP
        #undef MAP_UV
        #define MAP_UV ttUv
      #endif
      #ifdef USE_NORMALMAP
        #undef NORMALMAP_UV
        #define NORMALMAP_UV ttUv
      #endif
      #ifdef USE_ROUGHNESSMAP
        #undef ROUGHNESSMAP_UV
        #define ROUGHNESSMAP_UV ttUv
      #endif
      #include <uv_vertex>`,
    );
  };
  const barkMat = new THREE.MeshStandardMaterial({
    color: '#c7b39a',
    roughness: 0.9,
    metalness: 0,
  });
  void textures.surface('wood_planks').then((m) => {
    woodMat.map = m.map;
    woodMat.normalMap = m.normalMap;
    woodMat.roughnessMap = m.roughnessMap;
    woodMat.needsUpdate = true;
  });
  void textures.surface('bark').then((m) => {
    const r = (t: THREE.Texture) => {
      const c = t.clone();
      c.repeat.set(1, 2);
      return c;
    };
    barkMat.map = r(m.map);
    barkMat.normalMap = r(m.normalMap);
    barkMat.roughnessMap = r(m.roughnessMap);
    barkMat.needsUpdate = true;
  });

  // ── deck: craft sticks across the width ──
  const pitch = 0.98;
  const stickGeo = stickGeometry(width + 0.45, 0.84, 0.16);
  const xs: number[] = [];
  for (let x = cx - halfLength + pitch / 2; x < cx + halfLength; x += pitch) xs.push(x);
  const main = xs.filter((x) => Math.abs(x - cx) >= gapHalf);
  const gap = xs.filter((x) => Math.abs(x - cx) < gapHalf);
  const tints = ['#f2e4cc', '#e6d2b2', '#fbeedb', '#dcc6a2'];
  const makeDeck = (list: number[]) => {
    const mesh = new THREE.InstancedMesh(stickGeo, woodMat, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    list.forEach((x, i) => {
      e.set((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.07, (rand() - 0.5) * 0.02);
      q.setFromEuler(e);
      // A gentle sag towards the middle of the span.
      const sag = DECK_SAG * (1 - ((x - cx) / halfLength) ** 2);
      m.compose(
        new THREE.Vector3(
          x + (rand() - 0.5) * 0.06,
          deckTop - sag - rand() * 0.025,
          z + (rand() - 0.5) * 0.22,
        ),
        q,
        new THREE.Vector3(0.9 + rand() * 0.18, 1, 0.93 + rand() * 0.12),
      );
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(tints[Math.floor(rand() * tints.length)]));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const deck = makeDeck(main);
  const gapDeck = makeDeck(gap);
  group.add(deck, gapDeck);

  // Stringers: two long sticks under the planks, plus their shadow-side darkening.
  const stringer = stickGeometry(halfLength * 2 + 0.6, 0.5, 0.22);
  stringer.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const mesh = new THREE.Mesh(stringer, woodMat);
    mesh.position.set(cx, deckTop - 0.16 - DECK_SAG * 0.6, z + s * (width / 2 - 0.35));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // ── posts ──
  // Posts only on the banks; the ropes sag across the whole span.
  const postXs = [cx - halfLength + 0.1, cx + halfLength - 0.1];
  const railY = deckTop + 1.25;
  const postTops: THREE.Vector3[][] = [[], []];
  for (const [side, s] of [-1, 1].entries()) {
    for (const px of postXs) {
      const pz = z + s * (width / 2 + 0.15);
      const ground = Math.min(heightAt(px, pz), WORLD.bedHeight + 0.2);
      const top = railY + 0.35 + rand() * 0.15;
      const h = top - ground;
      const r = 0.2 + rand() * 0.04;
      const geo = new THREE.CylinderGeometry(r * 0.92, r, h, 12, 4);
      // A little wobble so posts read as twigs, not dowels.
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        pos.setX(i, pos.getX(i) + Math.sin(y * 1.3 + px) * 0.025);
      }
      geo.computeVertexNormals();
      const post = new THREE.Mesh(geo, barkMat);
      post.position.set(px, ground + h / 2, pz);
      post.rotation.z = (rand() - 0.5) * 0.05;
      post.castShadow = true;
      post.receiveShadow = true;
      group.add(post);
      // Cut top, slightly paler (fresh wood).
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.85, r * 0.92, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: palette.plankLit, roughness: 0.85 }),
      );
      cap.position.set(px, top + 0.02, pz);
      group.add(cap);
      postTops[side].push(new THREE.Vector3(px, railY, pz));
    }
  }

  // ── ropes ──
  const ropeTex = ropeTexture();
  const ropeMat = new THREE.MeshStandardMaterial({ map: ropeTex, roughness: 0.95 });
  const ropeR = 0.055;
  // All ropes and lashings end up merged into a single mesh.
  const ropeParts: THREE.BufferGeometry[] = [];
  const addRope = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
    const curve = new SagCurve(a, b, sag);
    const len = a.distanceTo(b);
    const geo = new THREE.TubeGeometry(curve, Math.max(8, Math.ceil(len * 4)), ropeR, 6, false);
    // Repeat the twist pattern along the rope (in the UVs, so ropes can share one material).
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len * 3);
    ropeParts.push(geo);
  };
  const addRing = (geo: THREE.BufferGeometry, x: number, y: number, z: number, tilt: number) => {
    const g = geo.clone();
    g.rotateZ(tilt);
    g.translate(x, y, z);
    ropeParts.push(g);
  };
  const lashing = new THREE.TorusGeometry(0.24, 0.06, 6, 16);
  lashing.rotateX(Math.PI / 2);
  for (const tops of postTops) {
    for (let i = 0; i < tops.length - 1; i++) {
      const a = tops[i];
      const b = tops[i + 1];
      addRope(a, b, 0.1 + a.distanceTo(b) * 0.028);
    }
    for (const t of tops) {
      for (const dy of [0, -0.12]) {
        addRing(lashing, t.x, t.y + dy, t.z, (rand() - 0.5) * 0.3);
      }
    }
    // Guy ropes from the end posts down to little stakes on the banks.
    for (const [end, dir] of [
      [tops[0], -1],
      [tops[tops.length - 1], 1],
    ] as const) {
      const sx = end.x + dir * 1.9;
      const sz = end.z + Math.sign(end.z - z) * 0.5;
      const sy = heightAt(sx, sz);
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.9, 8), barkMat);
      stake.position.set(sx, sy + 0.3, sz);
      stake.rotation.z = -dir * 0.25;
      stake.castShadow = true;
      group.add(stake);
      addRope(end, new THREE.Vector3(sx, sy + 0.62, sz), 0.08);
      const small = new THREE.TorusGeometry(0.14, 0.05, 6, 12);
      small.rotateX(Math.PI / 2);
      addRing(small, sx, sy + 0.58, sz, 0);
    }
  }

  const ropes = new THREE.Mesh(mergeGeometries(ropeParts)!, ropeMat);
  ropes.castShadow = true;
  ropes.receiveShadow = true;
  group.add(ropes);

  return {
    group,
    setFixed(fixed) {
      gapDeck.visible = fixed;
    },
  };
}
