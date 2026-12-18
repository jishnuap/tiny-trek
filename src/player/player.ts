/**
 * Yamika's character controller: a kinematic capsule moved by Rapier's character
 * controller, with jump logic from motion.ts. Runs at a fixed 60 Hz; the visual is
 * interpolated between steps.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { InputFrame } from '../core/input';
import type { Physics } from '../core/physics';
import { Avatar } from './avatar';
import {
  approach2,
  createVerticalState,
  lerpAngle,
  stepVertical,
  targetSpeed,
  type JumpKind,
} from './motion';
import { abilities, tuning } from './tuning';

export interface PlayerEvents {
  jump?(kind: Exclude<JumpKind, null>): void;
  land?(impactSpeed: number, bounced: boolean): void;
}

/**
 * Up-component of the touched surface's normal (pointing out of the surface, towards her).
 * Rapier's normal2 points into the surface: standing on flat ground gives normal2.y = -1.
 */
const surfaceNormalY = (c: RAPIER.CharacterCollision) => -c.normal2.y;

const HALF_HEIGHT = () => tuning.capsuleHalfHeight + tuning.capsuleRadius;

export class Player {
  readonly avatar = new Avatar();
  readonly collider: RAPIER.Collider;
  private readonly body: RAPIER.RigidBody;
  private readonly controller: RAPIER.KinematicCharacterController;

  /** Feet position at the current and previous fixed step. */
  readonly position = new THREE.Vector3();
  private readonly prevPosition = new THREE.Vector3();
  /** Interpolated feet position for rendering. */
  readonly renderPosition = new THREE.Vector3();

  readonly velocity = new THREE.Vector3();
  private readonly vertical = createVerticalState();
  grounded = false;
  private facing = 0;
  lanternOn = false;
  /** False until she takes the lantern off its hook (quest 0). */
  hasLantern = true;
  events: PlayerEvents = {};

  private readonly probe = new THREE.Vector3();
  private readonly minGroundNormalY = Math.cos(THREE.MathUtils.degToRad(tuning.maxSlopeDeg + 3));

