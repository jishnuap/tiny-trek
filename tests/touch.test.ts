import { describe, expect, it } from 'vitest';
import { stickVector } from '../src/ui/touchControls';

describe('stickVector', () => {
  it('ignores tiny movements (deadzone)', () => {
    expect(stickVector(3, 3, 56, 0.12)).toEqual({ x: 0, y: 0 });
  });

  it('maps screen-up to forward', () => {
    const v = stickVector(0, -56, 56, 0.12);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo(1);
  });

  it('clamps beyond the stick radius', () => {
    const v = stickVector(200, 0, 56, 0.12);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });

  it('grows smoothly from the deadzone edge', () => {
    const v = stickVector(28, 0, 56, 0.12);
    expect(v.x).toBeGreaterThan(0.3);
    expect(v.x).toBeLessThan(0.6);
  });
});
