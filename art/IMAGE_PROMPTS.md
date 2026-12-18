# Tiny Trek — Image Generation Prompts

Paste-ready prompts. Generate, pick favorites, drop them in `art/` with the filenames below, and share back.

## How to use

1. **Prepend the Style Anchor** to every concept prompt (A1–A8). Keeps all renders in one visual language.
2. Concept renders: **16:9**, highest quality. Generate 3–4 variations each; keep the best 1–2.
3. Textures: **1:1, 2048×2048 if possible**, flat even lighting. Check tiling by placing 2×2 copies side by side.
4. Once a render style wins (usually A1), feed it back as a **style/image reference** for the rest so everything matches.
5. Fill the `[brackets]` in A6 with Yamika's look before generating.

---

## Style Anchor (prepend to A1–A8)

```
Stylized 3D game render, cozy miniature garden diorama, seen from the height of a tiny 2-centimeter explorer. Soft rounded chunky shapes, slightly toy-like proportions, hand-painted stylized textures with gentle surface detail, warm golden-hour afternoon sunlight, long soft shadows, dappled light through leaves, light dust motes floating in the air, subtle tilt-shift depth of field, saturated but soft palette of sage greens, warm terracotta orange, honey yellow, cream and sky blue, gentle rim lighting, clean readable silhouettes, whimsical and safe, children's storybook feeling, real-time game engine look, no text, no logos, no watermark.
```

**Negative prompt** (if your tool supports it):
```
photorealistic, gritty, dark, scary, horror, insects with realistic legs, sharp teeth, harsh contrast, cluttered, noisy, text, watermark, signature, UI, blurry, low quality, deformed hands, extra limbs
```

---

## A. Concept renders

### A1 — Establishing shot · `concept_01_overview.png`
```
Wide establishing shot of an oversized backyard garden corner from a low hovering camera. Towering blades of grass like a soft green forest in the foreground, a winding shallow stream with smooth pebbles crossing the middle, a tiny wooden plank bridge over it, a cluster of giant red-capped mushrooms with white spots forming stepping stones, a tower of stacked weathered terracotta flowerpots on the right, and in the background a huge old tree trunk with a cozy little treehouse nestled in its roots, glowing with warm string fairy lights. Small glowing golden star collectibles float gently at several spots. A wooden garden fence and soft-focus giant flowers frame the edges of the world.
```

### A2 — Treehouse home base · `concept_02_treehouse.png`
```
Close view of a cozy tiny treehouse built into the mossy roots of a giant old tree. Round door made from a bottle cap, windows made of buttons and glass beads glowing warm amber, a roof of overlapping dried leaves, walls of weathered wooden plank scraps, a little porch with a thimble bucket and a matchstick railing. Strings of tiny fairy lights drape across the roots. A spiral ramp of bark pieces leads up to the door. Moss and tiny clover leaves cover the ground. Inviting home-base feeling, late golden afternoon.
```

### A3 — Flowerpot tower · `concept_03_flowerpots.png`
```
A climbable tower of large stacked and tipped-over terracotta flowerpots, some upright, some lying on their sides forming tunnels and ledges, chipped rims, patches of moss and white mineral stains, a few succulents and a trailing ivy growing out of the top pot. Popsicle-stick ramps and a wooden spool step connect the levels. One dark tunnel inside a tipped pot invites exploration with a soft hint of a glowing star deep inside. Low heroic camera angle looking up.
```

### A4 — Stream and bridge · `concept_04_stream_bridge.png`
```
A gentle shallow backyard stream winding between smooth river pebbles and mossy banks, clear water with soft sparkles and visible pebbles underneath, a floating leaf drifting by. A tiny rope-and-plank bridge made of weathered wooden craft sticks tied with twine spans the stream. Lily-pad-like clover leaves float near the edges. Tall grass and a dandelion on the far bank. Sunlight glinting on the water.
```

