/**
 * Sounds made in code (Web Audio oscillators and noise): the star chime that climbs a
 * pentatonic scale for a streak, jingles, the lantern shimmer, mushroom boing, wing flutter and
 * one little voice per critter. No files, so they cost nothing to load and can follow the game.
 */
import { sound, type Bus } from './engine';

type Out = { ctx: AudioContext; out: GainNode; t: number };

function begin(bus: Bus = 'sfx', delay = 0): Out | null {
  const ctx = sound.ctx;
  const out = sound.out(bus);
  if (!ctx || !out) return null;
  return { ctx, out, t: ctx.currentTime + 0.005 + delay };
}

/** Attack then exponential decay on a gain node. */
function envelope(g: GainNode, t: number, attack: number, peak: number, decay: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(
  o: Out,
  type: OscillatorType,
  freq: number,
  at: number,
  peak: number,
  decay: number,
  attack = 0.005,
  glideTo?: number,
): OscillatorNode {
  const osc = o.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + attack + decay * 0.7);
  const g = o.ctx.createGain();
  envelope(g, at, attack, peak, decay);
  osc.connect(g).connect(o.out);
  osc.start(at);
  osc.stop(at + attack + decay + 0.05);
  return osc;
}

/** A glassy bell: a sine plus two quieter inharmonic partials that die away faster. */
function bell(o: Out, freq: number, at: number, peak: number, decay = 1.1): void {
  tone(o, 'sine', freq, at, peak, decay, 0.004);
  tone(o, 'sine', freq * 2.76, at, peak * 0.3, decay * 0.45, 0.003);
  tone(o, 'sine', freq * 5.4, at, peak * 0.1, decay * 0.25, 0.002);
}

