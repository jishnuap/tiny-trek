import * as THREE from 'three';
import type { SurfaceMaps } from '../render/textures';
import { TextureLibrary } from '../render/textures';

export interface PotOptions {
  /** Overall height in world units (1 unit = Yamika's height). */
  height?: number;
  segments?: number;
}

/**
 * Terracotta flowerpot: outer wall, rolled rim, inner wall and a soil/moss top, built from
 * a 2D profile spun around the Y axis. Base profile is 1.44 units tall; scaled to `height`.
 */
export function createPot(
  terracotta: SurfaceMaps,
  moss: SurfaceMaps,
  { height = 1.44, segments = 64 }: PotOptions = {},
): THREE.Group {
  const profile = [
    [0.0, 0.0],
    [0.76, 0.0],
    [0.8, 0.04],
    [0.98, 1.12],
    [1.1, 1.16],
    [1.14, 1.2],
    [1.14, 1.4],
    [1.1, 1.44],
    [1.0, 1.44],
    [0.96, 1.4],
    [0.88, 0.2],
    [0.0, 0.2],
  ].map(([r, y]) => new THREE.Vector2(r, y));

  const wall = new THREE.LatheGeometry(profile, segments);
  wall.computeVertexNormals();

  const group = new THREE.Group();
  group.name = 'pot';

  const clay = new THREE.MeshStandardMaterial({
    ...TextureLibrary.withRepeat(terracotta, 3, 1),
    color: 0xffffff,
  });
  const body = new THREE.Mesh(wall, clay);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Soil topped with a mound of moss, sitting just under the rim.
  const soilGeo = new THREE.SphereGeometry(0.97, segments, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  soilGeo.scale(1, 0.18, 1);
  soilGeo.translate(0, 1.26, 0);
  const soil = new THREE.Mesh(
    soilGeo,
    new THREE.MeshStandardMaterial({ ...TextureLibrary.withRepeat(moss, 1, 1) }),
  );
  soil.receiveShadow = true;
  group.add(soil);

  group.scale.setScalar(height / 1.44);
  return group;
}
