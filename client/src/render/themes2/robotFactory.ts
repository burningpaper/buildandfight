/** How Robot Factory's ground looks: dark steel under a pale metal edge. */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const STEEL: StrokeStyle = { colour: '#8b98c0', width: 0.22, light: '#c5cee2' };
const ICE: StrokeStyle = { colour: '#bfe6fb', width: 0.32, light: '#ffffff' };

export const ROBOT_FACTORY_THEME: LevelTheme | null = {
  viewHeightM: 13,
  ground: {
    soil: ['#343d68', '#2b3358', '#1d2342'],
    stone: 'rgba(150,165,215,.16)',
    cave: '#151a33',
    cap: { depth: 14, edge: ['#c5cee2', '#8b98c0', '#56628c'] },
    capped: [],
    strokes: { grass: STEEL, sand: STEEL, snow: STEEL, rock: STEEL, sinking: STEEL, ice: ICE },
  },
  dust: '#aab4d4',
};
