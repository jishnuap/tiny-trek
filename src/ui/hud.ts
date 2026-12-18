/**
 * Plain-HTML HUD over the canvas: star counter, current goal, banners, the floating
 * interact prompt, "!" markers over critters with a quest, the darkness overlay of dark
 * places, and a small "saved" acorn. Touch buttons glow when they would do something.
 */
import * as THREE from 'three';
import './hud.css';
import { SoundMenu } from './soundMenu';

const tmp = new THREE.Vector3();

/** A DOM element pinned to a point in the world. */
class Marker {
  readonly el: HTMLDivElement;
  readonly inner: HTMLDivElement;
  readonly at = new THREE.Vector3();
  visible = false;

  constructor(parent: HTMLElement, className: string) {
    this.el = document.createElement('div');
    this.el.className = `tt-marker ${className}`;
    this.inner = document.createElement('div');
    this.el.appendChild(this.inner);
    this.el.style.display = 'none';
    parent.appendChild(this.el);
  }

  place(camera: THREE.Camera, w: number, h: number): void {
    tmp.copy(this.at).project(camera);
    const onScreen = this.visible && tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2;
    this.el.style.display = onScreen ? '' : 'none';
    if (!onScreen) return;
    const x = (tmp.x * 0.5 + 0.5) * w;
    const y = (-tmp.y * 0.5 + 0.5) * h;
    this.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}

export class Hud {
  readonly root: HTMLDivElement;
  private readonly starsEl: HTMLDivElement;
  private readonly starCount: HTMLSpanElement;
  private readonly goalEl: HTMLDivElement;
  private readonly goalIcon: HTMLSpanElement;
  private readonly goalText: HTMLSpanElement;
  private readonly banner: HTMLDivElement;
  private readonly saved: HTMLDivElement;
  private readonly dark: HTMLDivElement;
  private readonly prompt: Marker;
  private readonly promptIcon: HTMLSpanElement;
  private readonly offers = new Map<string, Marker>();
  private readonly thought: Marker;
  private bannerTimer = 0;
  private bannerBusy = false;
  private readonly bannerQueue: [string, string][] = [];
  private promptKey = '';
  private readonly touch: boolean;

  constructor(opts: { touch: boolean; debug: boolean }) {
    this.touch = opts.touch;
    this.root = document.createElement('div');
    this.root.className = `tt-hud${opts.debug ? ' tt-debug' : ''}`;
    this.root.innerHTML = `
      <div class="tt-goal" hidden><span class="tt-goal-icon"></span><span class="tt-goal-text"></span></div>
      <div class="tt-stars"><span class="tt-star-icon">⭐</span><span class="tt-star-count">0</span></div>
      <div class="tt-banner"></div>
      <div class="tt-saved" aria-hidden="true">🌰</div>`;
    document.body.appendChild(this.root);
    this.starsEl = this.root.querySelector('.tt-stars')!;
    this.starCount = this.root.querySelector('.tt-star-count')!;
    this.goalEl = this.root.querySelector('.tt-goal')!;
    this.goalIcon = this.root.querySelector('.tt-goal-icon')!;
    this.goalText = this.root.querySelector('.tt-goal-text')!;
    this.banner = this.root.querySelector('.tt-banner')!;
    this.saved = this.root.querySelector('.tt-saved')!;

    this.dark = document.createElement('div');
    this.dark.className = 'tt-dark';
    document.body.appendChild(this.dark);

    new SoundMenu(this.root);
    this.thought = new Marker(this.root, 'tt-thought');
    this.prompt = new Marker(this.root, 'tt-prompt');
    this.promptIcon = document.createElement('span');
    this.prompt.inner.appendChild(this.promptIcon);
    if (!opts.touch) {
      const key = document.createElement('span');
      key.className = 'tt-key';
      key.textContent = 'E';
      this.prompt.inner.appendChild(key);
    }
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }

  setStars(n: number, bump = false): void {
    this.starCount.textContent = String(n);
    if (bump) restartAnimation(this.starsEl, 'bump');
  }

  setGoal(goal: { icon?: string; text: string } | null): void {
    if (!goal) {
      this.goalEl.hidden = true;
      return;
    }
    const changed = this.goalText.textContent !== goal.text || this.goalEl.hidden;
    this.goalIcon.textContent = goal.icon ?? '🌟';
    this.goalText.textContent = goal.text;
    this.goalEl.hidden = false;
    if (changed) restartAnimation(this.goalEl, 'new');
  }

