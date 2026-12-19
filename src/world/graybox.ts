/**
 * The garden's solid things: colliders for all five areas, at the positions in layout.ts, and
 * the plainest scenery (fence, ramps, spools). Most are invisible here (HIDDEN); what she sees
 * is built in areas/ and props/.
 */
import * as THREE from 'three';
import type { Collider, Physics } from '../core/physics';
import { palette } from '../render/palette';
import {
  BRIDGE,
  CABIN,
  CLOVER_PADS,
  HALF,
  heightAt,
  MUSHROOM_CAP_RADIUS,
  MUSHROOM_HILL,
  MUSHROOMS,
  PATH_POINTS,
  PLATEAU,
  PORCH,
  POTS,
  RIDGE,
  RAMPS,
  ROOT_HOLLOW,
  SPOOLS,
  STAIRS,
  TREE,
  TUNNEL_POT,
  WORLD,
} from './layout';
import { mergeStatic } from './props/merge';
import { getRockMaterial, rockGeometry } from './props/rocks';
import { CLUTTER_COLLIDERS, createTreehouse, ROOTS, TOADSTOOLS } from './areas/treehouse';
import { createHollow, stumpRoots } from './areas/hollow';
import { createCliffs } from './props/cliffs';
import { createFence } from './props/fence';
import { Bag, painted } from './props/kit';
import { addMushroom, type MushroomStyle } from './props/mushrooms';
import type { TextureLibrary } from '../render/textures';
import { createPotGeometry } from './pot';

type Vec3 = [number, number, number];

/** A collider whose looks are built elsewhere. */
const HIDDEN = { color: '#000000', visible: false, castShadow: false } as const;

interface ShapeOptions {
  color: string;
  collider?: boolean;
  visible?: boolean;
  castShadow?: boolean;
  emissive?: string;
}

/** Adds meshes to a group and matching colliders to the physics world. */
export class StaticBuilder {
  readonly group = new THREE.Group();
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();

  constructor(private readonly physics: Physics) {
    this.group.name = 'graybox';
  }

