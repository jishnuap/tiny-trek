/**
 * Quest data (PLAN.md §4). Each step's `goal` is what the HUD shows while it is current: keep
 * it short, Yamika is eight. See systems/quests.ts for the step kinds.
 * Each quest needs the one before, so the garden opens up in order.
 */
import type { QuestDef } from '../systems/quests';

export const QUESTS: readonly QuestDef[] = [
  {
    id: 'wakeUp',
    title: 'Good Morning!',
    steps: [
      { step: { kind: 'reach', spot: 'lanternHook' }, goal: 'Take your lantern', icon: '🏮' },
      { step: { kind: 'reach', spot: 'garden' }, goal: 'Go down to the garden', icon: '🌿' },
    ],
    rewardFlags: ['awake'],
  },
  {
    id: 'spectacles',
    title: 'Lost Spectacles',
    requires: ['wakeUp'],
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
  {
    id: 'bridge',
    title: 'Fix the Bridge',
    requires: ['spectacles'],
    steps: [
      { step: { kind: 'talk', npc: 'frog' }, goal: 'Visit Pip by the bridge', icon: '🐸' },
      {
        step: { kind: 'bringAll', items: ['plank1', 'plank2', 'plank3'], to: 'frog' },
        goal: 'Find the planks for Pip',
        icon: '🪵',
      },
    ],
    rewardFlags: ['bridgeFixed'],
  },
  {
    id: 'luckyDots',
    title: 'Lucky Dots',
    requires: ['bridge'],
    steps: [
      { step: { kind: 'talk', npc: 'ladybug' }, goal: 'Meet Dottie by the mushrooms', icon: '🐞' },
      {
        step: { kind: 'bringAll', items: ['dot1', 'dot2', 'dot3'], to: 'ladybug' },
        goal: "Find Dottie's dots on the mushrooms",
        icon: '⚫',
      },
    ],
    rewardFlags: ['luckyDots'],
  },
  {
    id: 'sleepyBumble',
    title: 'Sleepy Bumble',
    requires: ['luckyDots'],
    steps: [
      { step: { kind: 'talk', npc: 'bee' }, goal: 'Climb up to Bumble', icon: '🐝' },
      {
        step: { kind: 'light', lamps: ['mlamp1', 'mlamp2', 'mlamp3'] },
        goal: 'Shine your lantern on the mushroom lamps',
        icon: '🍄',
      },
      {
        step: { kind: 'bring', item: 'dew', to: 'bee' },
        goal: 'Bring Bumble the dew',
        icon: '💧',
      },
    ],
    rewardFlags: ['beeWings'],
  },
  {
    id: 'cozyTop',
    title: 'A Cozy Top',
    requires: ['sleepyBumble'],
    steps: [
      {
        step: { kind: 'talk', npc: 'caterpillar' },
        goal: 'Fly up to Clementine',
        icon: '🐛',
      },
      {
        step: { kind: 'bring', item: 'clementine', to: 'succulent' },
        goal: 'Carry Clementine to the top pot',
        icon: '🪴',
      },
    ],
    rewardFlags: ['cocoon'],
  },
  {
    id: 'lightWay',
    title: 'Light the Way Home',
    requires: ['cozyTop'],
    steps: [
      { step: { kind: 'talk', npc: 'glowworm' }, goal: 'Find who glows in the tunnel', icon: '✨' },
      {
        step: { kind: 'light', lamps: ['flamp1', 'flamp2', 'flamp3', 'flamp4'] },
        goal: 'Shine your lantern on the flower lamps',
        icon: '🌷',
      },
      { step: { kind: 'reach', spot: 'home' }, goal: 'Go home to the treehouse', icon: '🏡' },
    ],
    rewardFlags: ['partyReady'],
  },
];
