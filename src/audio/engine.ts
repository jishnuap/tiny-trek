/**
 * Web Audio engine: four buses (music, ambience, sound effects, UI) under a master limiter,
 * looping channels that crossfade, lazily loaded one-shots, and the iOS unlock (audio can only
 * start inside a tap). Everything is a quiet no-op until the first tap, and in tests (no
 * AudioContext).
 *
 * One shared instance, `sound`, so any system can make a noise without plumbing.
 */

export type Bus = 'music' | 'amb' | 'sfx' | 'ui';

interface Entry {
  kind: 'music' | 'amb' | 'sfx' | 'ui';
  /** Length of the source before encoding (AAC adds encoder delay and padding). */
  duration: number;
}

/** What she can change in the sound menu: two sliders, 0..1. */
export interface Volumes {
  music: number;
  sounds: number;
}

export interface LoopOptions {
  /** Crossfade / volume-change time in seconds. */
  fade?: number;
  /** Playback rate (a second copy of a loop at another rate hides its repetition). */
  rate?: number;
  /** Where to start, as a share of the loop (0..1). */
  offset?: number;
}

interface LoopVoice {
  name: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
  volume: number;
}

const STORAGE_KEY = 'tinyTrek.volume';
/** ffmpeg's AAC encoder delay at the start of every .m4a (when the decoder doesn't trim it). */
const AAC_PRIMING = 1024 / 44100;
/** Overall levels per bus, before her sliders. */
const BUS_LEVEL: Record<Bus, number> = { music: 0.45, amb: 0.65, sfx: 0.75, ui: 0.5 };
/** Loop volume changes smaller than this aren't worth scheduling. */
const VOLUME_STEP = 0.01;

function loadVolumes(): Volumes {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Volumes>;
    const ok = (x: unknown, d: number) => (typeof x === 'number' && x >= 0 && x <= 1 ? x : d);
    return { music: ok(v.music, 0.8), sounds: ok(v.sounds, 1) };
  } catch {
    return { music: 0.8, sounds: 1 };
  }
}

