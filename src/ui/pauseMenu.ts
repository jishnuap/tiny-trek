/**
 * The pause button (under the star counter) and its card: carry on, music and sound sliders,
 * left-handed buttons, picture quality, and back to the title. While it's open the game
 * stands still (core/game.ts asks `open` every frame). Escape or P does the same on a keyboard.
 */
import { sound } from '../audio/engine';
import { PICTURES, type Picture, type Settings } from '../core/settings';
import './pauseMenu.css';

const PICTURE_LABEL: Record<Picture, string> = { auto: 'Auto', pretty: 'Pretty', fast: 'Fast' };

/** Taps this soon after opening (ms) don't count. */
const OPEN_GRACE = 500;

export interface PauseHost {
  settings: Settings;
  touch: boolean;
  /** False on the title screen and during the finale film. */
  canPause(): boolean;
  onPause(): void;
  onResume(): void;
  /** Save and go back to the title screen. */
  toTitle(): void;
}

export class PauseMenu {
  private readonly button = document.createElement('button');
  private readonly root = document.createElement('div');
  private openedAt = 0;

  constructor(private readonly host: PauseHost) {
    this.button.className = 'tt-pause-btn';
    this.button.setAttribute('aria-label', 'Pause');
    this.button.innerHTML =
      '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/></svg>';
    this.button.hidden = true;

    this.root.className = 'tt-pause';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Paused');
    this.root.innerHTML = `
      <div class="tt-pause-card">
        <h2>Time for a rest</h2>
        <button class="tt-pause-go" data-do="resume">▶ Keep playing</button>
        <label class="tt-row"><span class="tt-row-icon">🎵</span><span class="tt-row-name">Music</span>
          <input type="range" min="0" max="1" step="0.05" data-k="music" aria-label="Music"></label>
        <label class="tt-row"><span class="tt-row-icon">🔊</span><span class="tt-row-name">Sounds</span>
          <input type="range" min="0" max="1" step="0.05" data-k="sounds" aria-label="Sounds"></label>
        <div class="tt-row"${host.touch ? '' : ' hidden'}><span class="tt-row-icon">✋</span><span class="tt-row-name">Buttons</span>
          <div class="tt-choice" data-choice="hand">
            <button data-v="left">Left side</button><button data-v="right">Right side</button>
          </div></div>
        <div class="tt-row"><span class="tt-row-icon">🖼️</span><span class="tt-row-name">Picture</span>
          <div class="tt-choice" data-choice="picture">
            ${PICTURES.map((p) => `<button data-v="${p}">${PICTURE_LABEL[p]}</button>`).join('')}
          </div></div>
        <button class="tt-pause-title" data-do="title">🏠 Save and stop</button>
      </div>`;
    document.body.append(this.button, this.root);

    // On touch-down, like the other game buttons: iPads send no click for a second finger
    // while her thumb is on the joystick. (The click is for keyboards and screen readers.)
    this.button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.pause();
    });
    this.button.addEventListener('click', () => this.pause());
    this.root.addEventListener('click', this.onClick);
    for (const input of this.root.querySelectorAll<HTMLInputElement>('input')) {
      const k = input.dataset.k as 'music' | 'sounds';
      input.value = String(sound.volumes[k]);
      input.addEventListener('input', () => sound.setVolumes({ [k]: Number(input.value) }));
      // A tick so she hears how loud the sounds are.
      if (k === 'sounds') input.addEventListener('change', () => sound.play('ui-next'));
    }
    window.addEventListener('keydown', (e) => {
      if (e.repeat || (e.code !== 'Escape' && e.code !== 'KeyP')) return;
      if (this.open) this.resume();
      else this.pause();
    });
    host.settings.watch(() => this.refresh());
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** Shows the button only while pausing makes sense (called every frame). */
  update(): void {
    const hidden = !this.host.canPause();
    if (this.button.hidden !== hidden) this.button.hidden = hidden;
  }

  pause(): void {
    if (this.open || !this.host.canPause()) return;
    sound.unlock();
    sound.play('ui-open');
    this.root.hidden = false;
    this.openedAt = performance.now();
    this.host.onPause();
  }

  resume(): void {
    if (!this.open) return;
    sound.play('ui-tap');
    // Let go of a focused slider or button, so Space jumps again instead of pressing it.
    (document.activeElement as HTMLElement | null)?.blur();
    this.root.hidden = true;
    this.host.onResume();
  }

  private readonly onClick = (e: MouseEvent) => {
    // The rest of the tap (or double tap) that opened the card.
    if (performance.now() - this.openedAt < OPEN_GRACE) return;
    const b = (e.target as Element).closest('button');
    // Tapping beside the card carries on too.
    if (!b) {
      if (e.target === this.root) this.resume();
      return;
    }
    if (b.dataset.do === 'resume') this.resume();
    else if (b.dataset.do === 'title') this.host.toTitle();
    else {
      sound.play('ui-tap');
      const choice = b.closest<HTMLElement>('.tt-choice')?.dataset.choice;
      if (choice === 'hand') this.host.settings.set({ leftHanded: b.dataset.v === 'left' });
      if (choice === 'picture') this.host.settings.set({ picture: b.dataset.v as Picture });
    }
  };

  private refresh(): void {
    const { leftHanded, picture } = this.host.settings.data;
    const on: Record<string, string> = { hand: leftHanded ? 'left' : 'right', picture };
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.tt-choice button')) {
      const picked = on[b.closest<HTMLElement>('.tt-choice')!.dataset.choice!] === b.dataset.v;
      b.setAttribute('aria-pressed', String(picked));
    }
    document.body.classList.toggle('tt-lefty', leftHanded);
  }
}
