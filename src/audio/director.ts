/**
 * Decides what the garden sounds like right now: music for the time of day (the finale has its
 * own tune), ambience beds mixed by where she is and how late it is, footsteps on the surface
 * under her feet, and a sound for each thing that happens in the game.
 */
import type { EventBus } from '../core/events';
import type { Player } from '../player/player';
import type { TimeOfDay } from '../render/timeOfDay';
import { BRIDGE, PORCH, STAIRS, smoothstep, streamDistance } from '../world/layout';
import { pathDistance } from '../world/terrain';
import { sound } from './engine';
import * as synth from './synth';

export type Surface = 'grass' | 'wood' | 'stone';

/** What she is standing on, from where she is (the world's colliders don't carry materials). */
export function surfaceAt(x: number, y: number, z: number): Surface {
  const onPorch =
    x > PORCH.xMin - 0.3 && x < PORCH.xMax + 0.3 && z > PORCH.zMin - 0.3 && z < PORCH.zMax + 0.3;
  if (onPorch && y > PORCH.top - 1) return 'wood';
  const onStairs =
    x > STAIRS.x - STAIRS.width / 2 - 0.3 &&
    x < STAIRS.x + STAIRS.width / 2 + 0.3 &&
    z > STAIRS.zTop - 0.3 &&
    z < STAIRS.zTop + STAIRS.count * STAIRS.run + 0.3;
  if (onStairs && y > 0.2) return 'wood';
  const onBridge =
    Math.abs(x - BRIDGE.cx) < BRIDGE.halfLength + 0.5 &&
    Math.abs(z - BRIDGE.z) < BRIDGE.width / 2 + 0.4;
  if (onBridge && y > BRIDGE.deckTop - 0.5) return 'wood';
  // The pebble path's soil runs ~1.6 out from its line, blending out by 3.2.
  if (pathDistance(x, z) < 2.4) return 'stone';
  return 'grass';
}

export interface DirectorHost {
  bus: EventBus;
  player: Player;
  timeOfDay: TimeOfDay;
  /** Playing (not on the title screen). */
  playing(): boolean;
  /** The finale film is running. */
  finale(): boolean;
}

export class AudioDirector {
  private lantern: boolean;
  private lastPhase = 0;
  private streak = 0;
  private streakTimer = 0;

  constructor(private readonly host: DirectorHost) {
    this.lantern = host.player.lanternOn;
    const { bus } = host;
    bus.on('star', () => {
      this.streak = this.streakTimer > 0 ? this.streak + 1 : 0;
      this.streakTimer = 6;
      synth.starChime(this.streak);
    });
    bus.on('questStarted', () => synth.questStart());
    // In step with the "Quest complete!" banner.
    bus.on('questDone', () => synth.questJingle(0.25));
    bus.on('pickup', () => sound.play('pickup', { volume: 0.8 }));
    bus.on('deliver', () => {
      sound.play('place', { volume: 0.8 });
      synth.pop(1.2);
    });
    bus.on('lamp', () => synth.lampChime());
    bus.on('revealed', () => synth.sparkle(4, 0.3));

    host.player.events.jump = (kind) => {
      if (kind === 'air') synth.flutter();
      else sound.playOneOf('jump', 2, { volume: 0.5, rate: 1.1 });
    };
    host.player.events.land = (impact, bounced) => {
      if (bounced) synth.boing();
      else if (impact > 4) {
        sound.playOneOf('land', 2, { volume: Math.min(0.8, 0.2 + impact * 0.04) });
      }
    };
  }

  /** She fell in the stream. */
  splash(): void {
    sound.playOneOf('splash', 2, { volume: 0.9 });
  }

  update(dt: number): void {
    const { player, timeOfDay } = this.host;
    this.streakTimer = Math.max(0, this.streakTimer - dt);

    // Music: the time of day's tune; the finale has its own; the title screen is golden.
    const film = this.host.finale();
    const playing = this.host.playing();
    const music = film ? 'music-finale' : !playing ? 'music-golden' : `music-${timeOfDay.name}`;
    sound.loop('music', music, 1, { fade: 4 });

    // Ambience beds.
    const late = timeOfDay.position; // 0 golden … 3 dusk
    const p = player.position;
    const birds = 1 - 0.9 * smoothstep(1.4, 3, late);
    const crickets = smoothstep(1.6, 3, late);
    const stream = smoothstep(26, 3, streamDistance(p.x, p.z));
    const quiet = film ? 0.5 : 1;
    sound.loop('birds', 'amb-birds', 0.55 * birds * quiet, { fade: 3 });
    sound.loop('breeze', 'amb-breeze', 0.35 * quiet, { fade: 3 });
    sound.loop('crickets', 'amb-crickets', 0.6 * crickets * quiet, { fade: 3 });
    // The stream loop is short: a second, slower copy half a loop out hides the repeat.
    sound.loop('stream', 'amb-stream', 0.45 * stream * quiet, { fade: 1 });
    sound.loop('stream2', 'amb-stream', 0.35 * stream * quiet, {
      fade: 1,
      rate: 0.91,
      offset: 0.5,
    });

    // Lantern (no click when a save restores it, or when the film lights it for her).
    if (player.lanternOn !== this.lantern) {
      this.lantern = player.lanternOn;
      if (playing && !film) {
        sound.play('lantern-click', { volume: 0.5 });
        synth.lantern(this.lantern);
      }
    }

    // Footsteps: two per stride, on the beat of her walk/run animation.
    const phase = player.avatar.stridePhase;
    const speed = Math.hypot(player.velocity.x, player.velocity.z);
    if (player.grounded && speed > 0.6 && playing && !film) {
      const crossed =
        (this.lastPhase > phase && phase < 0.5) || (this.lastPhase < 0.5 && phase >= 0.5);
      if (crossed) {
        const surface = surfaceAt(p.x, p.y, p.z);
        const run = Math.min(1, speed / 7);
        sound.playOneOf(`step-${surface}`, 5, {
          volume: (surface === 'grass' ? 0.35 : 0.45) * (0.6 + 0.4 * run),
          rate: 0.95 + Math.random() * 0.1,
        });
      }
    }
    this.lastPhase = phase;
  }
}
