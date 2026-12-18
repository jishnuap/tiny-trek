/**
 * Treehouse decorations on the porch, one unlocked for every 3 stars: all 24 stars in the
 * garden light up the star mobile, the last one.
 */
export const STARS_PER_DECORATION = 3;

export const DECORATIONS: readonly { id: string; name: string; icon: string }[] = [
  { id: 'rug', name: 'A cosy rug', icon: '🧶' },
  { id: 'leafCurtains', name: 'Leaf curtains', icon: '🍃' },
  { id: 'buttonLamp', name: 'A button lamp', icon: '🔘' },
  { id: 'painting', name: 'A garden painting', icon: '🖼️' },
  { id: 'pottedClover', name: 'A potted clover', icon: '🍀' },
  { id: 'fairyColour', name: 'New fairy-light colours', icon: '✨' },
  { id: 'starPillow', name: 'A star pillow', icon: '⭐' },
  { id: 'starMobile', name: 'The star mobile lights up!', icon: '🌟' },
];
