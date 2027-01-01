/** How Pixel Planet's ground looks: teal blocks, all the way down, under a bright edge. */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const EDGE: StrokeStyle = { colour: '#25a59e', width: 0.16, light: '#a6fff2', slab: 0.18 };

export const PIXEL_PLANET_THEME: LevelTheme | null = {
  // Room above for the boxes, and for how high the springs throw.
  viewHeightM: 13,
  ground: {
    soil: ['#2fb7b0', '#259691', '#186a6d'],
    stone: 'rgba(0,0,0,0)',
    detail: 'pixels',
    cave: '#0f4a50',
    cap: { depth: 10, edge: ['#a6fff2', '#2fb7b0', '#25a59e'] },
    capped: [],
    strokes: { grass: EDGE, sand: EDGE, snow: EDGE, rock: EDGE, sinking: EDGE, ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' } },
  },
  dust: '#a6fff2',
};
