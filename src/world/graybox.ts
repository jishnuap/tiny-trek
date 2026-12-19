/**
 * Graybox landmarks for all five areas: simple shapes with matching colliders.
 * Positions come from layout.ts; M4 replaces these meshes with the real art.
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
import { createPotGeometry, POT_PROFILE_RADIUS } from './pot';

type Vec3 = [number, number, number];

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

  /**
   * Gate wall: an exact collider from `bottom` to `top` plus a visual whose top sits just
   * under the terrain surface (so the terrain draws the walkable top, the wall the cliff).
   */
  wallBox(
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    bottom: number,
    top: number,
    color: string,
  ): void {
    const cx = (xMin + xMax) / 2;
    const cz = (zMin + zMax) / 2;
    const w = xMax - xMin;
    const d = zMax - zMin;
    this.physics.addBox(
      new THREE.Vector3(cx, (top + bottom) / 2, cz),
      new THREE.Vector3(w / 2, (top - bottom) / 2, d / 2),
    );
    const vis = top - 0.06;
    this.box([cx, (vis + bottom) / 2, cz], [w, vis - bottom, d], { color, collider: false });
  }

  wallCylinder(
    x: number,
    z: number,
    radius: number,
    bottom: number,
    top: number,
    color: string,
  ): void {
    this.physics.addCylinder(
      new THREE.Vector3(x, (top + bottom) / 2, z),
      (top - bottom) / 2,
      radius,
    );
    // Open tube a hair above the level: it hides the terrain grid's sawtooth at the cliff lip
    // without capping (and recolouring) the terrace top.
    this.cylinder(x, z, bottom, top + 0.03 - bottom, radius, {
      color,
      collider: false,
      segments: 96,
      openEnded: true,
    });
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
}

export function buildGraybox(physics: Physics): { group: THREE.Group; handles: GrayboxHandles } {
  const b = new StaticBuilder(physics);
  buildBounds(b);
  buildTreehouse(b);
  buildPebblePath(b);
  const bridge = buildStream(b, physics);
  buildMushroomHill(b);
  buildPotPeaks(b);
  const nightLights = [
    b.material(palette.fairyLight, palette.fairyLight),
    b.material(palette.windowGlow, palette.windowGlow),
  ];
  b.bake();
  return { group: b.group, handles: Object.assign(bridge, { nightLights }) };
}

// ───────────────────────────── bounds ─────────────────────────────

function buildBounds(b: StaticBuilder): void {
  // Wooden fence along the back, posts every 12 units.
  const fenceZ = -HALF - 2;
  b.box([0, 20, fenceZ], [HALF * 2 + 80, 44, 1.2], { color: palette.fence });
  for (let x = -HALF - 36; x <= HALF + 36; x += 12) {
    b.box([x, 22, fenceZ + 0.9], [2.2, 48, 1], { color: palette.wood, collider: false });
  }
  // Invisible walls on the other three sides.
  const wall = { color: '#000000', visible: false, castShadow: false };
  b.box([-HALF - 1, 40, 0], [2, 120, HALF * 2 + 10], wall);
  b.box([HALF + 1, 40, 0], [2, 120, HALF * 2 + 10], wall);
  b.box([0, 40, HALF + 1], [HALF * 2 + 10, 120, 2], wall);
}

// ───────────────────────────── treehouse hollow ─────────────────────────────

