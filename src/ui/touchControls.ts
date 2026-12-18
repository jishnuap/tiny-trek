/**
 * iPad touch overlay:
 *   left half  – floating joystick (appears where the thumb lands)
 *   right half – drag to turn the camera
 *   buttons    – Jump (big), Interact, Lantern, bottom-right
 * Uses Pointer Events so several fingers work at once.
 */
import type { Action, Input } from '../core/input';
import './touchControls.css';

const STICK_RADIUS = 56;
const DEADZONE = 0.12;
const TOUCH_LOOK = 0.0065;

/** Maps a thumb offset in pixels to a stick vector (y = forward), with a deadzone. */
export function stickVector(
  dx: number,
  dy: number,
  radius = STICK_RADIUS,
  deadzone = DEADZONE,
): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 0 };
  const raw = Math.min(1, len / radius);
  if (raw < deadzone) return { x: 0, y: 0 };
  const mag = (raw - deadzone) / (1 - deadzone);
  return { x: (dx / len) * mag, y: (-dy / len) * mag };
}

export function shouldShowTouchControls(): boolean {
  const q = new URLSearchParams(location.search).get('touch');
  if (q === '1') return true;
  if (q === '0') return false;
  return navigator.maxTouchPoints > 0;
}

export function mountTouchControls(input: Input): () => void {
  const root = document.createElement('div');
  root.className = 'tc';
  root.innerHTML = `
    <div class="tc-zone tc-left"></div>
    <div class="tc-zone tc-right"></div>
    <div class="tc-stick" hidden><div class="tc-knob"></div></div>
    <button class="tc-btn tc-lantern" data-action="lantern" aria-label="Lantern">🏮</button>
    <button class="tc-btn tc-interact" data-action="interact" aria-label="Interact">✋</button>
    <button class="tc-btn tc-jump" data-action="jump" aria-label="Jump">
      <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path d="M12 4 L20 14 H15 V20 H9 V14 H4 Z" fill="currentColor"/></svg>
    </button>`;
  document.body.appendChild(root);

  const left = root.querySelector<HTMLDivElement>('.tc-left')!;
  const right = root.querySelector<HTMLDivElement>('.tc-right')!;
  const stick = root.querySelector<HTMLDivElement>('.tc-stick')!;
  const knob = root.querySelector<HTMLDivElement>('.tc-knob')!;

  // ── joystick ──
  let stickId: number | null = null;
  let origin = { x: 0, y: 0 };
  left.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId;
    capture(left, e.pointerId);
    origin = { x: e.clientX, y: e.clientY };
    stick.style.transform = `translate(${origin.x - STICK_RADIUS}px, ${origin.y - STICK_RADIUS}px)`;
    knob.style.transform = '';
    stick.hidden = false;
  });
  left.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    const v = stickVector(dx, dy);
    input.setStick(v.x, v.y);
    const len = Math.hypot(dx, dy);
    const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  });
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    input.setStick(0, 0);
    stick.hidden = true;
  };
  left.addEventListener('pointerup', endStick);
  left.addEventListener('pointercancel', endStick);

  // ── camera drag ──
  let lookId: number | null = null;
  let lookLast = { x: 0, y: 0 };
  right.addEventListener('pointerdown', (e) => {
    if (lookId !== null) return;
    lookId = e.pointerId;
    capture(right, e.pointerId);
    lookLast = { x: e.clientX, y: e.clientY };
  });
  right.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    input.addLook((e.clientX - lookLast.x) * TOUCH_LOOK, (e.clientY - lookLast.y) * TOUCH_LOOK);
    lookLast = { x: e.clientX, y: e.clientY };
  });
  const endLook = (e: PointerEvent) => {
    if (e.pointerId === lookId) lookId = null;
  };
  right.addEventListener('pointerup', endLook);
  right.addEventListener('pointercancel', endLook);

  // ── buttons ──
  // Capture can throw (pointer already gone); never let that swallow the press.
  for (const btn of root.querySelectorAll<HTMLButtonElement>('.tc-btn')) {
    const action = btn.dataset.action as Action;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.press(action);
      if (action === 'jump') input.setJumpHeld(true);
      btn.classList.add('down');
      capture(btn, e.pointerId);
    });
    const release = () => {
      btn.classList.remove('down');
      if (action === 'jump') input.setJumpHeld(false);
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
  }

  // Block iOS gestures (double-tap zoom, long-press callout) on the overlay.
  const block = (e: Event) => e.preventDefault();
  root.addEventListener('touchstart', block, { passive: false });
  document.addEventListener('gesturestart', block);

  return () => {
    document.removeEventListener('gesturestart', block);
    root.remove();
  };
}

function capture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // ignore
  }
}
