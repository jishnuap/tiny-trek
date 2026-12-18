/**
 * Small typed event bus. Gameplay systems talk through it so they stay independent:
 * the quest engine never imports the carry system, the save system just listens.
 */

export interface GameEvents {
  /** Yamika finished talking to a critter. */
  talk: { npc: string };
  /** She picked an item up. */
  pickup: { item: string };
  /** She put an item on a place that wanted it. */
  deliver: { item: string; to: string };
  /** A lamp was lit by the lantern. */
  lamp: { lamp: string };
  /** She reached a spot. */
  reach: { spot: string };
  /** A star was collected (total after collecting). */
  star: { id: string; total: number };
  /** A lantern-hidden thing became visible. */
  revealed: { id: string };
  questStarted: { quest: string };
  questStep: { quest: string; step: number };
  questDone: { quest: string };
  /** A world flag was set (rewards, opened paths). */
  flag: { flag: string };
}

type Listener<T> = (payload: T) => void;

export class EventBus<E extends object = GameEvents> {
  private readonly listeners = new Map<keyof E, Set<Listener<never>>>();

  on<K extends keyof E>(type: K, fn: Listener<E[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, (set = new Set()));
    set.add(fn as Listener<never>);
    return () => set.delete(fn as Listener<never>);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) (fn as Listener<E[K]>)(payload);
  }
}
