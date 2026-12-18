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
}

export interface Conversation {
  lines: Line[];
  /** Sent to the quest engine, in order, when the last bubble is closed. */
  events?: QuestEvent[];
  /** She hands the carried item over at the end. */
  give?: string;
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
            { text: 'Oh! My spectacles! I lost them in the hollow!', icon: '👓', cue: 'give' },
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
            { text: 'Oh dear, oh dear… my spectacles rolled away!' },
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
            { text: 'My spectacles! Oh, I can see again!', icon: '👓', cue: 'give' },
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
            { text: 'You found my spectacles!', icon: '👓' },
            { text: 'Please bring them over here to me.' },
          ],
        };
      }
      if (carrying && carrying !== 'spectacles') {
        return { lines: [{ text: "That's lovely, but it isn't my spectacles." }] };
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
};
