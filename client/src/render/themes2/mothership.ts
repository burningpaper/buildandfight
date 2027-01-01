/**
 * How The Mothership's floors look: dark blue metal plates with a bright edge.
 * Its ceilings, and the power running through both, are in world2/mothership.ts.
 * (themes.ts reads this file as it starts, so nothing here can use its helpers.)
 */
import type { LevelTheme, StrokeStyle } from '../themes.ts';

const EDGE: StrokeStyle = { colour: '#9fb0ea', width: 0.14 };

export const MOTHERSHIP_THEME: LevelTheme | null = {
  // The floor and the ceiling of a hall both have to fit.
  viewHeightM: 15,
  ground: {
    soil: ['#39457c', '#1d2650', '#0b0f26'],
    stone: 'rgba(0,0,0,0)',
    detail: 'plates',
    cave: '#0b0f26',
    cap: { depth: 10, edge: ['#9fb0ea', '#5c6aa4', '#39457c'] },
    capped: [],
    strokes: { grass: EDGE, sand: EDGE, snow: EDGE, rock: EDGE, sinking: EDGE, ice: { colour: '#bfe6fb', width: 0.32, light: '#ffffff' } },
  },
  dust: '#a9b8ec',
};
