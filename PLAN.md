# Tiny Trek — Build Plan

A cozy 3D miniature backyard adventure starring **Yamika**, a 2 cm explorer, in an oversized sunlit garden. Built as a touch-first web game for her iPad.

---

## 1. Locked decisions

| Area             | Decision                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Visual direction | Approved concept renders in `art/`. Treehouse = `concept_02`, flowerpot area = `concept_03` pile, placed in the `concept_01` layout.     |
| Deadline         | None. Build iteratively, full scope.                                                                                                     |
| Platform         | Browser game for a **recent standard iPad** (9th/10th gen, A13/A14 class). Keyboard + mouse also supported for development.              |
| Delivery         | Static site (GitHub Pages), installed with **Add to Home Screen** as a full-screen offline web app. Public URL is OK.                    |
| Touch controls   | Floating joystick (left half), big **Jump / Interact / Lantern** buttons (right), drag right half to turn the camera.                    |
| Dialogue         | Short text bubbles (1–2 sentences) + item icons.                                                                                         |
| Jump             | Forgiving single jump (coyote time, jump buffer, air control, soft landing). **Double jump** unlocked as a quest reward ("Bee Wings").   |
| Falling          | No damage, no health. Water = splash and return to the nearest bank. Long falls = soft bounce.                                           |
| Climbing         | No free climbing. Authored routes only: ramps, bark steps, spools, mushrooms, twine ladders.                                             |
| Carrying         | One item at a time, held above her head. Interact picks up or drops it. She can jump while carrying.                                     |
| Lantern          | Lights dark places, reveals hidden stars, wakes or guides critters, lights lamp puzzles. No fuel.                                        |
| Time of day      | Golden afternoon → dusk, advancing with each finished quest. The finale happens at dusk.                                                 |
| Quest flow       | A chain of quests that opens areas in order; stars and secrets can be found in any order.                                                |
| Stars            | ~40 hidden. Every 5 unlock a treehouse decoration; all 40 = star mobile shown in the finale.                                             |
| Critters         | Mr. Snail, Ladybug, Bee, Frog, Caterpillar, Glowworm (names proposed below, editable).                                                   |
| Camera           | Third-person follow, low angle, drag to turn, re-centers when idle, moves in front of walls instead of clipping, subtle tilt-shift blur. |
| World            | Cozy corner of the garden, ~3 min to walk across, 5 areas, 45–60 min of play.                                                            |
| Hero             | `concept_06` as is.                                                                                                                      |
| Models           | Hybrid: hero, critters, treehouse and tree made in Blender → GLB; terrain, grass, water and simple props built in code.                  |
| Animation        | Hero: rigged with a skeleton and full set of animations. Critters: animated in code (bob, blink, squash and stretch, look at her, hop).  |
| Audio            | Free CC0 sound and music packs.                                                                                                          |
| Saving           | Auto-save to the device's browser storage (one slot).                                                                                    |

---

## 2. Tech stack

| Concern            | Choice                                                                  | Why                                                                                       |
| ------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Language / build   | **TypeScript + Vite**                                                   | Fast reload; `vite --host` serves to the iPad over Wi-Fi.                                 |
| Rendering          | **Three.js** (WebGL2)                                                   | Mature, works on every iPad Safari version, lots of examples.                             |
| Physics            | **Rapier** (`@dimforge/rapier3d-compat`)                                | WASM; its built-in character controller handles slopes, steps and snapping to the ground. |
| Post-processing    | **`postprocessing`** (pmndrs)                                           | Combines bloom, tone mapping, vignette, tilt-shift and SMAA into one cheap pass.          |
| Assets             | GLB + **meshopt** compression, **KTX2 / Basis** textures                | Keeps GPU memory low on the iPad; textures stay compressed on the GPU.                    |
| Asset tooling      | Blender (via MCP), `gltf-transform` CLI, `toktx` / `gltf-transform ktx` | Repeatable asset pipeline.                                                                |
| Audio              | **Howler.js**                                                           | Handles iOS audio unlock and audio sprites.                                               |
| UI (HUD, dialogue) | Plain HTML/CSS over the canvas                                          | Crisp text, easy big touch targets.                                                       |
| PWA                | `vite-plugin-pwa`                                                       | Manifest, offline cache, home-screen install.                                             |
| Debug              | `lil-gui`, `stats-gl`, `?debug` flag                                    | Tuning panels, free camera, reference shots.                                              |
| Tests              | Vitest (logic), Playwright (smoke + screenshots)                        | Quest/save logic stays correct; visual regression checks for reference shots.             |