/** Ears hear loudness roughly logarithmically: a squared slider feels even along its length. */
const sliderGain = (v: number) => v * v;

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly buses = new Map<Bus, GainNode>();
  private manifest: Record<string, Entry> | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();
  private readonly loops = new Map<string, LoopVoice>();
  /** What each loop channel should be playing (applied as soon as its file has loaded). */
  private readonly wanted = new Map<
    string,
    { name: string | null; volume: number; opts: LoopOptions }
  >();
  private readonly lastPick = new Map<string, number>();
  /** Set while a resume() from a tap is on its way, so sounds from that tap still play. */
  private resuming: Promise<void> | null = null;
  private resumeAsked = 0;
  /** Loop files being fetched for a channel (so per-frame calls don't queue up callbacks). */
  private readonly pendingLoop = new Map<string, string>();
  readonly volumes: Volumes = loadVolumes();

  /** Listens for the first (and every later) tap/key to start or resume audio. */
  install(): void {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return;
    // iPad: play even with Silent Mode on (Web Audio is otherwise "ambient" and muted by it).
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    const unlock = () => this.unlock();
    for (const type of ['pointerdown', 'touchend', 'keydown']) {
      window.addEventListener(type, unlock, { capture: true, passive: true });
    }
    // Stop the sound when the app goes to the background, resume when it comes back.
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Must run inside a user gesture on iOS. Safe to call any number of times. */
  unlock(): void {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return;
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;
      // A gentle compressor on everything, so a busy moment (the finale) doesn't clip. (It
      // adds a little make-up gain, which BUS_LEVEL allows for.)
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      limiter.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.connect(limiter);
      for (const bus of ['music', 'amb', 'sfx', 'ui'] as Bus[]) {
        const g = ctx.createGain();
        g.connect(this.master);
        this.buses.set(bus, g);
      }
      this.applyVolumes(true);
      void this.loadManifest();
    }
    const ctx = this.ctx;
    // 'suspended' before the first tap, 'interrupted' after a call or Siri on iOS.
    if (ctx.state !== 'running') {
      if (!this.resuming) {
        this.resumeAsked = performance.now();
        const p: Promise<void> = ctx
          .resume()
          .catch(() => undefined)
          .finally(() => {
            if (this.resuming === p) this.resuming = null;
          });
        this.resuming = p;
      }
      // Playing a silent buffer in the gesture is what really wakes iOS Safari.
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(ctx.destination);
      src.start();
    }
  }

  /** The bus synthesized sounds should play into (null before the first tap). */
  out(bus: Bus = 'sfx'): GainNode | null {
    return this.running ? (this.buses.get(bus) ?? null) : null;
  }

  setVolumes(v: Partial<Volumes>): void {
    Object.assign(this.volumes, v);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.volumes));
    } catch {
      // Private mode: just don't remember.
    }
    this.applyVolumes(false);
  }

  private applyVolumes(instant: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [bus, g] of this.buses) {
      const slider = bus === 'music' ? this.volumes.music : this.volumes.sounds;
      const v = BUS_LEVEL[bus] * sliderGain(slider);
      g.gain.cancelScheduledValues(t);
      if (instant) g.gain.value = v;
      else g.gain.setTargetAtTime(v, t, 0.05);
    }
  }

  private async loadManifest(): Promise<void> {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}audio/manifest.json`);
      this.manifest = (await res.json()) as Record<string, Entry>;
    } catch {
      this.manifest = {};
      return;
    }
    // One-shots are small: fetch them all now so the first jump already has a sound.
    for (const [name, e] of Object.entries(this.manifest)) {
      if (e.kind === 'sfx' || e.kind === 'ui') void this.load(name);
    }
    for (const [channel, w] of this.wanted) this.loop(channel, w.name, w.volume, w.opts);
  }

  /** Fetches and decodes a sound once; resolves null if it can't. */
  load(name: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx || !this.manifest?.[name]) return Promise.resolve(null);
    let p = this.loading.get(name);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}audio/${name}.m4a`)
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .then((buf) => {
          this.buffers.set(name, buf);
          return buf;
        })
        .catch(() => {
          this.loading.delete(name);
          return null;
        });
      this.loading.set(name, p);
    }
    return p;
  }

  /** Plays a one-shot if it has loaded (sounds that aren't ready yet are simply skipped). */
  play(
    name: string,
    opts: { volume?: number; rate?: number; bus?: Bus; delay?: number } = {},
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.running) {
      // The tap that woke the audio may also be the tap that wants this sound; but a resume
      // that takes ages (iOS holds it through a phone call) mustn't replay a burst later.
      const asked = this.resumeAsked;
      void this.resuming?.then(() => {
        if (this.running && performance.now() - asked < 300) this.play(name, opts);
      });
      return;
    }
    const buf = this.buffers.get(name);
    if (!buf) {
      void this.load(name);
      return;
    }
    const entry = this.manifest?.[name];
    const bus = opts.bus ?? (entry?.kind === 'ui' ? 'ui' : 'sfx');
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate ?? 1;
    const g = ctx.createGain();
    g.gain.value = opts.volume ?? 1;
    src.connect(g).connect(this.buses.get(bus)!);
    // One-shots start at 0: any encoder delay there is silence, and skipping it would cut
    // into the attack when the decoder has already trimmed it.
    src.start(ctx.currentTime + (opts.delay ?? 0));
  }

  /** Plays one of `prefix-0 … prefix-(count-1)`, never the same one twice in a row. */
  playOneOf(prefix: string, count: number, opts: Parameters<AudioEngine['play']>[1] = {}): void {
    const last = this.lastPick.get(prefix) ?? -1;
    let i = Math.floor(Math.random() * count);
    if (count > 1 && i === last) i = (i + 1) % count;
    this.lastPick.set(prefix, i);
    this.play(`${prefix}-${i}`, opts);
  }

  /**
   * Sets what a looping channel plays, and how loud. A new name crossfades (the old one keeps
   * playing until the new file is ready, so there is no gap); the same name only changes its
   * volume. `null` fades the channel out. Cheap to call every frame.
   */
  loop(channel: string, name: string | null, volume = 1, opts: LoopOptions = {}): void {
    this.wanted.set(channel, { name, volume, opts });
    const ctx = this.ctx;
    if (!ctx || !this.manifest) return;
    const fade = opts.fade ?? 2;
    const cur = this.loops.get(channel);
    if (cur && cur.name === name) {
      if (Math.abs(cur.volume - volume) < VOLUME_STEP) return;
      cur.volume = volume;
      const t = ctx.currentTime;
      cur.gain.gain.cancelScheduledValues(t);
      cur.gain.gain.setTargetAtTime(volume, t, fade / 3);
      return;
    }
    if (!name) {
      if (cur) this.stopVoice(channel, cur, fade);
      return;
    }
    if (this.pendingLoop.get(channel) === name) return;
    this.pendingLoop.set(channel, name);
    void this.load(name).then((buf) => {
      if (this.pendingLoop.get(channel) === name) this.pendingLoop.delete(channel);
      const w = this.wanted.get(channel);
      const now = this.loops.get(channel);
      if (!buf || !w || w.name !== name || now?.name === name) return;
      if (now) this.stopVoice(channel, now, fade);
      const entry = this.manifest?.[name];
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = w.opts.rate ?? 1;
      const lead = this.loopLead(buf, entry);
      const length = entry?.duration ?? buf.duration;
      src.loopStart = lead;
      src.loopEnd = Math.min(buf.duration, lead + length);
      const g = ctx.createGain();
      const t = ctx.currentTime;
      g.gain.value = 0;
      g.gain.setTargetAtTime(w.volume, t, fade / 3);
      const kind = entry?.kind === 'music' ? 'music' : 'amb';
      src.connect(g).connect(this.buses.get(kind)!);
      src.start(t, lead + (w.opts.offset ?? 0) * length);
      this.loops.set(channel, { name, src, gain: g, volume: w.volume });
    });
  }

  private stopVoice(channel: string, v: LoopVoice, fade: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, fade / 3);
    v.src.stop(t + fade * 2);
    if (this.loops.get(channel) === v) this.loops.delete(channel);
    // Music is big once decoded (~20 MB a track): let a track go when nothing plays it.
    if (this.manifest?.[v.name]?.kind === 'music') {
      v.src.onended = () => {
        const inUse = [...this.loops.values()].some((x) => x.name === v.name);
        const wanted = [...this.wanted.values()].some((x) => x.name === v.name);
        if (!inUse && !wanted) {
          this.buffers.delete(v.name);
          this.loading.delete(v.name);
        }
      };
    }
  }

  /**
   * Where a loop really starts in its decoded buffer. Decoders that honour the .m4a's edit
   * list (Chrome; Safari too) give exactly the source's length: start at 0. Otherwise skip
   * the encoder delay, so the loop seam doesn't land on silence.
   */
  private loopLead(buf: AudioBuffer, entry: Entry | undefined): number {
    if (!entry || buf.duration - entry.duration < AAC_PRIMING * 0.5) return 0;
    // Longer than the source: is the extra at the start (untrimmed encoder delay, which is
    // silent) or only padding at the end? Look at the first stretch of samples.
    const data = buf.getChannelData(0);
    const n = Math.min(data.length, Math.round(AAC_PRIMING * buf.sampleRate * 0.9));
    for (let i = 0; i < n; i++) if (Math.abs(data[i]) > 1e-4) return 0;
    return AAC_PRIMING;
  }
}

export const sound = new AudioEngine();

// Dev only: a hot reload of this file would otherwise leave the old context playing too.
if (import.meta.hot) import.meta.hot.dispose(() => void sound.ctx?.close());
