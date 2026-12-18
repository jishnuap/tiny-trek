# M5 core systems review

Three critic rounds (children's UX + gameplay engineering), capped at three by request.
Screenshots: `m5-round1/`, `m5-round2/`, `m5-round3/` (iPad landscape, touch UI).

| Round | Score | Main findings |
| ----- | ----- | ------------- |
| 1 | 6.5 | Soft-lock if the glasses were found before talking to Mr. Snail; prompt covered his face; weak "tap to continue"; footprint trail invisible; hidden star read as a blob; carried items saved mid-air |
| 2 | 7.5 | Hand-over had no feedback; glasses lost in the stream went back to the hollow; idle ✋ looked usable; grass hid her on the trail |
| 3 | 8.5 | No blockers. Banner covered the payoff; snail's thank-you lines ran ahead of the hand-over and the stars (both fixed after the round) |

M5 "done when" is met: the test quest (Lost Spectacles) can be started, finished and saved, and
continues after a reload, mid-quest or after it.

## What's in

- **Interaction:** nearest thing in range, preferring what she faces; floating prompt above it;
  the touch Interact button shows the same icon and glows (faded when there's nothing to do).
- **Carry:** one item above her head; held out towards a critter who wants it; arcs onto them
  when given; drops in front of her (never into walls); items lost in the stream reappear next to her.
- **Lantern:** light radius; dark places darken the screen around her and close in the fog;
  hidden stars, items and footprint trails appear when lit; lantern button wiggles and a "🏮?"
  thought shows the first time she's in the dark without light. Lamp/sleeping-critter hooks exist
  (`LanternSystem.add`) for M6.
- **Dialogue:** bubble over the speaker, typewriter, tap anywhere / Interact / Jump to finish
  then continue, item icons, lines can cue world events (`cue: 'give' | 'reward'`).
- **Quests:** data-driven engine (`systems/quests.ts`, content in `content/quests.ts`): talk,
  pick up, bring, light lamps, reach a spot; held items count for pick-up steps.
- **Stars:** one instanced mesh, collect sparkle + counter bump, lantern-hidden and reward stars,
  decoration unlock every 5 (placed in M7).
- **Save:** one localStorage slot, auto-save on events, every 20 s and when the page hides;
  corrupt/old saves read as "no save"; title screen with Continue (⭐ count) and a two-tap
  "New adventure".
- **Tests:** 19 new unit tests (quest engine, snail dialogue, save parsing/storage); 52 in all.
- **Debug:** `tinyTrek.run(seconds)` steps the game in a background tab; `tinyTrek.pt` drives
  scripted playtests.

## Carry-over

- **M6:** real snail model with a face-level, high-contrast spectacles anchor; he turns to face her
  while talking and does an "adjust spectacles" idle.
- **M8:** sounds for the hand-over, reward stars, star pickup and lantern.
- **M9:** iPad playtest — camera height / grass clear-view radius on the trail, whether the faded ✋
  reads as "nothing to do", whether the 70 px prompt is big enough.
- Performance budget from M2 still open (stream area over 150 draw calls).
