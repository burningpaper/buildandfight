/** What the Boat hull shows on the water: foam along the boat, and a wave at its bow when it's moving. */
import { Graphics } from 'pixi.js';
import { HULL } from '../../../../shared/sim/gadgets/hull.ts';
import { PX_PER_M as PX } from '../space.ts';
import type { MakeGadgetView } from './gadgetView.ts';

const FOAM = '#f0fcff';
/** Half the length of a car, px. */
const HALF = 118;
/** Faster than this, m/s, it makes a wave. */
const UNDER_WAY = 1;

export const hullView: MakeGadgetView | null = (_build, _textures, calm) => {
  const front = new Graphics();
  front.scale.set(1 / PX);
  let clock = 0;
  return {
    front,
    update([afloat], { x, y, vx }, dt) {
      front.clear();
      if (!afloat) return;
      if (!calm) clock += dt;
      const surface = (-y + HULL.rides) * PX;
      for (let i = 0; i < 9; i++) {
        const along = -HALF + (i / 8) * 2 * HALF;
        const size = 15 + 4 * Math.sin(clock * 3 + i * 1.9);
        front.ellipse(x * PX + along, surface + (i % 2) * 4, size, size * 0.5).fill({ color: FOAM, alpha: 0.6 });
      }
      if (Math.abs(vx) < UNDER_WAY) return;
      const way = Math.sign(vx);
      const bow = x * PX + way * (HALF + 8);
      const tall = 16 + Math.min(20, Math.abs(vx) * 4);
      front.moveTo(bow - way * 26, surface + 6).quadraticCurveTo(bow, surface - tall, bow + way * 30, surface + 6).fill({ color: FOAM, alpha: 0.8 });
    },
  };
};
