import { startGame } from './core/game';
import { applyWaitingUpdate } from './pwa/register';
import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const loading = document.querySelector<HTMLDivElement>('#loading');

async function main(): Promise<void> {
  if (await applyWaitingUpdate()) return;
  await startGame(canvas);
  // The garden is up once a couple of frames have been drawn.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      loading?.classList.add('done');
      window.setTimeout(() => loading?.remove(), 500);
    }),
  );
}

main().catch((err: unknown) => {
  loading?.remove();
  const hud = document.querySelector<HTMLDivElement>('#hud')!;
  hud.style.display = 'block';
  hud.textContent = `Something went wrong:\n${String(err)}`;
  console.error(err);
});
