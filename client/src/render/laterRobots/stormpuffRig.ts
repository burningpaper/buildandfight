/**
 * Stormpuff: an eye in a thundercloud. Seven puffs drift round it, four
 * behind and three in front. Blown away, they fly off and leave it bare and
 * shivering. The glow on the ground and the lightning are in robotMarks.ts,
 * as they belong to the ground, not to it.
 */
import { Container } from 'pixi.js';
import { ROBOTS, STORMPUFF } from '../../../../shared/sim/robots/index.ts';
import { atSize, ease, piece, progress, type Moving, type RigPlan, type RigSpec } from '../rigParts.ts';
import type { TextureSet } from '../textures.ts';

const spec: RigSpec = {
  unitsPerMetre: 111,
  originX: 154,
  originY: 124,
  originHeight: ROBOTS.stormpuff.centreHeight,
  eyes: [{ x: 146, y: 118, r: 31 }],
  // Its eye, with a glow small enough to leave the rest of its face showing.
  weakSpot: { x: 146, y: 118, r: 22 },
  top: -14,
};

/** The size the puff is drawn at. */
const PUFF_R = 46;
const PUFFS_BEHIND = [
  { x: 60, y: 130, r: 44 },
  { x: 248, y: 128, r: 46 },
  { x: 108, y: 86, r: 46 },
  { x: 204, y: 82, r: 48 },
];
const PUFFS_IN_FRONT = [
  { x: 92, y: 170, r: 40 },
  { x: 150, y: 186, r: 36 },
  { x: 212, y: 170, r: 42 },
];
/** The little bolts under the cloud, from the guide. They flicker one after another. */
const BOLTS = [
  { x: 84, y: 196, size: 1 },
  { x: 154, y: 204, size: 1.15 },
  { x: 222, y: 194, size: 0.95 },
];

function build(root: Container, t: TextureSet): Moving {
  const puff = ({ r }: { r: number }) => {
    const sprite = piece(t, 'stormpuff-puff', 0, 0);
    sprite.scale.set(atSize(r / PUFF_R));
    return sprite;
  };
  const behind = PUFFS_BEHIND.map(puff);
  const inFront = PUFFS_IN_FRONT.map(puff);
  const bolts = BOLTS.map(({ x, y, size }) => {
    const bolt = piece(t, 'stormpuff-bolt', 0, 0);
    bolt.position.set(x, y);
    bolt.scale.set(atSize(size));
    return bolt;
  });
  const coilGlow = piece(t, 'stormpuff-glow');
  const arc = piece(t, 'stormpuff-arc', 155, 2);
  root.addChild(...bolts, ...behind, piece(t, 'stormpuff'), coilGlow, arc, ...inFront);
  root.pivot.set(spec.originX, spec.originY);

  const cloud = [...PUFFS_BEHIND, ...PUFFS_IN_FRONT].map((home, i) => ({ home, sprite: [...behind, ...inFront][i]! }));
  /** 0 is a whole cloud, 1 is none. */
  let blown = 0;

  return {
    face: root,
    animate(robot, { dt, clock, calm }) {
      const asleep = robot.state === 'asleep';
      const warning = robot.state === 'warning';
      const bare = robot.open > 0;
      const swing = calm || asleep ? 0 : Math.sin(clock * 1.43);
      const shiver = bare && !calm ? Math.sin(clock * 45) * 3 : 0;
      root.position.set(spec.originX + shiver, spec.originY + swing * 9);
      root.rotation = swing * 0.026;

      blown = ease(blown, bare ? 1 : 0, dt, bare ? 9 : 4);
      const gathering = warning ? progress(robot.timer, STORMPUFF.warning) : 0;
      cloud.forEach(({ home, sprite }, i) => {
        const drift = calm ? 0 : Math.sin(clock * 1.65 - i * 0.61);
        const away = calm ? 1 : 1 + blown * 1.6;
        sprite.x = spec.originX + (home.x - spec.originX) * away;
        sprite.y = spec.originY + (home.y - spec.originY) * away - 2 - drift * 2;
        // It swells and darkens as the lightning gathers.
        sprite.scale.set(atSize((home.r / PUFF_R) * (1.015 + drift * 0.065 + gathering * 0.07) * (1 - blown * 0.35)));
        sprite.alpha = 1 - blown;
        sprite.visible = blown < 0.98;
        sprite.tint = 0x10101 * Math.round(255 - 70 * gathering);
      });

      // The coils crackle: the arc jumps about, but its light only brightens.
      coilGlow.visible = arc.visible = !asleep && !bare;
      coilGlow.alpha = arc.alpha = warning || robot.state === 'busy' ? 0.7 + 0.3 * gathering : calm ? 0.4 : 0.4 + 0.15 * Math.sin(clock * 4.5);
      arc.scale.y = atSize(warning && !calm ? 1.2 + 0.9 * Math.sin(clock * 38) : 1);
      bolts.forEach((bolt, i) => {
        bolt.visible = warning && (calm || Math.floor(clock * 4) % BOLTS.length === i);
      });
    },
  };
}

export const stormpuff: RigPlan = { spec, build };
