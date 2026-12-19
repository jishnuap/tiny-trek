/**
 * The finale: that evening, everyone comes to a party on the treehouse porch; Clementine's
 * cocoon hatches into a butterfly; then the storybook page, and free roam with the party up.
 * Runs on game time (dt), so it can be stepped in tests and scripted playtests.
 */
import * as THREE from 'three';
import type { Critter } from '../world/critters/critter';
import { Butterfly } from '../world/critters/butterfly';
import { PORCH } from '../world/layout';
import { PARTY_SPOTS, PartySet, partyFacing } from '../world/props/party';
import type { Player } from '../player/player';
import type { Sparkles } from './sparkles';
import { Storybook, type StoryStats } from '../ui/storybook';
import * as synth from '../audio/synth';
import { sound } from '../audio/engine';

export interface FinaleHost {
  player: Player;
  critter(id: string): Critter | undefined;
  sparkles: Sparkles;
  /** Moves her (and snaps the follow camera). */
  place(x: number, y: number, z: number, facing: number): void;
  /** Switches rendering to a film camera (or back to the follow camera). */
  cinematic(on: boolean): THREE.PerspectiveCamera;
  stats(): StoryStats;
  /** The storybook page is up: the finale counts as seen (a reload won't replay it). */
  seen(): void;
  /** Called once she closes the storybook page: back to play. */
  done(): void;
}

const TOP = PORCH.top;
const CONFETTI = ['#ff7a7a', '#ffd27a', '#8be38b', '#7ac4ff', '#d49bff'];

/** Beats of the finale, in seconds from the start. */
const T = {
  dark: 1.2, // faded to black: set the party up
  light: 3.4, // fading back in
  party: 4.2, // "Party time!"
  wake: 10, // cocoon starts to wiggle
  hatch: 13.5, // butterfly!
  land: 18.5, // she lands on Yamika's hat
  out: 23, // fade out
  page: 24.2, // storybook page
};

export class Finale {
  readonly party = new PartySet();
  readonly butterfly = new Butterfly(1.4);
  private readonly book = new Storybook();
  private t = -1;
  private cam: THREE.PerspectiveCamera | null = null;
  private readonly look = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private hops = 0;
  private bursts = 0;
  private pageShown = false;
  /** The film camera's first frame cuts straight to its spot (no sweep). */
  private cut = true;

  constructor(
    private readonly host: FinaleHost,
    scene: THREE.Scene,
  ) {
    scene.add(this.party.group, this.butterfly.root);
  }

  get active(): boolean {
    return this.t >= 0;
  }

  start(): void {
    if (this.active) return;
    this.t = 0;
    this.hops = 0;
    this.bursts = 0;
    this.pageShown = false;
    this.cut = true;
  }

  /** The party as it stays after the finale (and on loading a save from after it). */
  setUp(): void {
    this.party.group.visible = true;
    this.party.cocoon.visible = false;
    for (const id of Object.keys(PARTY_SPOTS)) {
      if (id === 'yamika') continue;
      const s = PARTY_SPOTS[id];
      this.host.critter(id)?.slideTo(s.x, s.z, true, partyFacing(id), TOP);
    }
    this.butterfly.root.visible = true;
    this.butterfly.setTiny(false);
    this.butterfly.place(this.tmp.set(-100, TOP + 3, -104));
    this.butterfly.circle(this.tmp.set(-100, TOP, -104.5), 3.2, 3);
  }

  /** Back to before the party (new game / older save). */
  reset(): void {
    // The page's own close would call done(); drop the run first so it doesn't.
    this.t = -1;
    this.pageShown = false;
    this.cut = true;
    this.book.clear();
    if (this.cam) {
      this.host.cinematic(false);
      this.cam = null;
    }
    this.butterfly.setTiny(false);
    this.party.group.visible = false;
    this.butterfly.root.visible = false;
  }

