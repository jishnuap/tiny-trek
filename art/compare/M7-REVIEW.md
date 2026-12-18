# M7 review — time of day, treehouse decor, finale

Three critic rounds: **7 → 8.5 → 9 / 10**. Done-when met: a scripted playthrough from a new game
goes through all 7 quests (golden → amber → sunset → dusk), plays the finale, shows the
storybook page and returns to free roam; a reload keeps the party without replaying it.

## Round 1 (7/10) — fixed
- Porch draw calls: clover and party table/cake merged into single vertex-coloured meshes
  (`world/props/merge.ts`); star mobile gets a real bounding sphere.
- Button-lamp PointLight removed (would have recompiled every lit shader on unlock).
- Dusk darker and cooler (hemi 0.85→0.5, sun 1.7→0.9) so the lantern matters.
- Finale blocks interact, stars, spots and hint sparkles.
- `timeOfDay.update` runs before gameplay (dark-place fog no longer wiped).
- Film camera: frame-rate independent easing, explicit first-frame cut; higher, tighter shots.
- Butterfly drawn tiny inside the cocoon from the start (no hatch hitch).
- `finaleSeen` saved when the page shows; Space/Enter on the page doesn't jump; she faces the garden after.
- Page copy: "The End", "You found N stars", no "3 of 24"; "Clementine landed on your hat!" caption.
- Old saves rebuild decorations from the new 3-stars-each rule.
- Found while testing: `reset()` left an open page on screen; it now clears it, and `finish()` is guarded.

## Round 2 (8.5/10) — fixed
- Butterfly on the hat shrinks to 0.55 (it read as her own wings), eased over ~0.5 s.
- Prewarm butterfly settles at the cocoon; `reset()` releases the film camera; close guard on the page.
- Camera aim eases between beats; clover shadowSide; "🤝 You helped 6 friends" on the page.

## Round 3 (9/10) — ready to commit
Remaining minors (not fixed):
- Avatar's white double-jump wings show under the butterfly during the finale (cosmetic).
- Clover shadow side not checked close up in daylight.

## Perf (carried to M9)
- Porch during the finale: ~155–167 calls / 620–665k tris. M7's share is ~30 calls (party 5,
  decor 11, critters 14); the rest is the shadow pass (54), graybox (76) and grass carpets (~466k tris).
- Garden seen from the porch (her first free-roam view after the ending): 261 calls / 906k tris —
  same pre-M7 garden cost already tracked for M9.

Screenshots: `m7-round1/`, `m7-round2/`, `m7-round3/`.
