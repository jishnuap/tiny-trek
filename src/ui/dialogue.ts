/**
 * Speech bubbles above the speaker. Text types out; a tap (anywhere), Interact or Jump
 * first finishes the line, then moves to the next. While open, the game freezes her.
 */
import * as THREE from 'three';
import type { Line } from '../content/npcs';
import './dialogue.css';
import { chirp } from '../audio/synth';

const CHARS_PER_SECOND = 38;
/** Ignore advance presses this soon after opening (the press that opened it). */
const OPEN_GRACE = 0.25;

const tmp = new THREE.Vector3();

export class Dialogue {
  private readonly root: HTMLDivElement;
  private readonly bubble: HTMLDivElement;
  private readonly nameEl: HTMLDivElement;
  private readonly iconEl: HTMLDivElement;
  private readonly textEl: HTMLDivElement;
  private readonly moreEl: HTMLDivElement;
  private lines: Line[] = [];
  private index = 0;
  private shown = 0;
  private age = 0;
  private onDone: (() => void) | null = null;
  private onLine: ((line: Line) => void) | null = null;
  private readonly anchor = new THREE.Vector3();
  private tapped = false;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'tt-dialogue';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="tt-bubble">
        <div class="tt-bubble-name"></div>
        <div class="tt-bubble-body">
          <div class="tt-bubble-icon"></div>
          <div class="tt-bubble-text"></div>
        </div>
        <div class="tt-bubble-more">👆</div>
      </div>`;
    document.body.appendChild(this.root);
    this.bubble = this.root.querySelector('.tt-bubble')!;
    this.nameEl = this.root.querySelector('.tt-bubble-name')!;
    this.iconEl = this.root.querySelector('.tt-bubble-icon')!;
    this.textEl = this.root.querySelector('.tt-bubble-text')!;
    this.moreEl = this.root.querySelector('.tt-bubble-more')!;
    // The whole screen is the "continue" button while a bubble is open.
    this.root.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.tapped = true;
    });
  }

  get active(): boolean {
    return !this.root.hidden;
  }

  /** Opens a conversation over `anchor` (the speaker's head, world space). */
  open(
    name: string,
    lines: Line[],
    anchor: THREE.Vector3,
    onDone?: () => void,
    onLine?: (line: Line) => void,
  ): void {
    if (lines.length === 0) {
      onDone?.();
      return;
    }
    this.lines = lines;
    this.index = 0;
    this.age = 0;
    this.tapped = false;
    this.onDone = onDone ?? null;
    this.onLine = onLine ?? null;
    this.anchor.copy(anchor);
    this.nameEl.textContent = name;
    this.root.hidden = false;
    this.showLine();
  }

  /** Who is talking, for their little voice (a critter id). */
  voice = '';

  private showLine(): void {
    const line = this.lines[this.index];
    this.onLine?.(line);
    chirp(this.voice);
    this.shown = 0;
    this.textEl.textContent = '';
    this.iconEl.textContent = line.icon ?? '';
    this.iconEl.hidden = !line.icon;
    this.moreEl.classList.remove('ready');
    this.bubble.classList.remove('pop');
    void this.bubble.offsetWidth;
    this.bubble.classList.add('pop');
  }

  private advance(): void {
    const line = this.lines[this.index];
    if (this.shown < line.text.length) {
      this.shown = line.text.length;
      this.textEl.textContent = line.text;
      return;
    }
    this.index++;
    if (this.index < this.lines.length) {
      this.showLine();
      return;
    }
    this.root.hidden = true;
    const done = this.onDone;
    this.onDone = null;
    done?.();
  }

  /** `pressed`: Interact or Jump pressed this frame. */
  update(dt: number, camera: THREE.Camera, pressed: boolean): void {
    if (!this.active) return;
    this.age += dt;
    const line = this.lines[this.index];
    if (this.shown < line.text.length) {
      this.shown = Math.min(line.text.length, this.shown + dt * CHARS_PER_SECOND);
      this.textEl.textContent = line.text.slice(0, Math.floor(this.shown));
    } else {
      this.moreEl.classList.add('ready');
      this.moreEl.textContent = this.index === this.lines.length - 1 ? '👍' : '👆';
    }
    if ((pressed || this.tapped) && this.age > OPEN_GRACE) this.advance();
    this.tapped = false;
    if (this.active) this.place(camera);
  }

  private place(camera: THREE.Camera): void {
    tmp.copy(this.anchor).project(camera);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const bw = this.bubble.offsetWidth;
    const bh = this.bubble.offsetHeight;
    const margin = 16;
    let x = (tmp.x * 0.5 + 0.5) * w;
    let y = (-tmp.y * 0.5 + 0.5) * h;
    if (tmp.z > 1) {
      // Speaker behind the camera: park the bubble at the top centre.
      x = w / 2;
      y = bh + 90;
    }
    const left = THREE.MathUtils.clamp(x - bw / 2, margin, w - bw - margin);
    const top = THREE.MathUtils.clamp(y - bh - 18, margin + 60, h - bh - margin);
    this.bubble.style.transform = `translate(${left.toFixed(0)}px, ${top.toFixed(0)}px)`;
    // Tail points at the speaker as long as they're under the bubble.
    const tail = THREE.MathUtils.clamp(x - left, 28, bw - 28);
    this.bubble.style.setProperty('--tail-x', `${tail.toFixed(0)}px`);
  }
}
