/**
 * Where things are: stars, carryable items, dark places, footprint trails.
 * Heights are above the terrain unless `y` is given.
 */
import { PORCH, ROOT_HOLLOW, SNAIL_SPOT } from '../world/layout';

export interface StarDef {
  id: string;
  x: number;
  z: number;
  /** Absolute height of the star's centre; default: ground + 0.9. */
  y?: number;
  /** Invisible until the lit lantern comes close. */
  hidden?: boolean;
  /** Only appears once this world flag is set (quest rewards). */
  flag?: string;
}

const H = ROOT_HOLLOW;

export const STARS: readonly StarDef[] = [
  // Treehouse porch.
  { id: 'porch', x: -95, z: -103, y: PORCH.top + 0.9 },
  // Pebble path.
  { id: 'path1', x: -93, z: -66 },
  { id: 'path2', x: -58, z: 2 },
  { id: 'path3', x: -49, z: 40 },
  // Inside the root hollow: only the lantern shows them.
  { id: 'hollow1', x: H.x - 2.6, z: H.z + 1.4, hidden: true },
  // End of the glowing footprint trail.
  { id: 'trail', x: -80, z: -50, hidden: true },
  // Mr. Snail's thank-you stars: either side of where she stands to talk, and one where he sat.
  { id: 'snail1', x: SNAIL_SPOT.x - 1.5, z: SNAIL_SPOT.z - 4.4, flag: 'snailHappy' },
  { id: 'snail2', x: SNAIL_SPOT.x - 4.6, z: SNAIL_SPOT.z - 0.2, flag: 'snailHappy' },
  { id: 'snail3', x: SNAIL_SPOT.x + 0.5, z: SNAIL_SPOT.z + 0.5, flag: 'snailHappy' },
];

export interface ItemDef {
  id: string;
  name: string;
  /** Emoji used in prompts and dialogue. */
  icon: string;
  home: { x: number; z: number; y?: number };
  /** Hidden in the dark: invisible (and can't be picked up) until the lantern lights it. */
  needsLight?: boolean;
}

export const ITEMS: readonly ItemDef[] = [
  {
    id: 'spectacles',
    name: 'Spectacles',
    icon: '👓',
    home: { x: H.x - 3, z: H.z - 1 },
    needsLight: true,
  },
];

/** Dark places: a box in which the screen darkens unless the lantern is lit. */
export interface DarkZoneDef {
  id: string;
  min: [number, number, number];
  max: [number, number, number];
  /** Sides that open to daylight; darkness deepens with distance from these. Default: all. */
  open?: readonly ('-x' | '+x' | '-z' | '+z')[];
}

export const DARK_ZONES: readonly DarkZoneDef[] = [
  {
    id: 'rootHollow',
    min: [H.x - H.depth / 2, -5, H.z - H.width / 2],
    max: [H.x + H.depth / 2, 20, H.z + H.width / 2],
    open: ['+x'],
  },
];

/** Lantern-revealed glowing footprints that lead to a hidden star. */
export interface TrailDef {
  id: string;
  points: readonly [number, number][];
}

export const TRAILS: readonly TrailDef[] = [
  {
    id: 'hollowTrail',
    points: [
      [H.x + 2.5, H.z - 1],
      [H.x + 5.5, H.z - 2.5],
      [-83, -39],
      [-81, -46],
      [-80, -50],
    ],
  },
];
