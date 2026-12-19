/**
 * Game bootstrap and main loop.
 * Physics and the player run at a fixed 60 Hz; rendering interpolates between steps.
 */
import * as THREE from 'three';
import { FollowCamera } from '../player/camera';
import { Player } from '../player/player';
import { Respawn } from '../player/respawn';
import { atmosphereUniforms, createMotes, createShafts } from '../render/atmosphere';
import { createLighting } from '../render/lighting';
import { createPost, postTuning } from '../render/post';
import { TimeOfDay } from '../render/timeOfDay';
import {
  SHOTS,
  ShotCamera,
  saveCanvas,
  shotFromUrl,
  withWireframe,
  type ShotName,
} from '../render/shots';
import { TextureLibrary } from '../render/textures';
import { Gameplay } from '../systems/gameplay';
import { loadCritterModels } from '../world/critters/models';
import { PauseMenu } from '../ui/pauseMenu';
import { showTitle } from '../ui/title';
import { TurnDevice } from '../ui/turnDevice';
import { prepareOffline } from '../pwa/register';
import { sound } from '../audio/engine';
import { AudioDirector } from '../audio/director';
import { mountTouchControls, shouldShowTouchControls } from '../ui/touchControls';
import { createStreamArt } from '../world/areas/stream';
import { createCarpet, createTallGrass, grassUniforms } from '../world/grass';
import { buildGraybox } from '../world/graybox';
import { AREAS, spawnFacing, spawnHeight, type AreaId } from '../world/layout';
import { createTerrain, terrainUniforms } from '../world/terrain';
import { createWater, waterUniforms } from '../world/water';
import { AdaptiveQuality, pictureLevels } from './adaptive';
import { Debug, isDebug } from './debug';
import { Input, type InputFrame } from './input';
import { Physics } from './physics';
import { playtestHelpers } from './playtest';
import { currentDevice, pickQuality } from './quality';
import { Settings } from './settings';

const FIXED_DT = 1 / 60;
const MAX_STEPS = 5;

