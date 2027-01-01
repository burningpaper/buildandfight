/** What's special about driving in The Mothership: gravity pads (sim/upsideDown.ts), and a word before each new thing. */
import { UpsideDown } from '../upsideDown.ts';
import type { MakeTwist, TwistContext } from './twist.ts';

/** It says what's coming this far before you get there, metres. */
const WARN_M = 13;

export const mothershipTwist: MakeTwist | null = (_world, level) => {
  const gravity = new UpsideDown(level.upsideDowns);
  const pads = (level.upsideDowns ?? []).flatMap((zone) => zone.pads).filter((pad) => pad.on === 'floor');
  const ahead = [
    ...pads.map((pad) => ({ what: pad.beat ? 'blinkingAhead' : 'padAhead', x: pad.x, y: pad.y })),
    ...(level.drops ?? []).map(({ from, y }) => ({ what: 'shaftAhead', x: from, y })),
  ];
  let lastX: number | null = null;

  const warn = ({ me, tell }: TwistContext) => {
    for (const { what, x, y } of ahead) if (lastX !== null && lastX < x - WARN_M && me.x >= x - WARN_M) tell(what, x, y);
    lastX = me.x;
  };

  return {
    before(ctx) {
      gravity.before(ctx);
      warn(ctx);
    },
    reset() {
      gravity.reset();
      lastX = null;
    },
  };
};
