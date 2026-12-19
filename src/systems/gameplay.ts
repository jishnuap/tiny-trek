/**
 * Wires the gameplay systems together: interaction, carrying, lantern and dark places,
 * dialogue, quests, stars, critters, the HUD, and saving. game.ts owns the loop and calls
 * update() once per rendered frame.
 */
import * as THREE from 'three';
import { timeForProgress, type TimeOfDay } from '../render/timeOfDay';
import { EventBus } from '../core/events';
import type { InputFrame } from '../core/input';
import type { Physics } from '../core/physics';
import { defaultStorage, newSave, SaveSlot, type SaveData } from '../core/save';
import { CRITTERS } from '../content/critters';
import { DECORATIONS, STARS_PER_DECORATION } from '../content/decor';
import { NPCS } from '../content/npcs';
import { QUESTS } from '../content/quests';
import {
  DARK_ZONES,
  DROP_OFFS,
  groundAt,
  ITEMS,
  LAMPS,
  LANTERN_HOOK,
  SPOTS,
  STARS,
  TRAILS,
} from '../content/world';
import type { Player } from '../player/player';
import { abilities } from '../player/tuning';
import { lightingTuning } from '../render/lighting';
import { Dialogue } from '../ui/dialogue';
import { Hud } from '../ui/hud';
import { Critter } from '../world/critters/critter';
import { critterMesh, snailGlasses } from '../world/critters/models';
import { PORCH, ROOT_HOLLOW, SNAIL_SPOT, streamDistance, WORLD } from '../world/layout';
import { TreehouseDecor } from '../world/props/decor';
import { PARTY_SPOTS } from '../world/props/party';
import { Finale } from './finale';
import { makeFlowerLamp, makeMushroomLamp, type Lamp } from '../world/props/lamps';
import { ITEM_MODELS } from '../world/props/items';
import { CarrySystem } from './carry';
import { Fireflies } from './fireflies';
import { InteractionSystem } from './interaction';
import { LanternSystem } from './lantern';
import { QuestEngine, type QuestEvent, type QuestUpdate } from './quests';
import { Beacons } from './beacons';
import { Sparkles } from './sparkles';
import { StarSystem } from './stars';
import * as synth from '../audio/synth';

const AUTOSAVE_INTERVAL = 20;
const SAFE_STREAM_DISTANCE = WORLD.channelOuter * WORLD.maxWidthScale + 1.5;
/** Where Mr. Snail moves once he can see again: off the path, towards the east. */
const SNAIL_HAPPY_SPOT = { x: SNAIL_SPOT.x + 6, z: SNAIL_SPOT.z - 3 };
const DARK_FOG = new THREE.Color('#1c1626');
/** Under the low roof of the root hollow. */
const underHollow = (p: THREE.Vector3) =>
  Math.abs(p.x - ROOT_HOLLOW.x) < ROOT_HOLLOW.depth / 2 &&
  Math.abs(p.z - ROOT_HOLLOW.z) < ROOT_HOLLOW.width / 2;

export interface GameplayHost {
  scene: THREE.Scene;
  physics: Physics;
  player: Player;
  camera(): THREE.PerspectiveCamera;
  /** Moves her (and snaps the camera, resets respawn history). */
  place(x: number, y: number, z: number, facing: number): void;
  /** Where a new game starts. */
  newGamePosition(): SaveData['player'];
  /** Mends (or breaks) Pip's bridge: planks and colliders. */
  setBridgeFixed(fixed: boolean): void;
  timeOfDay: TimeOfDay;
  /** Film camera for the finale (on) or back to the follow camera (off). */
  cinematic(on: boolean): THREE.PerspectiveCamera;
  /** Swings the camera to a yaw for a conversation (null: back to normal). */
  frameTalk?(yaw: number | null): void;
  touch: boolean;
  debug: boolean;
}

/** A critter plus where its prompt floats (kept above its head by update()). */
interface CritterSlot {
  id: string;
  critter: Critter;
  promptAt: THREE.Vector3;
}

const SNAIL_HEIGHT = CRITTERS.find((c) => c.id === 'snail')!.height;

export class Gameplay {
  readonly bus = new EventBus();
  readonly quests = new QuestEngine(QUESTS);
  readonly slot = new SaveSlot(defaultStorage());
  readonly hud: Hud;
  readonly dialogue = new Dialogue();
  readonly sparkles = new Sparkles();
  private readonly beacons = new Beacons();
  private readonly beaconAt: THREE.Vector3[] = [];
  readonly interaction = new InteractionSystem();
  readonly lantern = new LanternSystem(DARK_ZONES);
  readonly carry: CarrySystem;
  readonly stars: StarSystem;
  readonly fireflies = new Fireflies();
  private readonly critters: CritterSlot[] = [];
  private readonly lamps = new Map<string, Lamp>();
  /** Spots she is standing in (so a "reach" counts once per visit). */
  private readonly inSpots = new Set<string>();
  private readonly hook = new THREE.Group();
  private readonly hookTop = new THREE.Vector3();
  private readonly cocoon: THREE.Mesh;

