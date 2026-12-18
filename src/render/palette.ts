/**
 * Tiny Trek colour palette, sampled from the approved concept renders in art/.
 * Materials, lights, fog and UI should reference these tokens rather than ad-hoc hex values,
 * so the whole game can be re-tuned from one place during look development.
 *
 * Sources:
 *   (s)  sampled directly from a concept render (7×7 median) — see assets-src/scripts/sample-palette.mjs
 *   (t)  mean colour of the cleaned texture in assets-src/textures/
 *   (~)  hand-picked from the render where the lit colour is affected by lighting / bloom
 * Broad per-scene swatches: assets-src/palette-samples.json, art/compare/palette-swatches.png.
 */
export const palette = {
  // Sky & atmosphere
  skyTop: '#a6c4c7', // (s) flowerpots, upper sky
  skyHorizon: '#e4e8ec', // (s) flowerpots, sky near trees
  hazeWarm: '#dde7ce', // (s) stream, backlit haze
  hazeGreen: '#a5ad6d', // (s) stream, far grass haze

  // Light
  sunWarm: '#ffe2b0', // (~) golden-hour key light
  windowGlow: '#facd79', // (s) treehouse button window
  fairyLight: '#ffd27a', // (~) fairy-light bulbs
  lanternGlow: '#ffc865', // (~) firefly jar
  starGold: '#fce489', // (s) props sheet star
  starGlow: '#f9e3b1', // (s) props sheet star halo

  // Ground & plants
  mossLit: '#8e873f', // (s) mushroom hill, sunlit moss
  moss: '#7d8540', // (t)
  mossShade: '#25310b', // (s) mushroom hill, shaded moss
  grassBlade: '#526838', // (s) stream, tall grass
  grassTip: '#b7c06a', // (~) sunlit blade tips
  clover: '#5f8a3a', // (~)
  dandelion: '#e8bd37', // (s)
  soil: '#5a3f27', // (~) path soil from overview

  // Stone & water
  stonePath: '#cbb592', // (s) lit flagstone
  stone: '#9b8f75', // (t)
  water: '#9fb8b4', // (s) stream shallow tint
  waterDeep: '#544d35', // (s) stream, shaded water over pebbles

  // Built things
  terracotta: '#c27950', // (t)
  terracottaShade: '#351406', // (s) inside a tipped pot
  bark: '#604937', // (t)
  barkShade: '#322114', // (s)
  wood: '#a98964', // (t) planks
  plankLit: '#cfac80', // (s) bridge planks in sun
  fence: '#a18a64', // (s)

  // Mushrooms
  mushroomRed: '#ee896f', // (s) lit red cap (renders read warm coral in sunlight)
  mushroomRedBase: '#c8432f', // (~) red cap albedo before lighting
  mushroomSpot: '#f6bfa1', // (s)
  mushroomTan: '#e7af68', // (s)
  mushroomStem: '#efe2c8', // (~) cream stem

  // Hero (concept_06)
  heroSkin: '#df9261', // (s)
  heroHair: '#221e19', // (s)
  heroHat: '#7a4a28', // (~) acorn cap (sample landed in shadow: #482716)
  heroVest: '#ce9541', // (s)
  heroShirtStripe: '#3d4a63', // (~)
  heroShorts: '#b79b72', // (~) khaki (sample landed in shadow: #6c4c2a)
  heroBoots: '#b7402f', // (s)

  // UI
  uiCream: '#fbf3e2', // (~) character-sheet background
  uiInk: '#3a2a1c', // (~)
} as const;

export type PaletteToken = keyof typeof palette;
