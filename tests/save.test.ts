import { describe, expect, it } from 'vitest';
import { newSave, parseSave, SAVE_KEY, SaveSlot, type SaveStorage } from '../src/core/save';
import { QUESTS } from '../src/content/quests';
import { QuestEngine } from '../src/systems/quests';

class MemoryStorage implements SaveStorage {
  readonly map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

const player = { x: 1, y: 2, z: 3, facing: 0.5 };

describe('save', () => {
  it('round-trips a save through storage', () => {
    const slot = new SaveSlot(new MemoryStorage());
    expect(slot.load()).toBeNull();
    const q = new QuestEngine(QUESTS, { done: ['wakeUp'] });
    q.handle({ type: 'talk', npc: 'snail' });
    const data = {
      ...newSave(player),
      quests: q.snapshot(),
      stars: ['path1', 'porch'],
      revealed: ['hollow1'],
      lanternOn: true,
      items: { spectacles: { at: 'world' as const, pos: [4, 5, 6] as [number, number, number] } },
      playTime: 42,
    };
    expect(slot.write(data)).toBe(true);
    const back = slot.load()!;
    expect(back.quests.active).toEqual({ spectacles: 1 });
    expect(back.stars).toEqual(['path1', 'porch']);
    expect(back.items.spectacles).toEqual({ at: 'world', pos: [4, 5, 6] });
    expect(back.player).toEqual(player);
    expect(back.lanternOn).toBe(true);
    expect(back.playTime).toBe(42);
    // A restored engine continues where it left off.
    const r = new QuestEngine(QUESTS, back.quests);
    r.handle({ type: 'pickup', item: 'spectacles' });
    r.handle({ type: 'deliver', item: 'spectacles', to: 'snail' });
    expect(r.isDone('spectacles')).toBe(true);
  });

  it('treats garbage, other versions and missing fields as no save', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('')).toBeNull();
    expect(parseSave('{not json')).toBeNull();
    expect(parseSave('[]')).toBeNull();
    expect(parseSave(JSON.stringify({ ...newSave(player), version: 2 }))).toBeNull();
    expect(parseSave(JSON.stringify({ ...newSave(player), player: { x: 'a' } }))).toBeNull();
  });

  it('cleans up bad entries instead of rejecting the whole save', () => {
    const raw = {
      ...newSave(player),
      stars: ['a', 'a', 7, null],
      items: {
        good: { at: 'placed', target: 'snail' },
        bad: { at: 'world', pos: [1, 'x', 3] },
        worse: 5,
      },
      playTime: -3,
    };
    const s = parseSave(JSON.stringify(raw))!;
    expect(s.stars).toEqual(['a']);
    expect(Object.keys(s.items)).toEqual(['good']);
    expect(s.playTime).toBe(0);
  });

  it('survives a storage that throws on write, and works without storage', () => {
    const throwing = new MemoryStorage();
    throwing.setItem = () => {
      throw new Error('QuotaExceeded');
    };
    expect(new SaveSlot(throwing).write(newSave(player))).toBe(false);
    const none = new SaveSlot(null);
    expect(none.available).toBe(false);
    expect(none.write(newSave(player))).toBe(false);
    expect(none.load()).toBeNull();
  });

  it('clear removes the slot', () => {
    const mem = new MemoryStorage();
    const slot = new SaveSlot(mem);
    slot.write(newSave(player));
    expect(mem.map.has(SAVE_KEY)).toBe(true);
    slot.clear();
    expect(slot.load()).toBeNull();
  });
});
