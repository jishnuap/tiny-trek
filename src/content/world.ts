/**
 * Where things are: stars, carryable items, dark places, footprint trails.
 * Heights are above the terrain unless `y` is given.
 */
import {
  BRIDGE,
  CLOVER_PADS,
  heightAt,
  MUSHROOMS,
  PLATEAU,
  PORCH,
  POTS,
  ROOT_HOLLOW,
  SNAIL_SPOT,
  STAIRS,
  streamCenterX,
  TUNNEL_POT,
  WORLD,
} from '../world/layout';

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
const POT_C = POTS[2];
/** Top of the highest pot, where Clementine wants to nap. */
export const POT_C_TOP = POT_C.base + POT_C.height;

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
  // Pip's thank-you stars: across the mended bridge.
  { id: 'bridge1', x: BRIDGE.cx - 2, z: BRIDGE.z, y: BRIDGE.deckTop + 0.9, flag: 'bridgeFixed' },
  { id: 'bridge2', x: BRIDGE.cx + 2, z: BRIDGE.z, y: BRIDGE.deckTop + 0.9, flag: 'bridgeFixed' },
  { id: 'bridge3', x: BRIDGE.cx + 11, z: BRIDGE.z - 1, flag: 'bridgeFixed' },
  // Stream: one on the far clover pad, one hidden in the grass past the big rock.
  { id: 'pad', x: CLOVER_PADS[0][0], z: CLOVER_PADS[0][1], y: WORLD.waterLevel + 1.1 },
  { id: 'rock', x: -11.5, z: 80.5, hidden: true },
  // Dottie's lucky stars, up the first mushroom steps.
  { id: 'dottie1', x: 48, z: 64, flag: 'luckyDots' },
  { id: 'dottie2', x: 46, z: 58, flag: 'luckyDots' },
  { id: 'dottie3', x: 54, z: 66, flag: 'luckyDots' },
  // Bumble's: up on the ridge, where the bee wings come in handy.
  { id: 'bee1', x: 90, z: 0, y: 10.5 + 0.9, flag: 'beeWings' },
  { id: 'bee2', x: 90, z: -20, y: 10.5 + 0.9, flag: 'beeWings' },
  { id: 'bee3', x: 90, z: -38, y: 10.5 + 2.6, flag: 'beeWings' },
  // Pot Peaks: Clementine's cosy-top stars, then one deep in the dark tunnel.
  { id: 'peak1', x: 120, z: -101, y: POT_C_TOP + 1.2, flag: 'cocoon' },
  { id: 'peak2', x: 108, z: -92, y: PLATEAU.height + 0.9, flag: 'cocoon' },
  { id: 'peak3', x: 104, z: -84, y: PLATEAU.height + 0.9, flag: 'cocoon' },
  {
    id: 'tunnel',
    x: TUNNEL_POT.x - TUNNEL_POT.length / 2 + 2,
    z: TUNNEL_POT.z + 1.6,
    // The pot's curved side is about 0.95 up here.
    y: PLATEAU.height + 1.75,
    hidden: true,
  },
];

export interface ItemDef {
  id: string;
  name: string;
  /** Emoji used in prompts and dialogue. */
  icon: string;
  home: { x: number; z: number; y?: number };
  /** Where an earlier version of the game had it: saves with it still there use `home`. */
  oldHome?: { x: number; z: number };
  /** Hidden in the dark: invisible (and can't be picked up) until the lantern lights it. */
  needsLight?: boolean;
  /** How high it hovers over the ground while it lies in the world (default: barely). */
  float?: number;
  /** Once handed over it disappears (the critter keeps it; it isn't worn). */
  vanish?: boolean;
  /** How high above her feet it's carried (default: just over her hat). Riders sit lower. */
  holdHeight?: number;
  /** Can't be put down anywhere but where she's going (a critter riding along). */
  noDrop?: boolean;
  /** Only in the world while this quest is active (e.g. Clementine riding along). */
  quest?: string;
}

