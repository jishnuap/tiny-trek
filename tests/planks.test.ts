/** Pip's planks: findable where he says they are, also in saves from before one moved. */
import { describe, expect, it } from 'vitest';
import { NPCS } from '../src/content/npcs';
import { QUESTS } from '../src/content/quests';
import { ITEMS } from '../src/content/world';
import { beaconStrength } from '../src/systems/beacons';
import { savedSpot } from '../src/systems/carry';
import { QuestEngine } from '../src/systems/quests';
import { heightAt, streamDistance, WORLD } from '../src/world/layout';
import { SAFE_STREAM_DISTANCE } from '../src/player/respawn';

const plank3 = ITEMS.find((i) => i.id === 'plank3')!;

describe('the plank by the big rock', () => {
  it('lies on dry, safe ground', () => {
    const { x, z } = plank3.home;
    expect(heightAt(x, z)).toBeGreaterThan(WORLD.waterLevel + 0.5);
    expect(streamDistance(x, z)).toBeGreaterThan(SAFE_STREAM_DISTANCE);
  });

  it('moves in old saves where it was never touched', () => {
    const [x, , z] = savedSpot(plank3, [-11, 0.2, 77.5]);
    expect([x, z]).toEqual([plank3.home.x, plank3.home.z]);
  });

  it('stays where she dropped it', () => {
    expect(savedSpot(plank3, [-14, 0.2, 84])).toEqual([-14, 0.2, 84]);
  });
});

describe("Pip's hint", () => {
  it('names a plank that is still missing', () => {
    const q = new QuestEngine(QUESTS, { active: { bridge: 1 }, done: ['wakeUp', 'spectacles'] });
    const hint = () =>
      NPCS.frog.talk({ quests: q, carrying: null, lanternOn: false }).lines[0].text;
    expect(hint()).toContain('mossy rock');
    q.state.given.push('plank3>frog');
    expect(hint()).toContain('clover pad');
    q.state.given.push('plank1>frog');
    expect(hint()).toContain('down the stream');
  });

  it('talks about a plank she dropped instead of its old place', () => {
    const q = new QuestEngine(QUESTS, { active: { bridge: 1 }, done: ['wakeUp', 'spectacles'] });
    const ctx = { quests: q, carrying: null, lanternOn: false };
    const first = (c: object) => NPCS.frog.talk({ ...ctx, ...c }).lines[0].text;
    expect(first({ returned: ['plank3'] })).toContain('dropped');
    expect(first({ strayed: ['plank3'] })).toContain('close by');
    // Already delivered: back to the next place to look.
    q.state.given.push('plank3>frog');
    expect(first({ strayed: ['plank3'] })).toContain('clover pad');
  });
});

describe('the glow over wanted items', () => {
  it('shows near her, not from across the garden', () => {
    expect(beaconStrength(10)).toBe(1);
    expect(beaconStrength(40)).toBe(0);
    expect(beaconStrength(0.5)).toBeLessThan(0.5);
  });
});
