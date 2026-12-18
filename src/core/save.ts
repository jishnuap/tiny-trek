/**
 * One save slot in the browser's localStorage. parseSave() never throws: a missing,
 * corrupt or future-version save simply reads as "no save", so the title screen offers
 * a new game instead of crashing.
 */
import { emptyQuestState, type QuestState } from '../systems/quests';

export const SAVE_KEY = 'tinyTrek.save';
export const SAVE_VERSION = 1;

export type ItemSave =
  /** Lying in the world (where she dropped it, or at home if never moved). */
  | { at: 'world'; pos: [number, number, number] }
  /** Given to a critter / placed on its target. */
  | { at: 'placed'; target: string };

export interface SaveData {
  version: number;
  savedAt: number;
  quests: QuestState;
  stars: string[];
  /** Lantern-hidden things already revealed (stars, footprint trails). */
  revealed: string[];
  decorations: string[];
  player: { x: number; y: number; z: number; facing: number };
  lanternOn: boolean;
  items: Record<string, ItemSave>;
  /** Total play time in seconds. */
  playTime: number;
}

export function newSave(player: SaveData['player']): SaveData {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    quests: emptyQuestState(),
    stars: [],
    revealed: [],
    decorations: [],
    player,
    lanternOn: false,
    items: {},
    playTime: 0,
  };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const strings = (a: unknown): string[] =>
  Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === 'string'))] : [];

function parseItem(v: unknown): ItemSave | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (o.at === 'placed' && typeof o.target === 'string') return { at: 'placed', target: o.target };
  if (o.at === 'world' && Array.isArray(o.pos) && o.pos.length === 3 && o.pos.every(isNum)) {
    return { at: 'world', pos: [o.pos[0], o.pos[1], o.pos[2]] as [number, number, number] };
  }
  return null;
}

/** Validates raw JSON text into a save, or null if it isn't a usable one. */
export function parseSave(text: string | null): SaveData | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.version !== SAVE_VERSION) return null;
  const p = o.player as Record<string, unknown> | undefined;
  if (!p || !isNum(p.x) || !isNum(p.y) || !isNum(p.z)) return null;
  const q = (o.quests ?? {}) as Partial<QuestState>;
  const items: Record<string, ItemSave> = {};
  if (o.items && typeof o.items === 'object') {
    for (const [id, v] of Object.entries(o.items)) {
      const item = parseItem(v);
      if (item) items[id] = item;
    }
  }
  return {
    version: SAVE_VERSION,
    savedAt: isNum(o.savedAt) ? o.savedAt : 0,
    quests: {
      active: q.active && typeof q.active === 'object' ? { ...q.active } : {},
      done: strings(q.done),
      flags: strings(q.flags),
      lit: strings(q.lit),
      given: strings(q.given),
    },
    stars: strings(o.stars),
    revealed: strings(o.revealed),
    decorations: strings(o.decorations),
    player: { x: p.x, y: p.y, z: p.z, facing: isNum(p.facing) ? p.facing : 0 },
    lanternOn: o.lanternOn === true,
    items,
    playTime: isNum(o.playTime) ? Math.max(0, o.playTime) : 0,
  };
}

/** Where saves go. localStorage in the browser; a Map in tests. */
export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultStorage(): SaveStorage | null {
  try {
    const s = window.localStorage;
    const probe = '__tt_probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    // Private browsing on old Safari, or storage disabled: play without saving.
    return null;
  }
}

export class SaveSlot {
  constructor(private readonly storage: SaveStorage | null) {}

  get available(): boolean {
    return this.storage !== null;
  }

  load(): SaveData | null {
    return parseSave(this.storage?.getItem(SAVE_KEY) ?? null);
  }

  /** Returns false if writing failed (quota, storage disabled). */
  write(data: SaveData): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify({ ...data, savedAt: Date.now() }));
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    this.storage?.removeItem(SAVE_KEY);
  }
}
