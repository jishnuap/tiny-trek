/**
 * Third-person follow camera: low behind Yamika so the garden feels huge.
 * - Drag to orbit (yaw/pitch); after a pause it drifts back behind her as she moves.
 * - Looks slightly ahead of her movement.
 * - Pulls in when something is between her and the camera (never clips behind walls).
 */
import * as THREE from 'three';
import type { InputFrame } from '../core/input';
import type { Collider, Physics } from '../core/physics';
import { heightAt } from '../world/layout';
import { lerpAngle } from './motion';

export const cameraTuning = {
  distance: 6.5,
  defaultPitch: 0.2,
  minPitch: -0.25,
  maxPitch: 1.15,
  targetHeight: 0.95,
  recenterDelay: 1.5,
  recenterRate: 1.6,
  pitchReturnDelay: 2.5,
  lookAhead: 0.35,
  fov: 55,
};

export class FollowCamera {
  readonly camera: THREE.PerspectiveCamera;
  yaw = 0;
  pitch = cameraTuning.defaultPitch;
  private dist = cameraTuning.distance;
  private readonly target = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  enabled = true;
  /** While set (e.g. in a conversation), the camera swings round to this yaw. */
  holdYaw: number | null = null;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(cameraTuning.fov, aspect, 0.1, 900);
  }

  /** Snap behind the player (on spawn / teleport). */
  snap(feet: THREE.Vector3, facing: number): void {
    this.yaw = facing + Math.PI;
    this.pitch = cameraTuning.defaultPitch;
    this.ahead.set(0, 0, 0);
    this.target.copy(feet).setY(feet.y + cameraTuning.targetHeight);
    this.dist = cameraTuning.distance;
  }

  update(
    dt: number,
    feet: THREE.Vector3,
    velocity: THREE.Vector3,
    input: InputFrame,
    physics: Physics,
    exclude: Collider,
  ): void {
    const t = cameraTuning;

    // Manual orbit.
    this.yaw -= input.lookX;
    this.pitch = THREE.MathUtils.clamp(this.pitch + input.lookY, t.minPitch, t.maxPitch);

    if (this.holdYaw !== null) {
      this.yaw = lerpAngle(this.yaw, this.holdYaw, 1 - Math.exp(-2.5 * dt));
    }

    // Auto-recenter behind the direction of travel (not when running at the camera).
    const hSpeed = Math.hypot(velocity.x, velocity.z);
    if (input.sinceLook > t.recenterDelay && hSpeed > 1) {
      const behind = Math.atan2(-velocity.x, -velocity.z);
      const diff = Math.abs(Math.atan2(Math.sin(behind - this.yaw), Math.cos(behind - this.yaw)));
      if (diff < 2.3) {
        const rate = t.recenterRate * Math.min(1, hSpeed / 4);
        this.yaw = lerpAngle(this.yaw, behind, 1 - Math.exp(-rate * dt));
      }
    }
    if (input.sinceLook > t.pitchReturnDelay) {
      this.pitch += (t.defaultPitch - this.pitch) * (1 - Math.exp(-1.2 * dt));
    }

    // Target: above her head, a little ahead of her movement. Vertical follow is softer.
    this.ahead.lerp(
      this.tmpDir.set(velocity.x, 0, velocity.z).multiplyScalar(t.lookAhead),
      1 - Math.exp(-3 * dt),
    );
    const goalX = feet.x + this.ahead.x;
    const goalY = feet.y + t.targetHeight;
    const goalZ = feet.z + this.ahead.z;
    const kXZ = 1 - Math.exp(-14 * dt);
    const kY = 1 - Math.exp(-7 * dt);
    this.target.x += (goalX - this.target.x) * kXZ;
    this.target.z += (goalZ - this.target.z) * kXZ;
    this.target.y += (goalY - this.target.y) * kY;

    // Offset direction from target to camera.
    const cp = Math.cos(this.pitch);
    const dir = this.tmpDir.set(
      Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cp,
    );

    // Collision: pull in instantly, ease back out.
    const hit = physics.raycast(this.target, dir, t.distance + 0.5, exclude);
    const allowed = hit === null ? t.distance : Math.max(0.6, Math.min(t.distance, hit - 0.35));
    if (allowed < this.dist) this.dist = allowed;
    else this.dist += (allowed - this.dist) * (1 - Math.exp(-3 * dt));

    if (!this.enabled) return;
    const cam = this.camera.position.copy(this.target).addScaledVector(dir, this.dist);
    const floor = heightAt(cam.x, cam.z) + 0.35;
    if (cam.y < floor) cam.y = floor;
    this.camera.lookAt(this.target);
  }

  /** Yaw used to orient the stick: the direction the camera is looking. */
  get stickYaw(): number {
    return this.yaw;
  }
}
