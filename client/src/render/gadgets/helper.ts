/** The Helper bot, flying beside its vehicle, and its zaps. With Reduce Motion on its blades stay still; it still goes where it goes. */
import { Graphics, Sprite } from 'pixi.js';
import { HELPER } from '../../../../shared/sim/gadgets/helper.ts';
import { PX_PER_M as PX } from '../space.ts';
import { requireTexture } from '../textures.ts';
import type { MakeGadgetView } from './gadgetView.ts';

/** How wide it's drawn, metres. */
const WIDE = 1.05;
/** It leans the way it's being pulled along: this much for each metre it's behind where it wants to be, and never more than this. Radians. */
const LEAN = { perMetre: 0.16, most: 0.35 } as const;
/** From its middle down to its mouth, where the zap comes from, px. */
const MOUTH_BELOW = 14;
const ZAP = { glow: '#3fe0ff', core: '#f2feff', kinks: 6, sway: 15 } as const;
/** Its blades, px from its middle. */
const BLADES = { above: 27, reach: 40, turns: 17 } as const;

/** A crooked line from one spot to another, px. */
function trace(g: Graphics, from: [number, number], to: [number, number], flicker: number): void {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const long = Math.max(1, Math.hypot(dx, dy));
  g.moveTo(...from);
  for (let i = 1; i < ZAP.kinks; i++) {
    const off = (i % 2 ? 1 : -1) * ZAP.sway * (0.6 + 0.4 * Math.sin(i * 2.4 + flicker));
    g.lineTo(from[0] + (dx * i) / ZAP.kinks - (dy / long) * off, from[1] + (dy * i) / ZAP.kinks + (dx / long) * off);
  }
  g.lineTo(...to);
}

function drawZap(g: Graphics, from: [number, number], to: [number, number], left: number): void {
  trace(g, from, to, left * 9);
  g.stroke({ color: ZAP.glow, width: 13, alpha: 0.5 * left, cap: 'round', join: 'round' });
  trace(g, from, to, left * 9);
  g.stroke({ color: ZAP.core, width: 5, alpha: 0.4 + 0.6 * left, cap: 'round', join: 'round' });
  g.circle(...to, 30 - 14 * left).stroke({ color: ZAP.glow, width: 6, alpha: left });
  g.circle(...to, 13 * left).fill(ZAP.core);
  g.circle(...from, 9 * left).fill(ZAP.core);
}

export const helperView: MakeGadgetView | null = (_build, textures, calm) => {
  const front = new Graphics();
  front.scale.set(1 / PX);
  const bot = new Sprite(requireTexture(textures, 'helper'));
  bot.anchor.set(0.5);
  bot.scale.set((WIDE * PX) / bot.texture.width);
  front.addChild(bot);
  let clock = 0;
  let before: number | null = null;
  return {
    front,
    update([dx, dy, zap = 0, zapX = 0, zapY = 0], { x, y }, dt) {
      front.clear();
      bot.visible = dx !== undefined && dy !== undefined;
      if (dx === undefined || dy === undefined) return;
      if (!calm) clock += dt;
      bot.position.set((x + dx) * PX, -(y + dy) * PX);
      before ??= dx;
      // Smoothed, so a friend's doesn't twitch from one message to the next.
      before += (dx - before) * Math.min(1, dt * 4);
      bot.rotation = Math.max(-LEAN.most, Math.min(LEAN.most, (before + HELPER.behind) * -LEAN.perMetre));
      const sweep = Math.cos(clock * BLADES.turns) * BLADES.reach;
      front.ellipse(bot.x, bot.y - BLADES.above, Math.abs(sweep), 3.5).fill({ color: '#c5cee2', alpha: 0.55 });
      if (zap > 0) drawZap(front, [bot.x, bot.y + MOUTH_BELOW], [(x + zapX) * PX, -(y + zapY) * PX], zap);
    },
  };
};
