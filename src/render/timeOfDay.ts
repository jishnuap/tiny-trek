/**
 * Time of day: golden → amber → sunset → dusk. Each preset sets the sun, sky, ambient, fog,
 * reflections, bloom and how bright the "night lights" (fairy lights, windows, lamps) glow.
 * The quests move the day along; the change eases over a few seconds.
 */
import * as THREE from 'three';
import { FOG_COLOR, lightingTuning, SUN_DIRECTION, type Lighting } from './lighting';
import { palette } from './palette';
import { postTuning, type Post } from './post';

export const TIMES = ['golden', 'amber', 'sunset', 'dusk'] as const;
export type TimeName = (typeof TIMES)[number];

interface Preset {
  sunDir: [number, number, number];
  sun: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  skyTop: string;
  skyHorizon: string;
  skyGround: string;
  skySun: string;
  fog: string;
  fogDensity: number;
  env: number;
  bloom: number;
  bloomThreshold: number;
  /** 0..1: how much fairy lights, windows and lamps glow (and fireflies come out). */
  glow: number;
  /** Light shafts and golden dust: a daytime thing. */
  dust: number;
}

export const PRESETS: Record<TimeName, Preset> = {
  golden: {
    sunDir: [SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z],
    sun: '#ffd690',
    sunIntensity: 6.5,
    hemiSky: '#e9e2b0',
    hemiGround: '#4c6a3c',
    hemiIntensity: 1.25,
    skyTop: '#bcd3be',
    skyHorizon: FOG_COLOR,
    skyGround: palette.hazeGreen,
    skySun: palette.sunWarm,
    fog: FOG_COLOR,
    fogDensity: 0.0034,
    env: 0.5,
    bloom: 0.7,
    bloomThreshold: 0.82,
    glow: 0,
    dust: 1,
  },
  amber: {
    sunDir: [0.25, 0.17, -0.95],
    sun: '#ffbd6a',
    sunIntensity: 5.8,
    hemiSky: '#efcf98',
    hemiGround: '#4d5634',
    hemiIntensity: 1.1,
    skyTop: '#c4c6a8',
    skyHorizon: '#f1c98a',
    skyGround: '#9a9360',
    skySun: '#ffc583',
    fog: '#ecc78f',
    fogDensity: 0.0036,
    env: 0.45,
    bloom: 0.75,
    bloomThreshold: 0.8,
    glow: 0.15,
    dust: 0.8,
  },
  sunset: {
    sunDir: [0.45, 0.085, -0.89],
    sun: '#ff9a55',
    sunIntensity: 4.6,
    hemiSky: '#e7ad92',
    hemiGround: '#3f4230',
    hemiIntensity: 0.95,
    skyTop: '#929fb9',
    skyHorizon: '#f5a46e',
    skyGround: '#7d6c4c',
    skySun: '#ffae6c',
    fog: '#e3a678',
    fogDensity: 0.0039,
    env: 0.35,
    bloom: 0.85,
    bloomThreshold: 0.76,
    glow: 0.5,
    dust: 0.4,
  },
  dusk: {
    sunDir: [0.6, 0.04, -0.8],
    sun: '#e48f88',
    sunIntensity: 0.9,
    hemiSky: '#8088c0',
    hemiGround: '#1d2030',
    hemiIntensity: 0.5,
    skyTop: '#34457a',
    skyHorizon: '#cf8f86',
    skyGround: '#3e3f3a',
    skySun: '#e78d6c',
    fog: '#6c6684',
    fogDensity: 0.0046,
    env: 0.22,
    bloom: 1.05,
    bloomThreshold: 0.68,
    glow: 1,
    dust: 0,
  },
};

const ca = new THREE.Color();
const cb = new THREE.Color();
function mixColor(out: THREE.Color, a: string, b: string, t: number): THREE.Color {
  return out.copy(ca.set(a)).lerp(cb.set(b), t);
}

export interface TimeTargets {
  lighting: Lighting;
  post: Post;
  scene: THREE.Scene;
  /** Golden dust (motes) material: tinted and resized for fireflies at dusk. */
  motes?: THREE.ShaderMaterial;
  /** Light-shaft material: fades out after golden hour. */
  shafts?: THREE.MeshBasicMaterial;
}

