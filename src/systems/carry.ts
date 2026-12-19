/**
 * One item at a time, held above her head. Interact picks up; Interact with nothing else
 * around drops it in front of her, where it tumbles to the ground. Items that land in the
 * stream (or fall out of the world) pop back home, so nothing can be lost for good.
 * Items "needing light" stay invisible until the lit lantern reaches them.
 */
import * as THREE from 'three';
import type { EventBus } from '../core/events';
import type { Collider, Physics } from '../core/physics';
import type { ItemSave } from '../core/save';
import type { ItemDef } from '../content/world';
import { heightAt, streamDistance, WORLD } from '../world/layout';
import { ITEM_MODELS } from '../world/props/items';
import type { InteractionSystem } from './interaction';
import type { LanternSystem } from './lantern';
import type { Sparkles } from './sparkles';

const HOLD_HEIGHT = 1.35;
/** Carried items shrink a little so they don't hide her head. */
const CARRY_SCALE = 0.72;
const GRAVITY = 26;
const DOWN = new THREE.Vector3(0, -1, 0);

/** 'giving': flying from her hands to the target's anchor. */
type State = 'world' | 'carried' | 'giving' | 'placed';

interface Item {
  def: ItemDef;
  object: THREE.Object3D;
  state: State;
  /** For 'placed': who has it. */
  target?: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  falling: boolean;
  revealed: boolean;
  /** False while a quest-bound item isn't in play (see ItemDef.quest). */
  available: boolean;
  spin: number;
  /** Hand-over flight. */
  flight?: { from: THREE.Vector3; t: number };
}

export interface CarryHost {
  /** Her feet (render-interpolated) and facing. */
  feet: THREE.Vector3;
  facing(): number;
  velocity: THREE.Vector3;
  setCarrying(carrying: boolean): void;
  /** Where a lost item (fell in the stream) should reappear: near her, on dry ground. */
  safeSpot(): THREE.Vector3;
  /** Her collider, ignored by the item's ray checks. */
  collider?: Collider;
}