function buildTreehouse(b: StaticBuilder): void {
  b.cylinder(TREE.x, TREE.z, -2, TREE.height, TREE.radius, { color: palette.bark, segments: 40 });
  // Canopy (scenery only).
  for (const [dx, dy, dz, r] of [
    [0, 95, 0, 45],
    [-30, 85, 20, 30],
    [35, 88, 10, 32],
    [5, 82, 40, 28],
  ]) {
    b.sphere([TREE.x + dx, dy, TREE.z + dz], r, {
      color: palette.grassBlade,
      collider: false,
      castShadow: false,
    });
  }

  // Roots radiating from the trunk: sloped wedges you can walk up a little.
  const rootAngles = [0.25, 1.1, 2.0, 2.7, 3.6];
  for (const a of rootAngles) {
    const len = 26;
    const cx = TREE.x + Math.cos(a) * (TREE.radius + len / 2 - 6);
    const cz = TREE.z + Math.sin(a) * (TREE.radius + len / 2 - 6);
    b.box([cx, 1.2, cz], [5, 4, len], {
      color: palette.barkShade,
      rotation: new THREE.Euler(0.14, Math.atan2(Math.cos(a), Math.sin(a)), 0, 'YXZ'),
    });
  }

  // Porch platform.
  const pw = PORCH.xMax - PORCH.xMin;
  const pd = PORCH.zMax - PORCH.zMin;
  const bottom = -1;
  b.box(
    [(PORCH.xMin + PORCH.xMax) / 2, (PORCH.top + bottom) / 2, (PORCH.zMin + PORCH.zMax) / 2],
    [pw, PORCH.top - bottom, pd],
    {
      color: palette.wood,
    },
  );

  // Cabin with a roof and a door facing the stairs.
  const ch = CABIN.height;
  const cw = CABIN.xMax - CABIN.xMin;
  const cd = CABIN.zMax - CABIN.zMin;
  const cx = (CABIN.xMin + CABIN.xMax) / 2;
  const cz = (CABIN.zMin + CABIN.zMax) / 2;
  b.box([cx, PORCH.top + ch / 2, cz], [cw, ch, cd], { color: palette.plankLit });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(cw * 0.85, 4, 4), b.material('#b5653a'));
  roof.position.set(cx, PORCH.top + ch + 2, cz);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  b.group.add(roof);
  b.box([cx, PORCH.top + 1.4, CABIN.zMax + 0.06], [2, 2.8, 0.12], {
    color: '#c94f3d',
    collider: false,
  });
  // Button windows.
  for (const dx of [-2.6, 2.6]) {
    b.sphere([cx + dx, PORCH.top + 3.6, CABIN.zMax + 0.05], 0.7, {
      color: palette.windowGlow,
      emissive: palette.windowGlow,
      collider: false,
      scaleY: 1,
    });
  }
  // Porch railing on the open sides (not the stair opening).
  const rail = { color: palette.wood, castShadow: true };
  b.box([PORCH.xMin + 0.2, PORCH.top + 0.6, (PORCH.zMin + PORCH.zMax) / 2], [0.3, 1.2, pd], rail);
  b.box([PORCH.xMax - 0.2, PORCH.top + 0.6, (PORCH.zMin + PORCH.zMax) / 2], [0.3, 1.2, pd], rail);
  b.box([PORCH.xMin + 3, PORCH.top + 0.6, PORCH.zMax - 0.2], [6, 1.2, 0.3], rail);
  b.box([PORCH.xMax - 3, PORCH.top + 0.6, PORCH.zMax - 0.2], [6, 1.2, 0.3], rail);

  // Bark-step stairs down to the ground (solid blocks).
  for (let i = 0; i < STAIRS.count; i++) {
    const top = STAIRS.rise * (i + 1);
    const z = STAIRS.zTop + STAIRS.run * (STAIRS.count - 1 - i) + STAIRS.run / 2;
    b.box([STAIRS.x, (top - 1.5) / 2, z], [STAIRS.width, top + 1.5, STAIRS.run], {
      color: i % 2 ? palette.bark : palette.barkShade,
    });
  }

  // Fairy-light posts marking home (glow only).
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    b.sphere(
      [PORCH.xMin + t * pw, PORCH.top + ch + 0.6 - Math.sin(t * Math.PI) * 1.2, PORCH.zMax + 0.4],
      0.18,
      {
        color: palette.fairyLight,
        emissive: palette.fairyLight,
        collider: false,
        castShadow: false,
      },
    );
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
  const geo = rockGeometry({ seed: 11, moss: 0.1, detail: 4, color: '#b9ad97' });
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
  const wall = { color: palette.barkShade };
  b.box([x, g + height / 2, z - width / 2 - 0.6], [depth, height + 1, 1.2], wall);
  b.box([x, g + height / 2, z + width / 2 + 0.6], [depth, height + 1, 1.2], wall);
  b.box([x - depth / 2 - 0.6, g + height / 2, z], [1.2, height + 1, width + 2.4], wall);
  b.box([x, g + height + 0.9, z], [depth + 2.4, 1.8, width + 2.4], { color: palette.bark });
}

// ───────────────────────────── twinkle stream ─────────────────────────────

