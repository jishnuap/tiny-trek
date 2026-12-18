import { describe, expect, it } from 'vitest';
import { CRITTERS } from '../src/content/critters';
import { NPCS, type TalkContext } from '../src/content/npcs';
import { QUESTS } from '../src/content/quests';
import { DROP_OFFS, ITEMS, LAMPS, SPOTS } from '../src/content/world';
import { QuestEngine, type QuestEvent } from '../src/systems/quests';

const ctx = (q: QuestEngine, carrying: string | null = null, lanternOn = true): TalkContext => ({
  quests: q,
  carrying,
  lanternOn,
});

/** Talks to a critter the way the game does: its events, in order, holding `carrying`. */
function talk(q: QuestEngine, npc: string, carrying: string | null = null) {
  const c = NPCS[npc].talk(ctx(q, carrying));
  for (const e of c.events ?? []) q.handle(e, { held: carrying });
  return c;
}

describe('quest content', () => {
  it('only names critters, items, lamps, spots and drop-offs that exist', () => {
    const npcs = new Set(CRITTERS.map((c) => c.id));
    const items = new Set(ITEMS.map((i) => i.id));
    const lamps = new Set(LAMPS.map((l) => l.id));
    const spots = new Set([...SPOTS.map((s) => s.id), 'lanternHook']);
    const targets = new Set([...npcs, ...DROP_OFFS.map((d) => d.id)]);
    for (const q of QUESTS) {
      for (const { step } of q.steps) {
        switch (step.kind) {
          case 'talk':
            expect(npcs.has(step.npc), step.npc).toBe(true);
            expect(NPCS[step.npc], step.npc).toBeDefined();
            break;
          case 'pickup':
            expect(items.has(step.item), step.item).toBe(true);
            break;
          case 'bring':
            expect(items.has(step.item), step.item).toBe(true);
            expect(targets.has(step.to), step.to).toBe(true);
            break;
          case 'bringAll':
            for (const i of step.items) expect(items.has(i), i).toBe(true);
            expect(targets.has(step.to), step.to).toBe(true);
            break;
          case 'light':
            for (const l of step.lamps) expect(lamps.has(l), l).toBe(true);
            break;
          case 'reach':
            expect(spots.has(step.spot), step.spot).toBe(true);
            break;
        }
      }
    }
    for (const l of LAMPS)
      expect(
        QUESTS.some((q) => q.id === l.quest),
        l.quest,
      ).toBe(true);
  });

  it('opens the quests one after another', () => {
    const q = new QuestEngine(QUESTS);
    expect(QUESTS.filter((x) => q.isAvailable(x.id)).map((x) => x.id)).toEqual(['wakeUp']);
    expect(talk(q, 'snail').events).toBeUndefined();
    expect(talk(q, 'frog').events).toBeUndefined();
  });

  it('plays the whole chain from waking up to the way home', () => {
    const q = new QuestEngine(QUESTS);
    const ev = (e: QuestEvent, held: string | null = null) => q.handle(e, { held });

    q.start('wakeUp');
    ev({ type: 'reach', spot: 'lanternHook' });
    ev({ type: 'reach', spot: 'garden' });
    expect(q.isDone('wakeUp')).toBe(true);

    talk(q, 'snail');
    ev({ type: 'pickup', item: 'spectacles' }, 'spectacles');
    expect(talk(q, 'snail', 'spectacles').give).toBe('spectacles');
    expect(q.hasFlag('snailHappy')).toBe(true);

    talk(q, 'frog');
    for (const p of ['plank3', 'plank1', 'plank2']) talk(q, 'frog', p);
    expect(q.hasFlag('bridgeFixed')).toBe(true);

    talk(q, 'ladybug');
    for (const d of ['dot2', 'dot1', 'dot3']) talk(q, 'ladybug', d);
    expect(q.hasFlag('luckyDots')).toBe(true);

    talk(q, 'bee');
    for (const l of ['mlamp2', 'mlamp1', 'mlamp3']) ev({ type: 'lamp', lamp: l });
    expect(q.currentStep('sleepyBumble')?.step.kind).toBe('bring');
    expect(talk(q, 'bee', 'dew').give).toBe('dew');
    expect(q.hasFlag('beeWings')).toBe(true);

    expect(talk(q, 'caterpillar').take).toBe('clementine');
    ev({ type: 'deliver', item: 'clementine', to: 'succulent' });
    expect(q.hasFlag('cocoon')).toBe(true);

    talk(q, 'glowworm');
    for (const l of ['flamp1', 'flamp2', 'flamp3', 'flamp4']) ev({ type: 'lamp', lamp: l });
    ev({ type: 'reach', spot: 'home' });
    expect(q.hasFlag('partyReady')).toBe(true);
    expect(q.state.done).toHaveLength(QUESTS.length);
  });
});

