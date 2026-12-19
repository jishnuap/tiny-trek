/**
 * Unified input. Keyboard + mouse are handled here; the touch overlay (ui/touchControls.ts)
 * feeds the same state through setStick / press / setJumpHeld / addLook.
 * Each frame the game calls frame() once, which consumes one-shot presses and look deltas.
 */

export interface InputFrame {
  /** Stick / WASD, x = right, y = forward, magnitude 0..1. */
  moveX: number;
  moveY: number;
  /** Keyboard Shift: cap at walking speed. */
  walk: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  interactPressed: boolean;
  lanternPressed: boolean;
  /** Camera rotation this frame, radians (x = yaw, y = pitch). */
  lookX: number;
  lookY: number;
  /** Seconds since the player last moved the camera. */
  sinceLook: number;
}

export type Action = 'jump' | 'interact' | 'lantern';

const MOUSE_LOOK = 0.005;

export class Input {
  private readonly keys = new Set<string>();
  private readonly pressed: Record<Action, boolean> = {
    jump: false,
    interact: false,
    lantern: false,
  };
  private stick = { x: 0, y: 0 };
  private touchJumpHeld = false;
  private look = { x: 0, y: 0 };
  private lastLookAt = -Infinity;
  private dragPointer: number | null = null;
  private dragLast = { x: 0, y: 0 };
  enabled = true;

  constructor(private readonly surface: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clear);
    surface.addEventListener('pointerdown', this.onPointerDown);
    surface.addEventListener('pointermove', this.onPointerMove);
    surface.addEventListener('pointerup', this.onPointerUp);
    surface.addEventListener('pointercancel', this.onPointerUp);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ── feeds from the touch overlay ──
  setStick(x: number, y: number): void {
    this.stick.x = x;
    this.stick.y = y;
  }
  press(action: Action): void {
    this.pressed[action] = true;
  }
  setJumpHeld(held: boolean): void {
    this.touchJumpHeld = held;
  }
  addLook(dx: number, dy: number): void {
    this.look.x += dx;
    this.look.y += dy;
    this.lastLookAt = performance.now();
  }

  frame(): InputFrame {
    const k = this.keys;
    let mx = this.stick.x;
    let my = this.stick.y;
    const kx =
      (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
      (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const ky =
      (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      mx = kx / len;
      my = ky / len;
    }
    const out: InputFrame = {
      moveX: this.enabled ? mx : 0,
      moveY: this.enabled ? my : 0,
      walk: k.has('ShiftLeft') || k.has('ShiftRight'),
      jumpPressed: this.enabled && this.pressed.jump,
      jumpHeld: this.enabled && (k.has('Space') || this.touchJumpHeld),
      interactPressed: this.enabled && this.pressed.interact,
      lanternPressed: this.enabled && this.pressed.lantern,
      lookX: this.look.x,
      lookY: this.look.y,
      sinceLook: (performance.now() - this.lastLookAt) / 1000,
    };
    this.pressed.jump = this.pressed.interact = this.pressed.lantern = false;
    this.look.x = this.look.y = 0;
    return out;
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (!e.repeat) {
      if (e.code === 'Space') this.press('jump');
      if (e.code === 'KeyE') this.press('interact');
      if (e.code === 'KeyF' || e.code === 'KeyL') this.press('lantern');
    }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  /** Forgets held keys and the stick (window lost focus, game paused). */
  readonly clear = () => {
    this.keys.clear();
    this.touchJumpHeld = false;
    this.stick.x = this.stick.y = 0;
    this.pressed.jump = this.pressed.interact = this.pressed.lantern = false;
    this.look.x = this.look.y = 0;
  };

  // Mouse drag on the canvas turns the camera (touch is handled by the overlay).
  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || this.dragPointer !== null) return;
    this.dragPointer = e.pointerId;
    this.dragLast = { x: e.clientX, y: e.clientY };
    this.surface.setPointerCapture(e.pointerId);
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== this.dragPointer) return;
    this.addLook(
      (e.clientX - this.dragLast.x) * MOUSE_LOOK,
      (e.clientY - this.dragLast.y) * MOUSE_LOOK,
    );
    this.dragLast = { x: e.clientX, y: e.clientY };
  };

  private readonly onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.dragPointer) this.dragPointer = null;
  };
}
