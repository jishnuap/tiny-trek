import * as THREE from 'three';
import type { SurfaceMaps } from '../render/textures';
import { TextureLibrary } from '../render/textures';

/** Profile height and widest radius of the unit pot below. */
export const POT_PROFILE_HEIGHT = 1.44;
export const POT_PROFILE_RADIUS = 1.14;

/** 2D pot profile (radius, y): outer wall, rolled rim, inner wall, inner floor. */
export function potProfile(): THREE.Vector2[] {
  return [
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
}

/** Pot wall geometry scaled to a widest radius and height, base at y = 0. */
export function createPotGeometry(
  radius: number,
  height: number,
  segments = 48,
): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(potProfile(), segments);
  geo.scale(radius / POT_PROFILE_RADIUS, height / POT_PROFILE_HEIGHT, radius / POT_PROFILE_RADIUS);
  geo.computeVertexNormals();
  return geo;
}

/** Textured pot with a moss top (used by the M0 test scene and later look-dev). */
export function createPot(
  terracotta: SurfaceMaps,
  moss: SurfaceMaps,
  { height = POT_PROFILE_HEIGHT, segments = 64 }: { height?: number; segments?: number } = {},
): THREE.Group {
  const radius = (height / POT_PROFILE_HEIGHT) * POT_PROFILE_RADIUS;
  const group = new THREE.Group();
  group.name = 'pot';

  const body = new THREE.Mesh(
    createPotGeometry(radius, height, segments),
    new THREE.MeshStandardMaterial(TextureLibrary.withRepeat(terracotta, 3, 1)),
  );
  body.castShadow = body.receiveShadow = true;
  group.add(body);

  const k = height / POT_PROFILE_HEIGHT;
  const soilGeo = new THREE.SphereGeometry(0.97 * k, segments, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  soilGeo.scale(1, 0.18, 1);
  soilGeo.translate(0, 1.26 * k, 0);
  const soil = new THREE.Mesh(
    soilGeo,
    new THREE.MeshStandardMaterial(TextureLibrary.withRepeat(moss, 1, 1)),
  );
  soil.receiveShadow = true;
  group.add(soil);
  return group;
}
