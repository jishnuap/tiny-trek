/**
 * Lamps her lantern switches on: little glowing mushrooms (Mushroom Hill) and bell-flower
 * lamps (across the garden). Dull and closed while unlit; once lit they glow warm, with a
 * soft halo that gently breathes.
 */
import * as THREE from 'three';

export interface Lamp {
  readonly object: THREE.Group;
  /** Where the light sits (for sparkles), local to object. */
  readonly bulb: THREE.Vector3;
  setLit(lit: boolean, instant?: boolean): void;
  /** `night`: 0..1, how late it is (lit lamps glow brighter at dusk). */
  update(dt: number, time: number, night?: number): void;
}

let haloTex: THREE.Texture | null = null;
function haloTexture(): THREE.Texture {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,240,190,1)');
  grad.addColorStop(0.35, 'rgba(255,200,110,0.45)');
  grad.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  return haloTex;
}

function lamp(
  parts: THREE.Object3D[],
  glowMat: THREE.MeshStandardMaterial,
  bulb: THREE.Vector3,
  haloSize: number,
  litColor: string,
): Lamp {
  const object = new THREE.Group();
  for (const p of parts) object.add(p);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture(),
      color: litColor,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    }),
  );
  halo.position.copy(bulb);
  halo.scale.setScalar(haloSize);
  object.add(halo);
  const lit = new THREE.Color(litColor);
  let target = 0;
  let level = 0;
  let boost = 1;
  const apply = () => {
    glowMat.emissive.copy(lit);
    glowMat.emissiveIntensity = level * 1.6 * boost;
    halo.material.opacity = Math.min(1, level * 0.85 * boost);
  };
  apply();
  return {
    object,
    bulb,
    setLit(on, instant = false) {
      target = on ? 1 : 0;
      if (instant) level = target;
      apply();
    },
    update(dt, time, night = 0) {
      level += (target - level) * (1 - Math.exp(-3 * dt));
      boost = 1 + night * 0.8;
      apply();
      if (target > 0) {
        const s = (1 + Math.sin(time * 2 + object.position.x) * 0.06) * (1 + night * 0.5);
        halo.scale.setScalar(haloSize * s);
      }
    },
  };
}

/** A small round mushroom whose cap glows. About 1.6 tall. */
export function makeMushroomLamp(): Lamp {
  const stalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 1.1, 12),
    new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.8 }),
  );
  stalk.position.y = 0.55;
  stalk.castShadow = true;
  const capMat = new THREE.MeshStandardMaterial({ color: '#d8a24a', roughness: 0.55 });
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    capMat,
  );
  cap.scale.y = 0.75;
  cap.position.y = 1.05;
  cap.castShadow = true;
  const under = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 20),
    new THREE.MeshStandardMaterial({ color: '#c9b28a', roughness: 0.9 }),
  );
  under.rotation.x = Math.PI / 2;
  under.position.y = 1.05;
  return lamp([stalk, cap, under], capMat, new THREE.Vector3(0, 1.25, 0), 2.6, '#ffc35a');
}

/** A bell flower on a curved stem with a glowing bulb inside. About 1.9 tall. */
export function makeFlowerLamp(): Lamp {
  const stemMat = new THREE.MeshStandardMaterial({ color: '#6f9a3e', roughness: 0.8 });
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 1.9, 0),
    new THREE.Vector3(0.45, 1.75, 0),
  );
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.06, 6), stemMat);
  stem.castShadow = true;
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 6), stemMat);
  leaf.scale.set(1, 0.18, 0.45);
  leaf.position.set(-0.22, 0.5, 0);
  leaf.rotation.z = 0.5;
  // Bell petals: a lathe, opening downwards.
  const pts = [
    new THREE.Vector2(0.02, 0.0),
    new THREE.Vector2(0.18, -0.05),
    new THREE.Vector2(0.3, -0.25),
    new THREE.Vector2(0.4, -0.5),
    new THREE.Vector2(0.48, -0.55),
  ];
  const bell = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 16),
    new THREE.MeshStandardMaterial({ color: '#c9a3e6', roughness: 0.6, side: THREE.DoubleSide }),
  );
  bell.position.set(0.45, 1.75, 0);
  bell.castShadow = true;
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff2c8', roughness: 0.3 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), bulbMat);
  bulb.position.set(0.45, 1.33, 0);
  return lamp([stem, leaf, bell, bulb], bulbMat, new THREE.Vector3(0.45, 1.33, 0), 2.4, '#ffd27a');
}
