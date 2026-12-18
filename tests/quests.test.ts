import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/content/quests';
import { NPCS } from '../src/content/npcs';
import { emptyQuestState, QuestEngine, type QuestDef } from '../src/systems/quests';

const LAMPS: QuestDef = {
  id: 'lamps',
  title: 'Lamps',
  requires: ['intro'],
  steps: [
    { step: { kind: 'talk', npc: 'bee' }, goal: 'talk' },
    { step: { kind: 'light', lamps: ['a', 'b', 'c'] }, goal: 'light' },
    { step: { kind: 'reach', spot: 'top' }, goal: 'reach' },
  ],
  rewardFlags: ['wings'],
};
/** The real quests, with the wake-up quest already done (she has her lantern). */
const awake = () => new QuestEngine(QUESTS, { done: ['wakeUp'], flags: ['awake'] });

const INTRO: QuestDef = {
  id: 'intro',
  title: 'Intro',
  steps: [{ step: { kind: 'pickup', item: 'lantern' }, goal: 'take it' }],
};

describe('QuestEngine', () => {
  it('starts a quest by talking to its giver and completes the first step', () => {
    const q = awake();
    expect(q.isAvailable('spectacles')).toBe(true);
    const out = q.handle({ type: 'talk', npc: 'snail' });
    expect(out).toEqual([
      { type: 'started', quest: 'spectacles' },
      { type: 'step', quest: 'spectacles', step: 1 },
    ]);
    expect(q.currentStep('spectacles')?.step.kind).toBe('pickup');
  });

  it('ignores events for steps that are not current', () => {
    const q = awake();
    q.handle({ type: 'talk', npc: 'snail' });
    expect(q.handle({ type: 'deliver', item: 'spectacles', to: 'snail' })).toEqual([]);
    expect(q.handle({ type: 'pickup', item: 'acorn' })).toEqual([]);
    expect(q.state.active.spectacles).toBe(1);
  });

  it('runs the spectacles quest to the end and sets its reward flag', () => {
    const q = awake();
    q.handle({ type: 'talk', npc: 'snail' });
    q.handle({ type: 'pickup', item: 'spectacles' });
    const out = q.handle({ type: 'deliver', item: 'spectacles', to: 'snail' });
    expect(out).toEqual([
      { type: 'done', quest: 'spectacles' },
      { type: 'flag', flag: 'snailHappy' },
    ]);
    expect(q.isDone('spectacles')).toBe(true);
    expect(q.isAvailable('spectacles')).toBe(false);
    // Talking again does not restart it.
    expect(q.handle({ type: 'talk', npc: 'snail' })).toEqual([]);
  });

  it('keeps a quest locked until its requirements are done', () => {
    const q = new QuestEngine([INTRO, LAMPS]);
    expect(q.isAvailable('lamps')).toBe(false);
    expect(q.handle({ type: 'talk', npc: 'bee' })).toEqual([]);
    expect(q.start('intro')).toEqual([{ type: 'started', quest: 'intro' }]);
    q.handle({ type: 'pickup', item: 'lantern' });
    expect(q.isAvailable('lamps')).toBe(true);
  });

  it('completes a light step when all lamps are lit, in any order, even if lit earlier', () => {
    const q = new QuestEngine([INTRO, LAMPS], { active: {}, done: ['intro'], flags: [], lit: [] });
    q.handle({ type: 'lamp', lamp: 'c' }); // lit before the quest started
    q.handle({ type: 'talk', npc: 'bee' });
    expect(q.state.active.lamps).toBe(1);
    q.handle({ type: 'lamp', lamp: 'a' });
    expect(q.state.active.lamps).toBe(1);
    const out = q.handle({ type: 'lamp', lamp: 'b' });
    expect(out).toEqual([{ type: 'step', quest: 'lamps', step: 2 }]);
    const done = q.handle({ type: 'reach', spot: 'top' });
    expect(done).toContainEqual({ type: 'flag', flag: 'wings' });
  });

  it('counts a pickup step as done when the item is already held', () => {
    const q = awake();
    const out = q.handle({ type: 'talk', npc: 'snail' }, { held: 'spectacles' });
    expect(out.at(-1)).toEqual({ type: 'step', quest: 'spectacles', step: 2 });
    expect(q.currentStep('spectacles')?.step.kind).toBe('bring');
  });

  it('skips a light step whose lamps were all lit before it became current', () => {
    const q = new QuestEngine([INTRO, LAMPS], {
      active: {},
      done: ['intro'],
      flags: [],
      lit: ['a', 'b', 'c'],
    });
    const out = q.handle({ type: 'talk', npc: 'bee' });
    expect(out.at(-1)).toEqual({ type: 'step', quest: 'lamps', step: 2 });
  });

  it('restores from a snapshot and drops unknown or out-of-range entries', () => {
    const q = awake();
    q.handle({ type: 'talk', npc: 'snail' });
    const snap = q.snapshot();
    const r = new QuestEngine(QUESTS, snap);
    expect(r.state.active.spectacles).toBe(1);

    const messy = new QuestEngine(QUESTS, {
      active: { spectacles: 99, ghost: 0 },
      done: ['ghost', 'ghost'],
      flags: ['x', 'x', 3 as unknown as string],
      lit: [],
    });
    expect(messy.state.active).toEqual({ spectacles: 2 });
    expect(messy.state.done).toEqual([]);
    expect(messy.state.flags).toEqual(['x']);
  });

  it('rejects duplicate quest ids and empty quests', () => {
    expect(() => new QuestEngine([INTRO, INTRO])).toThrow(/Duplicate/);
    expect(() => new QuestEngine([{ id: 'e', title: 'e', steps: [] }])).toThrow(/no steps/);
  });

  it('snapshots are independent copies', () => {
    const q = new QuestEngine(QUESTS, emptyQuestState());
    const snap = q.snapshot();
    q.handle({ type: 'talk', npc: 'snail' });
    expect(snap.active).toEqual({});
  });
});

