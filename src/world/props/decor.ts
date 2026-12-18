/**
 * Treehouse decorations on the porch, unlocked by stars (content/decor.ts), and the star
 * mobile, which gains a little star for every star she finds. All built in code.
 */
import * as THREE from 'three';
import { mergeParts, type Part } from './merge';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { palette } from '../../render/palette';
import { CABIN, PORCH } from '../layout';

const TOP = PORCH.top;
const FRONT = CABIN.zMax; // the cabin's front wall (faces the stairs)
const CX = (CABIN.xMin + CABIN.xMax) / 2;

function mat(color: string, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts });
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function starShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** Things that glow at night (lamp bulbs, fairy bulbs): brightened by `update`. */
interface Glow {
  material: THREE.MeshStandardMaterial;
  base: number;
}

function makeRug(): THREE.Object3D {
  const tex = canvasTexture(256, 192, (g) => {
    const stripes = ['#c8563f', '#e9b44c', '#6f9a54', '#4f7aa0', '#e9b44c', '#c8563f'];
    stripes.forEach((c, i) => {
      g.fillStyle = c;
      g.fillRect(0, (i * 192) / stripes.length, 256, 192 / stripes.length + 1);
    });
    g.strokeStyle = '#fbf3e2';
    g.lineWidth = 6;
    g.strokeRect(10, 10, 236, 172);
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(5, 0.06, 3.6), mat('#ffffff', { map: tex }));
  rug.position.set(CX, TOP + 0.03, FRONT + 3.6);
  rug.receiveShadow = true;
  return rug;
}

function makeCurtains(): THREE.Object3D {
  const g = new THREE.Group();
  const leaf = mat('#5f8a3a', { side: THREE.DoubleSide });
  const parts: THREE.BufferGeometry[] = [];
  for (const wx of [-2.6, 2.6]) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const leafGeo = new THREE.CircleGeometry(0.5, 12).scale(0.55, 1, 1);
        leafGeo.rotateZ(side * (0.25 + k * 0.15));
        leafGeo.translate(CX + wx + side * (0.75 + k * 0.08), TOP + 4.1 - k * 0.42, FRONT + 0.12);
        parts.push(leafGeo);
      }
    }
    // A little vine over the top of each window.
    const vine = new THREE.TorusGeometry(0.85, 0.06, 6, 16, Math.PI).toNonIndexed();
    vine.translate(CX + wx, TOP + 3.65, FRONT + 0.1);
    parts.push(vine);
  }
  g.add(new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), leaf));
  return g;
}

function makeButtonLamp(glows: Glow[]): THREE.Object3D {
  const g = new THREE.Group();
  g.position.set(PORCH.xMin + 1.4, TOP, PORCH.zMax - 2.2);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 8), mat(palette.bark));
  stick.position.y = 1.15;
  stick.castShadow = true;
  g.add(stick);
  // The shade: a big blue sewing button with four holes.
  const tex = canvasTexture(128, 128, (c) => {
    c.fillStyle = '#4f7aa0';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#2f4f6e';
    for (const [x, y] of [
      [48, 48],
      [80, 48],
      [48, 80],
      [80, 80],
    ]) {
      c.beginPath();
      c.arc(x, y, 9, 0, Math.PI * 2);
      c.fill();
    }
  });
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 0.16, 28),
    mat('#ffffff', { map: tex }),
  );
  shade.position.y = 2.45;
  shade.castShadow = true;
  g.add(shade);
  const bulbMat = mat(palette.fairyLight, { emissive: palette.fairyLight, emissiveIntensity: 1 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), bulbMat);
  bulb.position.y = 2.2;
  g.add(bulb);
  glows.push({ material: bulbMat, base: 1 });
  return g;
}

function makePainting(): THREE.Object3D {
  const tex = canvasTexture(160, 120, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 120);
    sky.addColorStop(0, '#9fc4d8');
    sky.addColorStop(1, '#f3d9a0');
    c.fillStyle = sky;
    c.fillRect(0, 0, 160, 120);
    c.fillStyle = '#7d9b4a';
    c.beginPath();
    c.ellipse(60, 130, 110, 50, 0, 0, Math.PI * 2);
    c.fill();
    // A tiny treehouse and a snail.
    c.fillStyle = '#6b4a30';
    c.fillRect(100, 40, 10, 50);
    c.fillStyle = '#cfac80';
    c.fillRect(88, 34, 34, 20);
    c.fillStyle = '#b5653a';
    c.beginPath();
    c.moveTo(84, 36);
    c.lineTo(105, 18);
    c.lineTo(126, 36);
    c.fill();
    c.fillStyle = '#d98b4f';
    c.beginPath();
    c.arc(40, 96, 10, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fce489';
    c.beginPath();
    c.arc(140, 18, 8, 0, Math.PI * 2);
    c.fill();
  });
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 0.1), mat('#8a5a34'));
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.1), mat('#ffffff', { map: tex }));
  pic.position.z = 0.056;
  g.add(frame, pic);
  g.position.set(CX + 2.6, TOP + 1.7, FRONT + 0.08);
  return g;
}