  /** False until the title screen is dismissed. */
  playing = false;
  private decorations: string[] = [];
  private thoughtShown = false;
  /** Seconds the interact prompt stays hidden (right after a hand-over). */
  private promptCooldown = 0;
  private thoughtTimer = 0;
  private hintTimer = 0;
  private readonly decor = new TreehouseDecor();
  readonly finale: Finale;
  /** Counts down once she's home with the party ready (a moment after "Quest complete!"). */
  private partyIn = -1;
  /** World changes held back until the current conversation ends. */
  private readonly afterTalk: (() => void)[] = [];
  private playTime = 0;
  private sinceSave = 0;
  private saveQueued = -1;
  private readonly lastSafe = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly screen = { x: 0, y: 0 };
  private readonly fogColor = new THREE.Color();
  private readonly baseFog: THREE.Color;

  constructor(private readonly host: GameplayHost) {
    this.hud = new Hud({ touch: host.touch, debug: host.debug });
    this.hud.setVisible(false);
    host.scene.add(this.sparkles.points);
    host.scene.add(this.beacons.group);
    this.baseFog = host.timeOfDay.fogBase;

    const player = host.player;
    // Items modelled in Blender: Mr. Snail's own spectacles, and Clementine riding along.
    const glasses = snailGlasses(SNAIL_HEIGHT);
    if (glasses) ITEM_MODELS.spectacles = glasses.model;
    ITEM_MODELS.clementine = () => critterMesh('Caterpillar', 0.75);

    this.carry = new CarrySystem(
      host.scene,
      host.physics,
      this.bus,
      this.interaction,
      this.lantern,
      this.sparkles,
      {
        feet: player.renderPosition,
        facing: () => player.facingAngle,
        velocity: player.velocity,
        setCarrying: (c) => (player.avatar.carrying = c),
        safeSpot: () => this.lastSafe,
        collider: player.collider,
      },
      ITEMS,
    );

    this.stars = new StarSystem(STARS, TRAILS, this.lantern, this.sparkles, this.bus);
    host.scene.add(this.stars.group);

    for (const spec of CRITTERS) {
      const critter = new Critter(host.physics, spec);
      host.scene.add(critter.root);
      // Handed-over things fly to the anchor: his face for the spectacles, else their middle.
      if (spec.id === 'snail' && glasses) critter.anchor.position.copy(glasses.seat);
      else critter.anchor.position.set(0, spec.height * 0.55, 0);
      this.carry.setAnchor(spec.id, critter.anchor);
      this.addCritter(critter);
    }
    this.carry.onPlaced = (item, target) => {
      this.critter(target)?.hop();
      if (item === 'clementine' && this.quests.hasFlag('cocoon')) {
        this.carry.setHidden('clementine', true);
      }
    };

    // Places that take an item (Clementine's napping plant), with her cocoon.
    this.cocoon = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.4, 0.75, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#f3ead2', roughness: 0.9 }),
    );
    this.cocoon.position.y = 0.6;
    this.cocoon.visible = false;
    for (const d of DROP_OFFS) {
      const anchor = new THREE.Group();
      anchor.position.set(d.x, d.y + 0.1, d.z);
      host.scene.add(anchor);
      this.carry.setAnchor(d.id, anchor);
      if (d.id === 'succulent') anchor.add(this.cocoon);
      const at = new THREE.Vector3(d.x, d.y, d.z);
      this.interaction.add({
        id: `drop:${d.id}`,
        position: at,
        radius: d.radius,
        promptHeight: 1.2,
        priority: 0.6,
        icon: () => (this.wantedBy(d.id) ? '🪴' : null),
        action: () => {
          const item = this.wantedBy(d.id);
          if (!item) return;
          this.carry.give(item, d.id);
          this.questEvent({ type: 'deliver', item, to: d.id });
        },
      });
    }

    // Lamps the lantern switches on.
    for (const def of LAMPS) {
      const lamp = def.kind === 'mushroom' ? makeMushroomLamp() : makeFlowerLamp();
      lamp.object.position.set(def.x, groundAt(def.x, def.z, def.y), def.z);
      lamp.object.rotation.y = Math.random() * Math.PI * 2;
      host.scene.add(lamp.object);
      this.lamps.set(def.id, lamp);
    }

    // The stick-lantern's hook on the porch (quest 0).
    this.hook.add(makeHook());
    this.hook.position.set(LANTERN_HOOK.x, LANTERN_HOOK.y, LANTERN_HOOK.z);
    this.hookTop.set(LANTERN_HOOK.x + 0.5, LANTERN_HOOK.y + 2.6, LANTERN_HOOK.z);
    host.scene.add(this.hook);
    this.interaction.add({
      id: 'hook',
      position: this.hook.position,
      radius: 2.2,
      promptHeight: 1.6,
      priority: 1,
      icon: () => (player.hasLantern ? null : '🏮'),
      action: () => this.takeLantern(),
    });

