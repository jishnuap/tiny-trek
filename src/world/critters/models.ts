/**
 * Critter models (public/models/critters.glb): generated from the concept_07 crops, decimated
 * and cleaned up in Blender (art/blender/critters.blend). Each node is a critter at height 1
 * with its origin at its feet, facing +Z. Mr. Snail's spectacles are a separate node, in his
 * frame, so he can lose them and put them back on.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type CritterModelId = 'Snail' | 'Ladybug' | 'Bee' | 'Frog' | 'Caterpillar' | 'Glowworm';

const NODES: readonly string[] = [
  'Snail',
  'SnailGlasses',
  'Ladybug',
  'Bee',
  'Frog',
  'Caterpillar',
  'Glowworm',
];

let models: Map<string, THREE.Mesh> | null = null;

/** Loads the critter models once. Resolves false (and logs) if the file can't be loaded. */
export async function loadCritterModels(): Promise<boolean> {
  if (models) return true;
  try {
    const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/critters.glb`);
    const found = new Map<string, THREE.Mesh>();
    for (const name of NODES) {
      const node = gltf.scene.getObjectByName(name);
      const mesh = node instanceof THREE.Mesh ? node : node?.getObjectByProperty('isMesh', true);
      if (mesh instanceof THREE.Mesh) {
        mesh.geometry.computeBoundingBox();
        found.set(name, mesh);
      } else console.warn(`critters.glb has no mesh "${name}"`);
    }
    models = found;
    return true;
  } catch (err) {
    console.error('Could not load critters.glb; critters use stand-ins.', err);
    return false;
  }
}

/** Height of the model in its own units (feet at y = 0). */
function rawHeight(mesh: THREE.Mesh): number {
  return mesh.geometry.boundingBox!.max.y;
}

/**
 * A critter scaled to `height` world units, feet at the origin, facing +Z.
 * Falls back to a soft capsule if the model is missing.
 */
export function critterMesh(id: CritterModelId, height: number): THREE.Object3D {
  const src = models?.get(id);
  if (!src) {
    const m = new THREE.Mesh(
      new THREE.CapsuleGeometry(height * 0.3, height * 0.4, 4, 12),
      new THREE.MeshStandardMaterial({ color: '#d8c79a', roughness: 0.6 }),
    );
    m.position.y = height * 0.5;
    const g = new THREE.Group();
    g.add(m);
    return g;
  }
  const mesh = new THREE.Mesh(src.geometry, src.material);
  mesh.scale.setScalar(height / rawHeight(src));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

/**
 * Mr. Snail's spectacles, for a snail of `snailHeight`: the model centred on its base (so it
 * sits on the ground like any item), and where that base sits on him, in his frame.
 */
export function snailGlasses(snailHeight: number): {
  model: () => THREE.Object3D;
  seat: THREE.Vector3;
} | null {
  const snail = models?.get('Snail');
  const glasses = models?.get('SnailGlasses');
  if (!snail || !glasses) return null;
  const k = snailHeight / rawHeight(snail);
  const box = glasses.geometry.boundingBox!;
  const centre = box.getCenter(new THREE.Vector3());
  const base = new THREE.Vector3(centre.x, box.min.y, centre.z);
  const geometry = glasses.geometry.clone().translate(-base.x, -base.y, -base.z);
  return {
    model: () => {
      const m = new THREE.Mesh(geometry, glasses.material);
      m.scale.setScalar(k);
      m.castShadow = true;
      const g = new THREE.Group();
      g.add(m);
      return g;
    },
    seat: base.multiplyScalar(k),
  };
}