function makePottedClover(): THREE.Object3D {
  const parts: Part[] = [
    [new THREE.CylinderGeometry(0.45, 0.32, 0.7, 16).translate(0, 0.35, 0), palette.terracotta],
  ];
  const m = new THREE.Matrix4();
  for (let s = 0; s < 3; s++) {
    // Each stem leans out from the pot; three heart leaves on top.
    const stem = new THREE.Matrix4()
      .makeTranslation(0, 0.7, 0)
      .multiply(new THREE.Matrix4().makeRotationY((s / 3) * Math.PI * 2))
      .multiply(new THREE.Matrix4().makeRotationZ(0.25));
    parts.push([
      new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5).translate(0, 0.45, 0).applyMatrix4(stem),
      palette.clover,
    ]);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      m.makeRotationX(-Math.PI / 2).setPosition(Math.cos(a) * 0.22, 0.92, Math.sin(a) * 0.22);
      parts.push([
        new THREE.CircleGeometry(0.28, 12).applyMatrix4(m).applyMatrix4(stem),
        palette.clover,
      ]);
    }
  }
  const mesh = mergeParts(parts, { side: THREE.DoubleSide, shadowSide: THREE.FrontSide });
  mesh.position.set(PORCH.xMax - 1.4, TOP, PORCH.zMax - 2);
  return mesh;
}

function makeColourLights(): THREE.Object3D {
  // A second string along the front railing, in every colour (not over the stair gap).
  const colours = ['#ff7a7a', '#ffd27a', '#8be38b', '#7ac4ff', '#d49bff'];
  // Unlit and over-bright (HDR) so each bulb blooms in its own colour.
  const white = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2) });
  const spots: [number, number][] = [];
  for (const [x0, x1] of [
    [PORCH.xMin + 0.3, PORCH.xMin + 6],
    [PORCH.xMax - 6, PORCH.xMax - 0.3],
  ]) {
    for (let k = 0; k <= 7; k++)
      spots.push([x0 + (x1 - x0) * (k / 7), Math.sin((k / 7) * Math.PI)]);
  }
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 6), white, spots.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  spots.forEach(([x, sag], i) => {
    bulbs.setMatrixAt(i, m.makeTranslation(x, TOP + 1.25 - sag * 0.35, PORCH.zMax - 0.2));
    bulbs.setColorAt(i, c.set(colours[i % colours.length]));
  });
  return bulbs;
}

function makeStarPillow(): THREE.Object3D {
  const geo = new THREE.ExtrudeGeometry(starShape(0.6, 0.3), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat(palette.starGold, { roughness: 0.95 }));
  m.position.set(CX - 1.2, TOP + 0.16, FRONT + 3.4);
  m.rotation.y = 0.3;
  m.castShadow = true;
  return m;
}

const MOBILE_SLOTS = 24;