export class CarrySystem {
  private readonly items = new Map<string, Item>();
  carried: Item | null = null;
  /** While set, she holds the item out towards this point (about to hand it over). */
  presentTo: THREE.Vector3 | null = null;
  /** Called when a handed-over item lands on its target. */
  onPlaced?: (item: string, target: string) => void;
  private present = 0;
  /** Anchors where placed items sit (e.g. a critter's face), by target id. */
  private readonly anchors = new Map<string, THREE.Object3D>();
  private readonly ray = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: Physics,
    private readonly bus: EventBus,
    private readonly interaction: InteractionSystem,
    private readonly lantern: LanternSystem,
    private readonly sparkles: Sparkles,
    private readonly host: CarryHost,
    defs: readonly ItemDef[],
  ) {
    for (const def of defs) this.addItem(def);
  }

  get carriedId(): string | null {
    return this.carried?.def.id ?? null;
  }

  private addItem(def: ItemDef): void {
    const object = (ITEM_MODELS[def.id] ?? fallbackModel)();
    const y = def.home.y ?? heightAt(def.home.x, def.home.z);
    const item: Item = {
      def,
      object,
      state: 'world',
      pos: new THREE.Vector3(def.home.x, y, def.home.z),
      vel: new THREE.Vector3(),
      falling: false,
      revealed: !def.needsLight,
      available: !def.quest,
      spin: Math.random() * Math.PI * 2,
    };
    object.position.copy(item.pos);
    object.visible = item.revealed && item.available;
    this.scene.add(object);
    this.items.set(def.id, item);
    this.interaction.add({
      id: `item:${def.id}`,
      position: item.pos,
      radius: 1.8,
      promptHeight: 1.0,
      icon: () =>
        item.state === 'world' && item.revealed && item.available && !item.falling && !this.carried
          ? def.icon
          : null,
      action: () => this.pickUp(item),
    });
    if (def.needsLight) this.watchLight(item);
  }

  private watchLight(item: Item): void {
    this.lantern.add({
      id: `item:${item.def.id}`,
      position: item.pos,
      onLit: () => {
        item.revealed = true;
        item.object.visible = item.available && item.state !== 'placed';
        this.sparkles.burst(item.pos.clone().setY(item.pos.y + 0.4), 18, '#cfe9ff');
        this.bus.emit('revealed', { id: `item:${item.def.id}` });
      },
    });
  }

  /** Where a placed item goes. */
  setAnchor(target: string, anchor: THREE.Object3D): void {
    this.anchors.set(target, anchor);
    for (const item of this.items.values()) {
      if (item.state === 'placed' && item.target === target) anchor.add(item.object);
    }
  }

  /**
   * Quest-bound items exist only while their quest is on (gameplay decides). Unavailable
   * items in the world are hidden and can't be picked up.
   */
  setAvailable(id: string, available: boolean): void {
    const item = this.items.get(id);
    if (!item || item.available === available) return;
    item.available = available;
    if (item.state === 'world') item.object.visible = available && item.revealed;
  }

  /** She took it from where it was and left it somewhere else. */
  strayed(id: string): boolean {
    const item = this.items.get(id);
    if (!item || item.state !== 'world' || !item.revealed || !item.available) return false;
    const { home } = item.def;
    return Math.hypot(item.pos.x - home.x, item.pos.z - home.z) > 3;
  }

  /** Where an item lies, if it's on the ground and can be seen (for hint sparkles). */
  groundPos(id: string): THREE.Vector3 | null {
    const item = this.items.get(id);
    if (!item || item.state !== 'world' || !item.revealed || !item.available) return null;
    return item.pos;
  }

  /**
   * An item she dropped somewhere (away from where it started, out of reach of her) pops back
   * next to her. Used when she asks the critter who wants it, so nothing is lost on a ledge.
   */
  recall(id: string): boolean {
    const item = this.items.get(id);
    if (!item || item.state !== 'world' || !item.revealed || !item.available) return false;
    const h = item.def.home;
    const homeY = h.y ?? heightAt(h.x, h.z);
    const moved = item.pos.distanceTo(new THREE.Vector3(h.x, homeY, h.z)) > 3;
    if (!moved || item.pos.distanceTo(this.host.feet) < 12) return false;
    this.sendHome(item);
    return true;
  }

  /** Hides a placed item for good (e.g. Clementine once she's wrapped in her cocoon). */
  setHidden(id: string, hidden: boolean): void {
    const item = this.items.get(id);
    if (item && item.state === 'placed') item.object.visible = !hidden && !item.def.vanish;
  }

  /** Puts an item straight into her hands (e.g. a critter climbing on), wherever it was. */
  take(id: string): void {
    const item = this.items.get(id);
    if (!item || item.state === 'carried') return;
    if (this.carried) this.drop();
    if (item.object.parent !== this.scene) this.scene.add(item.object);
    item.available = true;
    item.revealed = true;
    item.state = 'world';
    item.object.visible = true;
    this.pickUp(item);
  }

  private pickUp(item: Item): void {
    if (this.carried || item.state !== 'world' || !item.available) return;
    item.state = 'carried';
    item.falling = false;
    this.carried = item;
    this.host.setCarrying(true);
    this.sparkles.burst(item.pos.clone().setY(item.pos.y + 0.3), 10);
    this.bus.emit('pickup', { item: item.def.id });
  }

  /** Drops the carried item in front of her. */
  drop(): void {
    const item = this.carried;
    if (!item) return;
    this.carried = null;
    this.host.setCarrying(false);
    item.state = 'world';
    const f = this.host.facing();
    // Toss it forward, unless a wall is right in front of her: then it drops at her feet.
    this.ray.set(this.host.feet.x, this.host.feet.y + 0.6, this.host.feet.z);
    this.dir.set(Math.sin(f), 0, Math.cos(f));
    const wall = this.physics.raycast(this.ray, this.dir, 1.3, this.host.collider);
    const reach = wall === null ? 0.7 : 0;
    item.pos.set(
      this.host.feet.x + Math.sin(f) * reach,
      this.host.feet.y + HOLD_HEIGHT - 0.2,
      this.host.feet.z + Math.cos(f) * reach,
    );
    const toss = wall === null ? 1.6 : 0;
    item.vel.set(
      Math.sin(f) * toss + this.host.velocity.x * 0.4 * (wall === null ? 1 : 0),
      2.5,
      Math.cos(f) * toss + this.host.velocity.z * 0.4 * (wall === null ? 1 : 0),
    );
    item.falling = true;
  }

  /** Hands the carried item to `target` (it appears on the target's anchor). */
  give(itemId: string, target: string): boolean {
    const item = this.carried;
    if (!item || item.def.id !== itemId) return false;
    this.carried = null;
    this.host.setCarrying(false);
    item.state = 'giving';
    item.target = target;
    item.flight = { from: item.object.position.clone(), t: 0 };
    return true;
  }

  private place(item: Item, target: string): void {
    item.state = 'placed';
    item.target = target;
    item.falling = false;
    // Kept items (planks, dots) disappear into the critter; worn ones sit on the anchor.
    item.object.visible = !item.def.vanish;
    item.object.position.set(0, 0, 0);
    item.object.rotation.set(0, 0, 0);
    item.object.scale.setScalar(1);
    const anchor = this.anchors.get(target);
    if (anchor) anchor.add(item.object);
    else item.object.visible = false;
  }

  update(dt: number, time: number): void {
    for (const item of this.items.values()) {
      if (item.state === 'giving') {
        this.fly(item, dt);
      } else if (item.state === 'carried') {
        const f = this.host.facing();
        // Held over her head; held out in front when she's about to hand it over.
        this.present += ((this.presentTo ? 1 : 0) - this.present) * (1 - Math.exp(-8 * dt));
        const out = this.present * 0.55;
        item.object.position.set(
          this.host.feet.x + Math.sin(f) * out,
          this.host.feet.y +
            (item.def.holdHeight ?? HOLD_HEIGHT) -
            this.present * 0.45 +
            Math.sin(time * 6) * 0.03,
          this.host.feet.z + Math.cos(f) * out,
        );
        item.object.rotation.set(0, f, 0);
        item.object.scale.setScalar(CARRY_SCALE);
        item.pos.copy(item.object.position);
      } else if (item.state === 'world') {
        if (item.falling) this.fall(item, dt);
        item.object.position.copy(item.pos);
        item.object.scale.setScalar(1);
        // A slow turn and a little hop make items on the ground easy to spot.
        item.spin += dt * 0.8;
        item.object.rotation.set(0, item.spin, 0);
        if (!item.falling)
          item.object.position.y +=
            (item.def.float ?? 0) + 0.05 + Math.abs(Math.sin(time * 2.2)) * 0.08;
      }
    }
  }

  private fall(item: Item, dt: number): void {
    item.vel.y -= GRAVITY * dt;
    const step = item.vel.y * dt;
    this.ray.set(item.pos.x, item.pos.y + 0.2, item.pos.z);
    const hit = this.physics.raycast(this.ray, DOWN, 0.2 - step + 0.01, this.host.collider);
    // Stop sliding sideways at walls.
    const h = Math.hypot(item.vel.x, item.vel.z);
    if (h > 1e-3) {
      this.dir.set(item.vel.x / h, 0, item.vel.z / h);
      this.side.set(item.pos.x, item.pos.y + 0.15, item.pos.z);
      if (this.physics.raycast(this.side, this.dir, h * dt + 0.3, this.host.collider) !== null) {
        item.vel.x = item.vel.z = 0;
      }
    }
    item.pos.x += item.vel.x * dt;
    item.pos.z += item.vel.z * dt;
    if (hit !== null && item.vel.y < 0) {
      item.pos.y = this.ray.y - hit;
      if (item.vel.y < -4) {
        item.vel.y *= -0.3;
        item.vel.x *= 0.5;
        item.vel.z *= 0.5;
      } else {
        item.vel.set(0, 0, 0);
        item.falling = false;
        this.checkLost(item);
      }
    } else {
      item.pos.y += step;
      if (item.pos.y < WORLD.bedHeight - 3) this.sendHome(item);
    }
  }

  private checkLost(item: Item): void {
    const inWater =
      streamDistance(item.pos.x, item.pos.z) < WORLD.channelInner * WORLD.maxWidthScale &&
      item.pos.y < WORLD.waterLevel + 0.05;
    if (inWater) this.sendHome(item);
  }

  /** Arcs a handed-over item into its target's anchor, then sparkles. */
  private fly(item: Item, dt: number): void {
    const f = item.flight!;
    const anchor = this.anchors.get(item.target ?? '');
    f.t = Math.min(1, f.t + dt / 0.45);
    if (!anchor || f.t >= 1) {
      item.flight = undefined;
      this.place(item, item.target!);
      if (anchor) this.sparkles.burst(anchor.getWorldPosition(this.side), 26, '#ffe9a8', 3);
      this.onPlaced?.(item.def.id, item.target!);
      return;
    }
    const to = anchor.getWorldPosition(this.side);
    const e = f.t * f.t * (3 - 2 * f.t);
    item.object.position.lerpVectors(f.from, to, e);
    item.object.position.y += Math.sin(f.t * Math.PI) * 0.9;
    item.object.scale.setScalar(THREE.MathUtils.lerp(CARRY_SCALE, 1.15, e));
    item.object.rotation.y += dt * 9 * (1 - e);
  }

  /** A lost item reappears close to her on dry ground (never far away back home). */
  private sendHome(item: Item): void {
    this.sparkles.burst(item.pos.clone(), 12, '#cfe9ff');
    const safe = this.host.safeSpot();
    const f = this.host.facing();
    item.pos.set(safe.x + Math.sin(f) * 0.8, safe.y + 0.6, safe.z + Math.cos(f) * 0.8);
    item.vel.set(0, 0, 0);
    item.falling = true;
    this.sparkles.burst(item.pos.clone().setY(item.pos.y + 0.4), 16);
  }

  // ── saving ──

  /** Lantern-revealed items, as `item:<id>`. */
  revealedIds(): string[] {
    return [...this.items.values()]
      .filter((i) => i.def.needsLight && i.revealed)
      .map((i) => `item:${i.def.id}`);
  }

  /** `carriedAt`: where a carried item is saved (her last safe spot, never mid-air). */
  serialize(carriedAt?: THREE.Vector3): Record<string, ItemSave> {
    const out: Record<string, ItemSave> = {};
    for (const [id, item] of this.items) {
      if ((item.state === 'placed' || item.state === 'giving') && item.target) {
        out[id] = { at: 'placed', target: item.target };
      } else if (item.state === 'carried') {
        // Saved as put down where she'll reappear.
        const p = carriedAt ?? this.host.feet;
        out[id] = { at: 'world', pos: [p.x, p.y + 0.5, p.z] };
      } else {
        out[id] = { at: 'world', pos: [item.pos.x, item.pos.y, item.pos.z] };
      }
    }
    return out;
  }

  /** `revealed`: ids of lantern-revealed things (items appear as `item:<id>`). */
  restore(saved: Record<string, ItemSave>, revealed: ReadonlySet<string>): void {
    if (this.carried) {
      this.carried = null;
      this.host.setCarrying(false);
    }
    for (const [id, item] of this.items) {
      const s = saved[id];
      item.falling = false;
      item.vel.set(0, 0, 0);
      if (revealed.has(`item:${id}`) || !item.def.needsLight) {
        item.revealed = true;
        this.lantern.remove(`item:${id}`);
      } else {
        item.revealed = false;
        this.watchLight(item);
      }
      if (s?.at === 'placed') {
        this.place(item, s.target);
        continue;
      }
      if (item.object.parent !== this.scene) this.scene.add(item.object);
      item.state = 'world';
      item.target = undefined;
      const { home } = item.def;
      if (s?.at === 'world') item.pos.set(...savedSpot(item.def, s.pos));
      else item.pos.set(home.x, home.y ?? heightAt(home.x, home.z), home.z);
      item.object.visible = item.revealed && item.available;
      item.object.scale.setScalar(1);
      // Let it settle onto the ground (and go home if it would land in the water).
      item.falling = s?.at === 'world';
    }
  }
}

/** A saved position, unless the item never left a home that has since moved. */
export function savedSpot(def: ItemDef, pos: [number, number, number]): [number, number, number] {
  const old = def.oldHome;
  if (!old || Math.hypot(pos[0] - old.x, pos[2] - old.z) > 0.5) return pos;
  return [def.home.x, def.home.y ?? heightAt(def.home.x, def.home.z), def.home.z];
}

function fallbackModel(): THREE.Object3D {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    new THREE.MeshStandardMaterial({ color: '#d9a441' }),
  );
}
