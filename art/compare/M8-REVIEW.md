# M8 review — audio

Two critic rounds: **6 → 8 / 10**, ready to commit (the remaining items were fixed too).
Everything is CC0 (see `assets-src/audio/SOURCES.md`); 37 mono AAC files, 4.1 MB, loaded after
the first tap. No one has listened yet: an iPad listening pass is still needed.

## Round 1 (6/10) — fixed
- Blocker: one-shots skipped their first 48 ms (encode padding fooled the priming check);
  ui-tap was silent. One-shots now always start at 0; no padding in the encode.
- Loop priming: 1024 samples (ffmpeg AAC), applied only when the buffer is longer than the
  source *and* its start is silent.
- Memory: everything mono; music buffers released when a track stops.
- iPad Silent Mode: `navigator.audioSession.type = 'playback'`.
- No per-frame automation spam (changes < 0.01 skipped); master compressor.
- Star chime capped at A6 (was climbing to ~3.5 kHz); slider thumbs 40 px; v² slider curve.
- First-tap sounds kept; no music gap on time-of-day change; no lantern click on load;
  stream doubled (0.91× rate, half-loop offset) to hide its 7 s repeat; title uses the
  golden track; HMR closes the old context; SOURCES.md has rebuild steps and the CC0 deed.

## Round 2 (8/10) — fixed
- Star cap off by one (now really A6).
- Taps during an iOS interruption (phone call) no longer replay in a burst later; one
  resume promise at a time, rejections caught.
- Loop loads don't queue a callback per frame; compressor make-up gain allowed for in bus levels.

## Still to check on the iPad
- Listen: balance between music, ambience and effects; anything shrill or repetitive.
- Loop seams on Safari (stream, crickets) and memory over a full playthrough.
