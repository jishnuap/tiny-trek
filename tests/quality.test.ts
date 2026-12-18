import { describe, expect, it } from 'vitest';
import { pickQuality } from '../src/core/quality';

const ipad = { touchPoints: 5, devicePixelRatio: 2, search: '' };
const laptop = { touchPoints: 0, devicePixelRatio: 2, search: '' };

describe('pickQuality', () => {
  it('uses 1024 textures and caps pixel ratio at 1.5 on touch devices', () => {
    expect(pickQuality(ipad)).toEqual({ textureSize: 1024, maxPixelRatio: 1.5, isTouch: true });
  });

  it('uses 2048 textures on desktop', () => {
    expect(pickQuality(laptop)).toEqual({ textureSize: 2048, maxPixelRatio: 2, isTouch: false });
  });

  it('never raises pixel ratio above the device', () => {
    expect(pickQuality({ ...ipad, devicePixelRatio: 1 }).maxPixelRatio).toBe(1);
  });

  it('honours ?tex and ?dpr overrides', () => {
    expect(pickQuality({ ...ipad, search: '?tex=2048&dpr=1' })).toMatchObject({
      textureSize: 2048,
      maxPixelRatio: 1,
    });
  });

  it('ignores invalid overrides', () => {
    expect(pickQuality({ ...ipad, search: '?tex=999&dpr=abc' })).toMatchObject({
      textureSize: 1024,
      maxPixelRatio: 1.5,
    });
  });
});