const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();
function noise(o: Out, at: number, dur: number, peak: number, filter: BiquadFilterNode): void {
  let buf = noiseBuffers.get(o.ctx);
  if (!buf) {
    buf = o.ctx.createBuffer(1, o.ctx.sampleRate, o.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffers.set(o.ctx, buf);
  }
  const src = o.ctx.createBufferSource();
  src.buffer = buf;
  const g = o.ctx.createGain();
  envelope(g, at, Math.min(0.02, dur * 0.3), peak, dur);
  src.connect(filter).connect(g).connect(o.out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.1);
}

function filter(o: Out, type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
  const f = o.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

const semis = (n: number) => Math.pow(2, n / 12);
/** Major pentatonic, so any run of notes sounds sweet. */
const PENTATONIC = [0, 2, 4, 7, 9];
const pent = (step: number) => PENTATONIC[step % 5] + 12 * Math.floor(step / 5);
/** A little random detune so repeats don't sound mechanical. */
const wobble = (amount = 0.04) => 1 + (Math.random() * 2 - 1) * amount;

const C5 = 523.25;

/** Star pickup: each star in a streak rings one note higher. */
export function starChime(streak: number): void {
  const o = begin();
  if (!o) return;
  // From G5 up to (at most) A6: bright, but never piercing, however long the streak.
  const f = C5 * semis(pent(Math.min(streak, 6) + 3));
  bell(o, f, o.t, 0.22);
  // A soft octave shimmer, only while it is still low enough to be gentle.
  if (f < 1200) tone(o, 'sine', f * 2, o.t + 0.07, 0.04, 0.4);
}

/** Quest complete: a rising arpeggio landing on a bright chord. */
export function questJingle(delay = 0): void {
  const o = begin('sfx', delay);
  if (!o) return;
  [0, 4, 7, 12].forEach((s, i) => bell(o, C5 * semis(s), o.t + i * 0.11, 0.16, 0.6));
  const end = o.t + 0.48;
  for (const s of [12, 16, 19]) bell(o, C5 * semis(s), end, 0.1, 1.6);
}

/** New quest: two soft notes, up. */
export function questStart(): void {
  const o = begin('ui');
  if (!o) return;
  bell(o, C5 * semis(7), o.t, 0.14, 0.5);
  bell(o, C5 * semis(12), o.t + 0.12, 0.14, 0.8);
}

/** A lamp lights up: a warm two-note bell. */
export function lampChime(): void {
  const o = begin();
  if (!o) return;
  bell(o, C5 * semis(-5), o.t, 0.16, 1.2);
  bell(o, C5 * semis(2), o.t + 0.09, 0.12, 1.4);
}

/** Little "bloop", for things popping in (decorations, delivered items). */
export function pop(pitch = 1): void {
  const o = begin();
  if (!o) return;
  tone(o, 'sine', 420 * pitch * wobble(), o.t, 0.18, 0.14, 0.004, 1100 * pitch);
}

/** A shower of tiny high bells (hatching, fireworks, new decoration). */
export function sparkle(count = 6, spread = 0.5): void {
  const o = begin();
  if (!o) return;
  for (let i = 0; i < count; i++) {
    const s = pent(10 + Math.floor(Math.random() * 7));
    bell(o, C5 * semis(s), o.t + Math.random() * spread, 0.05, 0.5);
  }
}

/** Lantern on (shimmer up) or off (shimmer down). */
export function lantern(on: boolean): void {
  const o = begin();
  if (!o) return;
  const [a, b] = on ? [500, 1300] : [1100, 420];
  tone(o, 'sine', a, o.t, 0.08, 0.35, 0.03, b);
  const f = filter(o, 'bandpass', on ? 3000 : 1800, 2);
  f.frequency.setValueAtTime(on ? 3000 : 1800, o.t);
  f.frequency.exponentialRampToValueAtTime(on ? 6000 : 900, o.t + 0.3);
  noise(o, o.t, 0.3, 0.05, f);
}

/** Bumble's wings: three quick soft flaps (the double jump). */
export function flutter(): void {
  const o = begin();
  if (!o) return;
  for (let i = 0; i < 3; i++)
    noise(o, o.t + i * 0.055, 0.05, 0.09, filter(o, 'bandpass', 1400, 1.2));
}

/** Bouncy mushroom: "boing". */
export function boing(): void {
  const o = begin();
  if (!o) return;
  const osc = tone(o, 'triangle', 150, o.t, 0.22, 0.45, 0.01, 420);
  const lfo = o.ctx.createOscillator();
  const depth = o.ctx.createGain();
  lfo.frequency.value = 18;
  depth.gain.value = 18;
  lfo.connect(depth).connect(osc.frequency);
  lfo.start(o.t);
  lfo.stop(o.t + 0.5);
}

/** Each critter's voice when a speech bubble appears. */
export function chirp(voice: string): void {
  const o = begin('ui');
  if (!o) return;
  const w = wobble(0.06);
  const t = o.t;
  switch (voice) {
    case 'snail': {
      // A slow, kind "hmm".
      const lp = filter(o, 'lowpass', 700);
      const osc = o.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190 * w, t);
      osc.frequency.exponentialRampToValueAtTime(150 * w, t + 0.4);
      const g = o.ctx.createGain();
      envelope(g, t, 0.08, 0.3, 0.38);
      osc.connect(lp).connect(g).connect(o.out);
      osc.start(t);
      osc.stop(t + 0.55);
      break;
    }
    case 'frog': {
      // "Rib-bit!"
      for (const [dt, f] of [
        [0, 130],
        [0.12, 175],
      ]) {
        const lp = filter(o, 'lowpass', 1100, 4);
        const osc = o.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f * w, t + dt);
        osc.frequency.exponentialRampToValueAtTime(f * 0.8 * w, t + dt + 0.08);
        const g = o.ctx.createGain();
        envelope(g, t + dt, 0.01, 0.12, 0.08);
        osc.connect(lp).connect(g).connect(o.out);
        osc.start(t + dt);
        osc.stop(t + dt + 0.12);
      }
      break;
    }
    case 'ladybug':
      // Tiny quick tweets.
      for (let i = 0; i < 3; i++)
        tone(o, 'sine', 2300 * w, t + i * 0.07, 0.07, 0.05, 0.005, 2800 * w);
      break;
    case 'bee': {
      // A sleepy buzz that rises (tremolo before the envelope, so it ends in silence).
      const lp = filter(o, 'lowpass', 1400);
      const osc = o.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200 * w, t);
      osc.frequency.linearRampToValueAtTime(260 * w, t + 0.35);
      const trem = o.ctx.createGain();
      trem.gain.value = 0.7;
      const lfo = o.ctx.createOscillator();
      const depth = o.ctx.createGain();
      lfo.frequency.value = 28;
      depth.gain.value = 0.3;
      lfo.connect(depth).connect(trem.gain);
      const g = o.ctx.createGain();
      envelope(g, t, 0.04, 0.09, 0.35);
      osc.connect(lp).connect(trem).connect(g).connect(o.out);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.5);
      lfo.stop(t + 0.5);
      break;
    }
    case 'glowworm':
      // A soft glowing "ooh".
      tone(o, 'sine', 700 * w, t, 0.13, 0.4, 0.06, 1050 * w);
      tone(o, 'sine', 1400 * w, t + 0.03, 0.03, 0.3, 0.06, 2100 * w);
      break;
    case 'caterpillar':
      // Two sleepy syllables.
      tone(o, 'triangle', 340 * w, t, 0.16, 0.14, 0.02);
      tone(o, 'triangle', 270 * w, t + 0.17, 0.16, 0.2, 0.02);
      break;
    case 'butterfly':
      sparkle(3, 0.2);
      break;
    default:
      tone(o, 'sine', 600 * w, t, 0.1, 0.12, 0.01, 800 * w);
  }
}
