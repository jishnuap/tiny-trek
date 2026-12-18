/**
 * Look-dev reference shots. `?shot=stream` freezes the camera on a saved pose that matches a
 * concept render. In debug builds, `tinyTrek.capture('round1')` renders the four critic views
 * (overview, close-up, low angle, wireframe) and saves them under art/compare/<round>/.
 */
import * as THREE from 'three';

export interface ShotPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const SHOTS = {
  /** Matches concept_04: bridge across the stream, seen from the west bank. */
  stream: { position: [-17, 5.2, 106], target: [5, 0.2, 88], fov: 48 },
  /** Critic view 1: 3/4 overview of the stream area. */
  overview: { position: [-30, 21, 116], target: [4, 0, 84], fov: 48 },
  /** Critic view 2: close-up on materials at the west end of the bridge. */
  closeup: { position: [-11.5, 2.6, 96.5], target: [-7, 0.6, 90.5], fov: 45 },
  /** Critic view 3: low angle along the ground, checking contact with the ground. */
  low: { position: [-21, 0.55, 87], target: [-5, 0.5, 90.5], fov: 50 },
} satisfies Record<string, ShotPose>;

export type ShotName = keyof typeof SHOTS;

export function isShotName(s: string | null): s is ShotName {
  return s !== null && s in SHOTS;
}

export function shotFromUrl(): ShotName | null {
  const s = new URLSearchParams(window.location.search).get('shot');
  return isShotName(s) ? s : null;
}

export class ShotCamera {
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1500);
  active: ShotName | null = null;

  set(name: ShotName | null, aspect: number): void {
    this.active = name;
    if (!name) return;
    const p = SHOTS[name];
    this.camera.fov = p.fov;
    this.camera.aspect = aspect;
    this.camera.position.set(...p.position);
    this.camera.lookAt(...p.target);
    this.camera.updateProjectionMatrix();
  }
}

/** Temporarily renders every mesh as wireframe (keeps custom vertex shaders working). */
export function withWireframe(scene: THREE.Scene, draw: () => void): void {
  const touched: THREE.Material[] = [];
  const hidden: THREE.Object3D[] = [];
  const bg = scene.background;
  const fog = scene.fog;
  scene.traverse((o) => {
    if (o.name === 'sky' || o instanceof THREE.Points || o instanceof THREE.Sprite) {
      if (o.visible) hidden.push(o);
      o.visible = false;
      return;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const w = m as THREE.Material & { wireframe?: boolean };
      if (w.wireframe === false) {
        w.wireframe = true;
        touched.push(m);
      }
    }
  });
  scene.background = new THREE.Color('#0d1410');
  scene.fog = null;
  try {
    draw();
  } finally {
    for (const m of touched) (m as THREE.Material & { wireframe: boolean }).wireframe = false;
    for (const o of hidden) o.visible = true;
    scene.background = bg;
    scene.fog = fog;
  }
}

export async function saveCanvas(canvas: HTMLCanvasElement, name: string): Promise<string> {
  const res = await fetch(`/__shot?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    body: canvas.toDataURL('image/png'),
  });
  return res.text();
}
