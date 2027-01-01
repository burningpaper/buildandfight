/**
 * What the Gravity flipper shows: its own little orbit, as in its picture.
 * Charged up and ready, a soft purple glow. Light: a ring swings round the
 * vehicle while mint arrows stream up past it, and it all fades as the two
 * seconds run out. Drawn in centimetres (see space.ts).
 */
import { LiveLayer } from '../living/live.ts';
import { CM } from '../space.ts';
import type { MakeGadgetView } from './gadgetView.ts';

const [PURPLE, CYAN, MINT] = [0xb98cff, 0x7df3ff, 0x7dfcd0];
/** The last part of being light, when it all fades. */
const FADING = 0.25;
const ARROWS = 4;
const RING = { wide: 205, tall: 62, tilt: -0.3, steps: 14 };

export const flipView: MakeGadgetView | null = (_build, _textures, calm) => {
  const back = new LiveLayer();
  const front = new LiveLayer();
  for (const { root } of [back, front]) root.scale.set(1 / CM);
  let clock = 0;

  /** Half of the ring: the far half goes behind the vehicle, the near one in front. */
  const halfRing = (layer: LiveLayer, cx: number, cy: number, from: number, strength: number) => {
    const points = Array.from({ length: RING.steps + 1 }, (_, i) => {
      const turn = from + (i / RING.steps) * Math.PI;
      return onRing(cx, cy, turn);
    });
    layer.line(points, CYAN, 9, 0.85 * strength);
  };

  return {
    behind: back.root,
    front: front.root,
    update([light = 0, charge = 1], { x, y, roll }, dt) {
      if (!calm) clock += dt;
      back.begin();
      front.begin();
      const [cx, cy] = [x * CM, -y * CM];
      if (light <= 0) {
        if (charge >= 1) back.glow(cx, cy, 170, PURPLE, 0.3 + 0.08 * Math.sin(clock * 2.5));
        return;
      }
      const strength = Math.min(1, light / FADING);
      back.glow(cx, cy, 300, PURPLE, 0.8 * strength);
      halfRing(back, cx, cy, Math.PI, strength);
      halfRing(front, cx, cy, 0, strength);
      const [bx, by] = onRing(cx, cy, clock * 5);
      (Math.sin(clock * 5) > 0 ? front : back).dot(bx, by, 13, 0xffffff, strength);
      // Up is away from what it drives on.
      const up = roll === -1 ? 1 : -1;
      for (let i = 0; i < ARROWS; i++) {
        const along = (clock * 1.1 + i / ARROWS) % 1;
        const ax = cx + (i - (ARROWS - 1) / 2) * 92;
        const ay = cy + up * (along * 260 - 110);
        front.line([[ax - 16, ay - up * 12], [ax, ay], [ax + 16, ay - up * 12]], MINT, 8, 0.9 * strength * Math.sin(along * Math.PI));
      }
    },
  };
};

function onRing(cx: number, cy: number, turn: number): [number, number] {
  const [a, b] = [Math.cos(turn) * RING.wide, Math.sin(turn) * RING.tall];
  return [cx + a * Math.cos(RING.tilt) - b * Math.sin(RING.tilt), cy + a * Math.sin(RING.tilt) + b * Math.cos(RING.tilt)];
}
