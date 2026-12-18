/**
 * Collectible stars. All stars share one InstancedMesh (one draw call) plus one halo
 * InstancedMesh. Hidden stars appear when the lit lantern comes near; flag stars pop in when
 * a quest reward sets their flag. Running into a star collects it.
 * Glowing footprint trails (lantern-revealed) lead to hidden stars.
 */
import * as THREE from 'three';
import type { EventBus } from '../core/events';
import type { StarDef, TrailDef } from '../content/world';
import { palette } from '../render/palette';
import { heightAt } from '../world/layout';
import type { LanternSystem } from './lantern';
import type { Sparkles } from './sparkles';

const PICKUP_RADIUS = 0.95;
const STAR_SIZE = 0.42;
const APPEAR_TIME = 0.6;
const COLLECT_TIME = 0.35;
const STEP = 0.9;

type StarState = 'locked' | 'hidden' | 'shown' | 'collecting' | 'collected';

interface Star {
  def: StarDef;
  index: number;
  pos: THREE.Vector3;
  state: StarState;
  /** Appear/collect animation clock. */
  t: number;
  phase: number;
}

interface Trail {
  def: TrailDef;
  first: number;
  count: number;
  revealed: boolean;
  t: number;
}

export class StarSystem {
  readonly group = new THREE.Group();
  private readonly stars: Star[] = [];
  private readonly byId = new Map<string, Star>();
  private readonly mesh: THREE.InstancedMesh;
  private readonly halo: THREE.InstancedMesh;
  private readonly prints: THREE.InstancedMesh;
  private readonly trails: Trail[] = [];
  private readonly printSpots: { pos: THREE.Vector3; yaw: number; side: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly e = new THREE.Euler();
  private readonly camPos = new THREE.Vector3();
  /** Called when one is collected (after the count changes). */
  collected = new Set<string>();
  revealed = new Set<string>();

  constructor(
    defs: readonly StarDef[],
    trails: readonly TrailDef[],
    private readonly lantern: LanternSystem,
    private readonly sparkles: Sparkles,
    private readonly bus: EventBus,
  ) {
    this.mesh = new THREE.InstancedMesh(
      starGeometry(),
      new THREE.MeshStandardMaterial({
        color: '#ffc531',
        emissive: '#ff9a00',
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.35,
      }),
      defs.length,
    );
    this.mesh.castShadow = false;
    this.mesh.frustumCulled = false;
    this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), haloMaterial(), defs.length);
    this.halo.frustumCulled = false;
    this.halo.renderOrder = 4;
    this.group.add(this.mesh, this.halo);

    defs.forEach((def, index) => {
      const y = def.y ?? heightAt(def.x, def.z) + 0.9;
      const star: Star = {
        def,
        index,
        pos: new THREE.Vector3(def.x, y, def.z),
        state: def.flag ? 'locked' : def.hidden ? 'hidden' : 'shown',
        t: APPEAR_TIME,
        phase: index * 1.7,
      };
      this.stars.push(star);
      this.byId.set(def.id, star);
      if (star.state === 'hidden') this.watch(star);
    });

