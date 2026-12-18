# M2 look-dev review (stream and bridge, concept_04)

Capped at 3 critic rounds at the user's request. Screenshots are in `m2-round1/`, `m2-round2/` and `m2-round3/`.

| Round | Score | Main change |
| ----- | ----- | ----------- |
| 1 | 4/10 | First pass: lighting, post-processing, terrain blend, grass, water, props |
| 2 | 5/10 | Golden grade, clear water, bridge detail; fixed a black-pixel bug in post-processing |
| 3 | 5/10 | Meandering stream, short bridge, procedural pebble bed and rocks, better lamp and plants |

## Carried over (from the round-3 critic, most important first)

1. **Light.** The sun should sit behind the subject, warm (about #FFD58A). Add rim light and translucency on grass, warm fog near the sun, cooler shadow fill and glints on the water.
2. **Framing.** Rework the `stream` shot: put the camera lower and over the water, put the bridge in the middle third, keep foreground blades out of frame and reduce the depth-of-field blur.
3. **Scene edges.** Hide the graybox plateaus and boxes behind a foliage backdrop or far-fog cutoff. This happens in M4 when the areas are built.
4. **Banks and bed.** Add a band of wet soil and moss along the water's edge, pebbles in mixed sizes and warm colours, and absorption with depth.
5. **Grass.** Make the short grass greener with a moss layer. Give the tall blades a midrib highlight and vary their hue per blade. Remove the cellular pattern from the ground.
6. **Plants.** Give clover leaflets a heart shape, put the dandelion flower and seed head on separate stems, make the seed head sparser with a visible core, and add veins to the leaf.
7. **Bridge and lamp.** Give planks gaps and colour variation, make the lamp post a knotty twig, and clamp the bulb's glow.
8. **Performance.** At the bridge in gameplay view on desktop: about 256 draw calls and 875k triangles (budget: 150 and 600k). Instance pebbles, thin grass by distance and lower the water ribbon's polygon count. Frame rate across the whole map has not been checked yet.