  /** Big centred message; queued so two in a row don't overwrite each other. */
  showBanner(title: string, subtitle = ''): void {
    this.bannerQueue.push([title, subtitle]);
    if (!this.bannerBusy) this.nextBanner();
  }

  private nextBanner(): void {
    const next = this.bannerQueue.shift();
    this.bannerBusy = next !== undefined;
    if (!next) return;
    this.banner.innerHTML = '';
    this.banner.append(next[0]);
    if (next[1]) {
      const s = document.createElement('small');
      s.textContent = next[1];
      this.banner.append(s);
    }
    this.banner.classList.add('show');
    this.bannerTimer = 2.6;
  }

  flashSaved(): void {
    this.saved.classList.remove('show');
    void this.saved.offsetWidth;
    this.saved.classList.add('show');
    window.setTimeout(() => this.saved.classList.remove('show'), 1200);
  }

  /** The floating prompt over what she'd interact with (null hides it). */
  setPrompt(at: THREE.Vector3 | null, icon = '✋'): void {
    this.prompt.visible = at !== null;
    if (at) this.prompt.at.copy(at);
    if (icon !== this.promptKey) {
      this.promptIcon.textContent = icon;
      this.promptKey = icon;
    }
    setTouchButton('.tc-interact', at ? icon : '✋', at !== null);
  }

  /** The touch Interact button's look while she carries something and nothing is near. */
  setCarryHint(carrying: boolean): void {
    const holding = carrying && !this.prompt.visible;
    if (holding) setTouchButton('.tc-interact', '⬇️', false);
    document.querySelector('.tc-interact')?.classList.toggle('tt-carry', holding);
  }

  /** Makes the lantern button wiggle (e.g. in the dark with the lantern off). */
  setLanternHint(on: boolean): void {
    document.querySelector('.tc-lantern')?.classList.toggle('tt-hint', on);
  }

  /** A little thought bubble over her head (null hides it). */
  setThought(at: THREE.Vector3 | null, text: string): void {
    this.thought.visible = at !== null;
    if (at) this.thought.at.copy(at);
    if (this.thought.inner.textContent !== text) this.thought.inner.textContent = text;
  }

  setOffer(id: string, at: THREE.Vector3 | null): void {
    let m = this.offers.get(id);
    if (!m) {
      m = new Marker(this.root, 'tt-offer');
      m.inner.textContent = '!';
      this.offers.set(id, m);
    }
    m.visible = at !== null;
    if (at) m.at.copy(at);
  }

  /**
   * Darkness overlay: `amount` 0..1, with a lit hole around `center` (screen px) whose
   * radius depends on the lantern.
   */
  setDarkness(amount: number, center: { x: number; y: number }, holeRadius: number): void {
    if (amount < 0.01) {
      this.dark.style.opacity = '0';
      return;
    }
    const r0 = Math.round(holeRadius * 0.35);
    const r1 = Math.round(holeRadius);
    this.dark.style.opacity = amount.toFixed(3);
    this.dark.style.background = `radial-gradient(circle at ${center.x.toFixed(0)}px ${center.y.toFixed(0)}px,
      rgb(255 190 90 / 0.06) 0px, rgb(20 14 30 / 0) ${r0}px, rgb(14 10 24 / 0.82) ${r1}px, rgb(8 6 16 / 0.94) ${Math.round(r1 * 1.8)}px)`;
  }

  update(dt: number, camera: THREE.Camera): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.prompt.place(camera, w, h);
    this.thought.place(camera, w, h);
    for (const m of this.offers.values()) m.place(camera, w, h);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.banner.classList.remove('show');
        // Give the hide transition a moment before the next one.
        window.setTimeout(() => this.nextBanner(), 350);
      }
    }
  }

  get isTouch(): boolean {
    return this.touch;
  }
}

function restartAnimation(el: HTMLElement, cls: string): void {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function setTouchButton(selector: string, icon: string, ready: boolean): void {
  const btn = document.querySelector<HTMLButtonElement>(selector);
  if (!btn) return;
  if (btn.textContent !== icon) btn.textContent = icon;
  btn.classList.toggle('tt-ready', ready);
}
