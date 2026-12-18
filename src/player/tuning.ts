/**
 * Movement feel. 1 world unit = Yamika's height (≈2 cm). Editable live with ?debug.
 * Level design (src/world/layout.ts) and its tests depend on jumpHeight / runSpeed:
 * re-run `npm test` after changing them.
 */
export const tuning = {
  walkSpeed: 4,
  runSpeed: 7,
  groundAccel: 45,
  airAccel: 16,
  turnRate: 12,

  jumpHeight: 2.2,
  doubleJumpHeight: 1.6,
  riseGravity: 28,
  fallGravity: 34,
  /** Gravity multiplier while rising after the jump button is released (variable jump height). */
  jumpCutMultiplier: 2.6,
  maxFallSpeed: 18,
  coyoteTime: 0.12,
  jumpBuffer: 0.12,
  /** Landing faster than this triggers the soft bounce instead of a plain landing. */
  bounceImpactSpeed: 15,
  bounceSpeed: 4.5,

  capsuleRadius: 0.25,
  /** Half the cylinder part; total height = 2 * (halfHeight + radius) = 1.0. */
  capsuleHalfHeight: 0.25,
  autostepHeight: 0.45,
  maxSlopeDeg: 45,
};

export type Tuning = typeof tuning;

export const abilities = {
  doubleJump: false,
};

export type Abilities = typeof abilities;
