/**
 * Data-driven quest engine. Pure logic: no Three.js, no DOM, so it is unit-tested directly.
 *
 * A quest is a list of steps. The first step is normally "talk to the giver": talking to
 * them while the quest is available starts it and completes that step in one go.
 * Game code feeds world events in through handle(); the engine answers with what changed.
 */

export type Step =
  | { kind: 'talk'; npc: string }
  | { kind: 'pickup'; item: string }
  | { kind: 'bring'; item: string; to: string }
  /** Several items handed to the same critter, in any order. */
  | { kind: 'bringAll'; items: readonly string[]; to: string }
  | { kind: 'light'; lamps: readonly string[] }
  | { kind: 'reach'; spot: string };

export interface QuestStepDef {
  step: Step;
  /** Short objective for the HUD, ~6 words, shown while this step is current. */
  goal: string;
  /** Emoji icon shown next to the goal. */
  icon?: string;
}

export interface QuestDef {
  id: string;
  title: string;
  /** Quests that must be done before this one can start. */
  requires?: readonly string[];
  /** World flags required before this one can start. */
  requiresFlags?: readonly string[];
  steps: readonly QuestStepDef[];
  /** Flags set when the quest is done. */
  rewardFlags?: readonly string[];
}

export type QuestEvent =
  | { type: 'talk'; npc: string }
  | { type: 'pickup'; item: string }
  | { type: 'deliver'; item: string; to: string }
  | { type: 'lamp'; lamp: string }
  | { type: 'reach'; spot: string };

export interface QuestContext {
  held?: string | null;
}

export interface QuestState {
  /** Current step index of each started, unfinished quest. */
  active: Record<string, number>;
  done: string[];
  flags: string[];
  /** Lamps lit so far (kept even across quests: a lit lamp stays lit). */
  lit: string[];
  /** Items handed over so far, as `item>npc` (for bringAll steps). */
  given: string[];
}

export type QuestUpdate =
  | { type: 'started'; quest: string }
  | { type: 'step'; quest: string; step: number }
  | { type: 'done'; quest: string }
  | { type: 'flag'; flag: string };

export function emptyQuestState(): QuestState {
  return { active: {}, done: [], flags: [], lit: [], given: [] };
}

export class QuestEngine {
  private readonly byId = new Map<string, QuestDef>();
  state: QuestState;

  constructor(
    readonly quests: readonly QuestDef[],
    /** Missing fields (older saves) are filled in. */
    state: Partial<QuestState> = emptyQuestState(),
  ) {
    for (const q of quests) {
      if (this.byId.has(q.id)) throw new Error(`Duplicate quest id: ${q.id}`);
      if (q.steps.length === 0) throw new Error(`Quest ${q.id} has no steps`);
      this.byId.set(q.id, q);
    }
    this.state = sanitize(state, this.byId);
  }

  get(id: string): QuestDef | undefined {
    return this.byId.get(id);
  }

  isDone(id: string): boolean {
    return this.state.done.includes(id);
  }

  isActive(id: string): boolean {
    return id in this.state.active;
  }

  hasFlag(flag: string): boolean {
    return this.state.flags.includes(flag);
  }

  /** Not started, not done, and every requirement met. */
  isAvailable(id: string): boolean {
    const q = this.byId.get(id);
    if (!q || this.isDone(id) || this.isActive(id)) return false;
    return (
      (q.requires ?? []).every((r) => this.isDone(r)) &&
      (q.requiresFlags ?? []).every((f) => this.hasFlag(f))
    );
  }

  /** The current step of an active quest. */
  currentStep(id: string): QuestStepDef | undefined {
    const i = this.state.active[id];
    return i === undefined ? undefined : this.byId.get(id)?.steps[i];
  }

  /** Active quests in definition order, with their current step. */
  activeSteps(): { quest: QuestDef; index: number; step: QuestStepDef }[] {
    return this.quests
      .filter((q) => this.isActive(q.id))
      .map((q) => {
        const index = this.state.active[q.id];
        return { quest: q, index, step: q.steps[index] };
      });
  }

  /** An available quest whose first step is talking to `npc` (it starts by talking). */
  offeredBy(npc: string): QuestDef | undefined {
    return this.quests.find(
      (q) =>
        this.isAvailable(q.id) && q.steps[0].step.kind === 'talk' && stepNpc(q.steps[0]) === npc,
    );
  }

  /** Starts a quest directly (for quests not started by talking). */
  start(id: string): QuestUpdate[] {
    if (!this.isAvailable(id)) return [];
    this.state.active[id] = 0;
    return [{ type: 'started', quest: id }];
  }

