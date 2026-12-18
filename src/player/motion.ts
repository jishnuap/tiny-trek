/**
 * Pure movement maths: jump timing (coyote time, input buffer, variable height, double
 * jump) and speed from stick input. No physics engine here, so it is unit-testable.
 */
import type { Abilities, Tuning } from './tuning';

export interface VerticalState {
  vy: number;
  /** Time left in which a ground jump is still allowed after leaving the ground. */
  coyote: number;
  /** Time left in which a recent jump press still counts. */
  buffer: number;
  /** True from a jump until the next landing (enables variable jump height). */
  jumping: boolean;
  airJumps: number;
}

export interface JumpInput {
  jumpPressed: boolean;
  jumpHeld: boolean;
}

export type JumpKind = 'ground' | 'air' | null;

export function createVerticalState(): VerticalState {
  return { vy: 0, coyote: 0, buffer: 0, jumping: false, airJumps: 0 };
}

export const jumpVelocity = (height: number, gravity: number) => Math.sqrt(2 * gravity * height);

/** Small downward speed while grounded so the controller stays snapped to slopes. */
const GROUND_STICK = -1;

/**
 * Advances vertical motion by dt. `grounded` is the controller's result from the previous
 * move. Mutates `s` and returns which jump (if any) started this step.
 */
export function stepVertical(
  s: VerticalState,
  input: JumpInput,
  grounded: boolean,
  abilities: Abilities,
  t: Tuning,
  dt: number,
): JumpKind {
  if (grounded) {
    s.coyote = t.coyoteTime;
    s.airJumps = 0;
    if (s.vy <= 0) s.jumping = false;
  } else {
    s.coyote = Math.max(0, s.coyote - dt);
  }
  s.buffer = input.jumpPressed ? t.jumpBuffer : Math.max(0, s.buffer - dt);

  let jumped: JumpKind = null;
  if (s.buffer > 0 && s.coyote > 0) {
    s.vy = jumpVelocity(t.jumpHeight, t.riseGravity);
    jumped = 'ground';
  } else if (input.jumpPressed && abilities.doubleJump && s.airJumps < 1) {
    s.vy = jumpVelocity(t.doubleJumpHeight, t.riseGravity);
    s.airJumps++;
    jumped = 'air';
  }
  if (jumped) {
    // Half a step of gravity on take-off keeps the discrete peak at the designed height.
    s.vy -= t.riseGravity * dt * 0.5;
    s.coyote = 0;
    s.buffer = 0;
    s.jumping = true;
    return jumped;
  }

  if (grounded && s.vy <= 0) {
    s.vy = GROUND_STICK;
    return null;
  }
  let g = s.vy > 0 ? t.riseGravity : t.fallGravity;
  if (s.vy > 0 && s.jumping && !input.jumpHeld) g *= t.jumpCutMultiplier;
  s.vy = Math.max(s.vy - g * dt, -t.maxFallSpeed);
  return null;
}

/**
 * Target horizontal speed from stick magnitude (0..1). The inner part of the stick walks,
 * the outer part blends up to a run; `walk` (keyboard Shift) caps at walking speed.
 */
export function targetSpeed(magnitude: number, walk: boolean, t: Tuning): number {
  const m = Math.min(1, magnitude);
  if (m < 0.05) return 0;
  if (walk) return t.walkSpeed * m;
  const WALK_ZONE = 0.65;
  if (m < WALK_ZONE) return (t.walkSpeed * m) / WALK_ZONE;
  return t.walkSpeed + ((t.runSpeed - t.walkSpeed) * (m - WALK_ZONE)) / (1 - WALK_ZONE);
}

/** Moves (vx, vz) towards (tx, tz) by at most maxDelta. */
export function approach2(
  vx: number,
  vz: number,
  tx: number,
  tz: number,
  maxDelta: number,
): [number, number] {
  const dx = tx - vx;
  const dz = tz - vz;
  const d = Math.hypot(dx, dz);
  if (d <= maxDelta || d === 0) return [tx, tz];
  return [vx + (dx / d) * maxDelta, vz + (dz / d) * maxDelta];
}

/** Longest horizontal distance of a single running jump that lands at take-off height. */
export function maxJumpDistance(t: Tuning): number {
  const v0 = jumpVelocity(t.jumpHeight, t.riseGravity);
  const up = v0 / t.riseGravity;
  const down = Math.sqrt((2 * t.jumpHeight) / t.fallGravity);
  return t.runSpeed * (up + down);
}

/** Shortest-path angle interpolation. */
export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
