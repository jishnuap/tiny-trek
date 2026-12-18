/**
 * ?debug panel: live movement/camera tuning, ability and world toggles, teleports,
 * free camera, and a performance readout. Keys 1–5 teleport to the areas.
 */
import GUI from 'lil-gui';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { cameraTuning, type FollowCamera } from '../player/camera';
import { lightingTuning, type Lighting } from '../render/lighting';
import { postTuning, type Post } from '../render/post';
import { abilities, tuning } from '../player/tuning';
import type { GrayboxHandles } from '../world/graybox';
import { AREAS, type AreaId } from '../world/layout';

export interface DebugHooks {
  renderer: THREE.WebGLRenderer;
  follow: FollowCamera;
  graybox: GrayboxHandles;
  teleport(id: AreaId): void;
  playerPosition(): THREE.Vector3;
  lighting: Lighting;
  post: Post;
}

export function isDebug(): boolean {
  return new URLSearchParams(location.search).has('debug');
}

export class Debug {
  private readonly gui = new GUI({ title: 'Tiny Trek debug' });
  private readonly hud = document.querySelector<HTMLDivElement>('#hud')!;
  private orbit: OrbitControls | null = null;
  private frames = 0;
  private windowStart = performance.now();
  private worst = 0;
  private fps = 0;
  private readonly state = { freeCam: false, bridgeFixed: false };

  constructor(private readonly hooks: DebugHooks) {
    this.hud.style.display = 'block';
    const g = this.gui;
    g.close();

    const move = g.addFolder('Movement');
    move.add(tuning, 'walkSpeed', 1, 10, 0.1);
    move.add(tuning, 'runSpeed', 2, 14, 0.1);
    move.add(tuning, 'groundAccel', 5, 120, 1);
    move.add(tuning, 'airAccel', 2, 60, 1);
    move.add(tuning, 'jumpHeight', 0.5, 5, 0.05);
    move.add(tuning, 'doubleJumpHeight', 0.5, 4, 0.05);
    move.add(tuning, 'riseGravity', 8, 60, 0.5);
    move.add(tuning, 'fallGravity', 8, 80, 0.5);
    move.add(tuning, 'jumpCutMultiplier', 1, 5, 0.1);
    move.add(tuning, 'coyoteTime', 0, 0.4, 0.01);
    move.add(tuning, 'jumpBuffer', 0, 0.4, 0.01);
    move.add(tuning, 'turnRate', 2, 30, 0.5);

    const cam = g.addFolder('Camera');
    cam.add(cameraTuning, 'distance', 2, 20, 0.1);
    cam.add(cameraTuning, 'defaultPitch', -0.2, 1.1, 0.01);
    cam.add(cameraTuning, 'targetHeight', 0, 3, 0.05);
    cam.add(cameraTuning, 'recenterDelay', 0, 5, 0.1);
    cam.add(cameraTuning, 'recenterRate', 0, 6, 0.1);
    cam.add(cameraTuning, 'lookAhead', 0, 1.5, 0.05);
    cam.add(cameraTuning, 'fov', 30, 90, 1).onChange((v: number) => {
      hooks.follow.camera.fov = v;
      hooks.follow.camera.updateProjectionMatrix();
    });
    cam
      .add(this.state, 'freeCam')
      .name('free camera')
      .onChange((on: boolean) => this.setFreeCam(on));

    const world = g.addFolder('Abilities & world');
    world.add(abilities, 'doubleJump').name('double jump (Bee Wings)');
    world
      .add(this.state, 'bridgeFixed')
      .name('bridge fixed')
      .onChange((v: boolean) => hooks.graybox.setBridgeFixed(v));

    const look = g.addFolder('Look');
    const relight = () => hooks.lighting.apply();
    const repost = () => hooks.post.apply();
    look.add(lightingTuning, 'sunIntensity', 0, 8, 0.05).onChange(relight);
    look.add(lightingTuning, 'hemiIntensity', 0, 4, 0.05).onChange(relight);
    look.add(lightingTuning, 'envIntensity', 0, 2, 0.05).onChange(relight);
    look.add(lightingTuning, 'fogDensity', 0, 0.03, 0.0005).onChange(relight);
    look.add(postTuning, 'bloomIntensity', 0, 3, 0.05).onChange(repost);
    look.add(postTuning, 'bloomThreshold', 0, 2, 0.01).onChange(repost);
    look.add(postTuning, 'tiltShift').onChange(repost);
    look.add(postTuning, 'tiltFocusArea', 0, 1, 0.01).onChange(repost);
    look.add(postTuning, 'tiltFeather', 0, 1, 0.01).onChange(repost);
    look.add(postTuning, 'tiltOffset', -0.5, 0.5, 0.01).onChange(repost);
    look.add(postTuning, 'vignette', 0, 1, 0.01).onChange(repost);
    look.add(postTuning, 'saturation', -1, 1, 0.01).onChange(repost);
    look.add(postTuning, 'contrast', -0.5, 0.5, 0.01).onChange(repost);

    const tp = g.addFolder('Teleport');
    AREAS.forEach((a, i) =>
      tp.add({ go: () => hooks.teleport(a.id) }, 'go').name(`${i + 1}. ${a.name}`),
    );

    window.addEventListener('keydown', (e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= AREAS.length) hooks.teleport(AREAS[n - 1].id);
    });
  }

  private setFreeCam(on: boolean): void {
    const { follow, renderer } = this.hooks;
    follow.enabled = !on;
    if (on) {
      this.orbit = new OrbitControls(follow.camera, renderer.domElement);
      this.orbit.target.copy(this.hooks.playerPosition());
      this.orbit.update();
    } else {
      this.orbit?.dispose();
      this.orbit = null;
    }
  }

  update(now: number, dt: number): void {
    this.orbit?.update();
    this.frames++;
    this.worst = Math.max(this.worst, dt * 1000);
    if (now - this.windowStart < 500) return;
    this.fps = (this.frames * 1000) / (now - this.windowStart);
    const { calls, triangles } = this.hooks.renderer.info.render;
    const p = this.hooks.playerPosition();
    this.hud.textContent = [
      `${this.fps.toFixed(0)} fps (worst ${this.worst.toFixed(1)} ms)`,
      `${calls} draw calls · ${(triangles / 1000).toFixed(0)}k tris`,
      `pos ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`,
      `double jump ${abilities.doubleJump ? 'on' : 'off'}`,
    ].join('\n');
    this.frames = 0;
    this.worst = 0;
    this.windowStart = now;
  }
}
