/**
 * Encodes the picked CC0 sounds (assets-src/audio/raw/, see assets-src/audio/SOURCES.md)
 * into small loudness-matched AAC .m4a files in public/audio/, plus a manifest with each
 * source's exact length (so loops can skip the AAC encoder delay).
 *
 *   npm run assets:audio
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const raw = join(root, 'assets-src/audio/raw');
const out = join(root, 'public/audio');
mkdirSync(out, { recursive: true });

const K = 'kenney-impact/x/Audio';
const R = 'kenney-rpg/x/Audio';
const I = 'kenney-interface/x/Audio';
const W = 'water/x';
const J = 'jrpg/x';

/** [out name, source, kind]. Kinds set loudness, channels and bitrate. */
const PICKS = [
  // Music, one loop per time of day, and the finale.
  ['music-golden', `${J}/Calm3 - Peaceful Days.ogg`, 'music'],
  ['music-amber', `${J}/Calm2 - Childhood Friends.ogg`, 'music'],
  ['music-sunset', `${J}/Calm5 - Summer Memories.ogg`, 'music'],
  ['music-dusk', `${J}/Calm6 - Innocence.ogg`, 'music'],
  ['music-finale', `${J}/Calm1 - A Place I Call Home.ogg`, 'music'],
  // Ambience beds.
  ['amb-birds', 'birds/birds-and-wind.ogg', 'amb'],
  ['amb-breeze', 'forest/forest-ambience.mp3', 'amb'],
  ['amb-crickets', 'crickets/crickets.mp3', 'amb'],
  ['amb-stream', `${W}/loop_water_02.ogg`, 'amb'],
  // Footsteps: moss/grass, wood (bridge, porch, planks), stone.
  ...[0, 1, 2, 3, 4].map((i) => [`step-grass-${i}`, `${K}/footstep_grass_00${i}.ogg`, 'sfx']),
  ...[0, 1, 2, 3, 4].map((i) => [`step-wood-${i}`, `${K}/footstep_wood_00${i}.ogg`, 'sfx']),
  ...[0, 1, 2, 3, 4].map((i) => [`step-stone-${i}`, `${K}/footstep_concrete_00${i}.ogg`, 'sfx']),
  // Body.
  ['jump-0', `${R}/cloth1.ogg`, 'sfx'],
  ['jump-1', `${R}/cloth2.ogg`, 'sfx'],
  ['land-0', `${K}/impactSoft_medium_000.ogg`, 'sfx'],
  ['land-1', `${K}/impactSoft_medium_001.ogg`, 'sfx'],
  ['splash-0', `${W}/splash_02.ogg`, 'sfx'],
  ['splash-1', `${W}/splash_05.ogg`, 'sfx'],
  // Handling things.
  ['pickup', `${R}/handleSmallLeather.ogg`, 'sfx'],
  ['place', `${K}/impactWood_light_002.ogg`, 'sfx'],
  ['lantern-click', `${R}/metalClick.ogg`, 'sfx'],
  // UI.
  ['ui-tap', `${I}/click_002.ogg`, 'ui'],
  ['ui-next', `${I}/tick_002.ogg`, 'ui'],
  ['ui-open', `${I}/open_001.ogg`, 'ui'],
  ['ui-page', `${R}/bookFlip2.ogg`, 'ui'],
];

/**
 * Everything is mono: the iPad decodes each file to raw PCM, so stereo would double the memory
 * (a 100 s stereo track is ~40 MB at 48 kHz), and the iPad's speakers are close together anyway.
 * Loops are loudness-normalised; one-shots are peak-normalised (loudnorm can't measure < 3 s).
 */
const KIND = {
  music: { lufs: -20, br: '64k' },
  amb: { lufs: -26, br: '48k' },
  sfx: { peak: -6, br: '64k' },
  ui: { peak: -10, br: '64k' },
};

/** Loudest sample of a file, in dBFS. */
function peakDb(file) {
  // Measured after the mono downmix (summing a stereo file can raise its peak).
  const r = spawnSync('ffmpeg', ['-v', 'info', '-i', file, '-ac', '1', '-af', 'volumedetect', '-f', 'null', '-'], {
    encoding: 'utf8',
  });
  const m = /max_volume: (-?[\d.]+) dB/.exec(r.stderr);
  return m ? Number(m[1]) : 0;
}

const manifest = {};
for (const [name, src, kind] of PICKS) {
  const file = join(raw, src);
  if (!existsSync(file)) throw new Error(`missing ${src}`);
  const k = KIND[kind];
  const dur = Number(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])
      .toString()
      .trim(),
  );
  const filter =
    'lufs' in k
      ? `loudnorm=I=${k.lufs}:TP=-2:LRA=11`
      : `volume=${(k.peak - peakDb(file)).toFixed(2)}dB`;
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-i', file,
    '-af', filter, '-ar', '44100', '-ac', '1',
    '-c:a', 'aac', '-b:a', k.br, '-movflags', '+faststart',
    join(out, `${name}.m4a`),
  ]);
  manifest[name] = { kind, duration: Math.round(dur * 1e4) / 1e4 };
  process.stdout.write('.');
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log(`\n${PICKS.length} files → public/audio/`);
