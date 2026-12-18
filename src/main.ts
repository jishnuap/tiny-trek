import { startGame } from './core/game';
import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
startGame(canvas).catch((err: unknown) => {
  const hud = document.querySelector<HTMLDivElement>('#hud')!;
  hud.style.display = 'block';
  hud.textContent = `Something went wrong:\n${String(err)}`;
  console.error(err);
});
