/**
 * Quest data. Each step's `goal` is what the HUD shows while it is current: keep it short,
 * Yamika is eight. See systems/quests.ts for the step kinds.
 */
import type { QuestDef } from '../systems/quests';

export const QUESTS: readonly QuestDef[] = [
  {
    id: 'spectacles',
    title: 'Lost Spectacles',
    steps: [
      { step: { kind: 'talk', npc: 'snail' }, goal: 'Say hello to Mr. Snail', icon: '🐌' },
      {
        step: { kind: 'pickup', item: 'spectacles' },
        goal: 'Find his glasses in the dark hollow',
        icon: '👓',
      },
      {
        step: { kind: 'bring', item: 'spectacles', to: 'snail' },
        goal: 'Bring the glasses to Mr. Snail',
        icon: '🐌',
      },
    ],
    rewardFlags: ['snailHappy'],
  },
];
