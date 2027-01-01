/**
 * How Sugar Rush's ground looks: chocolate cake under thick pink icing.
 * (themes.ts reads this file as it starts, so nothing here can use its helpers.)
 */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const ICING: StrokeStyle = { colour: '#ff9ccb', width: 0.3 };
const WAFER: StrokeStyle = { colour: '#c98a5a', width: 0.16, light: '#f3cf9f', slab: 0.5 };

export const SUGAR_RUSH_THEME: LevelTheme | null = {
  // Room above for the biggest bounces.
  viewHeightM: 13,
  ground: {
    soil: ['#8a4f2e', '#5f321d', '#3c1d12'],
    stone: 'rgba(255,225,190,.16)',
    cave: '#341810',
    cap: { depth: 30, edge: ['#ffe3f1', '#ff9ccb', '#e565a3'] },
    capped: ['grass', 'sand', 'snow'],
    strokes: { grass: ICING, sand: ICING, snow: ICING, rock: WAFER, sinking: WAFER, ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' } },
  },
  dust: '#ffd3e8',
  splash: [0x8a4a26, 0xd9a06b],
};
