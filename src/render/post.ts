/**
 * Post-processing: bloom (lamps, sparkles, sun glow), tilt-shift for the miniature feel,
 * a soft vignette, a touch of warmth/saturation, AgX tone mapping and SMAA.
 * The renderer itself renders linear HDR; tone mapping happens here.
 */
import {
  BloomEffect,
  BrightnessContrastEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  KernelSize,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  TiltShiftEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';
import type { QualitySettings } from '../core/quality';

export const postTuning = {
  bloomIntensity: 0.7,
  bloomThreshold: 0.82,
  tiltShift: true,
  tiltFocusArea: 0.72,
  tiltFeather: 0.3,
  tiltOffset: 0.05,
  vignette: 0.38,
  saturation: 0.22,
  contrast: 0.1,
};

export interface Post {
  composer: EffectComposer;
  setCamera(camera: THREE.Camera): void;
  setSize(w: number, h: number): void;
  render(dt: number): void;
  apply(): void;
}

export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  quality: QualitySettings,
): Post {
  renderer.toneMapping = THREE.NoToneMapping;
  const composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType,
    multisampling: 0,
  });
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloom = new BloomEffect({
    mipmapBlur: true,
    intensity: postTuning.bloomIntensity,
    luminanceThreshold: postTuning.bloomThreshold,
    luminanceSmoothing: 0.25,
    radius: 0.7,
  });
  const tilt = new TiltShiftEffect({
    focusArea: postTuning.tiltFocusArea,
    feather: postTuning.tiltFeather,
    offset: postTuning.tiltOffset,
    kernelSize: KernelSize.MEDIUM,
    resolutionScale: 0.5,
  });
  const hueSat = new HueSaturationEffect({ saturation: postTuning.saturation });
  const bc = new BrightnessContrastEffect({ contrast: postTuning.contrast });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
  const vignette = new VignetteEffect({ offset: 0.3, darkness: postTuning.vignette });
  const smaa = new SMAAEffect({ preset: quality.isTouch ? SMAAPreset.MEDIUM : SMAAPreset.HIGH });

  // Tilt-shift blurs the HDR image before tone mapping. Grading runs after tone mapping:
  // saturating HDR values can push channels negative, which AgX turns into NaN (black).
  const tiltPass = new EffectPass(camera, tilt);
  const mainPass = new EffectPass(camera, bloom, tone, hueSat, bc, vignette);
  const aaPass = new EffectPass(camera, smaa);
  composer.addPass(tiltPass);
  composer.addPass(mainPass);
  composer.addPass(aaPass);

  const post: Post = {
    composer,
    setCamera(c) {
      renderPass.mainCamera = c;
      composer.setMainCamera(c);
    },
    setSize(w, h) {
      composer.setSize(w, h, false);
    },
    render(dt) {
      composer.render(dt);
    },
    apply() {
      bloom.intensity = postTuning.bloomIntensity;
      bloom.luminanceMaterial.threshold = postTuning.bloomThreshold;
      tiltPass.enabled = postTuning.tiltShift;
      tilt.focusArea = postTuning.tiltFocusArea;
      tilt.feather = postTuning.tiltFeather;
      tilt.offset = postTuning.tiltOffset;
      vignette.darkness = postTuning.vignette;
      hueSat.saturation = postTuning.saturation;
      bc.contrast = postTuning.contrast;
    },
  };
  post.apply();
  return post;
}
