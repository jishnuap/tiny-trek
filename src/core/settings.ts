/**
 * What the pause menu can change besides sound (that lives in audio/engine.ts), remembered
 * on this device.
 */
export type Picture = 'auto' | 'pretty' | 'fast';

export interface SettingsData {
  /** Joystick on the right, buttons on the left. */
  leftHanded: boolean;
  picture: Picture;
}

const KEY = 'tinyTrek.settings';
export const PICTURES: readonly Picture[] = ['auto', 'pretty', 'fast'];

/** Reads stored text; anything odd falls back to the defaults. */
export function parseSettings(text: string | null): SettingsData {
  let o: Partial<SettingsData> = {};
  try {
    o = (JSON.parse(text ?? '{}') ?? {}) as Partial<SettingsData>;
  } catch {
    // Defaults.
  }
  return {
    leftHanded: o.leftHanded === true,
    picture: PICTURES.includes(o.picture as Picture) ? (o.picture as Picture) : 'auto',
  };
}

export class Settings {
  readonly data: SettingsData;
  private readonly listeners: ((d: SettingsData) => void)[] = [];

  constructor() {
    let text: string | null = null;
    try {
      text = localStorage.getItem(KEY);
    } catch {
      // Storage disabled: defaults, not remembered.
    }
    this.data = parseSettings(text);
  }

  set(change: Partial<SettingsData>): void {
    Object.assign(this.data, change);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Not remembered.
    }
    for (const l of this.listeners) l(this.data);
  }

  /** Calls `l` now and after every change. */
  watch(l: (d: SettingsData) => void): void {
    this.listeners.push(l);
    l(this.data);
  }
}
