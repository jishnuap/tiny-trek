/**
 * Game bootstrap and main loop (M1 graybox).
 * Physics and the player run at a fixed 60 Hz; rendering interpolates between steps.
 */
import * as THREE from 'three';
import { FollowCamera } from '../player/camera';
import { Player } from '../player/player';
import { Respawn } from '../player/respawn';
import { palette } from '../render/palette';
import { mountTouchControls, shouldShowTouchControls } from '../ui/touchControls';
import { createGrass } from '../world/grass';
import { buildGraybox } from '../world/graybox';
import { AREAS, spawnFacing, spawnHeight, type AreaId } from '../world/layout';
import { createTerrain } from '../world/terrain';
import { createWater } from '../world/water';
import { Debug, isDebug } from './debug';
import { Input, type InputFrame } from './input';
import { Physics } from './physics';
import { currentDevice, pickQuality } from './quality';

const FIXED_DT = 1 / 60;
const MAX_STEPS = 5;
const SUN_OFFSET = new THREE.Vector3(-40, 45, 28);

export async function startGame(canvas: HTMLCanvasElement): Promise<void> {
  const quality = pickQuality(currentDevice());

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
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.skyTop);
  scene.fog = new THREE.Fog(palette.hazeWarm, 70, 330);

  scene.add(new THREE.HemisphereLight(palette.skyHorizon, palette.mossShade, 1.2));
  const sun = new THREE.DirectionalLight(palette.sunWarm, 3);
  sun.castShadow = true;
  const shadowSize = quality.isTouch ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -28;
  sc.right = sc.top = 28;
  sc.near = 1;
  sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  const physics = await Physics.create();
  scene.add(createTerrain(physics));
  scene.add(createWater());
  const graybox = buildGraybox(physics);
  scene.add(graybox.group);
  scene.add(createGrass());
  physics.step(FIXED_DT); // build the query structures before the first move

  const input = new Input(canvas);
  if (shouldShowTouchControls()) mountTouchControls(input);

  const player = new Player(physics);
  scene.add(player.avatar.root);
  const follow = new FollowCamera(window.innerWidth / window.innerHeight);
  const respawn = new Respawn(player, input, scene);

  const teleport = (id: AreaId) => {
    const a = AREAS.find((x) => x.id === id)!;
    const facing = spawnFacing(a);
    player.teleport(a.x, spawnHeight(a), a.z, facing);
    follow.snap(player.position, facing);
    respawn.reset();
  };
  respawn.onRespawn = () => follow.snap(player.position, player.facingAngle);
  teleport('treehouse');

  const debug = isDebug()
    ? new Debug({
        renderer,
        follow,
        graybox: graybox.handles,
        teleport,
        playerPosition: () => player.position,
      })
    : null;

  if (debug) {
    // Handle for console experiments and automated playtests.
    (window as unknown as { tinyTrek: object }).tinyTrek = {
      player,
      follow,
      physics,
      teleport,
      graybox,
    };
  }

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    follow.camera.aspect = window.innerWidth / window.innerHeight;
    follow.camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  let last = performance.now();
  let acc = 0;
  // One-shot presses wait here until a fixed step consumes them. On 120 Hz screens some
  // frames run no physics step at all, and a press in such a frame must not be lost.
  const pending = { jumpPressed: false, interactPressed: false, lanternPressed: false };
  const none = { jumpPressed: false, interactPressed: false, lanternPressed: false };

  renderer.setAnimationLoop((now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;

    const frame: InputFrame = input.frame();
    pending.jumpPressed ||= frame.jumpPressed;
    pending.interactPressed ||= frame.interactPressed;
    pending.lanternPressed ||= frame.lanternPressed;

    let steps = 0;
    while (acc >= FIXED_DT && steps < MAX_STEPS) {
      player.fixedUpdate(
        FIXED_DT,
        { ...frame, ...(steps === 0 ? pending : none) },
        follow.stickYaw,
      );
      respawn.fixedUpdate(FIXED_DT);
      physics.step(FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
    if (steps > 0) Object.assign(pending, none);
    if (steps === MAX_STEPS) acc = 0;

    player.renderUpdate(acc / FIXED_DT, dt);
    follow.update(dt, player.renderPosition, player.velocity, frame, physics, player.collider);
    respawn.update(dt);

    sun.target.position.copy(player.renderPosition);
    sun.position.copy(player.renderPosition).add(SUN_OFFSET);

    renderer.render(scene, follow.camera);
    debug?.update(now, dt);
  });
}
