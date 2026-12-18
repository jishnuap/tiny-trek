/**
 * Golden-hour lighting rig: gradient sky dome with a sun glow, sky/ground ambient, one warm
 * shadow-casting sun that follows the player, an environment map baked from the sky, and fog.
 */
import * as THREE from 'three';
import type { QualitySettings } from '../core/quality';
import { palette } from './palette';

/** Direction towards the sun: low (~14°) in the north, so the stream scene is backlit. */
export const SUN_DIRECTION = new THREE.Vector3(0.05, 0.24, -0.97).normalize();
const SUN_DISTANCE = 70;
/** Warm golden haze: fog and the sky horizon share it so distance melts into light. */
export const FOG_COLOR = '#ecd9a2';

export const lightingTuning = {
  sunIntensity: 6.5,
  hemiIntensity: 1.25,
  envIntensity: 0.5,
  fogDensity: 0.0034,
};

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uTop, smoothstep(0.02, 0.55, h));
    col = mix(col, uGround, smoothstep(0.0, -0.25, h));
    float s = max(dot(d, uSunDir), 0.0);
    col += uSunColor * (pow(s, 4.0) * 0.55 + pow(s, 40.0) * 1.0 + pow(s, 600.0) * 6.0);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    uniforms: {
      uTop: { value: new THREE.Color('#bcd3be') },
      uHorizon: { value: new THREE.Color(FOG_COLOR) },
      uGround: { value: new THREE.Color(palette.hazeGreen) },
      uSunColor: { value: new THREE.Color(palette.sunWarm) },
      uSunDir: { value: SUN_DIRECTION.clone() },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  sky.scale.setScalar(900);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.name = 'sky';
  return sky;
}

export interface Lighting {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  sky: THREE.Mesh;
  /** Keeps the shadow frustum centred on the player. */
  follow(target: THREE.Vector3): void;
  apply(): void;
}

export function createLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  quality: QualitySettings,
): Lighting {
  const sky = createSky();
  scene.add(sky);

  // Environment map from the sky alone: soft, warm reflections on water and wet stones.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(createSky());
  const env = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  scene.environment = env;

  scene.fog = new THREE.FogExp2(FOG_COLOR, lightingTuning.fogDensity);

  const hemi = new THREE.HemisphereLight('#e9e2b0', '#4c6a3c', 1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffd690', 1);
  sun.castShadow = true;
  const size = quality.isTouch ? 2048 : 4096;
  sun.shadow.mapSize.set(size, size);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -36;
  sc.right = sc.top = 36;
  sc.near = 1;
  sc.far = SUN_DISTANCE * 2.4;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const texelWorld = (sc.right - sc.left) / size;
  const snapped = new THREE.Vector3();

  const lighting: Lighting = {
    sun,
    hemi,
    sky,
    follow(target) {
      // Snap to shadow texels so shadows don't shimmer as she moves.
      snapped.set(
        Math.round(target.x / texelWorld) * texelWorld,
        target.y,
        Math.round(target.z / texelWorld) * texelWorld,
      );
      sun.target.position.copy(snapped);
      sun.position.copy(snapped).addScaledVector(SUN_DIRECTION, SUN_DISTANCE);
    },
    apply() {
      sun.intensity = lightingTuning.sunIntensity;
      hemi.intensity = lightingTuning.hemiIntensity;
      scene.environmentIntensity = lightingTuning.envIntensity;
      (scene.fog as THREE.FogExp2).density = lightingTuning.fogDensity;
    },
  };
  lighting.apply();
  return lighting;
}
