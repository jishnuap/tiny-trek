# M8 audio sources

Every file is CC0 (public domain, https://creativecommons.org/publicdomain/zero/1.0/) as stated
on its own page (and in the Kenney packs' License.txt and the JRPG pack's INFO.txt), checked
2026-12-18. No credit is required; the storybook page thanks them anyway.
Raw downloads go to `assets-src/audio/raw/` (gitignored); mono AAC `.m4a` files go to `public/audio/`.

| Use | Pack / file | Author | Page | Download size |
| --- | --- | --- | --- | --- |
| Ambience: daytime garden | Birds and Wind - Ambient.ogg | Spring Spring | opengameart.org/content/birds-and-wind-ambient | 1.8 MB |
| Ambience: leaves / breeze bed | Forest_Ambience.mp3 (seamless loop) | TinyWorlds | opengameart.org/content/forest-ambience | 0.7 MB |
| Ambience: crickets at dusk | crickets.mp3 (11 s, loopable) | Wolfgang_ | opengameart.org/content/crickets-ambient-noise-loopable | 0.2 MB |
| Stream loop + splashes | water-splash-slime-sfx.zip (6 loops incl. water, 15 splashes) | rubberduck | opengameart.org/content/40-cc0-water-splash-slime-sfx | 2.2 MB |
| Footsteps: grass, wood, stone | Impact Sounds (130 files, footstep sets) | Kenney | kenney.nl/assets/impact-sounds | not listed |
| (downloaded, not used yet) footsteps backup | Fantozzi-footsteps.7z (12 steps) | Fantozzi | opengameart.org/content/fantozzis-footsteps-grasssand-stone | 0.5 MB |
| Foley: pickups, lantern, cloth | RPG Audio (50 files) | Kenney | kenney.nl/assets/rpg-audio | not listed |
| UI: buttons, banners, page | Interface Sounds (100 files) | Kenney | kenney.nl/assets/interface-sounds | not listed |
| Music: calm loops per time of day | JRPG Music Pack #4 [Calm].zip (seamless loops) | Juhani Junkala | opengameart.org/content/jrpg-pack-4-calm | 13.3 MB |
| (downloaded, not used yet) music option | a_small_fire_will_do.wav (acoustic guitar loop) | Trex0n | opengameart.org/content/a-small-fire-will-do-calming-loop | 16.9 MB |

Made in code (Web Audio, no files, src/audio/synth.ts): star chime (rising pitch for a
streak), double-jump flutter, mushroom boing, lantern shimmer, critter chirps (one voice per
critter), quest jingles, lamp chime, pops and sparkles.

## Rebuilding public/audio

1. Download the files above into `assets-src/audio/raw/<folder>/` and unpack each archive
   into an `x/` folder next to it: `kenney-impact/x`, `kenney-rpg/x`, `kenney-interface/x`
   (each has an `Audio/` folder), `water/x`, `jrpg/x`; plain files go to `birds/`, `forest/`,
   `crickets/`.
2. `npm run assets:audio` (needs ffmpeg). Everything is encoded mono AAC; loops are
   loudness-normalised, one-shots peak-normalised.

Rejected (needs attribution or not CC0): "Stream Sounds" (CC-BY 3.0), "Running water
background noise" (CC-BY 3.0), Yo Frankie ambience (CC-BY 3.0), Antoinemax nature pack
(CC-BY 4.0), Jute steps (GPL).

Shipped budget: about 3–4 MB of audio in total (AAC .m4a, which plays everywhere incl. iPad Safari; music ~96 kbps,
loaded after the first tap so the game still starts fast.

## What plays where (see assets-src/scripts/encode-audio.mjs)

- Music: golden = "Peaceful Days", amber = "Childhood Friends", sunset = "Summer Memories",
  dusk = "Innocence", title and finale = "A Place I Call Home" (all Juhani Junkala, JRPG Pack #4).
- Ambience: birds (fade out towards dusk), breeze (always), crickets (fade in from sunset),
  stream (louder the closer she is to the water).
- Footsteps (Kenney Impact Sounds): grass/moss, wood (porch, stairs, bridge), stone (pebble path).
- Jump: Kenney RPG cloth; land: Kenney impactSoft; splash: rubberduck splash_02/05.
- Pickup / place: Kenney RPG handleSmallLeather, Impact impactWood_light; lantern: RPG metalClick.
- UI: Kenney Interface click_002, tick_002, open_001; storybook page: RPG bookFlip2.
