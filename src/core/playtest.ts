/**
 * ?debug helpers for scripted playtests and critic captures (window.tinyTrek.pt).
 * They drive the game through real input events and step time with tinyTrek.run(), so they
 * work even when the tab is in the background.
 */
import type { Player } from '../player/player';
import type { FollowCamera } from '../player/camera';
import type { Gameplay } from '../systems/gameplay';

export function playtestHelpers(h: {
  run(seconds: number): void;
  player: Player;
  follow: FollowCamera;
  gameplay: Gameplay;
}) {
  const key = (code: string, type: 'keydown' | 'keyup') =>
    window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  const pt = {
    key,
    /** Taps a key (E interact, F lantern, Space jump). */
    press(code: string) {
      key(code, 'keydown');
      h.run(0.05);
      key(code, 'keyup');
      h.run(0.05);
    },
    /** Holds a key for `seconds` of game time. */
    hold(code: string, seconds: number) {
      key(code, 'keydown');
      h.run(seconds);
      key(code, 'keyup');
    },
    /** Puts her on the ground at (x, z) facing `facing`, camera behind her. */
    go(x: number, z: number, facing: number) {
      h.player.teleport(x, 0, z, facing);
      h.run(0.05);
      h.player.teleport(x, h.player.position.y, z, facing);
      h.follow.snap(h.player.position, facing);
      h.run(0.6);
    },
    /** Stands her `dist` in front of a critter, facing it. */
    toCritter(id: 'snail', dist = 1.2) {
      const s = h.gameplay.snail;
      const f = s.root.rotation.y;
      const tp = s.talkPoint;
      pt.go(tp.x + Math.sin(f) * dist, tp.z + Math.cos(f) * dist, f + Math.PI);
      void id;
    },
    /** Taps through the open conversation. */
    talkAll() {
      for (let i = 0; i < 20 && h.gameplay.dialogue.active; i++) {
        document
          .querySelector('.tt-dialogue')
          ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        h.run(0.45);
      }
    },
    /** Hides the debug panel and readout, for clean captures. */
    clean() {
      const st = document.createElement('style');
      st.textContent = '#hud,.lil-gui{display:none!important}';
      document.head.appendChild(st);
      document.querySelector('.tt-hud')?.classList.remove('tt-debug');
    },
  };
  return pt;
}
