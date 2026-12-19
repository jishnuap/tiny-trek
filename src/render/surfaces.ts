/**
 * Textured materials for props: bark, planks, terracotta. Vertex colours set the colour and the
 * texture only adds its detail (it's divided by its mean), so one texture serves many woods.
 * Moss can grow on whatever faces up.
 */
import * as THREE from 'three';
import { glslNoise } from './noise';
import { palette } from './palette';
import type { SurfaceName, TextureLibrary } from './textures';

/** Mean colours of the textures (palette.ts, marked "t"). */
const MEAN: Partial<Record<SurfaceName, string>> = {
  bark: palette.bark,
  wood_planks: palette.wood,
  terracotta: palette.terracotta,
};

export interface SurfaceOptions {
  /** 0..1: moss on the faces that look up. */
  moss?: number;
  roughness?: number;
  bump?: number;
  side?: THREE.Side;
}

export function surface(
  textures: TextureLibrary,
  name: SurfaceName,
  { moss = 0, roughness = 0.88, bump = 1, side = THREE.FrontSide }: SurfaceOptions = {},
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, side });
  void textures.surface(name).then((maps) => {
    const mean = new THREE.Color(MEAN[name] ?? '#808080');
    mat.map = maps.map;
    mat.normalMap = maps.normalMap;
    mat.normalScale.setScalar(bump);
    mat.color.setRGB(1 / mean.r, 1 / mean.g, 1 / mean.b);
    mat.needsUpdate = true;
  });
  if (moss > 0) {
    mat.customProgramCacheKey = () => 'tt-mossy';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uMoss = { value: moss };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTtP;\nvarying vec3 vTtN;')
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vTtP = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vTtN = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uMoss;
          varying vec3 vTtP;
          varying vec3 vTtN;
          ${glslNoise}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            vec2 q = vTtP.xz + vTtP.y * vec2(0.31, 0.17);
            float m = smoothstep(0.35, 0.75, vTtN.y + (tt_fbm(q * 0.55) - 0.5) * 1.5) * uMoss;
            float tuft = tt_noise(q * 7.0) * 0.6 + tt_noise(q * 17.0) * 0.4;
            vec3 mossCol = mix(vec3(0.12, 0.19, 0.03), vec3(0.36, 0.44, 0.1), tuft);
            diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, m);
          }`,
        );
    };
  }
  return mat;
}
