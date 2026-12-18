/**
 * Wires the gameplay systems together: interaction, carrying, lantern and dark places,
 * dialogue, quests, stars, critters, the HUD, and saving. game.ts owns the loop and calls
 * update() once per rendered frame.
 */
import * as THREE from 'three';
import { EventBus } from '../core/events';
import type { InputFrame } from '../core/input';
import type { Physics } from '../core/physics';
import { defaultStorage, newSave, SaveSlot, type SaveData } from '../core/save';
import { DECORATIONS, STARS_PER_DECORATION } from '../content/decor';
import { NPCS } from '../content/npcs';
import { QUESTS } from '../content/quests';
import { DARK_ZONES, ITEMS, STARS, TRAILS } from '../content/world';
import type { Player } from '../player/player';
import { lightingTuning } from '../render/lighting';
import { Dialogue } from '../ui/dialogue';
import { Hud } from '../ui/hud';
import { Snail } from '../world/critters/snail';
import { SNAIL_SPOT, streamDistance, WORLD } from '../world/layout';
import { CarrySystem } from './carry';
import { InteractionSystem } from './interaction';
import { LanternSystem } from './lantern';
import { QuestEngine, type QuestEvent, type QuestUpdate } from './quests';
import { Sparkles } from './sparkles';
import { StarSystem } from './stars';

const AUTOSAVE_INTERVAL = 20;
const SAFE_STREAM_DISTANCE = WORLD.channelOuter * WORLD.maxWidthScale + 1.5;
/** Where Mr. Snail moves once he can see again: off the path, towards the east. */
const SNAIL_HAPPY_SPOT = { x: SNAIL_SPOT.x + 6, z: SNAIL_SPOT.z - 3 };
const DARK_FOG = new THREE.Color('#1c1626');

export interface GameplayHost {
  scene: THREE.Scene;
  physics: Physics;
  player: Player;
  camera(): THREE.PerspectiveCamera;
  /** Moves her (and snaps the camera, resets respawn history). */
  place(x: number, y: number, z: number, facing: number): void;
  /** Where a new game starts. */
  newGamePosition(): SaveData['player'];
  touch: boolean;
  debug: boolean;
}

interface Critter {
  id: string;
  /** Talk/prompt position (ground, in front of them). */
  talkPoint: THREE.Vector3;
  /** Head top for bubbles and "!" markers. */
  headTop: THREE.Vector3;
  /** Where the interact prompt floats (kept above the head by update()). */
  promptAt: THREE.Vector3;
  update(dt: number, time: number, yamika: THREE.Vector3): void;
}

export class Gameplay {
  readonly bus = new EventBus();
  readonly quests = new QuestEngine(QUESTS);
  readonly slot = new SaveSlot(defaultStorage());
  readonly hud: Hud;
  readonly dialogue = new Dialogue();
  readonly sparkles = new Sparkles();
  readonly interaction = new InteractionSystem();
  readonly lantern = new LanternSystem(DARK_ZONES);
  readonly carry: CarrySystem;
  readonly stars: StarSystem;
  readonly snail: Snail;
  private readonly critters: Critter[] = [];

  /** False until the title screen is dismissed. */
  playing = false;
  private decorations: string[] = [];
  private thoughtShown = false;
  /** Seconds the interact prompt stays hidden (right after a hand-over). */
  private promptCooldown = 0;
  private thoughtTimer = 0;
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
    this.baseFog = (host.scene.fog as THREE.FogExp2).color.clone();

    const player = host.player;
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

    this.snail = new Snail(host.physics, SNAIL_SPOT.x, SNAIL_SPOT.z, SNAIL_SPOT.facing);
    host.scene.add(this.snail.root);
    this.carry.setAnchor('snail', this.snail.glassesAnchor);
    this.carry.onPlaced = (_item, target) => {
      if (target === 'snail') this.snail.hop();
    };
    this.addCritter({
      id: 'snail',
      talkPoint: this.snail.talkPoint,
      headTop: this.snail.headTop,
      promptAt: new THREE.Vector3(),
      update: (dt, t, y) => this.snail.update(dt, t, y),
    });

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

  private addCritter(c: Critter): void {
    this.critters.push(c);
    this.interaction.add({
      id: `npc:${c.id}`,
      position: c.talkPoint,
      radius: 3.4,
      promptHeight: 0,
      // Above the head, never over the face.
      promptAt: c.promptAt,
      priority: 0.5,
      icon: () => this.giveIcon(c.id) ?? '💬',
      action: () => this.talk(c),
    });
  }

  /** The carried item's icon if handing it to this critter is the current quest step. */
  private giveIcon(npc: string): string | null {
    const held = this.carry.carriedId;
    if (!held) return null;
    const wanted =
      this.quests
        .activeSteps()
        .some(
          ({ step: { step } }) => step.kind === 'bring' && step.to === npc && step.item === held,
        ) ||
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
    return !this.playing || this.dialogue.active;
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
    this.playing = true;
    this.hud.setVisible(true);
    this.refreshGoal();
    if (!save) this.save();
  }

