/**
 * How Lost Temple's ground looks: big old blocks of stone with golden signs on
 * them, grown over with grass and flowers.
 * (themes.ts reads this file as it starts, so nothing here can use its helpers.)
 */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const GRASS: StrokeStyle = { colour: '#6fa544', width: 0.3 };
const STONE: StrokeStyle = { colour: '#8d8765', width: 0.22 };

export const LOST_TEMPLE_THEME: LevelTheme | null = {
  // Room above for the boulder on its ledge.
  viewHeightM: 13,
  ground: {
    soil: ['#8d8765', '#5f5b45', '#383629'],
    stone: 'rgba(255,255,220,.06)',
    detail: 'blocks',
    cave: '#1b2417',
    cap: { depth: 13, edge: ['#b5d86a', '#6fa544', '#3f7336'], grass: ['#b5d86a', '#7cba4c', '#4a8a3c'], flowers: ['#ff6b6b', '#ffd84d', '#ff9de0'] },
    capped: ['grass', 'sand', 'snow'],
    strokes: { grass: GRASS, sand: GRASS, snow: GRASS, rock: STONE, sinking: STONE, ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' } },
  },
  dust: '#d8d3ab',
};
