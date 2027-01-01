/**
 * What the Ghost engine shows as it works: after a hit its vehicle goes
 * see-through, in a pale green glow with wisps streaming off it, for as long
 * as nothing can hurt it. Charged up and ready, it glows softly; while it's
 * charging it doesn't. Drawn in centimetres (see space.ts).
 */
import { LiveLayer } from '../living/live.ts';
import { CM } from '../space.ts';
import type { MakeGadgetView } from './gadgetView.ts';

const GREEN = 0xaaffe1;
const SEE_THROUGH = 0.42;
/** The last part of a haunting, when the vehicle comes back. */
const COMING_BACK = 0.2;
const WISPS = 5;

export const ghostView: MakeGadgetView = (_build, _textures, calm) => {
  const back = new LiveLayer();
  const front = new LiveLayer();
  for (const { root } of [back, front]) root.scale.set(1 / CM);
  let clock = 0;

  return {
    behind: back.root,
    front: front.root,
    update([haunting = 0, charge = 1], { x, y }, dt) {
      if (!calm) clock += dt;
      back.begin();
      front.begin();
      const [cx, cy] = [x * CM, -y * CM];
      if (haunting <= 0) {
        if (charge >= 1) back.glow(cx, cy, 190, GREEN, 0.28 + 0.08 * Math.sin(clock * 2.5));
        return 1;
      }
      const strength = Math.min(1, haunting / COMING_BACK);
      back.glow(cx, cy, 330, GREEN, 0.85 * strength);
      front.glow(cx, cy, 230, GREEN, 0.3 * strength);
      for (let i = 0; i < WISPS; i++) {
        const up = (clock * 0.9 + i / WISPS) % 1;
        const wx = cx + (i - 2) * 62 + Math.sin(clock * 4 + i * 2) * 16;
        front.oval(wx, cy - 60 - up * 150, 9 * (1 - up) + 3, 20 * (1 - up) + 6, 0xe1fff6, 0.6 * strength * (1 - up));
      }
      return 1 - (1 - SEE_THROUGH) * strength;
    },
  };
};