describe('Mr. Snail dialogue', () => {
  const ctx = (q: QuestEngine, carrying: string | null = null, lanternOn = false) => ({
    quests: q,
    carrying,
    lanternOn,
  });

  it('offers the quest first, then hints, then thanks when given the spectacles', () => {
    const q = awake();
    const intro = NPCS.snail.talk(ctx(q));
    expect(intro.events).toEqual([{ type: 'talk', npc: 'snail' }]);
    q.handle(intro.events![0]);

    const hint = NPCS.snail.talk(ctx(q));
    expect(hint.events).toBeUndefined();
    expect(hint.lines.some((l) => l.icon === '🏮')).toBe(true);

    q.handle({ type: 'pickup', item: 'spectacles' });
    const thanks = NPCS.snail.talk(ctx(q, 'spectacles'));
    expect(thanks.give).toBe('spectacles');
    q.handle(thanks.events![0]);
    expect(q.isDone('spectacles')).toBe(true);
    expect(NPCS.snail.talk(ctx(q)).events).toBeUndefined();
  });

  it('finishes in one go if she brings the spectacles before being asked', () => {
    const q = awake();
    q.handle({ type: 'pickup', item: 'spectacles' }); // quest not started: ignored
    const c = NPCS.snail.talk(ctx(q, 'spectacles'));
    expect(c.give).toBe('spectacles');
    for (const e of c.events!) q.handle(e, { held: 'spectacles' });
    expect(q.isDone('spectacles')).toBe(true);
  });

  it('asks for the spectacles when she found them but is not holding them', () => {
    const q = awake();
    q.handle({ type: 'talk', npc: 'snail' });
    q.handle({ type: 'pickup', item: 'spectacles' });
    const c = NPCS.snail.talk(ctx(q));
    expect(c.events).toBeUndefined();
    expect(c.lines[0].icon).toBe('👓');
  });

  it('keeps every bubble short', () => {
    for (const npc of Object.values(NPCS)) {
      const q = awake();
      for (const c of [npc.talk(ctx(q)), npc.talk(ctx(q, 'acorn')), npc.talk(ctx(q, null, true))]) {
        expect(c.lines.length).toBeLessThanOrEqual(3);
        for (const l of c.lines) expect(l.text.split(/\s+/).length).toBeLessThanOrEqual(12);
      }
    }
  });
});
