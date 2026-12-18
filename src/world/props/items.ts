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

/** A craft-stick plank for Pip's bridge. */
export function makePlank(): THREE.Object3D {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const L = 0.75;
  const r = 0.2;
  shape.moveTo(-L, -r);
  shape.lineTo(L, -r);
  shape.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(-L, r);
  shape.absarc(-L, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: '#d9b27a', roughness: 0.75 }),
  );
  m.position.y = 0.02;
  m.castShadow = true;
  g.add(m);
  return g;
}

/** One of Dottie's lucky dots: a glossy black disc with a golden glint. */
export function makeDot(): THREE.Object3D {
  const g = new THREE.Group();
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.1, 24),
    new THREE.MeshStandardMaterial({ color: '#1d1a1c', roughness: 0.2, metalness: 0.1 }),
  );
  m.position.y = 0.06;
  m.rotation.x = 0.35;
  m.castShadow = true;
  g.add(m);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.03, 6, 24),
    new THREE.MeshStandardMaterial({
      color: '#ffd76a',
      emissive: '#ffb630',
      emissiveIntensity: 0.6,
    }),
  );
  ring.rotation.x = Math.PI / 2 + 0.35;
  ring.position.y = 0.06;
  g.add(ring);
  return g;
}

/** A thimble brimming with a drop of dew. */
export function makeDew(): THREE.Object3D {
  const g = new THREE.Group();
  const thimble = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.2, 0.36, 20, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#cfd3da',
      metalness: 0.8,
      roughness: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  thimble.position.y = 0.18;
  thimble.castShadow = true;
  g.add(thimble);
  const drop = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 18, 12),
    new THREE.MeshStandardMaterial({
      color: '#bfe8ff',
      emissive: '#7cc8ff',
      emissiveIntensity: 0.35,
      roughness: 0.05,
      transparent: true,
      opacity: 0.85,
    }),
  );
  drop.scale.y = 0.8;
  drop.position.y = 0.38;
  g.add(drop);
  return g;
}

/** Item models by item id. Models loaded from files are registered at startup. */
export const ITEM_MODELS: Record<string, () => THREE.Object3D> = {
  spectacles: makeSpectacles,
  plank1: makePlank,
  plank2: makePlank,
  plank3: makePlank,
  dot1: makeDot,
  dot2: makeDot,
  dot3: makeDot,
  dew: makeDew,
};
