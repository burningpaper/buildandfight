/**
 * How Spooky Manor's ground looks: purple earth under mossy grass out of
 * doors, and old floorboards inside. The colours are the design's LevelHaunted.
 * (themes.ts reads this file as it starts, so nothing here can use its helpers.)
 */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const MOSS: StrokeStyle = { colour: '#4f7a4c', width: 0.3 };
const FLOORBOARDS: StrokeStyle = { colour: '#7a4f3a', width: 0.12, light: '#d9a06c', slab: 0.34 };

export const SPOOKY_MANOR_THEME: LevelTheme | null = {
  // Room above for the chandeliers, and to see well ahead in the dark.
  viewHeightM: 13,
  ground: {
    soil: ['#3c3358', '#251d3c', '#130e24'],
    stone: 'rgba(200,190,255,.12)',
    cave: '#1b1430',
    cap: { depth: 20, edge: ['#8fb86a', '#4f7a4c', '#2c4a3a'], grass: ['#8fb86a', '#5d8a52', '#3c6446'] },
    capped: ['grass', 'sand', 'snow'],
    strokes: {
      grass: MOSS,
      sand: MOSS,
      snow: MOSS,
      rock: FLOORBOARDS,
      sinking: FLOORBOARDS,
      ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' },
    },
  },
  dust: '#9a8fc0',
};