  material(color: string, emissive?: string): THREE.MeshStandardMaterial {
    const key = `${color}|${emissive ?? ''}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 });
      if (emissive) {
        m.emissive = new THREE.Color(emissive);
        m.emissiveIntensity = 1.5;
      }
      this.materials.set(key, m);
    }
    return m;
  }

  /** Everything is built: bake it into a few meshes. Glowing materials stay adjustable. */
  bake(): void {
    const plain = [...this.materials].filter(([key]) => key.endsWith('|')).map(([, m]) => m);
    mergeStatic(this.group, { plain: new Set(plain) });
  }

  private finish(mesh: THREE.Mesh, o: ShapeOptions): THREE.Mesh {
    mesh.visible = o.visible ?? true;
    mesh.castShadow = o.castShadow ?? true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  box(
    center: Vec3,
    size: Vec3,
    o: ShapeOptions & { rotation?: THREE.Euler },
  ): { mesh: THREE.Mesh; collider?: Collider } {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), this.material(o.color, o.emissive));
    mesh.position.set(...center);
    if (o.rotation) mesh.rotation.copy(o.rotation);
    this.finish(mesh, o);
    let collider: Collider | undefined;
    if (o.collider ?? true) {
      const q = o.rotation ? new THREE.Quaternion().setFromEuler(o.rotation) : undefined;
      collider = this.physics.addBox(
        new THREE.Vector3(...center),
        new THREE.Vector3(size[0] / 2, size[1] / 2, size[2] / 2),
        q,
      );
    }
    return { mesh, collider };
  }

  /** Vertical cylinder from y = base to base + height. */
  cylinder(
    x: number,
    z: number,
    base: number,
    height: number,
    radius: number,
    o: ShapeOptions & { segments?: number; openEnded?: boolean },
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, o.segments ?? 24, 1, o.openEnded),
      this.material(o.color, o.emissive),
    );
    mesh.position.set(x, base + height / 2, z);
    this.finish(mesh, o);
    if (o.collider ?? true) this.physics.addCylinder(mesh.position, height / 2, radius);
    return mesh;
  }

  sphere(center: Vec3, radius: number, o: ShapeOptions & { scaleY?: number }): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 24, 16),
      this.material(o.color, o.emissive),
    );
    mesh.position.set(...center);
    mesh.scale.y = o.scaleY ?? 1;
    this.finish(mesh, o);
    if (o.collider ?? true) this.physics.addBall(mesh.position, radius);
    return mesh;
  }

  /** Gate wall from `bottom` to `top` (the cliff she sees is in props/cliffs.ts). */
  wallBox(
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    bottom: number,
    top: number,
  ): void {
    this.physics.addBox(
      new THREE.Vector3((xMin + xMax) / 2, (top + bottom) / 2, (zMin + zMax) / 2),
      new THREE.Vector3((xMax - xMin) / 2, (top - bottom) / 2, (zMax - zMin) / 2),
    );
  }

  wallCylinder(x: number, z: number, radius: number, bottom: number, top: number): void {
    this.physics.addCylinder(
      new THREE.Vector3(x, (top + bottom) / 2, z),
      (top - bottom) / 2,
      radius,
    );
  }

  /** Arbitrary mesh in world space with a trimesh collider. */
  trimesh(geometry: THREE.BufferGeometry, o: ShapeOptions): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, this.material(o.color, o.emissive));
    this.finish(mesh, o);
    if (o.collider ?? true) this.physics.addTrimesh(geometry);
    return mesh;
  }

  /** A sloped plank whose top surface runs from p0 to p1. */
  ramp(p0: Vec3, p1: Vec3, width: number, thickness: number, o: ShapeOptions): void {
    const a = new THREE.Vector3(...p0);
    const b = new THREE.Vector3(...p1);
    const d = b.clone().sub(a);
    const horiz = Math.hypot(d.x, d.z);
    const length = d.length();
    const rotation = new THREE.Euler(-Math.atan2(d.y, horiz), Math.atan2(d.x, d.z), 0, 'YXZ');
    // Drop the centre by half the thickness along the plank's local up.
    const up = new THREE.Vector3(0, 1, 0).applyEuler(rotation);
    const center = a
      .add(b)
      .multiplyScalar(0.5)
      .addScaledVector(up, -thickness / 2);
    this.box([center.x, center.y, center.z], [width, thickness, length + 0.4], { ...o, rotation });
  }
}

export interface GrayboxHandles {
  setBridgeFixed(fixed: boolean): void;
  readonly bridgeFixed: boolean;
  /** Calls back now and whenever the bridge is fixed or broken again. */
  onBridgeFixed(listener: (fixed: boolean) => void): void;
  /** Fairy lights and window glow: brightened as evening comes. */
  readonly nightLights: THREE.MeshStandardMaterial[];
  /** Leaves out small things too far away to make out. */
  cullFar(camera: THREE.Camera): void;
}

export function buildGraybox(
  physics: Physics,
  textures: TextureLibrary,
): { group: THREE.Group; handles: GrayboxHandles } {
  const b = new StaticBuilder(physics);
  buildBounds(b);
  buildTreehouse(b);
  buildPebblePath(b);
  const bridge = buildStream(b, physics);
  const mushrooms = buildMushroomHill(b);
  buildPotPeaks(b);
  const fairy = b.material(palette.fairyLight, palette.fairyLight);
  const window = b.material(palette.windowGlow, palette.windowGlow);
  const nightLights = [fairy, window];
  b.bake();
  b.group.add(
    createTreehouse(textures, { fairy, window }),
    createHollow(textures),
    createCliffs(),
    createFence(textures),
    mushrooms,
  );
  // Distance at which each bit of fine detail is lost in the haze anyway.
  const fine = new Map<string, number>([
    ['treehouse-paint', 120],
    ['toadstools', 110],
    ['hollow-paint', 75],
    ['hollow-glow', 75],
    ['hollow-pebbles', 60],
    ['pot-moss', 130],
  ]);
  const small: { mesh: THREE.Object3D; at: THREE.Vector3; reach: number }[] = [];
  b.group.traverse((o) => {
    const reach = fine.get(o.name);
    if (reach === undefined) return;
    const mesh = o as THREE.Mesh;
    mesh.geometry.computeBoundingSphere();
    const ball = (mesh as THREE.InstancedMesh).boundingSphere ?? mesh.geometry.boundingSphere!;
    small.push({ mesh, at: ball.center, reach: reach + ball.radius });
  });
  const cullFar = (camera: THREE.Camera) => {
    for (const s of small) {
      s.mesh.visible = camera.position.distanceTo(s.at) < s.reach;
    }
  };
  return { group: b.group, handles: Object.assign(bridge, { nightLights, cullFar }) };
}

// ───────────────────────────── bounds ─────────────────────────────

function buildBounds(b: StaticBuilder): void {
  // Wooden fence along the back (props/fence.ts).
  const fenceZ = -HALF - 2;
  b.box([0, 20, fenceZ], [HALF * 2 + 80, 44, 1.2], HIDDEN);
  // Invisible walls on the other three sides.
  const wall = { color: '#000000', visible: false, castShadow: false };
  b.box([-HALF - 1, 40, 0], [2, 120, HALF * 2 + 10], wall);
  b.box([HALF + 1, 40, 0], [2, 120, HALF * 2 + 10], wall);
  b.box([0, 40, HALF + 1], [HALF * 2 + 10, 120, 2], wall);
}

// ───────────────────────────── treehouse hollow ─────────────────────────────

function buildTreehouse(b: StaticBuilder): void {
  b.cylinder(TREE.x, TREE.z, -2, TREE.height, TREE.radius, HIDDEN);
  // Roots radiating from the trunk: sloped wedges you can walk up a little.
  for (const r of ROOTS) b.box(r.center, r.size, { ...HIDDEN, rotation: r.rotation });

  // Porch platform.
  const pw = PORCH.xMax - PORCH.xMin;
  const pd = PORCH.zMax - PORCH.zMin;
  const bottom = -1;
  b.box(
    [(PORCH.xMin + PORCH.xMax) / 2, (PORCH.top + bottom) / 2, (PORCH.zMin + PORCH.zMax) / 2],
    [pw, PORCH.top - bottom, pd],
    HIDDEN,
  );

  // Cabin.
  const ch = CABIN.height;
  b.box(
    [(CABIN.xMin + CABIN.xMax) / 2, PORCH.top + ch / 2, (CABIN.zMin + CABIN.zMax) / 2],
    [CABIN.xMax - CABIN.xMin, ch, CABIN.zMax - CABIN.zMin],
    HIDDEN,
  );
  // Porch railing on the open sides (not the stair opening).
  const y = PORCH.top + 0.6;
  b.box([PORCH.xMin + 0.2, y, (PORCH.zMin + PORCH.zMax) / 2], [0.3, 1.2, pd], HIDDEN);
  b.box([PORCH.xMax - 0.2, y, (PORCH.zMin + PORCH.zMax) / 2], [0.3, 1.2, pd], HIDDEN);
  b.box([PORCH.xMin + 3, y, PORCH.zMax - 0.2], [6, 1.2, 0.3], HIDDEN);
  b.box([PORCH.xMax - 3, y, PORCH.zMax - 0.2], [6, 1.2, 0.3], HIDDEN);

  // Bark-step stairs. An invisible slope just under the step edges lets her walk straight up;
  // the blocks below only fill in the sides. The top step is level with the porch.
  const { rise, run, count, zTop, width } = STAIRS;
  const dip = 0.1;
  for (let i = 0; i < count; i++) {
    const top = rise * (i + 1) - dip - 0.05;
    const z = zTop + run * (count - 1 - i) + run / 2;
    b.box([STAIRS.x, (top - 1.5) / 2, z], [width, top + 1.5, run], HIDDEN);
  }
  const slopeZ = (height: number) => zTop + run * (count + 1 - (height + dip) / rise);
  // Level from where the slope reaches porch height; any earlier and its edge would trip her.
  const level = slopeZ(PORCH.top) - zTop;
  b.box([STAIRS.x, PORCH.top - 0.25, zTop + level / 2], [width, 0.5, level], HIDDEN);
  // ramp() makes the plank 0.2 longer at each end; stop short so it ends flush with the porch.
  const end = PORCH.top - (0.2 * rise) / Math.hypot(rise, run);
  b.ramp([STAIRS.x, -0.5, slopeZ(-0.5)], [STAIRS.x, end, slopeZ(end)], width, 0.3, HIDDEN);
  for (const [x, z, r, h] of CLUTTER_COLLIDERS) b.cylinder(x, z, PORCH.top, h, r, HIDDEN);
  for (const [x, z, r, h] of TOADSTOOLS) {
    b.cylinder(x, z, heightAt(x, z) - 0.2, h * 0.7 + 0.2, r * 0.35, HIDDEN);
  }
}

// ───────────────────────────── pebble path ─────────────────────────────

function buildPebblePath(b: StaticBuilder): void {
  // Flagstones (visual only; the ground under them is already walkable).
  const stones: [number, number, number][] = [];
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < PATH_POINTS.length - 1; i++) {
    const [ax, az] = PATH_POINTS[i];
    const [bx, bz] = PATH_POINTS[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < len; d += 2.6) {
      const t = d / len;
      stones.push([
        ax + (bx - ax) * t + (rand() - 0.5) * 1.4,
        az + (bz - az) * t + (rand() - 0.5) * 1.4,
        0.8 + rand() * 0.5,
      ]);
    }
  }
  const geo = rockGeometry({ seed: 11, moss: 0.1, detail: 2, color: '#b9ad97' });
  const inst = new THREE.InstancedMesh(geo, getRockMaterial(), stones.length);
  const m = new THREE.Matrix4();
  stones.forEach(([x, z, r], i) => {
    m.compose(
      new THREE.Vector3(x, heightAt(x, z) - 0.02, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * Math.PI, 0)),
      new THREE.Vector3(r, 0.2, r * (0.75 + rand() * 0.3)),
    );
    inst.setMatrixAt(i, m);
  });
  inst.receiveShadow = true;
  b.group.add(inst);

  // Root hollow: a dark nook under a big root, open towards the path (east).
  const { x, z, width, height, depth } = ROOT_HOLLOW;
  const g = heightAt(x, z);
  const wall = HIDDEN;
  b.box([x, g + height / 2, z - width / 2 - 0.6], [depth, height + 1, 1.2], wall);
  b.box([x, g + height / 2, z + width / 2 + 0.6], [depth, height + 1, 1.2], wall);
  b.box([x - depth / 2 - 0.6, g + height / 2, z], [1.2, height + 1, width + 2.4], wall);
  b.box([x, g + height + 0.9, z], [depth + 2.4, 1.8, width + 2.4], wall);
  for (const root of stumpRoots()) b.trimesh(root, HIDDEN);
}

// ───────────────────────────── twinkle stream ─────────────────────────────

function buildStream(
  b: StaticBuilder,
  physics: Physics,
): Omit<GrayboxHandles, 'nightLights' | 'cullFar'> {
  // Visuals live in props/bridge.ts and areas/stream.ts; this builds the colliders only.
  const { cx, z, halfLength, width, deckTop, gapHalf } = BRIDGE;
  // Posts at both ends.
  for (const px of [cx - halfLength + 0.1, cx + halfLength - 0.1]) {
    for (const s of [-1, 1]) {
      b.cylinder(
        px,
        z + s * (width / 2 + 0.15),
        WORLD.bedHeight,
        deckTop - WORLD.bedHeight + 1.4,
        0.22,
        {
          color: '#000',
          visible: false,
          castShadow: false,
        },
      );
    }
  }
  for (const s of [-1, 1]) {
    // Invisible side walls keep little explorers on the deck.
    b.box([cx, deckTop + 0.8, z + s * (width / 2 + 0.25)], [halfLength * 2, 1.6, 0.2], {
      color: '#000',
      visible: false,
      castShadow: false,
    });
  }

  // Deck colliders: two halves while broken, one piece when fixed.
  const half = (x0: number, x1: number) =>
    physics.addBox(
      new THREE.Vector3((x0 + x1) / 2, deckTop - 0.15, z),
      new THREE.Vector3((x1 - x0) / 2, 0.15, width / 2),
    );
  let deck: Collider[] = [];
  let fixed = false;
  const listeners: ((f: boolean) => void)[] = [];
  const handles: Omit<GrayboxHandles, 'nightLights' | 'cullFar'> = {
    get bridgeFixed() {
      return fixed;
    },
    setBridgeFixed(f: boolean) {
      fixed = f;
      deck.forEach((c) => physics.remove(c));
      deck = f
        ? [half(cx - halfLength, cx + halfLength)]
        : [half(cx - halfLength, cx - gapHalf), half(cx + gapHalf, cx + halfLength)];
      listeners.forEach((l) => l(f));
    },
    onBridgeFixed(l: (f: boolean) => void) {
      listeners.push(l);
      l(fixed);
    },
  };
  handles.setBridgeFixed(false);

  // Clover pads near the west bank (visuals in areas/stream.ts).
  for (const [px, pz] of CLOVER_PADS) {
    b.cylinder(px, pz, WORLD.waterLevel - 0.1, 0.25, 1.3, {
      color: '#000',
      visible: false,
      castShadow: false,
    });
  }
  return handles;
}

// ───────────────────────────── mushroom hill ─────────────────────────────

/** Colliders for a toadstool, and its looks into `bag`. */
function mushroom(
  b: StaticBuilder,
  bag: Bag,
  x: number,
  z: number,
  top: number,
  radius: number,
  style: MushroomStyle,
  seed: number,
  detail: number,
): void {
  const ground = heightAt(x, z);
  const capH = Math.min(0.9, radius * 0.45);
  b.cylinder(x, z, ground - 0.3, top - capH * 0.6 - ground + 0.3, radius * 0.32, HIDDEN);
  // Flat walkable top at exactly `top`.
  b.cylinder(x, z, top - 0.3, 0.3, radius * 0.85, HIDDEN);
  addMushroom(bag, { x, y: ground, z, radius, height: top - ground, style, seed, detail });
}

function buildMushroomHill(b: StaticBuilder): THREE.Mesh {
  const bag = new Bag();
  // Terrace cliffs: vertical walls at exactly each edge radius.
  MUSHROOM_HILL.edges.forEach((R, i) => {
    b.wallCylinder(MUSHROOM_HILL.cx, MUSHROOM_HILL.cz, R, -2, MUSHROOM_HILL.step * (i + 1));
  });
  // Ridge from the hilltop to the Pot Peaks ledge.
  b.wallBox(
    RIDGE.cx - RIDGE.halfWidth,
    RIDGE.cx + RIDGE.halfWidth,
    RIDGE.zMin,
    RIDGE.zMax,
    -2,
    RIDGE.height,
  );

  MUSHROOMS.forEach((m, i) =>
    mushroom(
      b,
      bag,
      m.x,
      m.z,
      m.top,
      MUSHROOM_CAP_RADIUS,
      (['red', 'tan', 'red'] as const)[i % 3],
      i + 1,
      1,
    ),
  );

  // Decorative small mushrooms on terrace middles (kept away from edges so they never form a route).
  const { cx, cz, edges } = MUSHROOM_HILL;
  const rings = [(edges[0] + edges[1]) / 2, (edges[1] + edges[2]) / 2, edges[2] / 2];
  rings.forEach((r, ri) => {
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + ri;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const style = (['tan', 'red', 'brown'] as const)[(k + ri) % 3];
      mushroom(b, bag, x, z, heightAt(x, z) + 0.9, 0.7, style, k * 5 + ri, 0.4);
    }
  });
  return bag.mesh(painted, 'toadstools');
}

// ───────────────────────────── pot peaks ─────────────────────────────

function buildPotPeaks(b: StaticBuilder): void {
  b.wallBox(PLATEAU.xMin, PLATEAU.xMax, PLATEAU.zMin, PLATEAU.zMax, -2, PLATEAU.height);

  for (const p of POTS) b.cylinder(p.x, p.z, p.base, p.height, p.radius, HIDDEN);
  // Succulent on the top pot (goal marker).
  const top = POTS[2];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.4, 6), b.material('#7fae8a'));
    leaf.position.set(
      top.x + Math.cos(a) * 0.5,
      top.base + top.height + 0.6,
      top.z + Math.sin(a) * 0.5,
    );
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    b.group.add(leaf);
  }

  for (const [p0, p1] of RAMPS) b.ramp(p0, p1, 3.0, 0.3, HIDDEN);
  for (const s of SPOOLS) b.cylinder(s.x, s.z, s.base, s.height, s.radius, HIDDEN);

  // Tipped pot lying on its side: a walk-in tunnel (opening faces east). Sunk slightly so the lip is a small step.
  const { x, z, radius, length } = TUNNEL_POT;
  const geo = createPotGeometry(radius, length, 40);
  geo.rotateZ(-Math.PI / 2);
  geo.translate(x - length / 2, PLATEAU.height + radius - 0.4, z);
  b.trimesh(geo, HIDDEN);
}
