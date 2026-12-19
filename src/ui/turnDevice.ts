/**
 * "Turn me sideways" card for a touch device held upright (iPadOS can't lock the orientation
 * from a web page). It can be dismissed: with rotation locked she could never get past it.
 */
import './turnDevice.css';

export class TurnDevice {
  private readonly root = document.createElement('div');
  private dismissed = false;

  /** `onChange`: it just appeared or went away. */
  constructor(touch: boolean, onChange: () => void) {
    this.root.className = 'tt-turn';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="tt-turn-card">
        <div class="tt-turn-icon" aria-hidden="true"></div>
        <p>Turn me sideways!</p>
        <button>Play like this</button>
      </div>`;
    if (!touch) return;
    document.body.appendChild(this.root);
    const upright = window.matchMedia('(orientation: portrait)');
    const refresh = () => {
      this.root.hidden = !upright.matches || this.dismissed;
      onChange();
    };
    upright.addEventListener('change', refresh);
    this.root.querySelector('button')!.addEventListener('click', () => {
      this.dismissed = true;
      refresh();
    });
    refresh();
  }

  /** While it shows, the game waits. */
  get open(): boolean {
    return !this.root.hidden;
  }
}
