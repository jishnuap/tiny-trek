import { describe, expect, it } from 'vitest';
import {
  createVerticalState,
  lerpAngle,
  maxJumpDistance,
  stepVertical,
  targetSpeed,
  type JumpInput,
} from '../src/player/motion';
import { tuning } from '../src/player/tuning';

const DT = 1 / 60;
const noDouble = { doubleJump: false };
const withDouble = { doubleJump: true };

/** Simulates a flat floor at y = 0. `inputAt(frame)` gives the jump input per frame. */
function simulate(
  frames: number,
  inputAt: (f: number) => JumpInput,
  abilities = noDouble,
  startY = 0,
) {
  const s = createVerticalState();
  let y = startY;
  let grounded = y <= 0;
  let peak = y;
  const jumps: [number, string][] = [];
  for (let f = 0; f < frames; f++) {
    const kind = stepVertical(s, inputAt(f), grounded, abilities, tuning, DT);
    if (kind) jumps.push([f, kind]);
    y += s.vy * DT;
    if (y <= 0) {
      y = 0;
      grounded = true;
    } else grounded = false;
    peak = Math.max(peak, y);
  }
  return { peak, jumps, y };
}

const press =
  (frame: number, holdFrames = 999) =>
  (f: number) => ({
    jumpPressed: f === frame,
    jumpHeld: f >= frame && f < frame + holdFrames,
  });

describe('jumping', () => {
  it('reaches jumpHeight when the button is held', () => {
    const { peak } = simulate(120, press(5));
    expect(peak).toBeGreaterThan(tuning.jumpHeight - 0.15);
    expect(peak).toBeLessThan(tuning.jumpHeight + 0.05);
  });

  it('jumps lower on a quick tap (variable height)', () => {
    const { peak } = simulate(120, press(5, 3));
    expect(peak).toBeLessThan(tuning.jumpHeight * 0.75);
    expect(peak).toBeGreaterThan(0.5);
  });

  it('allows a jump shortly after walking off a ledge (coyote time)', () => {
    const s = createVerticalState();
    stepVertical(s, { jumpPressed: false, jumpHeld: false }, true, noDouble, tuning, DT);
    // Off the ledge for 0.1 s (< coyoteTime 0.12)
    for (let i = 0; i < 5; i++)
      stepVertical(s, { jumpPressed: false, jumpHeld: false }, false, noDouble, tuning, DT);
    expect(
      stepVertical(s, { jumpPressed: true, jumpHeld: true }, false, noDouble, tuning, DT),
    ).toBe('ground');
  });

  it('refuses a ground jump long after leaving a ledge', () => {
    const s = createVerticalState();
    stepVertical(s, { jumpPressed: false, jumpHeld: false }, true, noDouble, tuning, DT);
    for (let i = 0; i < 15; i++)
      stepVertical(s, { jumpPressed: false, jumpHeld: false }, false, noDouble, tuning, DT);
    expect(
      stepVertical(s, { jumpPressed: true, jumpHeld: true }, false, noDouble, tuning, DT),
    ).toBeNull();
  });

  it('remembers a press made just before landing (jump buffer)', () => {
    // Falls from y = 1: lands around frame 14. Press at frame 11 (≈ 0.05 s before landing).
    const { jumps } = simulate(60, press(11), noDouble, 1);
    expect(jumps.length).toBe(1);
    expect(jumps[0][1]).toBe('ground');
    expect(jumps[0][0]).toBeGreaterThan(11);
  });

  it('double jumps only when unlocked, once per airtime', () => {
    const twoPresses = (f: number) => ({
      jumpPressed: f === 5 || f === 25 || f === 35,
      jumpHeld: true,
    });
    expect(simulate(120, twoPresses, noDouble).jumps.map((j) => j[1])).toEqual(['ground']);
    const r = simulate(120, twoPresses, withDouble);
    expect(r.jumps.map((j) => j[1])).toEqual(['ground', 'air']);
    expect(r.peak).toBeGreaterThan(tuning.jumpHeight + 1.0);
  });

  it('caps fall speed', () => {
    const s = createVerticalState();
    for (let i = 0; i < 300; i++)
      stepVertical(s, { jumpPressed: false, jumpHeld: false }, false, noDouble, tuning, DT);
    expect(s.vy).toBe(-tuning.maxFallSpeed);
  });
});

describe('speed and helpers', () => {
  it('walks on a light stick push and runs on a full one', () => {
    expect(targetSpeed(0, false, tuning)).toBe(0);
    expect(targetSpeed(0.65, false, tuning)).toBeCloseTo(tuning.walkSpeed);
    expect(targetSpeed(1, false, tuning)).toBeCloseTo(tuning.runSpeed);
    expect(targetSpeed(1, true, tuning)).toBeCloseTo(tuning.walkSpeed);
  });

  it('computes a plausible running jump distance', () => {
    const d = maxJumpDistance(tuning);
    expect(d).toBeGreaterThan(4);
    expect(d).toBeLessThan(6);
  });

  it('interpolates angles the short way round', () => {
    expect(lerpAngle(3, -3, 0.5)).toBeCloseTo(Math.PI, 1);
  });
});
