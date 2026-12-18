/**
 * Level-design checks: every intended route is jumpable and every gate is closed,
 * given the movement tuning. If tuning changes, these tell you which routes broke.
 */
import { describe, expect, it } from 'vitest';
import {
  AREAS,
  BRIDGE,
  CLOVER_PADS,
  heightAt,
  MUSHROOM_HILL,
  MUSHROOMS,
  PLATEAU,
  POT_ROUTE,
  POTS,
  RAMPS,
  RIDGE,
  SPOOLS,
  spawnHeight,
  streamCenterX,
  streamDistance,
  streamWidthAt,
  WORLD,
} from '../src/world/layout';
import { maxJumpDistance } from '../src/player/motion';
import { tuning } from '../src/player/tuning';

const MARGIN = 0.15;
const singleJump = tuning.jumpHeight - MARGIN;
const doubleJump = tuning.jumpHeight + tuning.doubleJumpHeight - MARGIN;

describe('stream', () => {
  it('has a dry bank and a bed under water', () => {
    const x = streamCenterX(BRIDGE.z);
    expect(heightAt(x, BRIDGE.z)).toBeCloseTo(WORLD.bedHeight, 1);
    expect(heightAt(x, BRIDGE.z)).toBeLessThan(WORLD.waterLevel - 1);
    expect(heightAt(x + 14, BRIDGE.z)).toBeGreaterThan(WORLD.waterLevel + 0.5);
  });

  it('measures distance to the centreline', () => {
    expect(streamDistance(streamCenterX(0), 0)).toBeLessThan(0.5);
    expect(streamDistance(streamCenterX(0) + 8, 0)).toBeGreaterThan(6);
  });

  it('is too wide to jump across anywhere', () => {
    // Water edge to water edge, measured where the terrain dips below the water level.
    const crossings = [-150, -100, -50, 0, 50, 90, 140];
    for (const z of crossings) {
      const cx = streamCenterX(z);
      let w = 0;
      for (let dx = -15; dx <= 15; dx += 0.1) if (heightAt(cx + dx, z) < WORLD.waterLevel) w += 0.1;
      expect(w, `width at z=${z}`).toBeGreaterThan(maxJumpDistance(tuning) + 1);
    }
  });

  it('has a bridge gap that cannot be jumped while broken', () => {
    expect(BRIDGE.gapHalf * 2).toBeGreaterThan(maxJumpDistance(tuning));
  });

  it('keeps the bridge where the stream is', () => {
    expect(Math.abs(streamCenterX(BRIDGE.z) - BRIDGE.cx)).toBeLessThan(1);
    // Both ends land on dry ground.
    for (const s of [-1, 1]) {
      expect(heightAt(BRIDGE.cx + s * BRIDGE.halfLength, BRIDGE.z)).toBeGreaterThan(
        WORLD.waterLevel + 0.5,
      );
    }
  });

  it('keeps clover pads unable to reach the east bank', () => {
    for (const [x, z] of CLOVER_PADS) {
      const eastWater = streamCenterX(z) + (WORLD.channelInner + 2) * streamWidthAt(z);
      expect(eastWater - x, `pad at ${z}`).toBeGreaterThan(maxJumpDistance(tuning));
    }
  });
});

describe('mushroom hill', () => {
  it('has terrace steps too tall to jump without a mushroom', () => {
    expect(MUSHROOM_HILL.step).toBeGreaterThan(tuning.jumpHeight + 0.5);
  });

  it('has a mushroom route where every hop is jumpable', () => {
    MUSHROOMS.forEach((m, i) => {
      const ground = heightAt(m.x, m.z);
      expect(m.top - ground, `mushroom ${i} from ground`).toBeLessThan(singleJump);
      expect(m.leadsTo - m.top, `mushroom ${i} to terrace`).toBeLessThan(singleJump);
      expect(m.leadsTo - m.top, `mushroom ${i} to terrace`).toBeGreaterThan(0);
    });
  });

  it('reaches the ridge from the top terrace', () => {
    const top = MUSHROOM_HILL.step * MUSHROOM_HILL.edges.length;
    expect(top).toBeCloseTo(RIDGE.height);
  });
});

describe('pot peaks', () => {
  const ledge = PLATEAU.height - RIDGE.height;

  it('needs the double jump to climb from the ridge', () => {
    expect(ledge).toBeGreaterThan(tuning.jumpHeight + 0.5);
    expect(ledge).toBeLessThan(doubleJump);
  });

  it('is a cliff from the ground everywhere else', () => {
    expect(heightAt(PLATEAU.xMin + 3, -100) - heightAt(PLATEAU.xMin - 3, -100)).toBeGreaterThan(10);
  });

  it('has a ramp that reaches pot A at rim height, at a walkable slope', () => {
    const [[x0, y0, z0], [x1, y1, z1]] = RAMPS[0];
    const a = POTS[0];
    expect(Math.abs(y1 - (a.base + a.height))).toBeLessThan(0.2);
    const endR = Math.hypot(x1 - a.x, z1 - a.z);
    expect(endR).toBeLessThan(a.radius);
    expect(endR).toBeGreaterThan(a.radius - 1);
    const slopeDeg = (Math.atan2(y1 - y0, Math.hypot(x1 - x0, z1 - z0)) * 180) / Math.PI;
    expect(slopeDeg).toBeLessThan(tuning.maxSlopeDeg - 5);
  });

  it('has a climbable pot pile via the spools', () => {
    const tops = POT_ROUTE.map((i) => POTS[i].base + POTS[i].height);
    SPOOLS.forEach((s, i) => {
      const spoolTop = s.base + s.height;
      expect(s.base).toBeCloseTo(tops[i]);
      expect(spoolTop - tops[i]).toBeLessThan(singleJump);
      expect(tops[i + 1] - spoolTop, `spool ${i} → pot ${i + 1}`).toBeLessThan(singleJump);
    });
  });
});

describe('spawns', () => {
  it('are all on dry ground', () => {
    for (const a of AREAS) expect(spawnHeight(a), a.id).toBeGreaterThan(WORLD.waterLevel + 0.5);
  });
});
