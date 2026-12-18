/**
 * Carryable item models, built in code. Each is centred on its base so it sits on the
 * ground at its origin, sized to read clearly when held above her head.
 */
import * as THREE from 'three';

/** Mr. Snail's round spectacles: brass rims, faintly blue lenses, folded arms. */
export function makeSpectacles(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({
    color: '#c99a3c',
    metalness: 0.85,
    roughness: 0.3,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#cfe6f2',
    metalness: 0,
    roughness: 0.05,
    transparent: true,
    opacity: 0.45,
    emissive: '#a8d8ff',
    emissiveIntensity: 0.15,
  });
  const r = 0.2;
  const rim = new THREE.TorusGeometry(r, 0.035, 8, 28);
  const lens = new THREE.CircleGeometry(r, 24);
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(rim, brass);
    m.position.set(s * 0.25, r + 0.04, 0);
    m.castShadow = true;
    g.add(m);
    const l = new THREE.Mesh(lens, lensMat);
    l.position.copy(m.position);
    g.add(l);
    // Folded arm, swept back.
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6), brass);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(s * (0.25 + r), r + 0.04, -0.2);
    g.add(arm);
  }
  // Bridge between the lenses.
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.025, 6, 12, Math.PI), brass);
  bridge.position.set(0, r + 0.08, 0);
  g.add(bridge);
  g.userData.width = 0.95;
  return g;
}

export const ITEM_MODELS: Record<string, () => THREE.Object3D> = {
  spectacles: makeSpectacles,
};