  update(dt: number, time: number, night: number): void {
    this.party.update(dt, time, night);
    this.butterfly.update(dt, time);
    if (!this.active) return;
    const prev = this.t;
    // The page waits for her tap; time stops there.
    if (!(this.pageShown && this.t >= T.page)) this.t += dt;
    const t = this.t;
    const at = (beat: number) => prev < beat && t >= beat;

    // Fades.
    if (t < T.dark) this.book.setFade(t / T.dark);
    else if (t < T.light) this.book.setFade(1);
    else if (t < T.light + 1) this.book.setFade(1 - (t - T.light));
    else if (t < T.out) this.book.setFade(0);
    else this.book.setFade(Math.min(0.6, (t - T.out) * 0.6));

    if (at(T.dark)) this.setUpParty();
    if (at(T.dark + 0.4)) this.book.caption('That evening…');
    if (at(T.light + 0.6)) this.book.caption(null);
    if (at(T.party)) {
      this.book.caption('🎉 Party time at the treehouse!');
      this.host.player.avatar.play('celebrate');
    }
    // Everyone hops in turn, with confetti.
    if (t >= T.party && t < T.wake) {
      const ids = ['frog', 'ladybug', 'snail', 'glowworm', 'bee'];
      while (this.hops < Math.floor((t - T.party) / 0.55) && this.hops < 12) {
        const c = this.host.critter(ids[this.hops % ids.length]);
        c?.hop();
        if (c) {
          this.confetti(c.headTop, 14);
          synth.chirp(ids[this.hops % ids.length]);
        }
        this.hops++;
      }
    }
    if (at(T.wake - 0.8)) this.book.caption(null);
    if (at(T.wake)) {
      this.book.caption('Look! Clementine is waking up…');
      synth.pop(0.6);
    }
    if (at(T.wake + 1.4) || at(T.wake + 2.4)) synth.pop(0.7);
    if (t >= T.wake && t < T.hatch) this.party.setWiggle((t - T.wake) / (T.hatch - T.wake));
    if (at(T.hatch)) this.hatch();
    if (at(T.hatch + 1.6)) this.book.caption('🦋 Clementine is a butterfly!');
    if (at(T.land)) {
      this.book.caption('Clementine landed on your hat! 🦋');
      const head = this.host.player.renderPosition;
      // Small enough to sit on her hat, not to look like her own wings.
      this.butterfly.setScale(0.55);
      this.butterfly.settle(this.tmp.set(head.x, head.y + 1.15, head.z));
      synth.chirp('butterfly');
    }
    if (at(T.out - 0.6)) this.book.caption(null);
    if (at(T.land + 1.2)) {
      this.host.player.avatar.play('celebrate');
      for (const id of Object.keys(PARTY_SPOTS)) this.host.critter(id)?.hop();
      synth.questJingle();
    }
    // Sparkle "fireworks" over the porch at the end.
    if (t >= T.land + 0.8 && t < T.out) {
      while (this.bursts < Math.floor((t - T.land - 0.8) / 0.45)) {
        synth.sparkle(3, 0.15);
        const a = this.bursts * 2.4;
        this.host.sparkles.burst(
          this.tmp.set(
            -100 + Math.cos(a) * 5,
            TOP + 9 + (this.bursts % 3) * 1.5,
            -105 + Math.sin(a) * 3,
          ),
          40,
          CONFETTI[this.bursts % CONFETTI.length],
          5,
        );
        this.bursts++;
      }
    }
    if (t >= T.page && !this.pageShown) {
      this.pageShown = true;
      this.host.seen();
      sound.play('ui-page');
      void this.book.showEnd(this.host.stats()).then(() => this.finish());
    }

    this.updateCamera(t, dt);
  }

