# M6 critters and quests review

Three critic rounds (children's UX + gameplay engineering), capped at three by request.
Screenshots: `m6-round1/`, `m6-round2/`, `m6-round3/` (iPad landscape, touch UI).

| Round | Score | Main findings |
| ----- | ----- | ------------- |
| 1 | 7 | Save mid-hand-over could soft-lock a quest; Clementine visible beside her cocoon; no firefly guide trail; lamp goals never mentioned the lantern; items hard to find in tall grass |
| 2 | 8 | Clementine easy to drop off the pots; trail read as a swarm and aimed at the nearest lamp; snail slid away mid-sentence; queued saves fired mid-chat |
| 3 | 8.5 | No blockers or soft-locks. Trail too faint for long legs and overshot near lamps (both tuned after the round); hand-over guard incomplete (fixed) |

M6 "done when" is met: the full chain plays from waking up to "Party at the treehouse tonight!",
and saves restore at every step (including mid-conversation and with Clementine riding).

## What's in

- **Critters:** six generated models (Meshy), welded and decimated in Blender, one GLB (2.4 MB).
  Breathing, look-at, hop when happy, slide to new spots, an idle quirk each; Bumble sleeps
  (nods, Zzz) and hovers once awake; Lumi glows. Clearings in the grass around each.
- **Quests 0–6:** Good Morning (lantern hook), Lost Glasses, Fix the Bridge (3 planks), Lucky
  Dots (3 dots), Sleepy Bumble (3 mushroom lamps + dew → Bee Wings), A Cozy Top (carry
  Clementine to the top pot → cocoon), Light the Way Home (4 flower lamps, fireflies, home).
- **Engine:** `bringAll` steps with per-item progress `(n/3)` in the goal; hand-overs record the
  quest event as the item leaves her hands; deliveries repaired on restore.
- **Double jump:** Bee Wings with translucent wings that flap on the air jump.
- **Lamps:** mushroom and flower lamps lit by the lantern; progress banner; hint sparkles.
- **Fireflies:** a trail of gold dots leading to the next unlit flower lamp, in quest order.
- **Helpers:** "!" over the lantern hook; gold sparkles over wanted items; dropped items come back
  when she asks the critter; Clementine can't be put down by accident; side-on talk camera;
  banners move below the bubble while talking.
- **Tests:** 8 new (quest content cross-check, full chain, bringAll, dialogue length); 60 in all.

## Carry-over

- Off-screen arrow/compass to the current goal; hand-placed trail waypoints (long lightWay legs).
- Gameplay-level save/restore tests (mid-flight, mid-chat, riding).
- Silent `take()` on restore; a refusal line when she tries to put Clementine down.
- Own line for recalled items; spread recalled planks.
- Cocoon reveal camera; critter blinking (M4/M7 polish).
- Performance budget (bridge area ~250 draw calls / ~900k tris) for the iPad profiling milestone.