### A5 — Mushroom stepping stones · `concept_05_mushrooms.png`
```
A playful path of giant mushrooms of increasing height forming stepping stones up a mossy slope, red caps with cream spots, some brown and tan flat-capped mushrooms, soft bouncy-looking caps, tiny glowing spores floating around them. A flat stone path of rounded flagstones with moss in the cracks leads up to them. Clear sense of a jumping route, each mushroom a readable platform.
```

### A6 — Hero character sheet · `concept_06_explorer.png`
```
Character turnaround sheet of a cheerful 8-year-old girl explorer as a stylized 3D game character, front view, side view, back view, on a plain soft cream background. Slightly chibi proportions with a larger head and big expressive eyes, [skin tone], [hair color and style], wearing [outfit, e.g. a mustard-yellow explorer vest over a striped shirt, rolled-up shorts, red rain boots], a small acorn-cap hat, and a little backpack. She holds a stick-lantern: a twig with a glowing firefly-jar lantern hanging from the tip. Friendly, brave, curious expression. Clean simple shapes suitable for a real-time game model, consistent lighting, no background props.
```

### A7 — Critter friends lineup · `concept_07_critters.png`
```
Character lineup of friendly cartoon backyard critters as stylized 3D game characters on a plain soft cream background, all cute and round with big gentle eyes and no scary details: Mr. Snail, a polite old snail with a spiral shell, a tiny bowler hat and round spectacles; a bubbly ladybug; a fluffy sleepy bumblebee; a cheerful green frog; a shy caterpillar with a little scarf; and a glowworm whose tail glows softly. Varied heights, clear silhouettes, simple shapes suitable for real-time game models.
```

### A8 — Props sheet · `concept_08_props.png`
```
Game props sheet on a plain soft cream background, stylized 3D: a glowing golden five-point star collectible with soft rounded edges and a gentle halo; the stick-lantern tool (twig handle, small glass jar lantern with a warm glowing firefly inside, twine binding); a craft-stick plank bridge section; a red spotted mushroom; a small terracotta pot; a bottle-cap door; a thimble; an acorn; a wooden spool. Each object separated and evenly lit for reference.
```

---

## B. Seamless textures

Prepend this to every texture prompt:
```
Seamless tileable texture, top-down orthographic view, flat even diffuse lighting with no shadows and no highlights, no perspective, no vignette, edges wrap perfectly on all four sides, stylized hand-painted game texture with soft painterly detail, consistent scale, square format.
```

### B1 — Terracotta · `tex_terracotta.png`
```
Weathered terracotta clay surface, warm burnt-orange with subtle color variation, fine clay grain, faint horizontal throwing lines, small pale mineral efflorescence patches and a few tiny chips.
```

### B2 — Tree bark · `tex_bark.png`
```
Old tree bark, deep vertical furrows and ridges, warm brown and grey-brown tones, slight hints of green lichen in the crevices, soft rounded stylized forms rather than sharp realistic detail.
```

### B3 — Weathered wood planks · `tex_wood_planks.png`
```
Weathered wooden planks running horizontally, sun-bleached honey and grey-brown tones, visible soft wood grain and a few knots, slightly uneven plank widths with thin dark gaps between them.
```

### B4 — Moss · `tex_moss.png`
```
Soft dense cushion moss, lush sage and yellow-green tones with darker green depth, tiny rounded clumps, a few tiny star-shaped moss sprouts, velvety look.
```

### B5 — Stone path · `tex_stone_path.png`
```
Rounded flat garden flagstones in warm grey and beige, irregular soft-edged shapes, thin lines of green moss and dark soil filling the gaps between stones.
```

### Optional extras (nice to have)
- `tex_soil.png` — `Rich dark garden soil with tiny pebbles and bits of dry leaf.`
- `tex_pebbles.png` — `Smooth rounded river pebbles in cream, grey and soft blue tones, tightly packed.`
- `tex_grass_ground.png` — `Short lawn ground seen from directly above, mixed green blades and clover, soft stylized.`

---

## Checklist to send back

- [ ] Favorite 1–2 of each A1–A8
- [ ] B1–B5 textures (tiling checked)
- [ ] Notes: what you love / dislike in each render