---

## 3. World design

### Scale

- **1 world unit = Yamika's height (≈2 cm real).** She is 1.0 u tall; capsule radius 0.25.
- Grass blades 8–20 u · flowerpot 12–25 u · mushrooms 2–14 u · tree trunk ⌀ ~60 u · fence 80 u.
- Playable area ≈ **360 × 360 u**, bounded by the fence (back) and dense grass, flowers and rocks (sides/front).
- Walk 4 u/s, run 7 u/s (run = full stick). Jump height ≈ 2.2 u, double jump +1.6 u.

### Map (top-down, as built in `src/world/layout.ts`)

North is up (−z). The stream runs north → south and splits the garden into a west half (home) and an east half (hill and pots).

```
                 ┌───────────────── wooden fence (north) ─────────────────┐
                 │                          ≈                              │
                 │  🌳 TREEHOUSE HOLLOW     ≈        🪴 POT PEAKS          │
                 │  tree (−115,−140)        ≈        plateau, top 13.3     │
                 │  porch + stairs          ≈        pot pile (115,−100)   │
                 │        │                 ≈        ramp → pots → spools  │
                 │        ▼                 ≈        dark tunnel pot       │
                 │  root hollow (−90,−30)   ≈            ▲ double jump     │
                 │        │                 ≈            │ ridge (top 10.5)│
  W (−x)         │  🪨 PEBBLE PATH          ≈            │          E (+x) │
                 │        ╲                 ≈     🍄 MUSHROOM HILL         │
                 │         ╲                ≈     (90,30), 3 terraces      │
                 │          ╲ 🐌 (−30,80)   ≈     mushroom caps hop up     │
                 │           ╲─────── 🌉 bridge (5,90) ──────╯             │
                 │                 clover pads ≈ TWINKLE STREAM            │
                 └──────────── tall grass / dandelions / rocks ───────────┘
```

Route: treehouse → pebble path → snail → bridge (fixed in quest 2) → east bank → mushroom caps up the terraces → ridge → double jump onto the plateau → pot pile.

| #   | Area                 | Reference      | Key features                                                                                            |
| --- | -------------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| 1   | **Treehouse Hollow** | concept_02     | Home base. Bottle-cap door, bark-step stairs, fairy lights, acorn lamp. Interior with decoration slots. |
| 2   | **Pebble Path**      | concept_01, 05 | Flagstone path, clover, dark hollow under a root (first lantern spot).                                  |
| 3   | **Twinkle Stream**   | concept_04     | Shallow water, pebbles, clover pads to hop on, rope-plank bridge (starts broken), drifting leaf raft.   |
| 4   | **Mushroom Hill**    | concept_05     | Rising mushroom steps up a mossy slope, spore particles, mushroom lamps.                                |
| 5   | **Pot Peaks**        | concept_03     | Climbable pot pile, popsicle-stick ramps, spool step, dark tipped-pot tunnel with the Glowworm.         |

### Area gating

- Start: Treehouse Hollow + Pebble Path open.
- Every gate is a friendly world object, never a locked door: Mr. Snail resting across the path, the broken bridge, a ledge too high without the double jump, the dark tunnel.

---

## 4. Critters and quests (proposed; edit in `src/content/`)

Each finished quest moves the sun lower: **golden → amber → sunset → dusk**.