/** Star mobile hanging over the porch: one little star per star found (two instanced meshes). */
class StarMobile {
  readonly group = new THREE.Group();
  private readonly spinner = new THREE.Group();
  private readonly stars: THREE.InstancedMesh;
  private readonly threads: THREE.InstancedMesh;
  private readonly starMat: THREE.MeshStandardMaterial;
  private readonly slots: { x: number; y: number; z: number; drop: number; a: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly sc = new THREE.Vector3();
  private shown = 0;
  private complete = false;

  constructor() {
    this.group.position.set(CX + 4.2, TOP + 5.4, FRONT + 4);
    const wood = mat(palette.bark);
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 4), wood);
    hang.position.y = 0.6;
    this.group.add(hang, this.spinner);
    const hoops = [
      new THREE.TorusGeometry(0.6, 0.035, 6, 32).rotateX(Math.PI / 2),
      new THREE.TorusGeometry(1.0, 0.035, 6, 32).rotateX(Math.PI / 2).translate(0, -0.5, 0),
    ];
    for (const h of hoops) this.spinner.add(new THREE.Mesh(h, wood));
    this.starMat = mat(palette.starGold, {
      emissive: palette.starGold,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    this.stars = new THREE.InstancedMesh(
      new THREE.ShapeGeometry(starShape(0.16, 0.07)),
      this.starMat,
      MOBILE_SLOTS,
    );
    this.threads = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.006, 0.006, 1, 3),
      new THREE.MeshBasicMaterial({ color: '#efe2c8' }),
      MOBILE_SLOTS,
    );
    // Instances move (they spin), so give both a fixed bound around the hoops.
    for (const im of [this.stars, this.threads]) {
      im.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.8, 0), 2);
    }
    this.spinner.add(this.stars, this.threads);
    for (let i = 0; i < MOBILE_SLOTS; i++) {
      const inner = i < 8;
      const r = inner ? 0.6 : 1.0;
      const n = inner ? 8 : 16;
      const a = ((inner ? i : i - 8) / n) * Math.PI * 2;
      const drop = 0.35 + ((i * 7) % 5) * 0.12;
      this.slots.push({ x: Math.cos(a) * r, y: inner ? 0 : -0.5, z: Math.sin(a) * r, drop, a });
    }
    this.setStars(0);
  }

  setStars(n: number): void {
    this.shown = Math.min(n, MOBILE_SLOTS);
    this.stars.count = this.threads.count = this.shown;
    for (let i = 0; i < this.shown; i++) {
      const s = this.slots[i];
      this.m.compose(
        this.p.set(s.x, s.y - s.drop / 2, s.z),
        this.q.identity(),
        this.sc.set(1, s.drop, 1),
      );
      this.threads.setMatrixAt(i, this.m);
    }
    this.threads.instanceMatrix.needsUpdate = true;
  }

  setComplete(on: boolean): void {
    this.complete = on;
  }

  update(dt: number, time: number, night: number): void {
    this.spinner.rotation.y += dt * (this.complete ? 0.5 : 0.15);
    this.starMat.emissiveIntensity = (this.complete ? 1.2 : 0.25) + night * 0.8;
    for (let i = 0; i < this.shown; i++) {
      const s = this.slots[i];
      this.e.set(0, s.a + time * (0.8 + (i % 3) * 0.3), 0);
      this.m.compose(
        this.p.set(s.x, s.y - s.drop - 0.12, s.z),
        this.q.setFromEuler(this.e),
        this.sc.set(1, 1, 1),
      );
      this.stars.setMatrixAt(i, this.m);
    }
    this.stars.instanceMatrix.needsUpdate = true;
  }
}

/** Decoration ids from content/decor.ts mapped to porch props. */
export class TreehouseDecor {
  readonly group = new THREE.Group();
  readonly mobile = new StarMobile();
  private readonly props = new Map<string, THREE.Object3D>();
  private readonly glows: Glow[] = [];
  private readonly pop = new Map<string, number>();

  constructor() {
    this.group.name = 'decor';
    const add = (id: string, o: THREE.Object3D) => {
      o.visible = false;
      this.props.set(id, o);
      this.group.add(o);
    };
    add('rug', makeRug());
    add('leafCurtains', makeCurtains());
    const lamp = makeButtonLamp(this.glows);
    add('buttonLamp', lamp);
    add('painting', makePainting());
    add('pottedClover', makePottedClover());
    add('fairyColour', makeColourLights());
    add('starPillow', makeStarPillow());
    this.group.add(this.mobile.group);
  }

  /** World position of a decoration (for sparkles when it appears). */
  where(id: string, out: THREE.Vector3): THREE.Vector3 {
    if (id === 'starMobile') return this.mobile.group.getWorldPosition(out);
    const o = this.props.get(id);
    if (!o) return out.set(CX, TOP + 1, FRONT + 3);
    const box = new THREE.Box3().setFromObject(o, true);
    return box.isEmpty() ? o.getWorldPosition(out) : box.getCenter(out);
  }

  /** Shows the unlocked ones; `fresh` pop in with a little bounce. */
  setUnlocked(ids: readonly string[], fresh: readonly string[] = []): void {
    for (const [id, o] of this.props) {
      o.visible = ids.includes(id);
      if (fresh.includes(id)) {
        this.pop.set(id, 0);
        o.scale.setScalar(0.01);
      }
    }
    this.mobile.setComplete(ids.includes('starMobile'));
  }

  update(dt: number, time: number, night: number): void {
    for (const [id, t] of this.pop) {
      const nt = t + dt / 0.6;
      const o = this.props.get(id)!;
      // Pop: 0 → overshoot → 1.
      const s = nt >= 1 ? 1 : Math.sin(nt * Math.PI * 0.75) / Math.sin(Math.PI * 0.75);
      o.scale.setScalar(Math.max(0.01, s));
      if (nt >= 1) this.pop.delete(id);
      else this.pop.set(id, nt);
    }
    for (const g of this.glows) g.material.emissiveIntensity = g.base * (1 + night * 1.8);
    this.mobile.update(dt, time, night);
  }
}