function buildStream(b: StaticBuilder, physics: Physics): Omit<GrayboxHandles, 'nightLights'> {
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
  const handles: Omit<GrayboxHandles, 'nightLights'> = {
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

function mushroom(
  b: StaticBuilder,
  x: number,
  z: number,
  top: number,
  capR: number,
  color: string,
): void {
  const ground = heightAt(x, z);
  const capH = Math.min(0.9, capR * 0.45);
  const stemTop = top - capH * 0.6;
  b.cylinder(x, z, ground - 0.3, stemTop - ground + 0.3, capR * 0.32, {
    color: palette.mushroomStem,
    collider: true,
  });
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(capR, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    b.material(color),
  );
  cap.scale.y = capH / capR;
  cap.position.set(x, top - capH, z);
  cap.castShadow = cap.receiveShadow = true;
  b.group.add(cap);
  // Flat walkable top at exactly `top`.
  b.cylinder(x, z, top - 0.3, 0.3, capR * 0.85, { color, visible: false, castShadow: false });
}

function buildMushroomHill(b: StaticBuilder): void {
  // Terrace cliffs: vertical walls at exactly each edge radius.
  MUSHROOM_HILL.edges.forEach((R, i) => {
    b.wallCylinder(
      MUSHROOM_HILL.cx,
      MUSHROOM_HILL.cz,
      R,
      -2,
      MUSHROOM_HILL.step * (i + 1),
      palette.soil,
    );
  });
  // Ridge from the hilltop to the Pot Peaks ledge.
  b.wallBox(
    RIDGE.cx - RIDGE.halfWidth,
    RIDGE.cx + RIDGE.halfWidth,
    RIDGE.zMin,
    RIDGE.zMax,
    -2,
    RIDGE.height,
    palette.soil,
  );

  MUSHROOMS.forEach((m, i) =>
    mushroom(
      b,
      m.x,
      m.z,
      m.top,
      MUSHROOM_CAP_RADIUS,
      i % 2 ? palette.mushroomTan : palette.mushroomRedBase,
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
      mushroom(
        b,
        x,
        z,
        heightAt(x, z) + 0.9,
        0.7,
        k % 2 ? palette.mushroomRedBase : palette.mushroomTan,
      );
    }
  });
}

// ───────────────────────────── pot peaks ─────────────────────────────

function buildPotPeaks(b: StaticBuilder): void {
  b.wallBox(
    PLATEAU.xMin,
    PLATEAU.xMax,
    PLATEAU.zMin,
    PLATEAU.zMax,
    -2,
    PLATEAU.height,
    palette.soil,
  );

  for (const p of POTS) {
    const geo = createPotGeometry(p.radius, p.height, 40);
    const mesh = new THREE.Mesh(geo, b.material(palette.terracotta));
    mesh.position.set(p.x, p.base, p.z);
    mesh.castShadow = mesh.receiveShadow = true;
    b.group.add(mesh);
    // Moss filled to the brim; collider is a solid cylinder up to the rim.
    b.cylinder(p.x, p.z, p.base + p.height - 0.12, 0.12, p.radius * (0.96 / POT_PROFILE_RADIUS), {
      color: palette.moss,
      collider: false,
    });
    b.cylinder(p.x, p.z, p.base, p.height, p.radius, {
      color: palette.terracotta,
      visible: false,
      castShadow: false,
    });
  }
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

  for (const [p0, p1] of RAMPS) b.ramp(p0, p1, 3.0, 0.3, { color: '#e9d3a6' });
  for (const s of SPOOLS) {
    b.cylinder(s.x, s.z, s.base, s.height, s.radius, { color: palette.wood });
    b.cylinder(s.x, s.z, s.base, 0.2, s.radius * 1.25, {
      color: palette.plankLit,
      collider: false,
    });
    b.cylinder(s.x, s.z, s.base + s.height - 0.2, 0.2, s.radius * 1.25, {
      color: palette.plankLit,
      collider: false,
    });
  }

  // Tipped pot lying on its side: a walk-in tunnel (opening faces east). Sunk slightly so the lip is a small step.
  const { x, z, radius, length } = TUNNEL_POT;
  const geo = createPotGeometry(radius, length, 40);
  geo.rotateZ(-Math.PI / 2);
  geo.translate(x - length / 2, PLATEAU.height + radius - 0.4, z);
  b.trimesh(geo, { color: palette.terracotta });
}