export const ITEMS: readonly ItemDef[] = [
  {
    id: 'spectacles',
    name: 'Spectacles',
    icon: '👓',
    home: { x: H.x - 3, z: H.z - 1 },
    needsLight: true,
  },
  // Pip's missing bridge planks.
  {
    id: 'plank1',
    name: 'Plank',
    icon: '🪵',
    home: { x: CLOVER_PADS[2][0], z: CLOVER_PADS[2][1], y: WORLD.waterLevel + 0.15 },
    float: 0.45,
    vanish: true,
  },
  {
    id: 'plank2',
    name: 'Plank',
    icon: '🪵',
    home: { x: streamCenterX(118) - 11, z: 118 },
    float: 0.45,
    vanish: true,
  },
  // On the open bank right beside the big mossy rock, in sight of Pip.
  {
    id: 'plank3',
    name: 'Plank',
    icon: '🪵',
    home: { x: -5.3, z: 80.6 },
    oldHome: { x: -11, z: 77.5 },
    float: 0.45,
    vanish: true,
  },
  // Dottie's spots, blown onto the mushroom caps.
  ...MUSHROOMS.map((m, i) => ({
    id: `dot${i + 1}`,
    name: 'Lucky dot',
    icon: '⚫',
    home: { x: m.x, z: m.z, y: m.top },
    vanish: true,
  })),
  // A thimble of dew for Bumble, on the hilltop.
  { id: 'dew', name: 'Dew', icon: '💧', home: { x: 95, z: 37 }, vanish: true },
  // Clementine rides along on Yamika's head once she asks.
  {
    id: 'clementine',
    name: 'Clementine',
    icon: '🐛',
    home: { x: 95, z: -50, y: PLATEAU.height },
    quest: 'cozyTop',
    holdHeight: 1.0,
    noDrop: true,
  },
];

/** Things the lit lantern switches on. */
export interface LampDef {
  id: string;
  kind: 'mushroom' | 'flower';
  x: number;
  z: number;
  y?: number;
  /** Only lights once this quest has started. */
  quest: string;
}

export const LAMPS: readonly LampDef[] = [
  // Around Mushroom Hill, one per terrace (Sleepy Bumble).
  { id: 'mlamp1', kind: 'mushroom', x: 103, z: 63, quest: 'sleepyBumble' },
  { id: 'mlamp2', kind: 'mushroom', x: 113, z: 37, quest: 'sleepyBumble' },
  { id: 'mlamp3', kind: 'mushroom', x: 98, z: 25, quest: 'sleepyBumble' },
  // Flower lamps across the garden, leading everyone home (Light the Way Home).
  { id: 'flamp1', kind: 'flower', x: 52, z: 70, quest: 'lightWay' },
  { id: 'flamp2', kind: 'flower', x: -12, z: 101, quest: 'lightWay' },
  { id: 'flamp3', kind: 'flower', x: -53, z: 26, quest: 'lightWay' },
  { id: 'flamp4', kind: 'flower', x: -94, z: -82, quest: 'lightWay' },
];

/** Places that count when she gets there ("reach" quest steps). */
export interface SpotDef {
  id: string;
  x: number;
  z: number;
  /** Feet height; default the terrain. */
  y?: number;
  radius: number;
}

export const SPOTS: readonly SpotDef[] = [
  // Bottom of the bark-step stairs.
  {
    id: 'garden',
    x: STAIRS.x,
    z: STAIRS.zTop + STAIRS.count * STAIRS.run + 2,
    radius: 4,
  },
  // Back home at the treehouse porch.
  { id: 'home', x: -100, z: -104, y: PORCH.top, radius: 5 },
];

/** Places that take an item, like a critter does (Clementine's napping spot). */
export interface DropOffDef {
  id: string;
  x: number;
  z: number;
  y: number;
  radius: number;
}

export const DROP_OFFS: readonly DropOffDef[] = [
  { id: 'succulent', x: POT_C.x, z: POT_C.z, y: POT_C_TOP, radius: 2.4 },
];

/** Where the stick-lantern hangs on the porch, next to the cabin door. */
export const LANTERN_HOOK = { x: -97, z: -101.6, y: PORCH.top };

export const groundAt = (x: number, z: number, y?: number) => y ?? heightAt(x, z);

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
  {
    id: 'tunnel',
    min: [
      TUNNEL_POT.x - TUNNEL_POT.length / 2,
      PLATEAU.height - 2,
      TUNNEL_POT.z - TUNNEL_POT.radius,
    ],
    max: [
      TUNNEL_POT.x + TUNNEL_POT.length / 2,
      PLATEAU.height + 8,
      TUNNEL_POT.z + TUNNEL_POT.radius,
    ],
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
