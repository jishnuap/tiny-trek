/**
 * Picks the one thing Yamika would interact with: the nearest enabled interactable in
 * range, preferring what she's facing. Things right next to her count even if behind her,
 * so she never has to dance around to get a prompt.
 */
import * as THREE from 'three';

export interface Interactable {
  id: string;
  /** World position of the thing (live: may be updated by its owner). */
  position: THREE.Vector3;
  /** How close she must be (horizontal distance). */
  radius: number;
  /** Prompt height above `position`. */
  promptHeight: number;
  /** Explicit prompt position (overrides position + promptHeight), e.g. above a head. */
  promptAt?: THREE.Vector3;
  /** Emoji for the prompt; null = not interactable right now. */
  icon(): string | null;
  /** Higher wins ties (e.g. a critter over an item lying at its feet). */
  priority?: number;
  action(): void;
}

/** Anything closer than this counts no matter which way she faces. */
const ALWAYS_RANGE = 1.1;
/** Minimum facing (cosine) for things further away: about ±100°. */
const MIN_FACING = -0.17;

export class InteractionSystem {
  private readonly items = new Map<string, Interactable>();
  current: Interactable | null = null;
  readonly promptAt = new THREE.Vector3();

  add(i: Interactable): void {
    this.items.set(i.id, i);
  }

  remove(id: string): void {
    this.items.delete(id);
    if (this.current?.id === id) this.current = null;
  }

  /** Chooses the current target. `feet`: her position; `facing`: yaw (atan2(x, z)). */
  update(feet: THREE.Vector3, facing: number): Interactable | null {
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const it of this.items.values()) {
      const dx = it.position.x - feet.x;
      const dz = it.position.z - feet.z;
      const dist = Math.hypot(dx, dz);
      if (dist > it.radius) continue;
      if (Math.abs(it.position.y - feet.y) > it.radius + 2) continue;
      if (it.icon() === null) continue;
      const dot = dist > 1e-3 ? (dx * fx + dz * fz) / dist : 1;
      if (dist > ALWAYS_RANGE && dot < MIN_FACING) continue;
      // Distance relative to range, nudged by facing and priority.
      const score = dist / it.radius - dot * 0.25 - (it.priority ?? 0);
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
    this.current = best;
    if (best?.promptAt) this.promptAt.copy(best.promptAt);
    else if (best) this.promptAt.copy(best.position).setY(best.position.y + best.promptHeight);
    return best;
  }

  /** Runs the current target's action. Returns false if there was nothing to do. */
  interact(): boolean {
    if (!this.current) return false;
    this.current.action();
    return true;
  }
}