    host.scene.add(this.fireflies.points);
    host.scene.add(this.decor.group);
    this.finale = new Finale(
      {
        player: host.player,
        critter: (id) => this.critter(id),
        sparkles: this.sparkles,
        place: (x, y, z, f) => host.place(x, y, z, f),
        cinematic: (on) => host.cinematic(on),
        stats: () => ({
          stars: this.stars.count,
          totalStars: STARS.length,
          decorations: this.decorations.length,
          totalDecorations: DECORATIONS.length,
        }),
        seen: () => {
          if (!this.quests.state.flags.includes('finaleSeen')) {
            this.quests.state.flags.push('finaleSeen');
          }
          this.save();
        },
        done: () => this.afterFinale(),
      },
      host.scene,
    );

    // Quest events from the world.
    this.bus.on('pickup', ({ item }) => this.questEvent({ type: 'pickup', item }));
    this.bus.on('star', ({ total }) => this.onStar(total));
    this.bus.on('revealed', () => this.queueSave(0.5));

    const flush = () => {
      if (this.playing) this.save();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  private addCritter(critter: Critter): void {
    const c: CritterSlot = { id: critter.id, critter, promptAt: new THREE.Vector3() };
    this.critters.push(c);
    this.interaction.add({
      id: `npc:${c.id}`,
      position: critter.talkPoint,
      radius: 3.4,
      promptHeight: 0,
      // Above the head, never over the face.
      promptAt: c.promptAt,
      priority: 0.5,
      icon: () => (critter.root.visible ? (this.giveIcon(c.id) ?? '💬') : null),
      action: () => this.talk(c),
    });
  }

  critter(id: string): Critter | undefined {
    return this.critters.find((c) => c.id === id)?.critter;
  }

  /** The carried item, if a quest step wants it delivered to `target` right now. */
  private wantedBy(target: string): string | null {
    const held = this.carry.carriedId;
    if (!held) return null;
    const wanted = this.quests.activeSteps().some(({ step: { step } }) => {
      if (step.kind === 'bring') return step.to === target && step.item === held;
      if (step.kind === 'bringAll') return step.to === target && step.items.includes(held);
      return false;
    });
    return wanted ? held : null;
  }

  private takeLantern(): void {
    const player = this.host.player;
    if (player.hasLantern) return;
    player.hasLantern = true;
    player.avatar.setHasLantern(true);
    this.hook.children[0].getObjectByName('jar')!.visible = false;
    this.sparkles.burst(this.tmp.copy(this.hook.position).setY(this.hook.position.y + 1.3), 24);
    this.hud.showBanner('🏮 Stick-lantern', 'Tap the lantern button in the dark!');
    this.questEvent({ type: 'reach', spot: 'lanternHook' });
  }

  /** The carried item's icon if handing it to this critter is the current quest step. */
  private giveIcon(npc: string): string | null {
    const held = this.carry.carriedId;
    if (!held) return null;
    const wanted =
      this.wantedBy(npc) !== null ||
      (this.quests.offeredBy(npc) !== undefined && NPCS[npc]?.talk(this.talkContext()).give);
    return wanted ? (ITEMS.find((i) => i.id === held)?.icon ?? '🎁') : null;
  }

  private talkContext() {
    return {
      quests: this.quests,
      carrying: this.carry.carriedId,
      lanternOn: this.host.player.lanternOn,
    };
  }

  /** True while she shouldn't move (title, dialogue). */
  get blocksInput(): boolean {
    return !this.playing || this.dialogue.active || this.finale.active;
  }

  get hasSave(): boolean {
    return this.slot.load() !== null;
  }

  // ── start / save / load ──

  /** Starts play from the title screen. */
  begin(mode: 'continue' | 'new'): void {
    const save = mode === 'continue' ? this.slot.load() : null;
    const data = save ?? newSave(this.host.newGamePosition());
    if (!save) this.slot.clear();
    this.restore(data);
    // A new day starts in the treehouse: take the lantern, go down to the garden.
    if (!save) this.applyUpdates(this.quests.start('wakeUp'));
    this.refreshWorld(true);
    this.playing = true;
    this.hud.setVisible(true);
    this.refreshGoal();
    if (!save) this.save();
  }

  private restore(d: SaveData): void {
    this.quests.state = new QuestEngine(QUESTS, d.quests).state;
    // Saves from before the wake-up quest existed: she's clearly up already.
    const q = this.quests.state;
    const progressed = q.done.length > 0 || Object.keys(q.active).length > 0 || d.stars.length;
    if (progressed && !this.quests.isDone('wakeUp') && !this.quests.isActive('wakeUp')) {
      q.done.push('wakeUp');
      if (!q.flags.includes('awake')) q.flags.push('awake');
    }
    const earned = Math.min(DECORATIONS.length, Math.floor(d.stars.length / STARS_PER_DECORATION));
    this.decorations =
      d.decorations.length >= earned
        ? [...d.decorations]
        : DECORATIONS.slice(0, earned).map((x) => x.id);
    this.decor.setUnlocked(this.decorations);
    this.playTime = d.playTime;
    const revealed = new Set(d.revealed);
    this.carry.restore(d.items, revealed);
    // Repair: an item sitting on a critter or drop-off always counts as delivered (saves from
    // the middle of a hand-over in older builds). Events that don't fit are ignored.
    for (const [item, at] of Object.entries(d.items)) {
      if (at.at === 'placed') this.quests.handle({ type: 'deliver', item, to: at.target });
    }
    // Clementine rides along: if she was on her head when saved, she still is.
    if (this.quests.isActive('cozyTop') && d.items.clementine?.at !== 'placed') {
      this.carry.take('clementine');
    }
    this.stars.restore(d.stars, d.revealed, this.quests.state.flags);
    this.hud.setStars(this.stars.count);
    this.decor.mobile.setStars(this.stars.count);
    // Back to the start of the day, then replay what the flags changed.
    this.host.setBridgeFixed(false);
    abilities.doubleJump = false;
    this.host.player.avatar.setWings(false);
    this.cocoon.visible = false;
    for (const spec of CRITTERS)
      this.critter(spec.id)?.slideTo(spec.x, spec.z, true, spec.facing, spec.y);
    for (const f of this.quests.state.flags) this.applyFlag(f, true);
    for (const [id, lamp] of this.lamps) lamp.setLit(this.quests.state.lit.includes(id), true);
    // After the finale the party stays up (and Clementine has hatched).
    this.finale.reset();
    this.partyIn = -1;
    if (this.quests.hasFlag('finaleSeen')) {
      this.finale.setUp();
      this.cocoon.visible = false;
    }
    this.inSpots.clear();
    const p = d.player;
    this.host.place(p.x, p.y, p.z, p.facing);
    this.lastSafe.set(p.x, p.y, p.z);
    const player = this.host.player;
    player.lanternOn = d.lanternOn;
    player.avatar.setLantern(d.lanternOn);
  }

  serialize(): SaveData {
    const player = this.host.player;
    return {
      ...newSave({
        x: this.lastSafe.x,
        y: this.lastSafe.y,
        z: this.lastSafe.z,
        facing: player.facingAngle,
      }),
      quests: this.quests.snapshot(),
      stars: [...this.stars.collected],
      revealed: [...this.stars.revealed, ...this.carry.revealedIds()],
      decorations: [...this.decorations],
      lanternOn: player.lanternOn,
      items: this.carry.serialize(this.lastSafe),
      playTime: this.playTime,
    };
  }

  save(): void {
    this.sinceSave = 0;
    this.saveQueued = -1;
    if (this.slot.write(this.serialize())) this.hud.flashSaved();
  }

  private queueSave(delay = 0.3): void {
    if (this.saveQueued < 0 || this.saveQueued > delay) this.saveQueued = delay;
  }

  // ── talking ──

  private talk(slot: CritterSlot): void {
    const c = slot.critter;
    const npc = NPCS[c.id];
    if (!npc) return;
    const player = this.host.player;
    // What she holds counts for "pick up" steps (ctx.held), e.g. found before being asked.
    const held = this.carry.carriedId;
    player.faceTowards(c.talkPoint.x, c.talkPoint.z);
    // Things she brought part of the way and left somewhere come back to her when she asks.
    const returned: string[] = [];
    const strayed: string[] = [];
    if (!held) {
      for (const { quest } of this.quests.activeSteps()) {
        const step = this.quests.currentStep(quest.id)?.step;
        if ((step?.kind === 'bring' || step?.kind === 'bringAll') && step.to === c.id) {
          const ids = step.kind === 'bring' ? [step.item] : step.items;
          for (const id of ids) {
            if (this.carry.recall(id)) returned.push(id);
            else if (this.carry.strayed(id)) strayed.push(id);
          }
        }
      }
    }
    const conv = npc.talk({ ...this.talkContext(), returned, strayed });
    player.faceTowards(c.talkPoint.x, c.talkPoint.z);
    player.avatar.lookTarget = c.headTop;
    this.hud.setPrompt(null);
    let given = false;
    let rewarded = false;
    let handedOver = false;
    // All of a conversation's events count together, so "started" and "done" in one chat
    // show just the "Quest complete!" banner. They change the quest state as soon as the item
    // leaves her hands (a save mid-chat must never have the item on the critter but the step
    // still waiting); the 'reward' cue only times the banner and effects.
    let updates: QuestUpdate[] | null = null;
    const record = () => {
      updates ??= (conv.events ?? []).flatMap((e) => this.questUpdates(e, held));
    };
    const give = () => {
      if (given || !conv.give) return;
      given = true;
      if (!this.carry.give(conv.give, c.id)) return;
      handedOver = true;
      record();
      this.promptCooldown = 2;
    };
    const reward = () => {
      if (rewarded) return;
      rewarded = true;
      // Nothing counts if the hand-over itself didn't happen.
      if (conv.give && !handedOver) return;
      // A critter climbing on (Clementine) does so as the quest updates hide her.
      if (conv.take) this.carry.take(conv.take);
      record();
      this.applyUpdates(updates!);
    };
    // Over her shoulder, a little to the side, so she doesn't hide who she's talking to.
    const toCritter = Math.atan2(
      c.root.position.x - player.position.x,
      c.root.position.z - player.position.z,
    );
    this.host.frameTalk?.(toCritter + Math.PI + 0.7);
    this.dialogue.voice = c.id;
    this.dialogue.open(
      npc.name,
      conv.lines,
      c.headTop,
      () => {
        this.host.frameTalk?.(null);
        give();
        reward();
        for (const f of this.afterTalk.splice(0)) f();
        this.refreshWorld(false);
        this.queueSave();
      },
      (line) => {
        if (line.cue === 'give') give();
        if (line.cue === 'reward') reward();
      },
    );
  }

  // ── quests ──

  private questEvent(e: QuestEvent, held: string | null = this.carry.carriedId): void {
    this.applyUpdates(this.questUpdates(e, held));
  }

  private questUpdates(e: QuestEvent, held: string | null): QuestUpdate[] {
    const updates = this.quests.handle(e, { held });
    if (e.type === 'deliver') this.bus.emit('deliver', { item: e.item, to: e.to });
    return updates;
  }

  private applyUpdates(updates: QuestUpdate[]): void {
    for (const u of updates) {
      switch (u.type) {
        case 'started': {
          const q = this.quests.get(u.quest)!;
          const alsoDone = updates.some((x) => x.type === 'done' && x.quest === u.quest);
          if (!alsoDone) this.hud.showBanner(`📜 ${q.title}`, 'New quest!');
          this.bus.emit('questStarted', { quest: u.quest });
          break;
        }
        case 'step':
          this.bus.emit('questStep', { quest: u.quest, step: u.step });
          break;
        case 'done': {
          const q = this.quests.get(u.quest)!;
          // After the hand-over has landed, so the banner doesn't hide the payoff.
          window.setTimeout(() => this.hud.showBanner(`🎉 ${q.title}`, 'Quest complete!'), 1200);
          this.sparkles.burst(
            this.tmp.copy(this.host.player.renderPosition).setY(this.tmp.y + 1.2),
            40,
            '#ffe28a',
            5,
          );
          this.host.player.avatar.play('celebrate');
          this.bus.emit('questDone', { quest: u.quest });
          break;
        }
        case 'flag':
          this.applyFlag(u.flag, false);
          this.bus.emit('flag', { flag: u.flag });
          break;
      }
    }
    // Always: a part of a step (one plank of three) changes the goal's count.
    this.refreshGoal();
    if (updates.length) {
      this.refreshWorld(false);
      this.queueSave(0.1);
    }
  }

  private applyFlag(flag: string, instant: boolean): void {
    this.stars.onFlag(flag, instant);
    // New stars popped in: nudge the counter so she links them to collecting.
    if (!instant) this.hud.setStars(this.stars.count, true);
    switch (flag) {
      case 'snailHappy':
        {
          // After he's done talking (his bubble stays pinned where he stands).
          const go = () =>
            this.critter('snail')?.slideTo(SNAIL_HAPPY_SPOT.x, SNAIL_HAPPY_SPOT.z, instant);
          if (!instant && this.dialogue.active) this.afterTalk.push(go);
          else go();
        }
        break;
      case 'bridgeFixed':
        this.host.setBridgeFixed(true);
        if (!instant) {
          this.sparkles.burst(new THREE.Vector3(5, 1, 90), 60, '#ffe28a', 6);
        }
        break;
      case 'beeWings':
        abilities.doubleJump = true;
        this.host.player.avatar.setWings(true);
        if (!instant) this.hud.showBanner('🪽 Bee Wings', 'Jump, then jump again in the air!');
        break;
      case 'cocoon': {
        // Clementine wraps herself up for a nap on the top pot.
        this.cocoon.visible = true;
        this.carry.setHidden('clementine', true);
        if (!instant) {
          this.sparkles.burst(this.cocoon.getWorldPosition(this.tmp), 30, '#fff4d6', 2);
        }
        break;
      }
      default:
        break;
    }
  }

  /**
   * World details that follow from quest progress rather than flags: who is asleep, who rides
   * along, which lamps listen to the lantern, whether she has the lantern yet.
   */
  private refreshWorld(instant: boolean): void {
    const q = this.quests;
    const player = this.host.player;
    const has = q.isDone('wakeUp') || (q.state.active.wakeUp ?? 0) > 0;
    player.hasLantern = has;
    player.avatar.setHasLantern(has);
    if (!has && player.lanternOn) {
      player.lanternOn = false;
      player.avatar.setLantern(false);
    }
    (this.hook.children[0].getObjectByName('jar') as THREE.Object3D).visible = !has;
    document.body.classList.toggle('tt-no-lantern', !has);

    const bee = this.critter('bee');
    if (bee) {
      const awake = q.isDone('sleepyBumble') || (q.state.active.sleepyBumble ?? 0) >= 2;
      if (awake && bee.asleep && !instant) bee.hop();
      bee.asleep = !awake;
      bee.hover = awake ? 0.5 : 0;
    }

    // Clementine is a critter until she climbs on; then she's carried (an item).
    const riding = q.isActive('cozyTop') || q.isDone('cozyTop');
    this.critter('caterpillar')?.setVisible(!riding);
    this.carry.setAvailable('clementine', q.isActive('cozyTop'));

    // Lamps answer the lantern only once their quest has begun.
    for (const def of LAMPS) {
      const listening = q.isActive(def.quest) && !q.state.lit.includes(def.id);
      if (listening) {
        this.lantern.add({
          id: `lamp:${def.id}`,
          position: this.lamps
            .get(def.id)!
            .object.position.clone()
            .setY(this.lamps.get(def.id)!.object.position.y + 1),
          radius: 1,
          onLit: () => this.lightLamp(def.id),
        });
      } else this.lantern.remove(`lamp:${def.id}`);
    }
    this.fireflies.on = q.isActive('lightWay');
    // Later quests, later light.
    this.host.timeOfDay.set(timeForProgress(q.state.done, Object.keys(q.state.active)), instant);
  }

  private lightLamp(id: string): void {
    const lamp = this.lamps.get(id);
    if (!lamp) return;
    lamp.setLit(true);
    this.sparkles.burst(lamp.object.localToWorld(lamp.bulb.clone()), 22, '#ffd27a', 2.5);
    this.questEvent({ type: 'lamp', lamp: id });
    this.queueSave();
    const p = this.quests
      .activeSteps()
      .map((a) => this.quests.progress(a.quest.id))
      .find(Boolean);
    if (p && p.done < p.total) this.hud.showBanner(`💡 ${p.done} of ${p.total}`, 'Lamp lit!');
  }

  private refreshGoal(): void {
    const active = this.quests.activeSteps()[0];
    if (active) {
      const p = this.quests.progress(active.quest.id);
      const count = p ? ` (${p.done}/${p.total})` : '';
      this.hud.setGoal({ icon: active.step.icon, text: active.step.goal + count });
      return;
    }
    const offered = this.quests.quests.find((q) => this.quests.isAvailable(q.id));
    if (offered) {
      const s = offered.steps[0];
      this.hud.setGoal({ icon: s.icon, text: s.goal });
      return;
    }
    // After the last quest: the party (M7) is next; until then, stars.
    if (this.quests.hasFlag('partyReady') && !this.quests.hasFlag('finaleSeen')) {
      this.hud.setGoal({ icon: '🎉', text: 'Party at the treehouse tonight!' });
      return;
    }
    if (this.quests.hasFlag('finaleSeen')) {
      const n = this.stars.count;
      this.hud.setGoal(
        n >= STARS.length
          ? { icon: '🌟', text: 'You found every star!' }
          : { icon: '⭐', text: `Find all the stars (${n}/${STARS.length})` },
      );
      return;
    }
    this.hud.setGoal({ icon: '⭐', text: 'Explore and find stars' });
  }

  // ── stars ──

  private onStar(total: number): void {
    this.hud.setStars(total, true);
    this.decor.mobile.setStars(total);
    this.refreshGoal();
    const unlocked = Math.floor(total / STARS_PER_DECORATION);
    const fresh: string[] = [];
    while (this.decorations.length < unlocked && this.decorations.length < DECORATIONS.length) {
      const d = DECORATIONS[this.decorations.length];
      this.decorations.push(d.id);
      fresh.push(d.id);
      this.hud.showBanner(`${d.icon} ${d.name}`, 'New treehouse decoration!');
    }
    if (fresh.length) {
      synth.pop(1);
      synth.sparkle(6, 0.6);
    }
    if (fresh.length) {
      this.decor.setUnlocked(this.decorations, fresh);
      for (const id of fresh) {
        this.sparkles.burst(this.decor.where(id, this.tmp), 30, '#ffe28a', 2);
      }
    }
    this.queueSave(0.3);
  }

  // ── per frame ──

  update(dt: number, time: number, frame: InputFrame): void {
    const player = this.host.player;
    const feet = player.renderPosition;
    const camera = this.host.camera();

    this.lantern.on = player.lanternOn;
    this.lantern.update(feet);
    for (const c of this.critters) {
      c.critter.update(dt, time, feet);
      c.promptAt.copy(c.critter.headTop).setY(c.critter.headTop.y + 0.7);
    }
    const night = this.host.timeOfDay.glow;
    this.decor.update(dt, time, night);
    this.finale.update(dt, time, night);
    this.hud.setVisible(this.playing && !this.finale.active);
    for (const lamp of this.lamps.values()) lamp.update(dt, time, night);
    // Evening: her lantern matters more, so it shines brighter and further.
    if (this.host.player.lanternOn) {
      const l = this.host.player.avatar.lanternLight;
      l.intensity = 6 * (1 + night * 0.7);
      l.distance = 9 + night * 5;
    }
    this.carry.update(dt, time);
    this.sparkles.update(dt);
    this.fireflies.update(dt, time, feet, this.nextLamp());

    if (this.playing) {
      this.playTime += dt;
      const film = this.finale.active;
      if (!film) {
        this.stars.update(dt, time, feet, camera);
        this.checkSpots(feet);
        this.hintSparkles(dt);
        this.updateBeacons(time, feet);
      }
      this.checkParty(dt);
      if (
        player.grounded &&
        streamDistance(player.position.x, player.position.z) > SAFE_STREAM_DISTANCE
      ) {
        this.lastSafe.copy(player.position);
      }

      const pressed = frame.interactPressed || frame.jumpPressed;
      if (this.dialogue.active) {
        this.dialogue.update(dt, camera, pressed);
        if (!this.dialogue.active) player.avatar.lookTarget = null;
      } else if (film) {
        // The finale is a film: nothing to touch or pick up.
        this.hud.setPrompt(null);
        this.carry.presentTo = null;
      } else {
        this.promptCooldown -= dt;
        const target =
          this.promptCooldown > 0 ? null : this.interaction.update(feet, player.facingAngle);
        // Holding the wanted item near the critter: she holds it out towards them.
        const slot = this.critters.find((c) => target?.id === `npc:${c.id}`);
        this.carry.presentTo = slot && this.giveIcon(slot.id) ? slot.critter.headTop : null;
        this.hud.setPrompt(target ? this.interaction.promptAt : null, target?.icon() ?? '✋');
        const canDrop = this.carry.carried !== null && !this.carry.carried.def.noDrop;
        this.hud.setCarryHint(canDrop);
        player.avatar.lookTarget = target ? this.interaction.promptAt : null;
        if (frame.interactPressed) {
          if (!this.interaction.interact() && canDrop) this.carry.drop();
        }
      }

      // "!" over the lantern hook until she takes it (her very first goal).
      const hookTarget = this.interaction.current?.id === 'hook';
      this.hud.setOffer(
        'hook',
        !player.hasLantern && !hookTarget && !this.dialogue.active ? this.hookTop : null,
      );

      // "!" over critters with a quest to give.
      for (const c of this.critters) {
        // Hidden while her prompt is on them: one marker at a time over a head.
        const offering =
          c.critter.root.visible &&
          this.quests.offeredBy(c.id) !== undefined &&
          !this.dialogue.active &&
          this.interaction.current?.id !== `npc:${c.id}`;
        this.hud.setOffer(c.id, offering ? c.promptAt : null);
      }

      this.sinceSave += dt;
      if (this.saveQueued >= 0 && !this.dialogue.active) {
        this.saveQueued -= dt;
        if (this.saveQueued < 0) this.save();
      } else if (this.sinceSave > AUTOSAVE_INTERVAL && !this.dialogue.active) {
        this.save();
      }
    }

    // Touch buttons only while she can use them (not on the title or in a conversation).
    document.body.classList.toggle('tt-modal', this.blocksInput);
    this.updateDarkness(dt, camera);
    this.hud.update(dt, camera);
  }

  /**
   * The lamp the firefly trail leads to: the first one still unlit, in the order the quest
   * lists them (a steady route that doesn't flip between lamps as she moves).
   */
  private nextLamp(): THREE.Vector3 | null {
    for (const { quest } of this.quests.activeSteps()) {
      const step = this.quests.currentStep(quest.id)?.step;
      if (step?.kind !== 'light') continue;
      const id = step.lamps.find((l) => !this.quests.state.lit.includes(l));
      const p = id ? this.lamps.get(id)?.object.position : undefined;
      if (p) return p;
    }
    return null;
  }

  /** Ground positions of the items the current quest steps want. */
  private wantedItems(): THREE.Vector3[] {
    const out = this.beaconAt;
    out.length = 0;
    for (const { quest } of this.quests.activeSteps()) {
      const step = this.quests.currentStep(quest.id)?.step;
      const ids =
        step?.kind === 'bringAll'
          ? step.items.filter((i) => !this.quests.state.given.includes(`${i}>${step.to}`))
          : step?.kind === 'bring' || step?.kind === 'pickup'
            ? [step.item]
            : [];
      for (const id of ids) {
        const p = this.carry.groundPos(id);
        if (p) out.push(p);
      }
    }
    return out;
  }

  /** Glows over wanted items, while her hands are free to take one. */
  private updateBeacons(time: number, feet: THREE.Vector3): void {
    const wanted = this.wantedItems();
    if (this.carry.carried) wanted.length = 0;
    this.beacons.update(time, feet, wanted, underHollow);
  }

  /** Every so often, a few gold sparkles over items and lamps the current step wants. */
  private hintSparkles(dt: number): void {
    this.hintTimer -= dt;
    if (this.hintTimer > 0) return;
    this.hintTimer = 1.4;
    for (const p of this.wantedItems()) {
      this.sparkles.burst(this.tmp.copy(p).setY(p.y + 0.6), 6, '#ffe28a', 1.2);
    }
    for (const { quest } of this.quests.activeSteps()) {
      const step = this.quests.currentStep(quest.id)?.step;
      if (step?.kind !== 'light') continue;
      for (const id of step.lamps) {
        const lamp = this.lamps.get(id);
        if (!lamp || this.quests.state.lit.includes(id)) continue;
        this.sparkles.burst(lamp.object.localToWorld(this.tmp.copy(lamp.bulb)), 5, '#ffd27a', 1);
      }
    }
  }

  /** Home with the party ready: after a moment, the finale. */
  private checkParty(dt: number): void {
    const ready =
      this.quests.hasFlag('partyReady') &&
      !this.quests.hasFlag('finaleSeen') &&
      !this.finale.active &&
      !this.dialogue.active &&
      this.inSpots.has('home');
    if (!ready) {
      this.partyIn = -1;
      return;
    }
    if (this.partyIn < 0) this.partyIn = 2.5;
    this.partyIn -= dt;
    if (this.partyIn <= 0) {
      this.partyIn = -1;
      this.carry.presentTo = null;
      this.hud.setPrompt(null);
      this.finale.start();
    }
  }

  private afterFinale(): void {
    this.cocoon.visible = false;
    // Facing the stairs and the garden: off she goes.
    this.host.place(PARTY_SPOTS.yamika.x, PORCH.top + 0.05, PARTY_SPOTS.yamika.z, 0);
    this.lastSafe.copy(this.host.player.position);
    this.refreshGoal();
    this.save();
  }

  /** "Reach" steps: counts once each time she steps into a spot. */
  private checkSpots(feet: THREE.Vector3): void {
    for (const s of SPOTS) {
      const y = groundAt(s.x, s.z, s.y);
      const inside =
        Math.hypot(feet.x - s.x, feet.z - s.z) < s.radius && Math.abs(feet.y - y) < 2.5;
      if (inside && !this.inSpots.has(s.id)) {
        this.inSpots.add(s.id);
        this.questEvent({ type: 'reach', spot: s.id });
      } else if (!inside) this.inSpots.delete(s.id);
    }
  }

  private updateDarkness(dt: number, camera: THREE.Camera): void {
    const dark = this.lantern.darkness;
    const on = this.lantern.on;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const p = this.tmp.copy(this.host.player.renderPosition).setY(this.tmp.y + 0.6);
    p.project(camera);
    this.screen.x = (p.x * 0.5 + 0.5) * w;
    this.screen.y = (-p.y * 0.5 + 0.5) * h;
    const radius = Math.min(w, h) * (on ? 0.4 : 0.2);
    this.hud.setDarkness(dark * (on ? 0.75 : 0.95), this.screen, radius);
    const needLight = this.playing && dark > 0.3 && !on;
    const lampStep = this.quests.activeSteps().some((a) => a.step.step.kind === 'light');
    this.hud.setLanternHint(needLight || (this.playing && lampStep && !on));
    // The first time in the dark without light, she wonders out loud.
    if (needLight && !this.thoughtShown && !this.dialogue.active) {
      this.thoughtShown = true;
      this.thoughtTimer = 3.5;
    }
    if (on) this.thoughtTimer = Math.min(this.thoughtTimer, 0);
    this.thoughtTimer -= dt;
    this.hud.setThought(
      this.thoughtTimer > 0
        ? this.tmp.copy(this.host.player.renderPosition).setY(this.tmp.y + 1.9)
        : null,
      '🏮?',
    );
    // Fog closes in and cools inside dark places.
    const fog = this.host.scene.fog as THREE.FogExp2;
    fog.density = lightingTuning.fogDensity * (1 + dark * 12);
    fog.color.copy(this.fogColor.copy(this.baseFog).lerp(DARK_FOG, dark * 0.85));
  }
}

/** A little twig hook on the porch post with the stick-lantern hanging from it. */
function makeHook(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#7a5434', roughness: 0.85 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.9, 8), wood);
  post.position.y = 0.95;
  post.castShadow = true;
  g.add(post);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.6, 6), wood);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.28, 1.8, 0);
  g.add(arm);
  const jar = new THREE.Group();
  jar.name = 'jar';
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.13, 0.3, 14),
    new THREE.MeshStandardMaterial({
      color: '#ffe7b0',
      emissive: '#ffb347',
      emissiveIntensity: 0.6,
      roughness: 0.2,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.06, 14),
    new THREE.MeshStandardMaterial({ color: '#b08a4a', metalness: 0.6, roughness: 0.4 }),
  );
  lid.position.y = 0.18;
  jar.add(glass, lid);
  jar.position.set(0.5, 1.5, 0);
  g.add(jar);
  return g;
}