export class TimeOfDay {
  /** 0 = golden … 3 = dusk; eases towards `target`. */
  position = 0;
  target = 0;
  /** Current glow level (0..1) for fairy lights, windows and lamps. */
  glow = 0;
  /** Fog colour without the dark-place tint (gameplay darkens from this). */
  readonly fogBase = new THREE.Color(FOG_COLOR);
  private readonly shaftBase: THREE.Color | null;
  private readonly moteDay = new THREE.Color(palette.starGlow).multiplyScalar(2.2);
  private readonly moteNight = new THREE.Color('#d8ff7a').multiplyScalar(3);

  constructor(private readonly t: TimeTargets) {
    this.shaftBase = t.shafts ? t.shafts.color.clone() : null;
    this.apply();
  }

  get name(): TimeName {
    return TIMES[Math.round(this.position)];
  }

  set(name: TimeName, instant = false): void {
    this.target = TIMES.indexOf(name);
    if (instant) {
      this.position = this.target;
      this.apply();
    }
  }

  update(dt: number): void {
    if (this.position === this.target) return;
    // About 6 s from one preset to the next.
    const step = dt / 6;
    const d = this.target - this.position;
    this.position = Math.abs(d) <= step ? this.target : this.position + Math.sign(d) * step;
    this.apply();
  }

  apply(): void {
    const i = Math.min(TIMES.length - 2, Math.floor(this.position));
    const f = THREE.MathUtils.smoothstep(this.position - i, 0, 1);
    const a = PRESETS[TIMES[i]];
    const b = PRESETS[TIMES[i + 1]];
    const n = (x: number, y: number) => x + (y - x) * f;
    const { lighting, post, scene } = this.t;

    SUN_DIRECTION.set(
      n(a.sunDir[0], b.sunDir[0]),
      n(a.sunDir[1], b.sunDir[1]),
      n(a.sunDir[2], b.sunDir[2]),
    ).normalize();
    mixColor(lighting.sun.color, a.sun, b.sun, f);
    mixColor(lighting.hemi.color, a.hemiSky, b.hemiSky, f);
    mixColor(lighting.hemi.groundColor, a.hemiGround, b.hemiGround, f);
    lightingTuning.sunIntensity = n(a.sunIntensity, b.sunIntensity);
    lightingTuning.hemiIntensity = n(a.hemiIntensity, b.hemiIntensity);
    lightingTuning.envIntensity = n(a.env, b.env);
    lightingTuning.fogDensity = n(a.fogDensity, b.fogDensity);
    lighting.apply();

    const u = (lighting.sky.material as THREE.ShaderMaterial).uniforms;
    mixColor(u.uTop.value, a.skyTop, b.skyTop, f);
    mixColor(u.uHorizon.value, a.skyHorizon, b.skyHorizon, f);
    mixColor(u.uGround.value, a.skyGround, b.skyGround, f);
    mixColor(u.uSunColor.value, a.skySun, b.skySun, f);
    u.uSunDir.value.copy(SUN_DIRECTION);

    mixColor(this.fogBase, a.fog, b.fog, f);
    (scene.fog as THREE.FogExp2).color.copy(this.fogBase);

    postTuning.bloomIntensity = n(a.bloom, b.bloom);
    postTuning.bloomThreshold = n(a.bloomThreshold, b.bloomThreshold);
    post.apply();

    this.glow = n(a.glow, b.glow);
    const dust = n(a.dust, b.dust);
    if (this.t.motes) {
      const mu = this.t.motes.uniforms;
      (mu.uColor.value as THREE.Color).copy(this.moteDay).lerp(this.moteNight, this.glow);
      mu.uScale.value = 1 + this.glow * 0.8;
    }
    if (this.t.shafts && this.shaftBase) {
      this.t.shafts.color.copy(this.shaftBase).multiplyScalar(dust);
      this.t.shafts.visible = dust > 0.01;
    }
  }
}

/** Where the day stands for a given quest progress (later quests, later light). */
export function timeForProgress(done: readonly string[], active: readonly string[]): TimeName {
  if (done.includes('lightWay') || active.includes('lightWay') || done.includes('cozyTop')) {
    return 'dusk';
  }
  if (done.includes('sleepyBumble')) return 'sunset';
  if (done.includes('bridge')) return 'amber';
  return 'golden';
}
