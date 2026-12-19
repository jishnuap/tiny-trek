/**
 * Offline play and updates (the worker itself is sw.js). Only in the built game: in dev a
 * cache would just serve stale code.
 */
const supported = () => import.meta.env.PROD && 'serviceWorker' in navigator;

/**
 * Run before the game starts: if a newer version was downloaded last time, switch to it now.
 * Returns true when the page is about to reload. Never holds the game up for long.
 */
export function applyWaitingUpdate(): Promise<boolean> {
  let late = false;
  const tooLate = new Promise<boolean>((resolve) =>
    window.setTimeout(() => {
      late = true;
      resolve(false);
    }, 3500),
  );
  // Once the game has started, a late answer must not reload it.
  return Promise.race([switchToWaiting(() => late), tooLate]);
}

async function switchToWaiting(late: () => boolean): Promise<boolean> {
  if (!supported() || !navigator.serviceWorker.controller) return false;
  try {
    const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
    if (!waiting || late()) return false;
    const switched = new Promise<boolean>((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), {
        once: true,
      });
      window.setTimeout(() => resolve(false), 3000);
    });
    waiting.postMessage('use-new-version');
    if (!(await switched) || late()) return false;
    location.reload();
    return true;
  } catch {
    return false;
  }
}

/** Stores the game for offline play (or checks for an update); true once it's all there. */
export async function prepareOffline(): Promise<boolean> {
  if (!supported()) return false;
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
      updateViaCache: 'none',
    });
    await navigator.serviceWorker.ready;
    // Ask the browser not to clear her save and the stored game when space runs low.
    void navigator.storage?.persist?.().catch(() => false);
    return true;
  } catch {
    return false;
  }
}
