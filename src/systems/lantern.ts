/**
 * What the lantern's light touches. Other systems ask isLit(point), or register a
 * "lightable" that fires once when the lit lantern first comes close (hidden stars,
 * footprint trails, hidden items, sleeping critters, lamps).
 * Also measures how deep she is inside a dark place, for the darkness overlay and fog.
 */
import * as THREE from 'three';
import type { DarkZoneDef } from '../content/world';

/** Radius of the lantern's light, in world units (she is 1 tall). */
export const LANTERN_RADIUS = 5.5;
/** Depth into a dark zone over which the darkness fades in. */
const DARK_FADE = 1.6;

export interface Lightable {
  id: string;
  position: THREE.Vector3;
  /** Extra reach for big things. */
  radius?: number;
  onLit(): void;
}

export class LanternSystem {
  on = false;
  /** Where the light is (her jar, roughly). */
  readonly origin = new THREE.Vector3();
  private readonly lightables = new Map<string, Lightable>();
  /** 0 outside dark places, 1 deep inside. */
  darkness = 0;
  /** Id of the dark zone she's in, if any. */
  zone: string | null = null;

  constructor(private readonly zones: readonly DarkZoneDef[]) {}

  isLit(p: THREE.Vector3, extra = 0): boolean {
    return this.on && this.origin.distanceTo(p) <= LANTERN_RADIUS + extra;
  }

  add(l: Lightable): void {
    this.lightables.set(l.id, l);
  }

  remove(id: string): void {
    this.lightables.delete(id);
  }

  /** Is the point inside a dark place (so it's unseen without the lantern)? */
  inDark(p: THREE.Vector3): boolean {
    return this.zones.some((z) => depthInside(z, p) > 0);
  }

  update(feet: THREE.Vector3): void {
    this.origin.set(feet.x, feet.y + 0.8, feet.z);
    let depth = 0;
    this.zone = null;
    for (const z of this.zones) {
      const d = depthInside(z, feet);
      if (d > depth) {
        depth = d;
        this.zone = z.id;
      }
    }
    this.darkness = THREE.MathUtils.smoothstep(depth, 0, DARK_FADE);
    if (!this.on) return;
    for (const l of [...this.lightables.values()]) {
      if (this.isLit(l.position, l.radius ?? 0)) {
        this.lightables.delete(l.id);
        l.onLit();
      }
    }
  }
}

/** How far in from the zone's open sides the point is (0 if outside the box). */
function depthInside(z: DarkZoneDef, p: THREE.Vector3): number {
  if (p.y < z.min[1] || p.y > z.max[1]) return 0;
  const d = {
    '-x': p.x - z.min[0],
    '+x': z.max[0] - p.x,
    '-z': p.z - z.min[2],
    '+z': z.max[2] - p.z,
  };
  if (Math.min(d['-x'], d['+x'], d['-z'], d['+z']) < 0) return 0;
  const sides = z.open ?? (['-x', '+x', '-z', '+z'] as const);
  return Math.min(...sides.map((s) => d[s]));
}
