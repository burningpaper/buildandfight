/**
 * What the Battering ram shows as it works: wind streaming past its nose once
 * it's going fast enough to knock somebody flying, and a star of sparks when
 * it does. Drawn in centimetres (see space.ts).
 */
import { Graphics } from 'pixi.js';
import { CM } from '../space.ts';
import type { MakeGadgetView } from './gadgetView.ts';

/** The ram's tip is this far in front of the vehicle's middle, and this far below it, cm. */
const TIP = { ahead: 205, down: 8 };
const WIND = 0xfff3c4;
const SPARK = 0xffc928;
const POINTS = 9;

/** A star with points of two lengths. */
function star(g: Graphics, x: number, y: number, size: number, turn: number): Graphics {
  const corners = Array.from({ length: POINTS * 2 }, (_, i) => {
    const out = size * (i % 2 ? 0.42 : i % 4 ? 0.8 : 1);
    const a = turn + (i / (POINTS * 2)) * 2 * Math.PI;
    return [x + Math.cos(a) * out, y + Math.sin(a) * out];
  });
  return g.poly(corners.flat());
}

export const ramView: MakeGadgetView | null = (_build, _textures, calm) => {
  const front = new Graphics();
  front.scale.set(1 / CM);
  let clock = 0;

  /** Two curved lines that wrap round the nose. */
  const drawWind = (ready: number) => {
    const flicker = calm ? 0 : Math.sin(clock * 30) * 5;
    for (const side of [-1, 1]) {
      for (const [out, alpha] of [[0, 0.85], [22, 0.45]] as const) {
        front.moveTo(TIP.ahead + 26 + out + flicker, TIP.down + side * 6).quadraticCurveTo(TIP.ahead + 10 + out, TIP.down + side * (48 + out), TIP.ahead - 90, TIP.down + side * (66 + out));
        front.stroke({ color: WIND, width: 7, alpha: alpha * ready, cap: 'round' });
      }
    }
  };

  const drawKnock = (fresh: number) => {
    const size = calm ? 95 : 130 - 60 * fresh;
    star(front, TIP.ahead + 30, TIP.down, size, 0.3).fill({ color: SPARK, alpha: fresh });
    star(front, TIP.ahead + 30, TIP.down, size * 0.58, 0.1).fill({ color: 0xffffff, alpha: fresh });
  };

  return {
    front,
    update([ready = 0, fresh = 0], { x, y, angle, roll = 1 }, dt) {
      clock += dt;
      front.clear();
      front.position.set(x, -y);
      front.rotation = -angle;
      // On a ceiling it's the other way up, like its vehicle.
      front.scale.y = roll / CM;
      if (ready >= 1) drawWind(ready);
      if (fresh > 0) drawKnock(fresh);
    },
  };
};