  private setUpParty(): void {
    this.setUp();
    // During the party the cocoon is on the table, and the butterfly isn't out yet.
    this.party.cocoon.visible = true;
    this.party.setWiggle(0);
    // Drawn (tiny, inside the cocoon) from the start, so it doesn't hitch when it hatches.
    this.butterfly.root.visible = true;
    this.butterfly.setTiny(true);
    const inCocoon = this.party.cocoon.getWorldPosition(this.tmp);
    this.butterfly.place(inCocoon);
    this.butterfly.settle(inCocoon);
    const y = PARTY_SPOTS.yamika;
    this.host.place(y.x, TOP + 0.05, y.z, 0);
    const p = this.host.player;
    if (!p.lanternOn && p.hasLantern) {
      p.lanternOn = true;
      p.avatar.setLantern(true);
    }
    this.cam = this.host.cinematic(true);
  }

  private hatch(): void {
    this.party.setWiggle(0);
    const at = this.party.cocoon.getWorldPosition(this.tmp);
    this.party.cocoon.visible = false;
    this.host.sparkles.burst(at, 50, '#fff4d6', 3);
    synth.sparkle(12, 0.9);
    this.confetti(at, 30);
    this.butterfly.root.visible = true;
    this.butterfly.setTiny(false);
    this.butterfly.place(at);
    this.butterfly.circle(new THREE.Vector3(-100, TOP, -104.5), 2.6, 3.4);
  }

  private confetti(at: THREE.Vector3, n: number): void {
    const c = CONFETTI[Math.floor(Math.random() * CONFETTI.length)];
    this.host.sparkles.burst(this.tmp.copy(at).setY(at.y + 0.3), n, c, 3);
  }

  private updateCamera(t: number, dt: number): void {
    const cam = this.cam;
    if (!cam || t < T.dark) return;
    const cx = -100;
    const cz = -104.5;
    if (t < T.wake) {
      // Wide, from the front, slowly swinging round the porch.
      const k = (t - T.dark) / (T.wake - T.dark);
      const a = -0.5 + k * 0.7;
      // Above the front rail, but looking in under the fairy lights, so neither hides her.
      this.camPos.set(cx + Math.sin(a) * 9, TOP + 4.2, cz + Math.cos(a) * 9);
      this.look.set(cx, TOP + 1.2, cz);
    } else if (t < T.hatch + 1.2) {
      // In close on the cocoon.
      const c = this.party.cocoon.getWorldPosition(this.tmp);
      const k = Math.min(1, (t - T.wake) / 2.5);
      this.camPos.set(c.x + 3.2 - k * 0.8, c.y + 1.2, c.z + 4.2 - k * 1.2);
      this.look.copy(c);
    } else if (t < T.land) {
      // Follow the butterfly up, a little further back.
      const b = this.butterfly.root.position;
      this.camPos.set(cx + 3, TOP + 4.2, cz + 8.5);
      this.look.copy(b);
    } else {
      // The whole party, under the fairy lights and the sparkles.
      const k = Math.min(1, (t - T.land) / 4);
      this.camPos.set(cx - 2 + k * 2, TOP + 4.2 - k * 0.4, cz + 9 + k * 1.5);
      this.look.set(cx, TOP + 1.5 + k, cz);
    }
    // Ease the camera so cuts feel like gentle moves.
    cam.position.lerp(this.camPos, this.cut ? 1 : 1 - Math.exp(-3.6 * dt));
    // The aim eases too, so beat changes don't jolt.
    this.aim.lerp(this.look, this.cut ? 1 : 1 - Math.exp(-5 * dt));
    this.cut = false;
    cam.lookAt(this.aim);
  }

  private finish(): void {
    // Reset (a reload) already ended this run.
    if (!this.active) return;
    this.book.setFade(0);
    this.book.caption(null);
    this.t = -1;
    this.host.cinematic(false);
    this.cam = null;
    this.butterfly.setTiny(false);
    // Clementine flutters round the porch from now on.
    this.butterfly.circle(new THREE.Vector3(-100, TOP, -104.5), 3.2, 3);
    this.host.done();
  }
}
