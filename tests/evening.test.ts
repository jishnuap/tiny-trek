import { describe, expect, it } from 'vitest';
import { DECORATIONS, STARS_PER_DECORATION } from '../src/content/decor';
import { QUESTS } from '../src/content/quests';
import { STARS } from '../src/content/world';
import { PRESETS, TIMES, timeForProgress } from '../src/render/timeOfDay';

describe('time of day', () => {
  it('gets later as the quests are done', () => {
    const order = QUESTS.map((q) => q.id);
    let last = 0;
    for (let i = 0; i <= order.length; i++) {
      const done = order.slice(0, i);
      const active = i < order.length ? [order[i]] : [];
      const t = TIMES.indexOf(timeForProgress(done, active));
      expect(t, `after ${done.join(',')}`).toBeGreaterThanOrEqual(last);
      last = t;
    }
    expect(timeForProgress([], ['wakeUp'])).toBe('golden');
    expect(last).toBe(TIMES.indexOf('dusk'));
  });

  it('lights the way home at dusk', () => {
    const before = QUESTS.map((q) => q.id).filter((id) => id !== 'lightWay');
    expect(timeForProgress(before, ['lightWay'])).toBe('dusk');
  });

  it('brightens the night lights only towards evening', () => {
    const glows = TIMES.map((t) => PRESETS[t].glow);
    expect(glows).toEqual([...glows].sort((a, b) => a - b));
    expect(PRESETS.golden.glow).toBe(0);
    expect(PRESETS.dusk.glow).toBe(1);
  });
});

describe('treehouse decorations', () => {
  it('unlocks the last one with the last star in the garden', () => {
    expect(DECORATIONS.length * STARS_PER_DECORATION).toBe(STARS.length);
    expect(DECORATIONS.at(-1)?.id).toBe('starMobile');
  });

  it('has unique ids', () => {
    expect(new Set(DECORATIONS.map((d) => d.id)).size).toBe(DECORATIONS.length);
  });
});