| #   | Critter (name)                      | Area                | Quest                                                                                                                                                           | Teaches / uses                       | Reward                                                                      |
| --- | ----------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------- |
| 0   | —                                   | Treehouse           | **Wake-up.** Yamika wakes in the treehouse, takes the stick-lantern off its hook, walks down the bark steps.                                                    | Move, camera, interact               | Stick-lantern                                                               |
| 1   | **Mr. Snail** (Professor Pemberton) | Pebble Path         | **Lost Spectacles.** His glasses rolled into the dark hollow under a root. Light it up, find them, carry them back.                                             | Lantern (dark places), carry         | He slides aside slowly and opens the path to the stream. 3 stars nearby.    |
| 2   | **Pip** the Frog                    | Twinkle Stream      | **Fix the Bridge.** 3 craft-stick planks are missing; one is across the stream (hop the clover pads), one is downstream on the leaf raft, one is behind a rock. | Jumping, carrying across water       | Bridge repaired → Mushroom Hill opens. Pip's croak song.                    |
| 3   | **Dottie** the Ladybug              | Mushroom Hill       | **Lucky Dots.** The wind blew 3 of her spots onto mushroom tops. Platform up to fetch them.                                                                     | Mushroom jumping, bouncy caps        | Dottie's spots return. Afternoon → sunset.                                  |
| 4   | **Bumble** the Bee                  | Mushroom Hill (top) | **Sleepy Bumble.** He's too drowsy to fly. Light the 3 mushroom lamps in order to wake him, then carry a thimble of dew to his flower.                          | Lantern (light-up puzzles), carry    | **Bee Wings = double jump.** The high ledge to Pot Peaks becomes reachable. |
| 5   | **Clementine** the Caterpillar      | Pot Peaks           | **A Cozy Top.** She wants to nap in the succulent at the very top. She rides on Yamika's head (a carried "item") up the ramps and ledges.                       | Double jump, carrying while climbing | She spins a cocoon (hatches in the finale).                                 |
| 6   | **Lumi** the Glowworm               | Pot Peaks tunnel    | **Light the Way Home.** Wake Lumi in the dark tunnel. Fireflies follow your lantern; light 4 flower lamps across the garden so everyone can find the party.     | Lantern (wake/guide, lamps)          | Dusk. All critters head to the treehouse.                                   |
| ★   | Everyone                            | Treehouse           | **Dusk Party.** Fairy lights on, critters gather, Clementine emerges as a butterfly, the star mobile glows (if all 40 found). Credits as a storybook page.      | —                                    | Free roam after the ending.                                                 |

### Dialogue style

- Max ~12 words per bubble, ~3 bubbles per conversation, an item icon for quest objects.
- Example (Mr. Snail): _"Oh dear, oh dear! My spectacles rolled into the dark."_ → _"Could you light the way, little explorer?"_ 🔦👓

### Stars (40)

Spread: Treehouse 5 · Pebble Path 7 · Stream 8 · Mushroom Hill 9 · Pot Peaks 11. About a third are lantern-revealed (invisible until lit, or a trail of glowing footprints). Decorations every 5: rug, leaf curtains, button lamp, painting of the garden, potted clover, fairy-light colour, star pillow, star mobile.

---

## 5. Look-development targets

How we match the renders as closely as possible:

1. **Reference shots.** For each concept, a saved camera pose in debug mode (`?shot=overview|treehouse|pots|stream|mushrooms`). Each milestone ends by rendering those shots and placing them side by side with the concept (`art/compare/`).
2. **Palette.** Sample 8–10 key colours from each concept into `src/render/palette.ts`; materials, fog, sky and light reference the palette, never ad-hoc hex values.
3. **Lighting recipe (golden hour)**
   - One warm sun (directional, ~3500 K, low angle) with a soft shadow map that follows the player.
   - Sky-colour ambient light (cool blue sky above, warm green ground below) + a soft environment map.
   - Warm height fog with a distant haze to blur the back fence (matches the renders' depth).
   - ACES / AgX tone mapping, a little bloom (stars, fairy lights, lantern, water sparkles), a gentle vignette.
   - Tilt-shift blur (top and bottom of the screen) for the miniature feel; off on low quality.
   - Fake light rays: a few additive camera-facing planes behind tree leaves, plus floating dust motes.
4. **Materials.** Your albedo textures + normal/roughness maps derived from them. Ambient occlusion baked into vertex colours for code-built props. Fresnel rim lighting on characters (matches the soft rim light in the renders).
5. **Signature details.** Fairy-light strings (emissive spheres on curves), clover patches, dandelions, tiny pebbles, floating spores. These carry most of the "cozy" read.

### Performance budget (recent standard iPad)

- 60 fps target, never below 30. Render resolution capped at device pixel ratio 1.5, with dynamic resolution as a fallback.
- < 150 draw calls, < 600k triangles on screen, < 200 MB GPU textures (mostly KTX2, 1024² on iPad).
- Grass: drawn as many copies of one blade model, wind animated in the shader, 30–60k blades in chunks around the player that fade out with distance.
- Exactly one shadow-casting light. Lantern and fairy lights do not cast shadows (lantern = one point light; fairy lights = glow only).
- Three quality presets (Low / Medium / High) picked automatically from the frame rate in the first seconds of play, with a manual override in Settings.

---

## 6. Project structure

```
tiny-trek/
├─ PLAN.md
├─ art/                     # source concepts + textures (originals, untouched)
│  ├─ compare/              # reference-shot vs concept side-by-sides
│  └─ IMAGE_PROMPTS.md
├─ assets-src/              # Blender files, cleaned textures, scripts
│  ├─ blender/
│  ├─ textures/             # watermark-cleaned, + generated normal/roughness
│  └─ scripts/              # asset pipeline scripts (clean, ktx, optimize)
├─ public/
│  ├─ models/               # *.glb (optimized)
│  ├─ textures/             # *.ktx2
│  └─ audio/
├─ src/
│  ├─ main.ts
│  ├─ core/                 # loop, events, input, save, settings, quality tiers
│  ├─ render/               # renderer, post, lighting, sky, fog, palette, shots
│  ├─ world/                # terrain, grass, water, props builders, areas/
│  ├─ player/               # controller, camera, animation, lantern, carry
│  ├─ critters/             # critter base + per-critter behaviour
│  ├─ systems/              # interaction, quests, dialogue, stars, time-of-day, decor
│  ├─ content/              # quests.ts, critters.ts, dialogue.ts, stars.ts  ← editable data
│  ├─ ui/                   # HUD, touch controls, dialogue bubbles, menus
│  └─ audio/
└─ tests/
```

---

## 7. Milestones

Each milestone ends with a **playable build on the iPad** and a short demo. Visual milestones end with the reference-shot comparison for your approval.

### M0 — Foundation and asset prep

1. `git init`, Vite + TypeScript + Three.js scaffold, ESLint/Prettier, Vitest.
2. `vite --host` dev server, open on the iPad over Wi-Fi; confirm WebGL2 and frame rate with a test scene.
3. Asset prep script (`assets-src/scripts/clean-textures`):
   - Remove the ✦ watermark (bottom-right ~120 px) from each texture by copying in a matching patch from elsewhere in the same texture; recheck the 2×2 tiling.
   - Generate normal and roughness maps from each albedo texture.
   - Convert to KTX2 at 1024² and 2048².
4. Sample the concept palettes into `palette.ts`.
5. GitHub Pages deploy pipeline (GitHub Actions) set up from day one, so every milestone is playable on the iPad.

**Done when:** a spinning textured terracotta pot runs at 60 fps on the iPad from the deployed URL.

### M1 — Graybox playable (feel first)

1. Terrain heightmap for the 5 areas (from the top-down map), stream bed, fence boundary.
2. Rapier world; capsule character controller: walk/run, slopes, steps, ground snapping.
3. Jump: coyote time (0.12 s), jump buffer (0.1 s), variable height, air control, soft landing.
4. Water volume: splash and return to the nearest bank point.
5. Camera: follow, drag to turn, auto-recenter, moves in front of walls instead of clipping, framing that looks ahead in the direction of travel.
6. Touch controls: floating joystick, Jump / Interact / Lantern buttons (≥ 88 px), camera drag; keyboard and mouse too.
7. Graybox all landmarks with simple shapes: treehouse, pot pile, bridge (broken), mushroom route, tunnel.
8. Debug panel: free camera, teleport to an area, tuning sliders.

**Done when:** Yamika (as a capsule) can walk the whole map on the iPad and every jump route is possible and comfortable. _Playtest with Yamika here: controls feel is the #1 risk._

### M2 — Look development: golden hour

1. Renderer setup: colour space, tone mapping, quality presets.
2. Sky gradient + sun, ambient light, environment map, height fog.
3. Post chain: bloom, vignette, tilt-shift, SMAA.
4. Terrain materials blending moss, soil, stone path and grass ground by painted masks.
5. Grass system (drawn as many copies of one blade model, shader wind, chunked, fading with distance) + clover + dandelions.
6. Stream water shader: shallow tint, pebbles visible below, sparkles, foam edges, gentle flow.
7. Dust motes, spores, light rays.
8. **First target: the bridge and stream scene (concept_04).** Build it to final quality, compare, adjust, then use the same recipe everywhere else.

**Done when:** `?shot=stream` sits convincingly next to `concept_04`, and the whole map holds 60 fps (≥ 30 on Medium). **Approval gate.**

### M3 — Hero: Yamika

1. In Blender, generate a base mesh from `concept_06` (front view) with `generate_3d` — **may cost a credit; I'll ask first** — or block it out by hand if the result isn't usable.
2. Clean up: chibi proportions as on the sheet, ~15–20k triangles, separate acorn hat, backpack and boots, hand-painted textures projected from the concept.
3. Rig a simple skeleton (spine, head, arms, legs, a hat bone, a lantern bone).
4. Animations: idle (2 variants), walk, run, jump-up, fall, land, carry-idle, carry-walk, lantern-raise, wave, celebrate, splash.
5. Stick-lantern: twig + jar + firefly glow, a point light with flicker, carried on the lantern bone.
6. Export GLB → meshopt. In-game: blend animations by speed and ground state, lean into turns, look at nearby interactables.

**Done when:** she runs, jumps, lifts her lantern and matches `concept_06` side by side.

### M4 — World build-out (match every concept)

1. **Treehouse + tree** (Blender): trunk with roots (bark + moss), cabin (planks, leaf-shingle roof, bottle-cap door, button windows, matchstick chimney with smoke), porch, bark-step stairs, fairy-light strings. Interior with decoration slots.
2. **Pot Peaks** (code): pots built by spinning a profile curve, with chipped rims, moss patches, tunnels from tipped pots; popsicle-stick ramps, spool step, succulents and ivy.
3. **Twinkle Stream**: rope-and-post plank bridge (broken and fixed states), clover pads, leaf raft, acorn lamp post, rocks.
4. **Mushroom Hill**: mushroom kinds built from profile curves (red spotted, tan, flat), mossy rocks, bouncy caps.
5. **Pebble Path**: flagstones, root hollow, dandelions, ferns.
6. Edges: fence (planks texture), giant flowers, background trees as flat painted cards, sky.
7. Collision shapes for everything (simplified), authored camera hints for tight spots.
8. Reference-shot comparison for all 5 concepts.

**Done when:** every `?shot=` sits next to its concept with the same composition, palette and mood. **Approval gate.**

### M5 — Core systems

1. Interaction system: nearest interactable in range + facing, floating prompt icon above it, one-button interact.
2. Carry system: pick up / drop / place on target, carry above head, physics on drop.
3. Lantern system: light radius queried by: dark zones (darkness overlay plus fog), hidden stars, sleeping critters, lamps.
4. Dialogue UI: bubbles above the speaker, tap to continue, item icons, typewriter text that skips on tap.
5. Quest engine, data-driven: steps (talk / bring item / light lamps / reach spot), world triggers, events.
6. Stars: collect effect, counter, lantern-revealed stars, glowing footprint trails.
7. Save/load: progress, stars, decorations, position; auto-save on events; "Continue" on title screen.
8. Unit tests for the quest engine and save code.

**Done when:** a test quest can be started, done and saved, then picked up again after reloading.

### M6 — Critters and quests

1. Critter models (Blender; `generate_3d` from `concept_07` crops or built by hand — **I'll ask before using any credits**): snail, ladybug, bee, frog, caterpillar (+ cocoon, + butterfly), glowworm, fireflies.
2. Critter animation in code: bob, blink, squash and stretch, look at Yamika, hop when happy, an idle quirk for each critter (snail adjusts spectacles, bee dozes with Zzz).
3. Content: Quests 0–6 from §4 with dialogue, gates, rewards.
4. Double-jump unlock (Bee Wings) with small wing effect.
5. Lamp puzzles (mushroom lamps, flower lamps) and the firefly guide trail.

**Done when:** the full quest chain can be played from wake-up to just before the finale.

### M7 — Time of day, finale, treehouse decor

1. Time-of-day presets (golden, amber, sunset, dusk) interpolate sun, sky, fog, ambient, bloom; switching is triggered by quests.
2. At dusk: fairy lights and lamps brighten, fireflies spawn, the lantern matters more.
3. Treehouse decorations unlocked every 5 stars; star mobile.
4. Finale: critters walk to the treehouse, party scene, butterfly reveal, storybook credits page; then free roam.

**Done when:** the whole game can be finished start to end.

### M8 — Audio

1. CC0 packs (sources: Kenney.nl, OpenGameArt CC0, freesound.org CC0 filter, Pixabay Music). A credits file lists each one.
2. Ambience layers (birds, breeze, stream, crickets at dusk) mixed by area and time of day.
3. Music: a calm loop per time of day + a short finale tune.
4. Sound effects: footsteps (moss/wood/stone/water), jump, land, splash, star chime (pitch rises as she collects in a row), lantern on/off, quest complete, critter chirps.
5. iOS audio unlock on first tap; volume sliders in Settings.

### M9 — Polish, performance, ship

1. Title screen ("Tiny Trek" storybook), pause menu, settings (quality, volume, left-handed controls swap).
2. Profile on the iPad: draw calls, frame time, memory; tune presets.
3. PWA: manifest, icons, offline cache, landscape lock, safe-area padding, no zoom/scroll bounce.
4. Playtest with Yamika; tune jump feel, camera, quest clarity, text length.
5. Final reference-shot comparison sheet; deploy.

---

## 8. Iteration loop (every milestone)

1. Build the feature behind the `?debug` flag.
2. Check on desktop → check on the iPad (LAN) → deploy.
3. For visual work: render reference shots → compare with the concept → list differences → fix the top 3 → repeat.
4. Short demo note: what changed, what to try, what's next.

## 9. Risks

| Risk                                                | Mitigation                                                                                            |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| iPad frame rate with grass + post effects           | Quality presets from M0, chunked grass, one shadow light, KTX2 textures, early profiling (M1/M2).     |
| Generated 3D models messy or off-model              | Clean up in Blender or rebuild by hand; chibi shapes are simple. Ask before spending credits.         |
| Touch platforming frustrating for an 8-year-old     | Forgiving jump, no fail states, playtest at M1 and M6.                                                |
| Renders more detailed than real-time allows         | Focus effort on signature details; compare reference shots; fake effects (light rays, painted cards). |
| iOS Safari quirks (audio, memory, PWA caching)      | Howler unlock, memory budget, versioned service worker cache.                                         |
| Watermark showing as a repeated sparkle in textures | Removed in M0 asset prep; originals kept.                                                             |

## 10. Things you can do in parallel (optional)

- Ask Yamika about critter names and quest ideas; edit `src/content/critters.ts` / `quests.ts` any time.
- Optional extra textures from `art/IMAGE_PROMPTS.md`: soil, pebbles, grass ground (otherwise generated in code).
- A title-screen illustration (Yamika with her lantern at the treehouse door), same style anchor.