export async function startGame(canvas: HTMLCanvasElement): Promise<void> {
  const quality = pickQuality(currentDevice());

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality.maxPixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const textures = new TextureLibrary(renderer, quality.textureSize);
  const scene = new THREE.Scene();
  const lighting = createLighting(scene, renderer, quality);

  const physics = await Physics.create();
  scene.add(createTerrain(physics, textures));
  scene.add(createWater());
  const graybox = buildGraybox(physics, textures);
  scene.add(graybox.group);
  const stream = createStreamArt(textures);
  scene.add(stream.group);
  graybox.handles.onBridgeFixed(stream.setBridgeFixed);
  scene.add(createTallGrass());
  const carpet = createCarpet(quality.isTouch ? 14000 : 22000);
  scene.add(carpet.mesh);
  const motes = createMotes(quality.isTouch ? 400 : 700);
  scene.add(motes);
  const shafts = createShafts([
    [-10, 0, 74, 5],
    [0, 0, 66, 7],
    [10, 0, 72, 4],
    [-3, 0, 82, 3],
    [18, 0, 62, 6],
    [-20, 0, 64, 4.5],
  ]);
  scene.add(shafts.group);
  physics.step(FIXED_DT); // build the query structures before the first move

  const input = new Input(canvas);
  const touch = shouldShowTouchControls();
  if (touch) mountTouchControls(input);

  const player = new Player(physics);
  scene.add(player.avatar.root);
  const follow = new FollowCamera(window.innerWidth / window.innerHeight);
  const respawn = new Respawn(player, input, scene);
  const shot = new ShotCamera();
  const post = createPost(renderer, scene, follow.camera, quality);
  let activeCamera: THREE.PerspectiveCamera = follow.camera;
  // Film camera for the finale.
  const cine = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 900);
  let cinematicOn = false;
  const timeOfDay = new TimeOfDay({
    lighting,
    post,
    scene,
    motes: motes.material as THREE.ShaderMaterial,
    shafts: (shafts.group.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial,
  });

  const teleport = (id: AreaId) => {
    const a = AREAS.find((x) => x.id === id)!;
    const facing = spawnFacing(a);
    player.teleport(a.x, spawnHeight(a), a.z, facing);
    follow.snap(player.position, facing);
    respawn.reset();
  };
  respawn.onRespawn = () => follow.snap(player.position, player.facingAngle);

  await loadCritterModels();
  const gameplay = new Gameplay({
    scene,
    physics,
    player,
    setBridgeFixed: (fixed) => graybox.handles.setBridgeFixed(fixed),
    timeOfDay,
    frameTalk: (yaw) => (follow.holdYaw = yaw),
    cinematic(on) {
      cinematicOn = on;
      if (on) cine.position.copy(follow.camera.position);
      activeCamera = on ? cine : follow.camera;
      post.setCamera(activeCamera);
      if (!on) follow.snap(player.position, player.facingAngle);
      return cine;
    },
    camera: () => activeCamera,
    place(x, y, z, facing) {
      player.teleport(x, y, z, facing);
      follow.snap(player.position, facing);
      respawn.reset();
    },
    newGamePosition() {
      const a = AREAS.find((x) => x.id === 'treehouse')!;
      return { x: a.x, y: spawnHeight(a), z: a.z, facing: spawnFacing(a) };
    },
    touch,
    debug: isDebug(),
  });

  // Sound: starts on her first tap (iOS rule); the director mixes it from the game's state.
  sound.install();
  const audio = new AudioDirector({
    bus: gameplay.bus,
    player,
    timeOfDay,
    playing: () => gameplay.playing,
    finale: () => gameplay.finale.active,
  });
  respawn.onSplash = () => audio.splash();

  const settings = new Settings();
  /** Something changed while paused: draw one more (still) frame. */
  let redraw = false;
  const pause = new PauseMenu({
    settings,
    touch,
    canPause: () => gameplay.playing && !gameplay.finale.active,
    onPause: () => input.clear(),
    onResume() {
      input.clear();
      adaptive.restart();
    },
    toTitle() {
      gameplay.save();
      location.reload();
    },
  });

  const turn = new TurnDevice(touch, () => input.clear());
  // iPadOS may drop the picture while the app is away; paused, nothing else would redraw it.
  const askRedraw = () => (redraw = true);
  document.addEventListener('visibilitychange', askRedraw);
  canvas.addEventListener('webglcontextrestored', askRedraw);

  const setShot = (name: ShotName | null) => {
    shot.set(name, window.innerWidth / window.innerHeight);
    activeCamera = name ? shot.camera : follow.camera;
    post.setCamera(activeCamera);
    input.enabled = !name;
  };

  const urlShot = shotFromUrl();
  if (urlShot) {
    graybox.handles.setBridgeFixed(true);
    teleport('stream');
    setShot(urlShot);
  } else {
    teleport('treehouse');
    if (new URLSearchParams(location.search).has('notitle')) {
      gameplay.begin(gameplay.hasSave ? 'continue' : 'new');
    } else {
      const save = gameplay.slot.load();
      // A pretty view of the stream behind the title card.
      setShot('overview');
      void showTitle({
        hasSave: save !== null,
        stars: save?.stars.length,
        offline: prepareOffline(),
      }).then((c) => {
        setShot(null);
        gameplay.begin(c.mode);
      });
    }
  }

  const debug = isDebug()
    ? new Debug({
        renderer,
        follow,
        graybox: graybox.handles,
        teleport,
        playerPosition: () => player.position,
        lighting,
        post,
      })
    : null;

  const focus = new THREE.Vector3();
  let time = 0;
  const renderFrame = (dt: number) => {
    terrainUniforms.uTime.value = time;
    waterUniforms.uTime.value = time;
    grassUniforms.uTime.value = time;
    atmosphereUniforms.uTime.value = time;
    stream.update(time, activeCamera);
    graybox.handles.cullFar(activeCamera);
    carpet.update(activeCamera);
    const c = grassUniforms.uCenter.value;
    atmosphereUniforms.uCenter.value.set(c.x, 0, c.y);
    shafts.update(activeCamera);
    if (shot.active) focus.set(...SHOTS[shot.active].target);
    else if (cinematicOn) focus.copy(player.renderPosition);
    else focus.copy(player.renderPosition);
    // Grass between the camera and her gets out of the way (not in look-dev shots).
    if (shot.active) grassUniforms.uFocus.value.set(1e5, 1e5);
    else grassUniforms.uFocus.value.set(focus.x, focus.z);
    lighting.follow(focus);
    renderer.info.reset();
    post.render(dt);
  };

  /** Renders the four critic views (plus the concept-match shot) to art/compare/<round>/. */
  const capture = async (round: string) => {
    const prev = shot.active;
    const saved: string[] = [];
    const views: [string, ShotName, boolean][] = [
      ['1-overview', 'overview', false],
      ['2-closeup', 'closeup', false],
      ['3-low', 'low', false],
      ['4-wireframe', 'overview', true],
      ['0-stream', 'stream', false],
    ];
    for (const [file, name, wire] of views) {
      setShot(name);
      // Let a few frames settle (shadow follow, carpet recentre).
      for (let i = 0; i < 3; i++) renderFrame(1 / 60);
      if (wire) withWireframe(scene, () => renderer.render(scene, activeCamera));
      else renderFrame(1 / 60);
      saved.push(await saveCanvas(canvas, `${round}/${file}`));
    }
    setShot(prev);
    return saved;
  };

  if (debug) {
    // Handle for console experiments, automated playtests and look-dev captures.
    (window as unknown as { tinyTrek: object }).tinyTrek = {
      player,
      follow,
      physics,
      teleport,
      graybox,
      scene,
      setShot,
      capture,
      textures,
      renderer,
      post,
      lighting,
      gameplay,
      input,
      timeOfDay,
      pause,
      get adaptive() {
        return adaptive;
      },
    };
  }

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    post.setSize(window.innerWidth, window.innerHeight);
    follow.camera.aspect = window.innerWidth / window.innerHeight;
    follow.camera.updateProjectionMatrix();
    cine.aspect = follow.camera.aspect;
    cine.updateProjectionMatrix();
    if (shot.active) setShot(shot.active);
    redraw = true;
  };
  window.addEventListener('resize', resize);

  const levels = pictureLevels(quality.maxPixelRatio);
  const adaptive = new AdaptiveQuality(levels.length, (i) => {
    const l = levels[i];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, l.pixelRatio));
    postTuning.tiltShift = l.tiltShift;
    post.apply();
    carpet.setDensity(l.grass);
    resize();
  });
  settings.watch((d) => adaptive.setMode(d.picture));
  resize();

  let last = performance.now();
  let acc = 0;
  // One-shot presses wait here until a fixed step consumes them. On 120 Hz screens some
  // frames run no physics step at all, and a press in such a frame must not be lost.
  const pending = { jumpPressed: false, interactPressed: false, lanternPressed: false };
  const none = { jumpPressed: false, interactPressed: false, lanternPressed: false };

  const tick = (now: number) => {
    // Clamped both ways: a frame timestamp can be older than the last one (debug stepping).
    const realDt = (now - last) / 1000;
    const dt = THREE.MathUtils.clamp(realDt, 0, 0.1);
    last = now;
    pause.update();
    if (pause.open || turn.open) {
      // Standing still costs nothing: the canvas keeps its last picture.
      if (redraw) renderFrame(0);
      redraw = false;
      return;
    }
    redraw = false;
    if (gameplay.playing) adaptive.frame(realDt);
    acc += dt;
    time += dt;

    const frame: InputFrame = input.frame();
    // Title screen and conversations hold her still; the camera can still look around.
    const play: InputFrame = gameplay.blocksInput ? stillFrame(frame) : frame;
    pending.jumpPressed ||= play.jumpPressed;
    pending.interactPressed ||= play.interactPressed;
    pending.lanternPressed ||= play.lanternPressed;

    let steps = 0;
    while (acc >= FIXED_DT && steps < MAX_STEPS) {
      player.fixedUpdate(FIXED_DT, { ...play, ...(steps === 0 ? pending : none) }, follow.stickYaw);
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
    // Time of day first: it resets the fog, which gameplay then darkens in dark places.
    timeOfDay.update(dt);
    gameplay.update(dt, time, frame);
    audio.update(dt);
    for (const m of graybox.handles.nightLights) m.emissiveIntensity = 1.5 + timeOfDay.glow * 0.9;

    renderFrame(dt);
    debug?.update(now, dt);
  };
  renderer.setAnimationLoop(tick);

  if (debug) {
    /** Runs the game for `seconds` of game time right now, at 60 fps (works in a hidden tab). */
    (window as unknown as { tinyTrek: Record<string, unknown> }).tinyTrek.run = (
      seconds: number,
    ) => {
      const frames = Math.round(seconds * 60);
      for (let i = 0; i < frames; i++) tick(last + 1000 / 60);
      last = performance.now();
    };
    const handle = (window as unknown as { tinyTrek: Record<string, unknown> }).tinyTrek;
    handle.pt = playtestHelpers({
      run: handle.run as (s: number) => void,
      player,
      follow,
      gameplay,
    });
  }
}

function stillFrame(f: InputFrame): InputFrame {
  return {
    ...f,
    moveX: 0,
    moveY: 0,
    jumpPressed: false,
    jumpHeld: false,
    interactPressed: false,
    lanternPressed: false,
  };
}
