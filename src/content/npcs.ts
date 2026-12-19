/**
 * What critters say. Each critter picks its lines from the quest state; the conversation
 * can end with a quest event (talking counts, handing over an item counts).
 * Style: one or two short sentences per bubble (~12 words), at most three bubbles.
 */
import type { QuestEngine, QuestEvent } from '../systems/quests';

export interface Line {
  text: string;
  /** Emoji shown large beside the text (quest objects). */
  icon?: string;
  /**
   * Something happens as this line appears, so cause and effect line up:
   * 'give' hands the item over, 'reward' applies the quest events (stars pop in).
   */
  cue?: 'give' | 'reward';
}

export interface TalkContext {
  quests: QuestEngine;
  /** Item she is carrying, if any. */
  carrying: string | null;
  lanternOn: boolean;
  /** Wanted items she had dropped far away, which just popped back next to her. */
  returned?: readonly string[];
  /** Wanted items lying somewhere other than where they started. */
  strayed?: readonly string[];
}

export interface Conversation {
  lines: Line[];
  /** Sent to the quest engine, in order, when the last bubble is closed. */
  events?: QuestEvent[];
  /** She hands the carried item over at the end. */
  give?: string;
  /** She picks this item up at the end (Clementine climbs onto her head). */
  take?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  talk(ctx: TalkContext): Conversation;
}

