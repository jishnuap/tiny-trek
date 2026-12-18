/**
 * The 🔊 button under the star counter: opens two big sliders (Music, Sounds). Volumes are
 * remembered on this device. The icon shows 🔇 when both are off.
 */
import { sound } from '../audio/engine';
import './soundMenu.css';

export class SoundMenu {
  private readonly button: HTMLButtonElement;
  private readonly panel: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.button = document.createElement('button');
    this.button.className = 'tt-sound-btn';
    this.button.setAttribute('aria-label', 'Sound');
    this.panel = document.createElement('div');
    this.panel.className = 'tt-sound-panel';
    this.panel.hidden = true;
    this.panel.innerHTML = `
      <label class="tt-sound-row"><span>🎵</span>
        <input type="range" min="0" max="1" step="0.05" data-k="music" aria-label="Music"></label>
      <label class="tt-sound-row"><span>🔊</span>
        <input type="range" min="0" max="1" step="0.05" data-k="sounds" aria-label="Sounds"></label>`;
    parent.append(this.button, this.panel);

    for (const input of this.panel.querySelectorAll<HTMLInputElement>('input')) {
      const k = input.dataset.k as 'music' | 'sounds';
      input.value = String(sound.volumes[k]);
      input.addEventListener('input', () => {
        sound.setVolumes({ [k]: Number(input.value) });
        this.refreshIcon();
      });
      // A tick so she hears how loud the sounds are.
      if (k === 'sounds') input.addEventListener('change', () => sound.play('ui-next'));
    }
    this.button.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.unlock();
      this.panel.hidden = !this.panel.hidden;
      sound.play('ui-tap');
    });
    // Tapping anywhere else closes it.
    window.addEventListener(
      'pointerdown',
      (e) => {
        const t = e.target as Node;
        if (!this.panel.hidden && !this.panel.contains(t) && !this.button.contains(t)) {
          this.panel.hidden = true;
        }
      },
      { capture: true },
    );
    // Keep game keys (jump on Space, arrows) away from a focused slider.
    this.panel.addEventListener('keydown', (e) => e.stopPropagation());
    this.refreshIcon();
  }

  private refreshIcon(): void {
    const { music, sounds } = sound.volumes;
    this.button.textContent = music === 0 && sounds === 0 ? '🔇' : '🔊';
  }
}
