/**
 * Who lives where. Positions follow the route in PLAN.md §3: treehouse → pebble path (Mr.
 * Snail) → bridge (Pip) → mushroom hill (Dottie at the bottom, Bumble on top) → pot peaks
 * (Clementine on the plateau, Lumi in the tipped-pot tunnel).
 */
import type { CritterSpec } from '../world/critters/critter';
import { PLATEAU, SNAIL_SPOT, TUNNEL_POT } from '../world/layout';

const face = (from: [number, number], to: [number, number]) =>
  Math.atan2(to[0] - from[0], to[1] - from[1]);

export const CRITTERS: readonly CritterSpec[] = [
  {
    id: 'snail',
    model: 'Snail',
    height: 2.1,
    x: SNAIL_SPOT.x,
    z: SNAIL_SPOT.z,
    facing: SNAIL_SPOT.facing,
    radius: 0.9,
    quirk: 'spectacles',
  },
  {
    id: 'frog',
    model: 'Frog',
    height: 1.7,
    // Beside the end of the pebble path, just before the bridge (clear of the clover).
    x: -14,
    z: 86.4,
    facing: face([-14, 86.4], [-24, 88]),
    radius: 0.8,
    quirk: 'croak',
  },
  {
    id: 'ladybug',
    model: 'Ladybug',
    height: 1.4,
    x: 51,
    z: 61,
    facing: face([51, 61], [30, 80]),
    radius: 0.6,
    quirk: 'wave',
  },
  {
    id: 'bee',
    model: 'Bee',
    height: 1.5,
    x: 86,
    z: 25,
    facing: face([86, 25], [78, 15]),
    radius: 0.7,
    quirk: 'doze',
  },
  {
    id: 'caterpillar',
    model: 'Caterpillar',
    height: 1.2,
    x: 95,
    z: -50,
    y: PLATEAU.height,
    facing: face([95, -50], [90, -40]),
    radius: 0.5,
    quirk: 'wiggle',
  },
  {
    id: 'glowworm',
    model: 'Glowworm',
    height: 1.0,
    // Deep in the tipped pot, facing its open (+x) end.
    x: TUNNEL_POT.x - TUNNEL_POT.length / 2 + 2.5,
    z: TUNNEL_POT.z,
    // The pot narrows towards the back, so its earthy floor is higher here than at the mouth.
    y: PLATEAU.height + 0.53,
    facing: Math.PI / 2,
    radius: 0.45,
    quirk: 'glow',
  },
];
