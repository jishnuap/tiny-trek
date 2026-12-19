# M9 review — polish, performance, ship

Two critic rounds: **7 → 9 / 10**, ready for a playtest (the remaining items were worked on too,
after the score). Not yet tried on the iPad.

## What M9 added
- Pip's third plank: moved from deep grass to beside the big mossy rock; old saves follow.
- Pause menu: sliders, button side, picture quality, save and stop.
- Draw calls: worst of 20 spot views 254 → 150 (157 in a wider window); finale 139.
- Offline play, updates on the next start, loading screen, "turn me sideways" card.

## Round 1 (7/10) — fixed
- The glow read as white haze: now a gold bobbing arrow with normal blending. Planks hover, and
  no clover grows over quest items.
- Auto quality gave up when frames snap between 60 and 30 fps, and never went back up: it now
  tries the lowest level before deciding, retries with back-off, and climbs after smooth time.
- A double tap on pause closed the menu again; pause now opens on touch-down, with a 500 ms grace.
- Pip described the old place of a plank she had dropped elsewhere.
- Redraw after returning to a paused game; the turn card clears input; the update check has an
  overall time limit; storage is asked to be persistent.

## Round 2 (9/10) — worked on
- The playtest guide said to delete the old icon, which would delete her save: now says keep it.
- Tall grass could hide an arrow: a faint copy shows through. Lower arrow under the hollow's roof.
- Auto quality counts a step up as failed for two minutes, so it switches less often.

## Still to check on the iPad
- Frame rate and memory over a full playthrough (stream views are above 600k triangles).
- Pausing with one thumb on the joystick.
- Offline start and sound from the home-screen icon.
- Everything in `docs/PLAYTEST.md`.