  private restore(d: SaveData): void {
    this.quests.state = new QuestEngine(QUESTS, d.quests).state;
    this.decorations = [...d.decorations];
    this.playTime = d.playTime;
    const revealed = new Set(d.revealed);
    this.carry.restore(d.items, revealed);
    this.stars.restore(d.stars, d.revealed, this.quests.state.flags);
    this.hud.setStars(this.stars.count);
    for (const f of this.quests.state.flags) this.applyFlag(f, true);
    if (!this.quests.hasFlag('snailHappy')) this.snail.slideTo(SNAIL_SPOT.x, SNAIL_SPOT.z, true);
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

  private talk(c: Critter): void {
    const npc = NPCS[c.id];
    if (!npc) return;
    const player = this.host.player;
    // What she holds counts for "pick up" steps (ctx.held), e.g. found before being asked.
    const held = this.carry.carriedId;
    const conv = npc.talk(this.talkContext());
    player.faceTowards(c.talkPoint.x, c.talkPoint.z);
    player.avatar.lookTarget = c.headTop;
    this.hud.setPrompt(null);
    let given = false;
    let rewarded = false;
    const give = () => {
      if (given || !conv.give) return;
      given = true;
      this.carry.give(conv.give, c.id);
      this.promptCooldown = 2;
    };
    const reward = () => {
      if (rewarded) return;
      rewarded = true;
      // All of a conversation's events count together, so "started" and "done" in one chat
      // show just the "Quest complete!" banner.
      const updates = (conv.events ?? []).flatMap((e) => this.questUpdates(e, held));
      this.applyUpdates(updates);
    };
    this.dialogue.open(
      npc.name,
      conv.lines,
      c.headTop,
      () => {
        give();
        reward();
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
    if (updates.length) {
      this.refreshGoal();
      this.queueSave(0.1);
    }
  }

  private applyFlag(flag: string, instant: boolean): void {
    this.stars.onFlag(flag, instant);
    // New stars popped in: nudge the counter so she links them to collecting.
    if (!instant) this.hud.setStars(this.stars.count, true);
    if (flag === 'snailHappy') this.snail.slideTo(SNAIL_HAPPY_SPOT.x, SNAIL_HAPPY_SPOT.z, instant);
  }

  private refreshGoal(): void {
    const active = this.quests.activeSteps()[0];
    if (active) {
      this.hud.setGoal({ icon: active.step.icon, text: active.step.goal });
      return;
    }
    const offered = this.quests.quests.find((q) => this.quests.isAvailable(q.id));
    if (offered) {
      const s = offered.steps[0];
      this.hud.setGoal({ icon: s.icon, text: s.goal });
      return;
    }
    this.hud.setGoal({ icon: '⭐', text: 'Explore and find stars' });
  }

  // ── stars ──

  private onStar(total: number): void {
    this.hud.setStars(total, true);
    const unlocked = Math.floor(total / STARS_PER_DECORATION);
    while (this.decorations.length < unlocked && this.decorations.length < DECORATIONS.length) {
      const d = DECORATIONS[this.decorations.length];
      this.decorations.push(d.id);
      this.hud.showBanner(`${d.icon} ${d.name}`, 'New treehouse decoration!');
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
      c.update(dt, time, feet);
      c.promptAt.copy(c.headTop).setY(c.headTop.y + 0.7);
    }
    this.carry.update(dt, time);
    this.sparkles.update(dt);

    if (this.playing) {
      this.playTime += dt;
      this.stars.update(dt, time, feet, camera);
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
      } else {
        this.promptCooldown -= dt;
        const target =
          this.promptCooldown > 0 ? null : this.interaction.update(feet, player.facingAngle);
        // Holding the wanted item near the critter: she holds it out towards them.
        const critter = this.critters.find((c) => target?.id === `npc:${c.id}`);
        this.carry.presentTo = critter && this.giveIcon(critter.id) ? critter.headTop : null;
        this.hud.setPrompt(target ? this.interaction.promptAt : null, target?.icon() ?? '✋');
        this.hud.setCarryHint(this.carry.carried !== null);
        player.avatar.lookTarget = target ? this.interaction.promptAt : null;
        if (frame.interactPressed) {
          if (!this.interaction.interact() && this.carry.carried) this.carry.drop();
        }
      }

      // "!" over critters with a quest to give.
      for (const c of this.critters) {
        // Hidden while her prompt is on them: one marker at a time over a head.
        const offering =
          this.quests.offeredBy(c.id) !== undefined &&
          !this.dialogue.active &&
          this.interaction.current?.id !== `npc:${c.id}`;
        this.hud.setOffer(c.id, offering ? c.promptAt : null);
      }

      this.sinceSave += dt;
      if (this.saveQueued >= 0) {
        this.saveQueued -= dt;
        if (this.saveQueued < 0) this.save();
      } else if (this.sinceSave > AUTOSAVE_INTERVAL) {
        this.save();
      }
    }

    // Touch buttons only while she can use them (not on the title or in a conversation).
    document.body.classList.toggle('tt-modal', this.blocksInput);
    this.updateDarkness(dt, camera);
    this.hud.update(dt, camera);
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
    this.hud.setLanternHint(needLight);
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