    // Footprints.
    for (const def of trails) {
      const first = this.printSpots.length;
      for (let i = 0; i < def.points.length - 1; i++) {
        const [ax, az] = def.points[i];
        const [bx, bz] = def.points[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        const yaw = Math.atan2(bx - ax, bz - az);
        for (let d = i === 0 ? 0 : STEP; d < len; d += STEP) {
          const x = ax + ((bx - ax) * d) / len;
          const z = az + ((bz - az) * d) / len;
          const side = this.printSpots.length % 2 ? 1 : -1;
          const ox = Math.cos(yaw) * 0.22 * side;
          const oz = -Math.sin(yaw) * 0.22 * side;
          this.printSpots.push({
            pos: new THREE.Vector3(x + ox, heightAt(x + ox, z + oz) + 0.04, z + oz),
            yaw,
            side,
          });
        }
      }
      const trail: Trail = {
        def,
        first,
        count: this.printSpots.length - first,
        revealed: false,
        t: 0,
      };
      this.trails.push(trail);
      this.watchTrail(trail);
    }
    this.prints = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.42, 0.7).rotateX(-Math.PI / 2),
      footprintMaterial(),
      Math.max(1, this.printSpots.length),
    );
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 3;
    this.group.add(this.prints);
    this.writePrints();
  }

  get total(): number {
    return this.stars.length;
  }

  get count(): number {
    return this.collected.size;
  }

  private watch(star: Star): void {
    this.lantern.add({
      id: `star:${star.def.id}`,
      position: star.pos,
      radius: 0.5,
      onLit: () => {
        if (star.state !== 'hidden') return;
        this.appear(star);
        this.revealed.add(star.def.id);
        this.bus.emit('revealed', { id: star.def.id });
      },
    });
  }

  private watchTrail(trail: Trail): void {
    const [x, z] = trail.def.points[0];
    this.lantern.add({
      id: `trail:${trail.def.id}`,
      position: new THREE.Vector3(x, heightAt(x, z) + 0.5, z),
      radius: 1,
      onLit: () => {
        trail.revealed = true;
        trail.t = 0;
        this.revealed.add(trail.def.id);
        this.bus.emit('revealed', { id: trail.def.id });
      },
    });
  }

  private appear(star: Star): void {
    star.state = 'shown';
    star.t = 0;
    this.sparkles.burst(star.pos, 22);
  }

  /** A world flag was set: stars waiting on it pop in. */
  onFlag(flag: string, instant = false): void {
    for (const s of this.stars) {
      if (s.state !== 'locked' || s.def.flag !== flag) continue;
      if (instant) {
        s.state = 'shown';
        s.t = APPEAR_TIME;
      } else {
        this.appear(s);
      }
    }
  }

  update(dt: number, time: number, feet: THREE.Vector3, camera: THREE.Camera): void {
    this.camPos.setFromMatrixPosition(camera.matrixWorld);
    for (const s of this.stars) {
      s.t += dt;
      if (s.state === 'shown' && s.t > APPEAR_TIME * 0.5) {
        this.p.set(feet.x, feet.y + 0.5, feet.z);
        if (this.p.distanceTo(s.pos) < PICKUP_RADIUS) this.collect(s);
      }
      if (s.state === 'collecting' && s.t >= COLLECT_TIME) s.state = 'collected';
      this.writeStar(s, time);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.halo.instanceMatrix.needsUpdate = true;

    let changed = false;
    for (const t of this.trails) {
      if (t.revealed && t.t < 3) {
        t.t += dt;
        changed = true;
      }
    }
    if (changed) this.writePrints();
  }

  private collect(s: Star): void {
    s.state = 'collecting';
    s.t = 0;
    this.collected.add(s.def.id);
    this.sparkles.burst(s.pos, 30, '#ffe28a', 4);
    this.bus.emit('star', { id: s.def.id, total: this.collected.size });
  }

  private writeStar(s: Star, time: number): void {
    let scale = 0;
    let y = s.pos.y;
    if (s.state === 'shown') {
      // Overshoot pop on appearing, then a gentle bob.
      const a = Math.min(1, s.t / APPEAR_TIME);
      scale = a < 1 ? easeOutBack(a) : 1;
      y += Math.sin(time * 2 + s.phase) * 0.08;
    } else if (s.state === 'collecting') {
      const a = s.t / COLLECT_TIME;
      scale = 1 + a * 0.6 - a * a * 1.6;
      y += a * 0.8;
    }
    scale = Math.max(0, scale);
    this.p.set(s.pos.x, y, s.pos.z);
    // Face the camera with a playful wobble, so the star shape always reads (never edge-on).
    const toCam = Math.atan2(this.camPos.x - s.pos.x, this.camPos.z - s.pos.z);
    const spin = s.state === 'collecting' ? s.t * 18 : Math.sin(time * 2.2 + s.phase) * 0.45;
    this.e.set(0, toCam + spin, Math.sin(time * 1.3 + s.phase) * 0.12);
    this.q.setFromEuler(this.e);
    this.s.setScalar(scale * STAR_SIZE);
    this.m.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(s.index, this.m);
    // Halo: camera-facing is done in the shader, so only position and size matter.
    this.s.setScalar(scale * 1.05);
    this.m.compose(this.p, this.q.identity(), this.s);
    this.halo.setMatrixAt(s.index, this.m);
  }

  private writePrints(): void {
    for (const t of this.trails) {
      for (let i = 0; i < t.count; i++) {
        const spot = this.printSpots[t.first + i];
        // Prints light up one after another along the trail.
        const a = t.revealed ? THREE.MathUtils.clamp(t.t * 6 - i * 0.5, 0, 1) : 0;
        this.e.set(0, spot.yaw, 0);
        this.q.setFromEuler(this.e);
        this.s.set(spot.side, 1, 1).multiplyScalar(easeOutBack(a));
        this.m.compose(spot.pos, this.q, this.s);
        this.prints.setMatrixAt(t.first + i, this.m);
      }
    }
    this.prints.instanceMatrix.needsUpdate = true;
  }

  // ── saving ──

  restore(
    collected: readonly string[],
    revealed: readonly string[],
    flags: readonly string[],
  ): void {
    this.collected = new Set(collected.filter((id) => this.byId.has(id)));
    this.revealed = new Set(revealed);
    for (const s of this.stars) {
      this.lantern.remove(`star:${s.def.id}`);
      s.t = APPEAR_TIME;
      if (this.collected.has(s.def.id)) s.state = 'collected';
      else if (s.def.flag && !flags.includes(s.def.flag)) s.state = 'locked';
      else if (s.def.hidden && !this.revealed.has(s.def.id)) {
        s.state = 'hidden';
        this.watch(s);
      } else s.state = 'shown';
    }
    for (const t of this.trails) {
      this.lantern.remove(`trail:${t.def.id}`);
      t.revealed = this.revealed.has(t.def.id);
      t.t = t.revealed ? 3 : 0;
      if (!t.revealed) this.watchTrail(t);
    }
    this.writePrints();
  }
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/** A chunky, puffy five-point star (bevelled extrusion), centred, facing +Z. */
function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.48 : 1;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 3,
  });
  g.center();
  g.computeVertexNormals();
  return g;
}

/** Soft additive glow quad that always faces the camera. */
function haloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(palette.starGlow).multiplyScalar(0.45) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(instanceMatrix[0].xyz);
        center.xy += position.xy * s;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float a = pow(max(0.0, 1.0 - d), 2.2);
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  });
}

/** Glowing little boot print drawn on a canvas. */
function footprintMaterial(): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 108;
  const ctx = c.getContext('2d')!;
  const glow = (x: number, y: number, rx: number, ry: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(255,236,170,1)');
    g.addColorStop(0.55, 'rgba(255,205,110,0.9)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  glow(32, 34, 22, 30); // sole
  glow(32, 84, 17, 20); // heel
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color(2.4, 2.0, 1.3),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    fog: false,
  });
}
