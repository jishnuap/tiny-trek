/**
 * Yamika's rigged model (public/models/yamika.glb, built in Blender: art/blender/).
 * Faces +z at rotation 0, origin at the feet. The graybox stand-in shows until it loads.
 *
 * Animation: clips are blended by hand. Locomotion (idle/walk/run) is driven by one shared
 * phase so feet stay in step while walk and run cross-fade; everything else is a weighted
 * layer whose weights are smoothed and normalised to sum to 1 each frame.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { palette } from '../render/palette';
import { GrayboxAvatar } from './grayboxAvatar';

/** The Blender model is 1.2 m tall; the capsule is 1 unit. */
const MODEL_SCALE = 0.85;
/** World units travelled per full walk / run cycle (sets how fast the feet move). */
const WALK_STRIDE = 2.1;
const RUN_STRIDE = 3.2;
/** Seconds standing still before she glances around. */
const IDLE_LOOK_AFTER = 7;

const CLIPS = [
  'idle',
  'idle_look',
  'walk',
  'run',
  'jump_up',
  'fall',
  'land',
  'carry_idle',
  'carry_walk',
  'lantern_raise',
  'wave',
  'celebrate',
  'splash',
] as const;
export type AvatarClip = (typeof CLIPS)[number];
/** Clips another system may play once over everything else. */
export type Emote = 'wave' | 'celebrate' | 'splash';

const ONE_SHOTS: readonly AvatarClip[] = [
  'idle_look',
  'jump_up',
  'land',
  'lantern_raise',
  'wave',
  'celebrate',
  'splash',
];

const smooth = (e0: number, e1: number, x: number) => THREE.MathUtils.smoothstep(x, e0, e1);

let gltfPromise: Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF> | null = null;
function loadModel() {
  if (!gltfPromise) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    gltfPromise = loader.loadAsync(`${import.meta.env.BASE_URL}models/yamika.glb`);
  }
  return gltfPromise;
}

export class Avatar {
  readonly root = new THREE.Group();
  /** Squash/stretch and lean pivot at the feet. */
  private readonly body = new THREE.Group();
  readonly lanternLight = new THREE.PointLight(palette.lanternGlow, 0, 9, 1.6);
  /** Something worth looking at (set by gameplay); she turns her head towards it. */
  lookTarget: THREE.Vector3 | null = null;
  /** Head pose from the animation, and what updateHead turned it to (see updateHead). */
  private headBase = new THREE.Quaternion();
  private headTurned: THREE.Quaternion | null = null;
  carrying = false;
  ready = false;

  private graybox: GrayboxAvatar | null = new GrayboxAvatar();
  private model?: THREE.Object3D;
  private mixer?: THREE.AnimationMixer;
  private readonly actions = new Map<AvatarClip, THREE.AnimationAction>();
  private readonly weights = new Map<AvatarClip, number>();
  private readonly targets = new Map<AvatarClip, number>();

  private head?: THREE.Object3D;
  private jarPivot?: THREE.Object3D;
  /** The pivot's rest orientation relative to the root, so the jar keeps its modelled pose. */
  private readonly jarRest = new THREE.Quaternion();
  private jarMaterial?: THREE.MeshStandardMaterial;

  private lanternOn = false;
  private squash = 0;
  private squashVel = 0;
  private phase = 0;
  /** Where she is in her walk/run cycle, 0..1 (feet land near 0 and 0.5). */
  get stridePhase(): number {
    return this.phase;
  }
  private airTime = 0;
  private landTimer = 0;
  private idleTimer = 0;
  private emote: Emote | null = null;
  private hasLantern = true;
  private wings: THREE.Group | null = null;
  private flapT = 1;
  private clock = 0;
  private emoteTimer = 0;
  private lastYaw = 0;
  private lean = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private readonly swing = new THREE.Vector2();
  private readonly swingVel = new THREE.Vector2();
  private readonly prevPos = new THREE.Vector3();
  private readonly prevVel = new THREE.Vector3();
  private hasPrev = false;

  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpQ2 = new THREE.Quaternion();
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  constructor() {
    this.root.add(this.body);
    this.body.add(this.graybox!.root);
    loadModel()
      .then((gltf) => this.attachModel(gltf))
      .catch((err) => console.error('Could not load yamika.glb; keeping the graybox.', err));
  }