  constructor(private readonly physics: Physics) {
    const R = physics.R;
    this.body = physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.world.createCollider(
      R.ColliderDesc.capsule(tuning.capsuleHalfHeight, tuning.capsuleRadius),
      this.body,
    );
    this.controller = physics.world.createCharacterController(0.02);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.enableAutostep(tuning.autostepHeight, 0.15, false);
    this.controller.enableSnapToGround(0.3);
    this.controller.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(tuning.maxSlopeDeg));
    this.controller.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(tuning.maxSlopeDeg + 5));
    this.controller.setSlideEnabled(true);
    this.controller.setApplyImpulsesToDynamicBodies(false);
  }

  teleport(x: number, y: number, z: number, facing?: number): void {
    this.position.set(x, y + 0.05, z);
    this.prevPosition.copy(this.position);
    this.renderPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
    this.vertical.vy = 0;
    this.grounded = false;
    if (facing !== undefined) this.facing = facing;
    this.body.setTranslation({ x, y: this.position.y + HALF_HEIGHT(), z }, true);
    this.body.setNextKinematicTranslation({ x, y: this.position.y + HALF_HEIGHT(), z });
  }

  /** One fixed physics step. `cameraYaw` orients the stick relative to the view. */
  fixedUpdate(dt: number, input: InputFrame, cameraYaw: number): void {
    this.prevPosition.copy(this.position);

    if (input.lanternPressed && this.hasLantern) {
      this.lanternOn = !this.lanternOn;
      this.avatar.setLantern(this.lanternOn);
    }

    // Horizontal: stick relative to camera.
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const dirX = input.moveX * cos - input.moveY * sin;
    const dirZ = -input.moveX * sin - input.moveY * cos;
    const mag = Math.min(1, Math.hypot(input.moveX, input.moveY));
    const speed = targetSpeed(mag, input.walk, tuning);
    const len = Math.hypot(dirX, dirZ) || 1;
    const targetX = (dirX / len) * speed;
    const targetZ = (dirZ / len) * speed;
    const accel = this.grounded ? tuning.groundAccel : tuning.airAccel;
    [this.velocity.x, this.velocity.z] = approach2(
      this.velocity.x,
      this.velocity.z,
      targetX,
      targetZ,
      accel * dt,
    );

    // Vertical.
    const wasGrounded = this.grounded;
    const jumped = stepVertical(this.vertical, input, this.grounded, abilities, tuning, dt);
    if (jumped === 'air' && speed > 0) {
      // A double jump turns her straight towards the stick: mid-air corrections feel responsive.
      const keep = Math.max(speed, Math.hypot(this.velocity.x, this.velocity.z));
      this.velocity.x = (targetX / speed) * keep;
      this.velocity.z = (targetZ / speed) * keep;
    }
    if (jumped) {
      this.avatar.kick(jumped === 'ground' ? 3.2 : 2.4);
      this.avatar.onJump();
      this.events.jump?.(jumped);
      if (jumped === 'air') this.avatar.flap();
    }
    const vy = this.vertical.vy;

    const desired = { x: this.velocity.x * dt, y: vy * dt, z: this.velocity.z * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    const moved = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded() && !(jumped && vy > 0);
    this.clipVelocityAgainstWalls();
    if (this.grounded && !this.onWalkableGround(moved)) {
      // Rapier also reports "grounded" against steep cliff faces. Treat those as air so she
      // slides down instead of being able to jump (or walk) up a cliff step by step.
      this.grounded = false;
    }

    // Bumped head: stop rising. Only a downward-facing surface counts, so scraping past the
    // top corner of a wall while pressing into it doesn't kill the jump.
    if (vy > 0 && moved.y < desired.y * 0.5 && this.touchedCeiling()) this.vertical.vy = 0;

    if (!wasGrounded && this.grounded && vy < 0) {
      const impact = -vy;
      if (impact >= tuning.bounceImpactSpeed) {
        this.vertical.vy = tuning.bounceSpeed;
        this.vertical.jumping = false;
        this.grounded = false;
        this.avatar.kick(-4);
        this.avatar.onJump();
        this.events.land?.(impact, true);
      } else {
        this.avatar.kick(-Math.min(3.5, impact * 0.28));
        this.avatar.onLand(impact);
        this.events.land?.(impact, false);
      }
    }

    this.position.x += moved.x;
    this.position.y += moved.y;
    this.position.z += moved.z;
    this.body.setNextKinematicTranslation({
      x: this.position.x,
      y: this.position.y + HALF_HEIGHT(),
      z: this.position.z,
    });

    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (hSpeed > 0.3) {
      this.facing = lerpAngle(
        this.facing,
        Math.atan2(this.velocity.x, this.velocity.z),
        1 - Math.exp(-tuning.turnRate * dt),
      );
    }
  }

  private touchedCeiling(): boolean {
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const c = this.controller.computedCollision(i);
      if (c && surfaceNormalY(c) < -0.5) return true;
    }
    return false;
  }

  /**
   * Removes the part of her horizontal speed that pushes into a steep surface she touched.
   * Without this, running into a cliff in mid-air makes the controller slide her up the face,
   * which lets repeated jumps climb cliffs meant to be gates.
   */
  private clipVelocityAgainstWalls(): void {
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const c = this.controller.computedCollision(i);
      if (!c) continue;
      // Surface normal pointing out of the surface, towards her.
      const sx = -c.normal2.x;
      const sy = -c.normal2.y;
      const sz = -c.normal2.z;
      if (sy >= this.minGroundNormalY) continue;
      const len = Math.hypot(sx, sz);
      if (len < 0.2) continue;
      const nx = sx / len;
      const nz = sz / len;
      const into = this.velocity.x * nx + this.velocity.z * nz;
      if (into < 0) {
        this.velocity.x -= nx * into;
        this.velocity.z -= nz * into;
      }
    }
  }

  /**
   * True if she is supported by a walkable surface: either directly below her, or one the
   * controller touched during this move (covers standing on ledge edges).
   */
  private onWalkableGround(moved: { x: number; y: number; z: number }): boolean {
    const min = this.minGroundNormalY;
    this.probe.set(
      this.position.x + moved.x,
      this.position.y + moved.y + 0.3,
      this.position.z + moved.z,
    );
    const ny = this.physics.groundNormalY(this.probe, 0.7, this.collider);
    if (ny !== null && ny >= min) return true;
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const c = this.controller.computedCollision(i);
      if (c && surfaceNormalY(c) >= min) return true;
    }
    return false;
  }

  /** Interpolates the visual between fixed steps and animates it. */
  renderUpdate(alpha: number, dt: number): void {
    this.renderPosition.lerpVectors(this.prevPosition, this.position, alpha);
    this.avatar.root.position.copy(this.renderPosition);
    this.avatar.root.rotation.y = this.facing;
    this.avatar.update(
      dt,
      Math.hypot(this.velocity.x, this.velocity.z),
      this.grounded,
      this.vertical.vy,
    );
  }

  /** Turns her to face a point (e.g. whoever she's talking to). */
  faceTowards(x: number, z: number): void {
    this.facing = Math.atan2(x - this.position.x, z - this.position.z);
  }

  get facingAngle(): number {
    return this.facing;
  }
}
