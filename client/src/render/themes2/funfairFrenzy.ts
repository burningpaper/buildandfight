/**
 * How Funfair Frenzy's ground looks: short green grass over purple earth, in
 * the lights of a fair at night. The colours are the design's LevelFunfair.
 * (themes.ts reads this file as it starts, so nothing here can use its helpers.)
 */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const GRASS: StrokeStyle = { colour: '#5fae5a', width: 0.3 };

export const FUNFAIR_FRENZY_THEME: LevelTheme | null = {
  // Room for most of a loop, and to see the big wheel coming.
  viewHeightM: 13,
  ground: {
    soil: ['#5a4a7a', '#3a2e58', '#1f1838'],
    stone: 'rgba(255,220,255,.13)',
    cave: '#1b1440',
    cap: { depth: 15, edge: ['#a6e07a', '#5fae5a', '#35784c'], grass: ['#a6e07a', '#6cc05c', '#3f8f50'] },
    capped: ['grass', 'sand', 'snow'],
    strokes: {
      grass: GRASS,
      sand: GRASS,
      snow: GRASS,
      rock: { colour: '#8f7ad8', width: 0.22 },
      sinking: GRASS,
      ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' },
    },
  },
  dust: '#b9a8e0',
};