  private attachModel(gltf: import('three/examples/jsm/loaders/GLTFLoader.js').GLTF): void {
    const model = gltf.scene;
    model.scale.setScalar(MODEL_SCALE);
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Skinned bounds are computed in bind pose; animated limbs can leave them.
      mesh.frustumCulled = false;
    });

    // Lantern: re-pivot the jar at the knot (the lantern bone's origin) so it can hang
    // upright and swing, and give it its own glowing material.
    const jar = model.getObjectByName('LanternJar') as THREE.Mesh | undefined;
    const lanternBone = model.getObjectByName('lantern');
    if (jar && lanternBone) {
      const pivot = new THREE.Object3D();
      lanternBone.add(pivot);
      model.updateMatrixWorld(true);
      pivot.attach(jar);
      // Rest orientation of the pivot in the root's frame (model space at bind pose).
      model.updateMatrixWorld(true);
      pivot
        .getWorldQuaternion(this.jarRest)
        .premultiply(model.getWorldQuaternion(new THREE.Quaternion()).invert());
      const src = jar.material as THREE.MeshStandardMaterial;
      const m = src.clone();
      m.emissive = new THREE.Color(palette.lanternGlow);
      m.emissiveMap = src.map;
      m.emissiveIntensity = 0;
      jar.material = m;
      this.jarMaterial = m;
      this.jarPivot = pivot;
      this.lanternLight.position.set(0, -0.12, 0);
      pivot.add(this.lanternLight);
    } else {
      this.body.add(this.lanternLight);
    }
    this.head = model.getObjectByName('head');

    this.mixer = new THREE.AnimationMixer(model);
    for (const name of CLIPS) {
      const clip = gltf.animations.find((c) => c.name === name);
      if (!clip) {
        console.warn(`yamika.glb has no clip "${name}"`);
        continue;
      }
      const action = this.mixer.clipAction(clip);
      if (ONE_SHOTS.includes(name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      if (name === 'walk' || name === 'run' || name === 'carry_walk') action.timeScale = 0;
      action.setEffectiveWeight(0);
      action.play();
      this.actions.set(name, action);
      this.weights.set(name, 0);
    }
    this.weights.set('idle', 1);

    if (this.graybox) {
      this.body.remove(this.graybox.root);
      this.graybox = null;
    }
    this.model = model;
    this.body.add(model);
    this.setLantern(this.lanternOn);
    this.setHasLantern(this.hasLantern);
    this.ready = true;
  }

  /** Without the lantern (before she takes it off its hook) the jar is hidden. */
  setHasLantern(has: boolean): void {
    this.hasLantern = has;
    if (this.jarPivot) this.jarPivot.visible = has;
  }

  /** Bumble's spare wings on her back (double jump). */
  setWings(on: boolean): void {
    if (on && !this.wings) {
      this.wings = makeWings();
      this.wings.position.set(0, 0.6, -0.24);
      this.body.add(this.wings);
    }
    if (this.wings) this.wings.visible = on;
  }

  /** A quick flutter (the double jump). */
  flap(): void {
    this.flapT = 0;
  }

  private updateWings(dt: number, time: number): void {
    const w = this.wings;
    if (!w?.visible) return;
    this.flapT = Math.min(1, this.flapT + dt / 0.5);
    const fast = 1 - this.flapT;
    const a = 0.25 + Math.sin(time * (3 + fast * 40)) * (0.12 + fast * 0.5);
    w.children[0].rotation.y = a;
    w.children[1].rotation.y = -a;
  }

  setLantern(on: boolean): void {
    this.lanternOn = on;
    this.lanternLight.intensity = on ? 6 : 0;
    if (this.jarMaterial) this.jarMaterial.emissiveIntensity = on ? 2.4 : 0;
    this.graybox?.setLantern(on);
    if (on) this.restart('lantern_raise');
  }

  /** Kicks the squash spring: positive stretches (jump), negative squashes (landing). */
  kick(amount: number): void {
    this.squashVel += amount;
    this.graybox?.kick(amount);
  }

  onJump(): void {
    this.restart('jump_up');
    this.airTime = 0.2;
  }

  onLand(impact: number): void {
    if (impact > 3) {
      this.restart('land');
      this.landTimer = this.actions.get('land')?.getClip().duration ?? 0.33;
    }
  }

  /** Plays a full-body emote once (e.g. wave at a critter, celebrate a found item). */
  play(emote: Emote): void {
    this.emote = emote;
    this.restart(emote);
    this.emoteTimer = this.actions.get(emote)?.getClip().duration ?? 1;
  }

  private restart(name: AvatarClip): void {
    const a = this.actions.get(name);
    if (a) a.reset().play();
  }

  update(dt: number, speed: number, grounded: boolean, vy = 0): void {
    // Squash spring (gentler than the graybox: the animations carry most of the motion).
    const k = 180;
    const damping = 16;
    this.squashVel += (-k * this.squash - damping * this.squashVel) * dt;
    this.squash += this.squashVel * dt;
    const s = THREE.MathUtils.clamp(this.squash, -0.3, 0.3) * 0.45;
    this.body.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);

    if (this.graybox) {
      this.graybox.update(dt, speed, grounded);
      return;
    }
    if (!this.mixer) return;

    this.updateLean(dt, speed);
    this.chooseWeights(dt, speed, grounded, vy);
    this.mixer.update(dt);
    this.root.updateMatrixWorld(true);
    this.updateHead(dt);
    this.updateLantern(dt);
    this.clock += dt;
    this.updateWings(dt, this.clock);
  }

  private updateLean(dt: number, speed: number): void {
    let dYaw = this.root.rotation.y - this.lastYaw;
    dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    this.lastYaw = this.root.rotation.y;
    const yawRate = dt > 0 ? dYaw / dt : 0;
    const target = THREE.MathUtils.clamp(-yawRate * speed * 0.018, -0.28, 0.28);
    this.lean += (target - this.lean) * (1 - Math.exp(-10 * dt));
    this.body.rotation.z = this.lean;
  }

  private chooseWeights(dt: number, speed: number, grounded: boolean, vy: number): void {
    const t = this.targets;
    for (const name of CLIPS) t.set(name, 0);

    this.airTime = grounded ? 0 : this.airTime + dt;
    this.landTimer = Math.max(0, this.landTimer - dt);
    const inAir = !grounded && this.airTime > 0.12;

    // Locomotion phase shared by walk and run.
    const runW = smooth(4.6, 6.2, speed);
    const stride = WALK_STRIDE + (RUN_STRIDE - WALK_STRIDE) * runW;
    if (grounded) this.phase = (this.phase + (speed * dt) / stride) % 1;
    for (const name of ['walk', 'run', 'carry_walk'] as const) {
      const a = this.actions.get(name);
      if (a) a.time = this.phase * a.getClip().duration;
    }

    if (this.emote) {
      this.emoteTimer -= dt;
      if (this.emoteTimer <= 0 || speed > 1 || inAir) this.emote = null;
    }

    if (this.emote) {
      t.set(this.emote, 1);
    } else if (inAir) {
      t.set(vy > 0 ? 'jump_up' : 'fall', 1);
    } else {
      const moveW = smooth(0.2, 1.0, speed);
      const idleW = 1 - moveW;
      if (this.carrying) {
        t.set('carry_idle', idleW);
        t.set('carry_walk', moveW);
      } else {
        t.set('walk', moveW * (1 - runW));
        t.set('run', moveW * runW);
        // Standing still: hold the lantern up while it's lit, otherwise idle (and glance around).
        const standing = idleW > 0.9;
        this.idleTimer = standing && !this.lanternOn ? this.idleTimer + dt : 0;
        if (this.idleTimer > IDLE_LOOK_AFTER) {
          this.restart('idle_look');
          this.idleTimer = -(this.actions.get('idle_look')?.getClip().duration ?? 4);
        }
        const looking = this.idleTimer < 0 ? 1 : 0;
        if (this.lanternOn) t.set('lantern_raise', idleW);
        else {
          t.set('idle_look', idleW * looking);
          t.set('idle', idleW * (1 - looking));
        }
      }
      if (this.landTimer > 0) {
        const w = Math.min(1, this.landTimer * 4) * (1 - moveW * 0.6);
        for (const [name, v] of t) t.set(name, v * (1 - w));
        t.set('land', w);
      }
    }

    // Smooth towards the targets, then normalise so the pose never sags towards bind pose.
    const rate = 1 - Math.exp(-(inAir ? 14 : 10) * dt);
    let sum = 0;
    for (const name of CLIPS) {
      const w = this.weights.get(name)! + (t.get(name)! - this.weights.get(name)!) * rate;
      this.weights.set(name, w < 0.002 ? 0 : w);
      sum += this.weights.get(name)!;
    }
    for (const name of CLIPS) {
      const a = this.actions.get(name);
      if (!a) continue;
      const w = sum > 0 ? this.weights.get(name)! / sum : name === 'idle' ? 1 : 0;
      a.setEffectiveWeight(w);
      a.enabled = w > 0;
    }
  }

  /** Turns the head towards lookTarget (on top of the animation). */
  private updateHead(dt: number): void {
    if (!this.head) return;
    // The mixer only writes a bone when its animated value changes, so if the head is still
    // where we turned it last frame, start again from the animated pose (never stack turns).
    if (this.headTurned && this.head.quaternion.equals(this.headTurned)) {
      this.head.quaternion.copy(this.headBase);
    }
    this.headTurned = null;
    let yaw = 0;
    let pitch = 0;
    // During an emote (cheer, wave) the head follows the animation only.
    if (this.lookTarget && !this.emote) {
      const local = this.root.worldToLocal(this.tmpV.copy(this.lookTarget));
      local.y -= 0.85;
      const dist = Math.hypot(local.x, local.z);
      yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -1.0, 1.0);
      pitch = THREE.MathUtils.clamp(Math.atan2(local.y, dist), -0.5, 0.5);
      if (Math.abs(Math.atan2(local.x, local.z)) > 2.0) yaw = pitch = 0; // behind her
    }
    const r = 1 - Math.exp(-6 * dt);
    this.lookYaw += (yaw - this.lookYaw) * r;
    this.lookPitch += (pitch - this.lookPitch) * r;
    if (Math.abs(this.lookYaw) + Math.abs(this.lookPitch) < 1e-3) return;
    // Rotate in world space about the root's up and side axes, then convert to bone-local.
    const parent = this.head.parent!;
    parent.getWorldQuaternion(this.tmpQ);
    this.head.getWorldQuaternion(this.tmpQ2);
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const up = this.tmpV.set(0, 1, 0).applyQuaternion(rootQ);
    const side = this.tmpV2.set(1, 0, 0).applyQuaternion(rootQ);
    const turn = new THREE.Quaternion()
      .setFromAxisAngle(up, this.lookYaw)
      .multiply(new THREE.Quaternion().setFromAxisAngle(side, -this.lookPitch));
    this.tmpQ2.premultiply(turn);
    this.headBase.copy(this.head.quaternion);
    this.head.quaternion.copy(this.tmpQ.invert().multiply(this.tmpQ2));
    this.headTurned = this.head.quaternion.clone();
    this.head.updateMatrixWorld(true);
  }

  /** Keeps the jar hanging upright under the knot and swinging with her motion. */
  private updateLantern(dt: number): void {
    const pivot = this.jarPivot;
    if (!pivot || dt <= 0) return;
    const pos = this.root.getWorldPosition(this.tmpV);
    if (!this.hasPrev) {
      this.prevPos.copy(pos);
      this.hasPrev = true;
    }
    const vel = this.tmpV2.copy(pos).sub(this.prevPos).divideScalar(dt);
    const acc = vel.clone().sub(this.prevVel).divideScalar(dt);
    this.prevPos.copy(pos);
    this.prevVel.copy(vel);
    // Acceleration in her frame: forward (z) swings the jar back, sideways (x) swings it out.
    const yaw = this.root.rotation.y;
    const fwd = acc.x * Math.sin(yaw) + acc.z * Math.cos(yaw);
    const sideA = acc.x * Math.cos(yaw) - acc.z * Math.sin(yaw);
    const k = 60;
    const c = 5;
    const drive = 0.012;
    this.swingVel.x += (-k * this.swing.x - c * this.swingVel.x - fwd * drive * k) * dt;
    this.swingVel.y += (-k * this.swing.y - c * this.swingVel.y + sideA * drive * k) * dt;
    this.swing.addScaledVector(this.swingVel, dt);
    this.swing.clampScalar(-0.6, 0.6);

    // Target world orientation: her yaw, tilted by the swing, times the modelled rest pose.
    this.euler.set(this.swing.x, yaw, this.swing.y, 'YXZ');
    const target = this.tmpQ2.setFromEuler(this.euler).multiply(this.jarRest);
    pivot.parent!.getWorldQuaternion(this.tmpQ);
    pivot.quaternion.copy(this.tmpQ.invert().multiply(target));
  }

  /** For debug: the loaded model, once ready. */
  get object(): THREE.Object3D | undefined {
    return this.model;
  }
}

/** Two translucent bee wings, hinged at her back (+x right, +y up, -z behind her). */
function makeWings(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.12, 0.28, 0.42, 0.34, 0.48, 0.16);
  shape.bezierCurveTo(0.52, 0.02, 0.3, -0.1, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 12);
  const mat = new THREE.MeshStandardMaterial({
    color: '#eaf6ff',
    emissive: '#bfe6ff',
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.6,
    roughness: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const side of [1, -1]) {
    const hinge = new THREE.Group();
    const m = new THREE.Mesh(geo, mat);
    // Wing plane faces backwards; mirror for the left wing.
    m.scale.x = side;
    m.rotation.x = -0.2;
    hinge.add(m);
    g.add(hinge);
  }
  return g;
}
