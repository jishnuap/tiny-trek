import { describe, expect, it } from 'vitest';
import { surfaceAt } from '../src/audio/director';
import { sound } from '../src/audio/engine';
import * as synth from '../src/audio/synth';
import { BRIDGE, PATH_POINTS, PORCH } from '../src/world/layout';

describe('footstep surfaces', () => {
  it('knows the porch, the bridge, the pebble path and the grass', () => {
    expect(surfaceAt(-100, PORCH.top, -104)).toBe('wood');
    expect(surfaceAt(BRIDGE.cx, BRIDGE.deckTop, BRIDGE.z)).toBe('wood');
    const [x, z] = PATH_POINTS[2];
    expect(surfaceAt(x, 0, z)).toBe('stone');
    expect(surfaceAt(x + 12, 0, z)).toBe('grass');
  });

  it('is grass under the porch, not wood', () => {
    expect(surfaceAt(-100, 0, -104)).toBe('grass');
  });
});

describe('sound before the first tap', () => {
  it('stays silent and never throws (no AudioContext here)', () => {
    expect(sound.running).toBe(false);
    expect(() => {
      sound.play('pickup');
      sound.playOneOf('step-grass', 5);
      sound.loop('music', 'music-golden');
      synth.starChime(3);
      synth.chirp('frog');
      synth.questJingle();
    }).not.toThrow();
  });

  it('has sensible default volumes', () => {
    expect(sound.volumes.music).toBeGreaterThan(0);
    expect(sound.volumes.sounds).toBe(1);
  });
});
