import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export type Collider = RAPIER.Collider;

/** Thin wrapper around a Rapier world holding static level geometry and the player. */
export class Physics {
  readonly R = RAPIER;
  readonly world: RAPIER.World;

  private constructor() {
    // The player is kinematic and integrates its own gravity; the world needs none.
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  }

  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  addBox(center: THREE.Vector3, half: THREE.Vector3, rotation?: THREE.Quaternion): Collider {
    const desc = RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(
      center.x,
      center.y,
      center.z,
    );
    if (rotation) desc.setRotation(rotation);
    return this.world.createCollider(desc);
  }

  addCylinder(
    center: THREE.Vector3,
    halfHeight: number,
    radius: number,
    rotation?: THREE.Quaternion,
  ): Collider {
    const desc = RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(
      center.x,
      center.y,
      center.z,
    );
    if (rotation) desc.setRotation(rotation);
    return this.world.createCollider(desc);
  }

  addBall(center: THREE.Vector3, radius: number): Collider {
    return this.world.createCollider(
      RAPIER.ColliderDesc.ball(radius).setTranslation(center.x, center.y, center.z),
    );
  }

  /** Static triangle mesh from a (world-space, indexed) BufferGeometry. */
  addTrimesh(geometry: THREE.BufferGeometry): Collider {
    const pos = geometry.getAttribute('position');
    const vertices = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      vertices[i * 3] = pos.getX(i);
      vertices[i * 3 + 1] = pos.getY(i);
      vertices[i * 3 + 2] = pos.getZ(i);
    }
    const index = geometry.getIndex();
    const indices = index
      ? new Uint32Array(index.array)
      : Uint32Array.from({ length: pos.count }, (_, i) => i);
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  }

  remove(collider: Collider): void {
    this.world.removeCollider(collider, false);
  }

  /** Distance along a ray to the first solid hit, or null. */
  raycast(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    exclude?: Collider,
  ): number | null {
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.world.castRay(
      ray,
      maxDist,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      exclude,
    );
    return hit ? hit.timeOfImpact : null;
  }

  /** Up-component of the surface normal straight below `origin` within maxDist, or null. */
  groundNormalY(origin: THREE.Vector3, maxDist: number, exclude?: Collider): number | null {
    const ray = new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxDist,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      exclude,
    );
    return hit ? hit.normal.y : null;
  }
}