export const NPCS: Record<string, NpcDef> = {
  snail: {
    id: 'snail',
    name: 'Mr. Snail',
    talk({ quests, carrying, lanternOn }) {
      if (!quests.isDone('wakeUp')) {
        return { lines: [{ text: 'Good morning! Get your lantern first!', icon: '🏮' }] };
      }
      if (quests.isDone('spectacles')) {
        return {
          lines: [
            { text: 'Everything looks so crisp now!' },
            { text: 'Did you find the stars I spotted?', icon: '⭐' },
          ],
        };
      }
      const offered = quests.offeredBy('snail')?.id === 'spectacles';
      if (offered && carrying === 'spectacles') {
        // She found them before he even asked.
        return {
          lines: [
            { text: 'Oh! My glasses! I lost them in the hollow!', icon: '👓', cue: 'give' },
            { text: 'You found them before I could even ask!' },
            { text: 'Look! I can spot stars nearby now.', icon: '⭐', cue: 'reward' },
          ],
          events: [
            { type: 'talk', npc: 'snail' },
            { type: 'deliver', item: 'spectacles', to: 'snail' },
          ],
          give: 'spectacles',
        };
      }
      if (offered) {
        return {
          lines: [
            { text: 'Oh dear! My glasses rolled away!' },
            { text: 'They went into the dark hollow under the big root.' },
            { text: 'Could you find them for me, little explorer?', icon: '👓' },
          ],
          events: [{ type: 'talk', npc: 'snail' }],
        };
      }
      const step = quests.currentStep('spectacles')?.step;
      if (step?.kind === 'bring' && carrying === 'spectacles') {
        return {
          lines: [
            { text: 'My glasses! Oh, I can see again!', icon: '👓', cue: 'give' },
            { text: 'Thank you, brave explorer.' },
            { text: 'Look! I can spot stars nearby now.', icon: '⭐', cue: 'reward' },
          ],
          events: [{ type: 'deliver', item: 'spectacles', to: 'snail' }],
          give: 'spectacles',
        };
      }
      if (step?.kind === 'bring') {
        // She found them but put them down somewhere.
        return {
          lines: [
            { text: 'You found my glasses!', icon: '👓' },
            { text: 'Please bring them over here to me.' },
          ],
        };
      }
      if (carrying && carrying !== 'spectacles') {
        return { lines: [{ text: "That's lovely, but it isn't my glasses." }] };
      }
      return {
        lines: lanternOn
          ? [{ text: 'The hollow is just down the path, by the big root.' }]
          : [
              { text: "It's very dark in that hollow…" },
              { text: 'Your lantern will help you see!', icon: '🏮' },
            ],
      };
    },
  },

  frog: {
    id: 'frog',
    name: 'Pip',
    talk(ctx) {
      return collector(ctx, {
        npc: 'frog',
        quest: 'bridge',
        items: ['plank1', 'plank2', 'plank3'],
        before: [{ text: 'Ribbit! Hello there! Have you met Mr. Snail?', icon: '🐌' }],
        intro: [
          { text: 'Ribbit! Oh no, my bridge is broken!' },
          { text: 'Three planks floated away down the stream.', icon: '🪵' },
          { text: 'One is on a clover pad. Can you hop over?' },
        ],
        hint: [{ text: 'Look for the golden arrow!', icon: '✨' }],
        // One place at a time, nearest first.
        where: {
          plank3: { text: 'A plank is next to the big mossy rock, close to me!', icon: '🪵' },
          plank1: { text: 'A plank is on a clover pad. Hop, hop, hop!', icon: '☘️' },
          plank2: { text: 'A plank is down the stream, past the bridge!', icon: '🪵' },
        },
        thanks: (left) =>
          left === 0
            ? [
                { text: 'The last plank! Watch this!', icon: '🪵', cue: 'give' },
                { text: 'Ribbit-ribbit! The bridge is fixed!', icon: '🌉', cue: 'reward' },
                { text: 'Now you can cross to Mushroom Hill!', icon: '🍄' },
              ]
            : [
                { text: 'A plank! Thank you!', icon: '🪵', cue: 'give' },
                { text: left === 1 ? 'Just one more to go!' : 'Two more to find!' },
              ],
        after: [
          { text: 'Ribbit! My bridge is as good as new.', icon: '🌉' },
          { text: 'Dottie lives by the big mushrooms over there.', icon: '🐞' },
        ],
      });
    },
  },

  ladybug: {
    id: 'ladybug',
    name: 'Dottie',
    talk(ctx) {
      return collector(ctx, {
        npc: 'ladybug',
        quest: 'luckyDots',
        items: ['dot1', 'dot2', 'dot3'],
        before: [{ text: 'Hi hi! Pip says hello from the stream!', icon: '🐸' }],
        intro: [
          { text: 'Oh, hello! The wind blew my lucky dots away!' },
          { text: 'They landed on top of the mushrooms.', icon: '🍄' },
          { text: 'Can you jump up and get them?', icon: '⚫' },
        ],
        hint: [{ text: 'Hop up the mushroom steps. Look on top!', icon: '🍄' }],
        thanks: (left) =>
          left === 0
            ? [
                { text: 'My last lucky dot!', icon: '⚫', cue: 'give' },
                {
                  text: "I feel lucky again! Here's something for you.",
                  icon: '⭐',
                  cue: 'reward',
                },
                { text: 'Bumble naps at the very top of the hill.', icon: '🐝' },
              ]
            : [
                { text: 'One of my dots! Thank you!', icon: '⚫', cue: 'give' },
                { text: left === 1 ? 'One more, up high!' : 'Two more somewhere up there!' },
              ],
        after: [{ text: "Bumble's up on top. He's always snoozing!", icon: '🐝' }],
      });
    },
  },

  bee: {
    id: 'bee',
    name: 'Bumble',
    talk({ quests, carrying }) {
      if (quests.isDone('sleepyBumble')) {
        return {
          lines: [
            { text: 'Bzzz! Use your wings to jump twice!', icon: '🪽' },
            { text: 'The ridge leads up to Pot Peaks.', icon: '🪴' },
          ],
        };
      }
      const step = quests.currentStep('sleepyBumble')?.step.kind;
      if (quests.offeredBy('bee')) {
        return {
          lines: [
            { text: 'Zzz… I am so sleepy.', icon: '💤' },
            { text: 'Light the mushroom lamps to wake me up!', icon: '🍄' },
            { text: 'Shine your lantern on them.' },
          ],
          events: [{ type: 'talk', npc: 'bee' }],
        };
      }
      if (step === 'light') {
        return {
          lines: [
            { text: 'Zzz… Three lamps, around the hill.', icon: '🍄' },
            { text: 'Shine your lantern on them!', icon: '🏮' },
          ],
        };
      }
      if (step === 'bring' && carrying === 'dew') {
        return {
          lines: [
            { text: 'Dew! Slurp! Ahh, much better!', icon: '💧', cue: 'give' },
            { text: 'Here, take a pair of my spare wings!', icon: '🪽', cue: 'reward' },
            { text: 'Jump, then jump again in the air!' },
          ],
          events: [{ type: 'deliver', item: 'dew', to: 'bee' }],
          give: 'dew',
        };
      }
      if (step === 'bring') {
        return {
          lines: [
            { text: "Bzz! I'm awake! Thank you!" },
            { text: "But I'm so thirsty… is there dew nearby?", icon: '💧' },
          ],
        };
      }
      return {
        lines: [{ text: 'Zzz… zzz…', icon: '💤' }, { text: '(Bumble is fast asleep.)' }],
      };
    },
  },

  caterpillar: {
    id: 'caterpillar',
    name: 'Clementine',
    talk({ quests }) {
      if (quests.isDone('cozyTop')) return { lines: [{ text: 'Zzz…', icon: '💤' }] };
      if (quests.offeredBy('caterpillar')) {
        return {
          lines: [
            { text: "Oh! You can fly? I'm so tired…" },
            { text: 'I want to nap in the plant on the tallest pot.', icon: '🪴' },
            { text: 'Can I ride on your head? Here I come!', icon: '🐛', cue: 'reward' },
          ],
          events: [{ type: 'talk', npc: 'caterpillar' }],
          take: 'clementine',
        };
      }
      return { lines: [{ text: 'Is the pot peak very high?' }] };
    },
  },

  glowworm: {
    id: 'glowworm',
    name: 'Lumi',
    talk({ quests }) {
      if (quests.isDone('lightWay')) {
        return { lines: [{ text: 'Everyone is heading to your treehouse!', icon: '🏡' }] };
      }
      if (!quests.isDone('cozyTop')) {
        return { lines: [{ text: "Oh! A visitor! It's cozy in here.", icon: '✨' }] };
      }
      if (quests.offeredBy('glowworm')) {
        return {
          lines: [
            { text: 'Hello! It will be dark soon…', icon: '🌙' },
            { text: "Let's light the flower lamps across the garden!", icon: '🌷' },
            { text: 'My fireflies will follow your lantern.', icon: '✨' },
          ],
          events: [{ type: 'talk', npc: 'glowworm' }],
        };
      }
      const step = quests.currentStep('lightWay')?.step.kind;
      return {
        lines:
          step === 'reach'
            ? [{ text: 'All the lamps are lit! Time to go home!', icon: '🏡' }]
            : [{ text: 'Four flower lamps, all the way home!', icon: '🌷' }],
      };
    },
  },
};

