/**
 * Picture quality that follows how well the device copes. "Auto" starts pretty, steps down when
 * frames keep arriving late, and carefully tries a step up again after a smooth minute.
 */
import type { Picture } from './settings';

export interface PictureLevel {
  /** Upper bound for the pixel ratio. */
  pixelRatio: number;
  /** Miniature-style blur at the top and bottom. */
  tiltShift: boolean;
  /** Share of the grass carpet drawn. */
  grass: number;
}

export function pictureLevels(maxPixelRatio: number): readonly PictureLevel[] {
  const cap = (r: number) => Math.min(maxPixelRatio, r);
  return [
    { pixelRatio: maxPixelRatio, tiltShift: true, grass: 1 },
    { pixelRatio: cap(1.25), tiltShift: true, grass: 0.85 },
    { pixelRatio: cap(1), tiltShift: false, grass: 0.65 },
  ];
}

const WINDOW = 2.5;
/** Slower than this (about 53 fps) counts as struggling. */
const SLOW = 1 / 53;
/** Stepping down has to speed frames up by at least this much to be worth it. */
const GAIN = 0.92;
/** Seconds of play to ignore at first: things are still loading. */
const WARM_UP = 10;
/** Seconds before trying again what didn't work; doubles each time. */
const RETRY = 60;
const RETRY_MAX = 960;

export class AdaptiveQuality {
  level = 0;
  private mode: Picture = 'auto';
  private time = 0;
  private frames = 0;
  private warmUp = WARM_UP;
  private slowWindows = 0;
  private smoothFor = 0;
  /**
   * Set while stepping down: the level it started at and how slow that was. Screens show
   * frames at 60 or 30 a second and nothing between, so one step may seem to do nothing:
   * only the lowest level tells whether the picture is what's slow.
   */
  private descent: { from: number; before: number } | null = null;
  private downWait = 0;
  private downRetry = RETRY;
  private upRetry = RETRY;
  private justClimbed = false;

  constructor(
    private readonly count: number,
    private readonly apply: (level: number) => void,
  ) {}

  setMode(mode: Picture): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.restart();
    this.warmUp = WARM_UP;
    this.slowWindows = this.smoothFor = this.downWait = 0;
    this.downRetry = this.upRetry = RETRY;
    this.descent = null;
    this.justClimbed = false;
    this.go(mode === 'fast' ? this.count - 1 : 0);
  }

  /** Throws away the running measurement (after a pause or a hidden tab). */
  restart(): void {
    this.time = 0;
    this.frames = 0;
  }

  /** `dt`: real seconds since the last frame. */
  frame(dt: number): void {
    if (this.mode !== 'auto') return;
    // A hitch (loading, switching apps) says nothing about the steady frame rate.
    if (dt <= 0 || dt >= 0.1) return;
    if (this.warmUp > 0) {
      this.warmUp -= dt;
      return;
    }
    this.time += dt;
    this.frames++;
    if (this.time < WINDOW) return;
    const avg = this.time / this.frames;
    this.restart();
    this.judge(avg);
  }

  private judge(avg: number): void {
    const slow = avg > SLOW;
    const lowest = this.count - 1;
    this.downWait -= WINDOW;

    if (this.descent) {
      if (slow && this.level < lowest) {
        this.go(this.level + 1);
        return;
      }
      const { from, before } = this.descent;
      this.descent = null;
      if (slow && avg > before * GAIN) {
        // Nothing helps (iPad Low Power Mode caps the screen at 30): at least look pretty.
        this.downWait = this.downRetry;
        this.downRetry = Math.min(this.downRetry * 2, RETRY_MAX);
        this.go(from);
      }
      return;
    }

    if (!slow) {
      this.slowWindows = 0;
      this.smoothFor += WINDOW;
      if (this.level > 0 && this.smoothFor >= this.upRetry) {
        this.smoothFor = 0;
        this.justClimbed = true;
        this.go(this.level - 1);
      } else if (this.smoothFor >= RETRY * 2) this.justClimbed = false;
      return;
    }
    this.smoothFor = 0;
    this.slowWindows++;
    if (this.slowWindows < 2 || this.level >= lowest || this.downWait > 0) return;
    this.slowWindows = 0;
    // Back up was too much: wait longer before the next try.
    if (this.justClimbed) this.upRetry = Math.min(this.upRetry * 2, RETRY_MAX);
    this.justClimbed = false;
    this.descent = { from: this.level, before: avg };
    this.go(this.level + 1);
  }

  private go(level: number): void {
    if (level === this.level) return;
    this.level = level;
    this.apply(level);
  }
}