describe('bring several things', () => {
  it('counts each one handed over, in any order', () => {
    const q = new QuestEngine(QUESTS, { done: ['wakeUp', 'spectacles'] });
    talk(q, 'frog');
    expect(q.progress('bridge')).toEqual({ done: 0, total: 3 });
    const first = talk(q, 'frog', 'plank2');
    expect(first.give).toBe('plank2');
    expect(first.lines.some((l) => l.text.includes('Two more'))).toBe(true);
    expect(q.progress('bridge')).toEqual({ done: 1, total: 3 });
    // The same plank twice doesn't count twice.
    q.handle({ type: 'deliver', item: 'plank2', to: 'frog' });
    expect(q.progress('bridge')).toEqual({ done: 1, total: 3 });
    talk(q, 'frog', 'plank1');
    const last = talk(q, 'frog', 'plank3');
    expect(last.lines.some((l) => l.cue === 'reward')).toBe(true);
    expect(q.isDone('bridge')).toBe(true);
  });

  it('counts lamps lit so far', () => {
    const q = new QuestEngine(QUESTS, { done: ['wakeUp', 'spectacles', 'bridge', 'luckyDots'] });
    talk(q, 'bee');
    q.handle({ type: 'lamp', lamp: 'mlamp3' });
    expect(q.progress('sleepyBumble')).toEqual({ done: 1, total: 3 });
  });

  it('reads saves from before deliveries were tracked', () => {
    const q = new QuestEngine(QUESTS, { active: { bridge: 1 }, done: ['wakeUp', 'spectacles'] });
    expect(q.state.given).toEqual([]);
    expect(q.progress('bridge')).toEqual({ done: 0, total: 3 });
  });
});

describe('critter dialogue', () => {
  it('keeps every bubble short at every point in the story', () => {
    const q = new QuestEngine(QUESTS);
    const check = () => {
      for (const npc of Object.values(NPCS)) {
        for (const carrying of [null, 'plank1', 'dot1', 'dew', 'acorn']) {
          const c = npc.talk(ctx(q, carrying));
          expect(c.lines.length, npc.id).toBeLessThanOrEqual(3);
          for (const l of c.lines) {
            expect(l.text.split(/\s+/).length, `${npc.id}: ${l.text}`).toBeLessThanOrEqual(12);
          }
        }
      }
    };
    check();
    for (const id of QUESTS.map((x) => x.id)) {
      q.state.done.push(id);
      check();
    }
  });

  it('Bumble snores until the lamps are lit, then asks for dew', () => {
    const q = new QuestEngine(QUESTS, { done: ['wakeUp', 'spectacles', 'bridge', 'luckyDots'] });
    talk(q, 'bee');
    expect(talk(q, 'bee').lines[0].icon).toBe('🍄');
    for (const l of ['mlamp1', 'mlamp2', 'mlamp3']) q.handle({ type: 'lamp', lamp: l });
    expect(talk(q, 'bee').lines.some((l) => l.icon === '💧')).toBe(true);
  });
});