interface CollectorSpec {
  npc: string;
  quest: string;
  items: readonly string[];
  /** Before their quest is available. */
  before: Line[];
  intro: Line[];
  hint: Line[];
  /** Where each item is; the first one still missing is told before `hint`. */
  where?: Record<string, Line>;
  /** When she hands one over; `left`: how many are still missing after this one. */
  thanks(left: number): Line[];
  after: Line[];
}

/** A critter who needs several things brought to them (Pip's planks, Dottie's dots). */
function collector(ctx: TalkContext, c: CollectorSpec): Conversation {
  const { quests, carrying } = ctx;
  if (quests.isDone(c.quest)) return { lines: c.after };
  const offered = quests.offeredBy(c.npc)?.id === c.quest;
  const wants = carrying !== null && c.items.includes(carrying);
  if (!offered && !quests.isActive(c.quest)) return { lines: c.before };
  if (wants && carrying) {
    const given = quests.state.given.filter((g) =>
      c.items.some((i) => g === `${i}>${c.npc}`),
    ).length;
    const left = c.items.length - given - 1;
    const lines = c.thanks(left);
    return {
      lines: offered ? [{ text: 'Oh! You found it already!' }, ...lines.slice(0, 2)] : lines,
      events: [
        ...(offered ? [{ type: 'talk', npc: c.npc } as const] : []),
        { type: 'deliver', item: carrying, to: c.npc },
      ],
      give: carrying,
    };
  }
  if (offered) return { lines: c.intro, events: [{ type: 'talk', npc: c.npc }] };
  // Something she already carried part of the way comes first; then one place to look.
  const missing = c.items.filter((i) => !quests.state.given.includes(`${i}>${c.npc}`));
  if (missing.some((i) => ctx.returned?.includes(i))) {
    return { lines: [{ text: "Look! Here's the one you dropped!", icon: '✨' }] };
  }
  if (missing.some((i) => ctx.strayed?.includes(i))) {
    return { lines: [{ text: 'You left one close by. Look around!', icon: '👀' }, ...c.hint] };
  }
  const place = Object.keys(c.where ?? {}).find((i) => missing.includes(i));
  return { lines: place ? [c.where![place], ...c.hint] : c.hint };
}
