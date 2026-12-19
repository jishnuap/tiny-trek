import { describe, expect, it } from 'vitest';
import { AdaptiveQuality, pictureLevels } from '../src/core/adaptive';
import { parseSettings } from '../src/core/settings';

describe('settings', () => {
  it('falls back to defaults on missing or odd data', () => {
    const d = { leftHanded: false, picture: 'auto' };
    expect(parseSettings(null)).toEqual(d);
    expect(parseSettings('nonsense')).toEqual(d);
    expect(parseSettings('null')).toEqual(d);
    expect(parseSettings('{"picture":"ultra","leftHanded":"yes"}')).toEqual(d);
  });
  it('reads what was saved', () => {
    const d = { leftHanded: true, picture: 'fast' };
    expect(parseSettings(JSON.stringify(d))).toEqual(d);
  });
});

describe('adaptive picture quality', () => {
  /** Runs `seconds` of frames whose length depends on the current level. */
  const play = (a: AdaptiveQuality, seconds: number, frameTime: (level: number) => number) => {
    for (let t = 0; t < seconds;) {
      const dt = frameTime(a.level);
      a.frame(dt);
      t += dt;
    }
  };

  it('never asks for more pixels than the device cap', () => {
    for (const l of pictureLevels(1.1)) expect(l.pixelRatio).toBeLessThanOrEqual(1.1);
  });
  it('leaves a smooth game alone', () => {
    const a = new AdaptiveQuality(3, () => {});
    play(a, 60, () => 1 / 60);
    expect(a.level).toBe(0);
  });
  it('steps down until it runs smoothly, then stays', () => {
    const a = new AdaptiveQuality(3, () => {});
    play(a, 60, (l) => [1 / 40, 1 / 60, 1 / 60][l]);
    expect(a.level).toBe(1);
  });
  it('goes back to pretty when stepping down does not help (30 fps cap)', () => {
    const a = new AdaptiveQuality(3, () => {});
    play(a, 60, () => 1 / 30);
    expect(a.level).toBe(0);
    let pretty = 0;
    for (let i = 0; i < 600; i++) {
      play(a, 1, () => 1 / 30);
      if (a.level === 0) pretty++;
    }
    expect(pretty).toBeGreaterThan(560);
  });
  it('gets past a middle step that a 60 Hz screen hides', () => {
    const a = new AdaptiveQuality(3, () => {});
    // 26, 20 and 14 ms of work show as 30, 30 and 60 frames a second.
    play(a, 40, (l) => [1 / 30, 1 / 30, 1 / 60][l]);
    expect(a.level).toBe(2);
  });
  it('ignores slow loading at the start', () => {
    const a = new AdaptiveQuality(3, () => {});
    play(a, 8, () => 1 / 25);
    play(a, 30, () => 1 / 60);
    expect(a.level).toBe(0);
  });
  it('climbs back after a heavy spot', () => {
    const a = new AdaptiveQuality(3, () => {});
    play(a, 12, () => 1 / 60);
    play(a, 12, (l) => [1 / 30, 1 / 40, 1 / 50][l]);
    expect(a.level).toBe(2);
    play(a, 150, () => 1 / 60);
    expect(a.level).toBe(0);
  });
  it('tries going up ever less often when it never works', () => {
    let changes = 0;
    const a = new AdaptiveQuality(3, () => changes++);
    play(a, 1800, (l) => [1 / 30, 1 / 60, 1 / 60][l]);
    expect(a.level).toBe(1);
    expect(changes).toBeLessThan(14);
  });
  it('ignores hitches', () => {
    const a = new AdaptiveQuality(3, () => {});
    for (let i = 0; i < 3000; i++) a.frame(i % 100 === 0 ? 0.4 : 1 / 60);
    expect(a.level).toBe(0);
  });
  it('obeys a fixed choice', () => {
    const a = new AdaptiveQuality(3, () => {});
    a.setMode('fast');
    expect(a.level).toBe(2);
    a.setMode('pretty');
    play(a, 30, () => 1 / 20);
    expect(a.level).toBe(0);
  });
});
