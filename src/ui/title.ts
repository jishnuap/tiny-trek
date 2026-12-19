/**
 * Storybook title card over the live world. "Continue" when there's a save; starting over
 * when a save exists needs a second tap, so a stray touch can't wipe her progress.
 */
import './title.css';
import { sound } from '../audio/engine';

export interface TitleChoice {
  mode: 'continue' | 'new';
}

export function showTitle(opts: {
  hasSave: boolean;
  stars?: number;
  /** Resolves true once the game is stored on the device. */
  offline?: Promise<boolean>;
}): Promise<TitleChoice> {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'tt-title';
    root.innerHTML = `
      <div class="tt-title-card">
        <h1>Tiny <span>Trek</span></h1>
        <p class="tt-title-sub">A little explorer in a big garden</p>
        <div class="tt-title-buttons"></div>
        <p class="tt-title-offline" aria-live="polite"></p>
      </div>`;
    void opts.offline?.then((ready) => {
      if (ready) root.querySelector('.tt-title-offline')!.textContent = '✓ Works without Wi-Fi';
    });
    const buttons = root.querySelector<HTMLDivElement>('.tt-title-buttons')!;

    const finish = (mode: TitleChoice['mode']) => {
      root.classList.add('leaving');
      window.setTimeout(() => root.remove(), 450);
      resolve({ mode });
    };

    const button = (label: string, cls: string, onTap: (b: HTMLButtonElement) => void) => {
      const b = document.createElement('button');
      b.className = `tt-title-btn ${cls}`;
      b.innerHTML = label;
      b.addEventListener('click', () => {
        sound.unlock();
        sound.play('ui-tap');
        onTap(b);
      });
      buttons.appendChild(b);
      return b;
    };

    if (opts.hasSave) {
      const stars = opts.stars ? `<small>⭐ ${opts.stars}</small>` : '';
      button(`▶ Continue ${stars}`, 'primary', () => finish('continue'));
      let armed = false;
      button('New adventure', 'secondary', (b) => {
        if (armed) {
          finish('new');
          return;
        }
        armed = true;
        b.classList.add('armed');
        b.textContent = 'Start over? Tap again';
        window.setTimeout(() => {
          armed = false;
          b.classList.remove('armed');
          b.textContent = 'New adventure';
        }, 3500);
      });
    } else {
      button('▶ Play', 'primary', () => finish('new'));
    }

    document.body.appendChild(root);
  });
}
