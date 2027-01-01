/**
 * What the Crystal lamp shows as it works. Charged up, it twinkles. When it
 * flashes, a soft cone of light swells out in front of the vehicle and fades,
 * as far as it dazzles. It grows and fades gently and never flickers: it's a
 * glow, not a camera flash. Drawn in centimetres (see space.ts).
 */
import { LAMP } from '../../../../shared/sim/gadgets/lamp.ts';
import { headlightOf } from '../darkness.ts';
import { LiveLayer } from '../living/live.ts';
import { CM } from '../space.ts';
import type { MakeGadgetView } from './gadgetView.ts';

const LIGHT = 0xc9f6ff;
const CRYSTAL = 0x7df3ff;
/** The flash is at its brightest this far through. */
const SWELLS = 0.25;
const BRIGHTEST = 0.34;
const CONES = [1, 0.88, 0.76, 0.64, 0.52, 0.4] as const;

export const lampView: MakeGadgetView = (_build, _textures, calm) => {
  const layer = new LiveLayer();
  layer.root.scale.set(1 / CM);
  let clock = 0;

  /** The light spreads as it goes, in cones one inside another, so its edges are soft. */
  const cone = (x: number, y: number, angle: number, alpha: number) => {
    for (const share of CONES) {
      const reach = LAMP.reach * CM * (0.8 + 0.2 * share);
      const half = Math.atan(LAMP.spread) * share;
      const [up, down] = [-angle - half, -angle + half];
      layer.g.moveTo(x, y).lineTo(x + Math.cos(up) * reach, y + Math.sin(up) * reach)
        .quadraticCurveTo(x + Math.cos(-angle) * reach * 1.15, y + Math.sin(-angle) * reach * 1.15, x + Math.cos(down) * reach, y + Math.sin(down) * reach)
        .closePath().fill({ color: LIGHT, alpha: alpha / CONES.length });
    }
  };

  return {
    front: layer.root,
    update([left = 0, charge = 1], pose, dt) {
      if (!calm) clock += dt;
      layer.begin();
      const lamp = headlightOf(pose);
      const [x, y] = [lamp.x * CM, -lamp.y * CM];
      if (left > 0) {
        const gone = 1 - left;
        const bright = gone < SWELLS ? gone / SWELLS : left / (1 - SWELLS);
        cone(x, y, lamp.angle, BRIGHTEST * bright);
        layer.glow(x, y, 210, LIGHT, 0.9 * bright);
        return;
      }
      layer.glow(x, y, 70, CRYSTAL, 0.5 * charge * (charge >= 1 ? 0.85 + 0.15 * Math.sin(clock * 3) : 0.5));
    },
  };
};
