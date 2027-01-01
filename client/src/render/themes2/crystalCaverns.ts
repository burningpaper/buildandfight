/**
 * How Crystal Caverns' ground looks: deep blue rock with a pale, worn top.
 * The colours are the design's LevelCrystal.
 * (themes.ts reads this file as it starts, so nothing here can use its helpers.)
 */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const WORN: StrokeStyle = { colour: '#a9b4ff', width: 0.22 };

export const CRYSTAL_CAVERNS_THEME: LevelTheme | null = {
  // Room above for the spikes in the roof, and to see where the rails go.
  viewHeightM: 15,
  ground: {
    soil: ['#3d3a7c', '#272456', '#141233'],
    stone: 'rgba(170,190,255,.16)',
    cave: '#0d0b24',
    cap: { depth: 14, edge: ['#a9b4ff', '#6a70c8', '#40428e'] },
    capped: ['grass', 'sand', 'snow', 'rock'],
    strokes: {
      grass: WORN,
      sand: WORN,
      snow: WORN,
      rock: WORN,
      sinking: WORN,
      ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' },
    },
  },
  dust: '#b9c0f0',
};
