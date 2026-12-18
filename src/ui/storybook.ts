/**
 * Finale overlay: a fade to black (or back), a storybook caption across the bottom, and the
 * "The End" storybook page with who she met and what she found.
 */
import './storybook.css';
import { sound } from '../audio/engine';

export interface StoryStats {
  stars: number;
  totalStars: number;
  decorations: number;
  totalDecorations: number;
}

const FRIENDS: readonly [string, string][] = [
  ['🐌', 'Mr. Snail'],
  ['🐸', 'Pip'],
  ['🐞', 'Dottie'],
  ['🐝', 'Bumble'],
  ['🦋', 'Clementine'],
  ['✨', 'Lumi'],
];

export class Storybook {
  private readonly fadeEl: HTMLDivElement;
  private readonly captionEl: HTMLDivElement;
  private page: HTMLDivElement | null = null;

  constructor() {
    this.fadeEl = document.createElement('div');
    this.fadeEl.className = 'tt-fade';
    this.captionEl = document.createElement('div');
    this.captionEl.className = 'tt-caption';
    document.body.append(this.fadeEl, this.captionEl);
  }

  /** 0 = clear, 1 = black. */
  setFade(amount: number): void {
    this.fadeEl.style.opacity = String(amount);
    this.fadeEl.style.pointerEvents = amount > 0.01 ? 'auto' : 'none';
  }

  caption(text: string | null): void {
    if (text) this.captionEl.textContent = text;
    this.captionEl.classList.toggle('show', text !== null);
  }

  get pageOpen(): boolean {
    return this.page !== null;
  }

  /** Takes everything off the screen at once (page, caption, fade). */
  clear(): void {
    this.closePage?.();
    this.caption(null);
    this.setFade(0);
  }

  private closePage: (() => void) | null = null;

  /** Shows the storybook page; resolves when she taps "Keep exploring". */
  showEnd(stats: StoryStats): Promise<void> {
    return new Promise((resolve) => {
      const page = document.createElement('div');
      page.className = 'tt-story';
      const all = stats.stars >= stats.totalStars;
      page.innerHTML = `
        <div class="tt-story-page">
          <p class="tt-story-kicker">The End</p>
          <h1>Yamika's <span>Tiny Trek</span></h1>
          <p class="tt-story-line">A little explorer helped all her garden friends,
            and they had a party under the fairy lights.</p>
          <div class="tt-story-friends">
            ${FRIENDS.map(([i, n]) => `<div><b>${i}</b><small>${n}</small></div>`).join('')}
          </div>
          <div class="tt-story-stats">
            <span>🤝 You helped ${FRIENDS.length} friends</span>
            ${stats.stars > 0 ? `<span>⭐ You found ${stats.stars} ${stats.stars === 1 ? 'star' : 'stars'}</span>` : ''}
            ${stats.decorations > 0 ? `<span>🏡 ${stats.decorations} treehouse ${stats.decorations === 1 ? 'treasure' : 'treasures'}</span>` : ''}
          </div>
          <p class="tt-story-hint">${
            all ? 'You found every star! 🌟' : 'More stars are hiding in the garden!'
          }</p>
          <p class="tt-story-made">Made with love, just for Yamika</p>
          <p class="tt-story-thanks">Music by Juhani Junkala · Sounds by Kenney, rubberduck,
            Spring Spring, TinyWorlds and Wolfgang_ (thank you!)</p>
          <button class="tt-title-btn tt-story-btn">Keep exploring ▶</button>
        </div>`;
      document.body.appendChild(page);
      this.page = page;
      const btn = page.querySelector('button')!;
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        sound.play('ui-tap');
        window.removeEventListener('keydown', onKey, { capture: true });
        this.closePage = null;
        page.classList.add('leaving');
        window.setTimeout(() => page.remove(), 450);
        this.page = null;
        resolve();
      };
      // Capture phase, and stopped there: the key that closes the page mustn't also jump.
      const onKey = (e: KeyboardEvent) => {
        e.stopImmediatePropagation();
        if (e.key === 'Enter' || e.key === ' ') close();
      };
      this.closePage?.();
      this.closePage = close;
      btn.addEventListener('click', close, { once: true });
      window.addEventListener('keydown', onKey, { capture: true });
    });
  }
}