  /**
   * Feeds a world event in. Returns everything that changed, in order.
   * `ctx.held`: the item she's holding, so a "pick up X" step counts as done if she already
   * has X (e.g. she found it before being asked).
   */
  handle(event: QuestEvent, ctx: QuestContext = {}): QuestUpdate[] {
    const out: QuestUpdate[] = [];
    if (event.type === 'lamp' && !this.state.lit.includes(event.lamp)) {
      this.state.lit.push(event.lamp);
    }
    if (event.type === 'deliver') {
      const key = `${event.item}>${event.to}`;
      if (!this.state.given.includes(key)) this.state.given.push(key);
    }
    // Talking to a giver starts their quest (and completes its first step).
    if (event.type === 'talk') {
      const q = this.offeredBy(event.npc);
      if (q) out.push(...this.start(q.id));
    }
    for (const q of this.quests) {
      if (!this.isActive(q.id)) continue;
      // One event can only complete one step of each quest, but a "light" step whose lamps
      // were already lit completes as soon as it becomes current.
      let first = true;
      while (this.isActive(q.id)) {
        const step = q.steps[this.state.active[q.id]].step;
        const hit = first
          ? matches(step, event, this.state) || isSatisfiedNow(step, this.state, ctx)
          : isSatisfiedNow(step, this.state, ctx);
        if (!hit) break;
        first = false;
        out.push(...this.advance(q));
      }
    }
    return out;
  }

  private advance(q: QuestDef): QuestUpdate[] {
    const next = this.state.active[q.id] + 1;
    if (next < q.steps.length) {
      this.state.active[q.id] = next;
      return [{ type: 'step', quest: q.id, step: next }];
    }
    delete this.state.active[q.id];
    this.state.done.push(q.id);
    const out: QuestUpdate[] = [{ type: 'done', quest: q.id }];
    for (const f of q.rewardFlags ?? []) out.push(...this.setFlag(f));
    return out;
  }

  setFlag(flag: string): QuestUpdate[] {
    if (this.hasFlag(flag)) return [];
    this.state.flags.push(flag);
    return [{ type: 'flag', flag }];
  }

  /**
   * How far the current step of a quest has got, for steps made of several parts
   * (bring several items, light several lamps): e.g. { done: 1, total: 3 }.
   */
  progress(id: string): { done: number; total: number } | null {
    const step = this.currentStep(id)?.step;
    if (step?.kind === 'bringAll') {
      const done = step.items.filter((i) => this.state.given.includes(`${i}>${step.to}`)).length;
      return { done, total: step.items.length };
    }
    if (step?.kind === 'light' && step.lamps.length > 1) {
      const done = step.lamps.filter((l) => this.state.lit.includes(l)).length;
      return { done, total: step.lamps.length };
    }
    return null;
  }

  /** A deep copy suitable for saving. */
  snapshot(): QuestState {
    return structuredClone(this.state);
  }
}

function stepNpc(s: QuestStepDef): string | undefined {
  return s.step.kind === 'talk' ? s.step.npc : undefined;
}

function matches(step: Step, e: QuestEvent, state: QuestState): boolean {
  switch (step.kind) {
    case 'talk':
      return e.type === 'talk' && e.npc === step.npc;
    case 'pickup':
      return e.type === 'pickup' && e.item === step.item;
    case 'bring':
      return e.type === 'deliver' && e.item === step.item && e.to === step.to;
    case 'bringAll':
      return allGiven(step, state);
    case 'reach':
      return e.type === 'reach' && e.spot === step.spot;
    case 'light':
      return step.lamps.every((l) => state.lit.includes(l));
  }
}

/** Steps that can already be complete the moment they become current. */
function allGiven(step: { items: readonly string[]; to: string }, state: QuestState): boolean {
  return step.items.every((i) => state.given.includes(`${i}>${step.to}`));
}

function isSatisfiedNow(step: Step, state: QuestState, ctx: QuestContext): boolean {
  if (step.kind === 'pickup') return ctx.held === step.item;
  if (step.kind === 'bringAll') return allGiven(step, state);
  return step.kind === 'light' && step.lamps.every((l) => state.lit.includes(l));
}

/** Drops unknown quests and out-of-range steps (e.g. a save from an older content version). */
function sanitize(s: Partial<QuestState>, byId: Map<string, QuestDef>): QuestState {
  const strings = (a: unknown) =>
    Array.isArray(a) ? [...new Set(a.filter((x): x is string => typeof x === 'string'))] : [];
  const active: Record<string, number> = {};
  if (s && typeof s.active === 'object' && s.active) {
    for (const [id, step] of Object.entries(s.active)) {
      const q = byId.get(id);
      if (q && Number.isInteger(step) && step >= 0) active[id] = Math.min(step, q.steps.length - 1);
    }
  }
  const done = strings(s?.done).filter((id) => byId.has(id));
  for (const id of done) delete active[id];
  return {
    active,
    done,
    flags: strings(s?.flags),
    lit: strings(s?.lit),
    given: strings(s?.given),
  };
}
