/** How Pirate Cove's ground looks: pale sandy islands, wet and brown underneath. */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const SAND: StrokeStyle = { colour: '#f5dc9a', width: 0.3 };
const ROCK: StrokeStyle = { colour: '#8a6a4a', width: 0.22 };

export const PIRATE_COVE_THEME: LevelTheme | null = {
  viewHeightM: 13,
  ground: {
    soil: ['#d9ae6a', '#a87a45', '#6e4a2e'],
    stone: 'rgba(255,244,210,.22)',
    detail: 'ripples',
    cave: '#4a2f1d',
    cap: { depth: 24, edge: ['#fff3cb', '#f5dc9a', '#dcb56c'] },
    capped: ['grass', 'sand', 'snow'],
    strokes: { grass: SAND, sand: SAND, snow: SAND, rock: ROCK, sinking: ROCK, ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' } },
  },
  dust: '#fbe9c0',
};
