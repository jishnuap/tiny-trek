/**
 * M0 test scene: a spinning textured terracotta pot on moss, with the other surface
 * textures on blocks around it, under a golden-hour light. Verifies WebGL2, KTX2 transcoding
 * and frame rate on the target iPad.
 */
import * as THREE from 'three';
import { currentDevice, pickQuality } from './core/quality';
import { palette } from './render/palette';
import { TextureLibrary, type SurfaceName } from './render/textures';
import { createPot } from './world/pot';

const quality = pickQuality(currentDevice());
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const hud = document.querySelector<HTMLDivElement>('#hud')!;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.maxPixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(palette.skyTop);
scene.fog = new THREE.Fog(palette.hazeWarm, 12, 40);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 2.2, 6.2);
camera.lookAt(0, 0.9, 0);

// Golden-hour lighting: warm low sun + sky/ground ambient.
scene.add(new THREE.HemisphereLight(palette.skyHorizon, palette.mossShade, 1.1));
const sun = new THREE.DirectionalLight(palette.sunWarm, 3.2);
sun.position.set(-5, 4, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = sun.shadow.camera.bottom = -5;
sun.shadow.camera.right = sun.shadow.camera.top = 5;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);

const textures = new TextureLibrary(renderer, quality.textureSize);
const pivot = new THREE.Group();
scene.add(pivot);

async function build(): Promise<void> {
  const names: SurfaceName[] = ['terracotta', 'moss', 'bark', 'wood_planks', 'stone_path'];
  const [terracotta, moss, bark, planks, stone] = await Promise.all(
    names.map((n) => textures.surface(n)),
  );

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(30, 64),
    new THREE.MeshStandardMaterial(TextureLibrary.withRepeat(moss, 12, 12)),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const path = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 48),
    new THREE.MeshStandardMaterial(TextureLibrary.withRepeat(stone, 2, 2)),
  );
  path.rotation.x = -Math.PI / 2;
  path.position.y = 0.005;
  path.receiveShadow = true;
  scene.add(path);

  const pot = createPot(terracotta, moss, { height: 1.8 });
  pivot.add(pot);

  // Swatch blocks so every surface set is visibly loaded.
  const swatches: [typeof bark, THREE.Vector3][] = [
    [bark, new THREE.Vector3(-3.2, 0.6, -1.5)],
    [planks, new THREE.Vector3(3.2, 0.6, -1.5)],
  ];
  for (const [maps, pos] of swatches) {
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.2, 1.2),
      new THREE.MeshStandardMaterial(TextureLibrary.withRepeat(maps, 1, 1)),
    );
    block.position.copy(pos);
    block.rotation.y = 0.5;
    block.castShadow = block.receiveShadow = true;
    scene.add(block);
  }
}

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Frame-rate meter: averages over half-second windows.
let frames = 0;
let windowStart = performance.now();
let fps = 0;
let worst = 0;
let last = windowStart;

const gl = renderer.getContext();
const isWebGL2 =
  typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
const ext = gl.getExtension('WEBGL_debug_renderer_info');
const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown GPU';
const compressed = ['astc', 'etc', 's3tc', 'bptc', 'pvrtc']
  .filter(
    (f) =>
      gl.getExtension(`WEBGL_compressed_texture_${f}`) ||
      gl.getExtension(`WEBKIT_WEBGL_compressed_texture_${f}`),
  )
  .join(', ');

function updateHud(): void {
  const { calls, triangles } = renderer.info.render;
  hud.textContent = [
    `Tiny Trek · M0 test scene`,
    `${fps.toFixed(0)} fps (worst frame ${worst.toFixed(1)} ms)`,
    `${isWebGL2 ? 'WebGL2' : 'WebGL1'} · ${gpu}`,
    `GPU formats: ${compressed || 'none'}`,
    `textures ${quality.textureSize} · pixel ratio ${renderer.getPixelRatio().toFixed(2)}`,
    `${calls} draw calls · ${triangles.toLocaleString()} triangles`,
  ].join('\n');
}

renderer.setAnimationLoop((now: number) => {
  const dt = now - last;
  last = now;
  frames++;
  worst = Math.max(worst, dt);
  if (now - windowStart >= 500) {
    fps = (frames * 1000) / (now - windowStart);
    frames = 0;
    windowStart = now;
    updateHud();
    worst = 0;
  }
  pivot.rotation.y += Math.min(dt, 100) * 0.0004;
  renderer.render(scene, camera);
});

build().catch((err: unknown) => {
  hud.textContent = `Failed to load textures:\n${String(err)}`;
  console.error(err);
});
