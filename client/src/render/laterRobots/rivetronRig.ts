/**
 * Rivetron: a rivet gun on four legs. The guide's barrel is pushed a little
 * into its body, and its legs are a little longer, so that rivets leave from
 * the tip of the barrel (RIVETRON.muzzle) and hits land on its body.
 */
import { Container, Graphics, type Sprite } from 'pixi.js';
import { RIVETRON, type Robot } from '../../../../shared/sim/robots/index.ts';
import { WARN, atSize, ease, piece, progress, type Moving, type RigFrame, type RigPlan, type RigSpec } from '../rigParts.ts';
import type { TextureSet } from '../textures.ts';

const UNITS = 105;
/** The middle of the barrel. */
const BARREL_Y = 111;
const ORIGIN_X = 163;
const TIP_X = ORIGIN_X - RIVETRON.muzzle.ahead * UNITS;
const FEET = BARREL_Y + RIVETRON.muzzle.up * UNITS;
/** How far the barrel is pushed in: the guide's tip is at -26. */
const PUSHED_IN = TIP_X + 26;

const spec: RigSpec = {
  unitsPerMetre: UNITS,
  originX: ORIGIN_X,
  originY: FEET,
  originHeight: 0,
  eyes: [{ x: 142, y: 104, r: 19 }],
  weakSpot: { x: 222, y: 112, r: 14.4 },
  lightGoesOut: true,
  top: 6,
};

/** A leg, from the guide: where it joins the body, its knee, and where the foot hangs from, above the ground. */
interface Leg {
  hip: [number, number];
  knee: [number, number];
  foot: [number, number];
  /** Where in a step it starts: legs across from each other move together. */
  step: number;
}
const BACK_LEGS: Leg[] = [
  { hip: [124, 142], knee: [86, 104], foot: [52, 23], step: 0 },
  { hip: [204, 142], knee: [250, 102], foot: [288, 23], step: 0.5 },
];
const FRONT_LEGS: Leg[] = [
  { hip: [140, 160], knee: [112, 162], foot: [104, 17], step: 0.5 },
  { hip: [196, 160], knee: [226, 162], foot: [236, 17], step: 0 },
];
/** How far a foot swings either side of where it stands, and how high it lifts. */
const SWING = 24;
const LIFT = 16;

/** Lays a strut (drawn 100 long, from its left end) from one point to another. */
function layStrut(strut: Sprite, x0: number, y0: number, x1: number, y1: number): void {
  strut.position.set(x0, y0);
  strut.rotation = Math.atan2(y1 - y0, x1 - x0);
  strut.scale.x = atSize(Math.hypot(x1 - x0, y1 - y0) / 100);
}

/** One leg. `walked` is in steps, so a planted foot stays where it is on the ground while the body passes over. */
function makeLeg(root: Container, t: TextureSet, leg: Leg): (walked: number, walking: number, sink: number) => void {
  const thigh = piece(t, 'rivetron-strut', 0, 0);
  const shin = piece(t, 'rivetron-strut', 0, 0);
  const joint = piece(t, 'rivetron-joint', 0, 0);
  const foot = piece(t, 'rivetron-foot', 0, 0);
  root.addChild(thigh, shin, joint, foot);
  return (walked, walking, sink) => {
    const at = (((walked + leg.step) % 1) + 1) % 1;
    const planted = at < 0.5;
    const swing = (planted ? 1 - 4 * at : 4 * at - 3) * SWING * walking;
    const lift = planted ? 0 : Math.sin((at - 0.5) * Math.PI * 2) * LIFT * walking;
    const [hipX, hipY] = [leg.hip[0], leg.hip[1] + sink];
    const [kneeX, kneeY] = [leg.knee[0] + swing * 0.45, leg.knee[1] + sink - lift * 0.5];
    const [footX, footY] = [leg.foot[0] + swing, FEET - leg.foot[1] - lift];
    layStrut(thigh, hipX, hipY, kneeX, kneeY);
    layStrut(shin, kneeX, kneeY, footX, footY);
    joint.position.set(kneeX, kneeY);
    foot.position.set(footX, footY);
  };
}

/** The warning: heat gathers at the muzzle, and a ring closes in on it. Then a flash for each rivet. */
function drawMuzzle(g: Graphics, robot: Robot, kick: number, { clock, calm }: RigFrame): void {
  g.clear();
  if (robot.state === 'warning') {
    const ready = progress(robot.timer, RIVETRON.warning);
    const pulse = calm ? 1 : 1 + 0.1 * Math.sin(clock * 16);
    g.circle(TIP_X, BARREL_Y, (20 + 34 * ready) * pulse).fill({ color: WARN, alpha: 0.25 + 0.2 * ready });
    g.circle(TIP_X, BARREL_Y, 8 + 14 * ready).fill({ color: 0xffe27a, alpha: 0.6 + 0.4 * ready });
    g.circle(TIP_X, BARREL_Y, 95 - 65 * ready).stroke({ color: WARN, width: 8, alpha: 0.5 + 0.5 * ready });
  }
  if (kick > 0.4) g.star(TIP_X - 14, BARREL_Y, 7, 40 * kick, 17 * kick).fill(0xffe27a);
}

function build(root: Container, t: TextureSet): Moving {
  const legs = (each: Leg[]) => each.map((leg) => makeLeg(root, t, leg));
  const backLegs = legs(BACK_LEGS);
  const body = new Container();
  const drum = piece(t, 'rivetron-drum', 196, 46);
  const barrel = piece(t, 'rivetron-barrel', 0, 0);
  const muzzle = new Graphics();
  body.addChild(drum, barrel, piece(t, 'rivetron'));
  root.addChild(body);
  const allLegs = [...backLegs, ...legs(FRONT_LEGS)];
  root.addChild(muzzle);

  let walked = 0;
  let walking = 0;
  let shots: number | null = null;
  let kick = 0;
  let sink = 0;
  return {
    face: body,
    animate(robot, frame, roll) {
      const { dt, clock, calm } = frame;
      // The count stays at three until the next volley's first rivet, when it goes straight back to one.
      if (shots !== null && robot.shots !== shots && robot.shots > 0) kick = 1;
      shots = robot.shots;
      kick = Math.max(0, kick - dt * 6);

      // A whole step covers four swings of ground.
      walked += (roll * UNITS) / (4 * SWING);
      walking = ease(walking, Math.abs(roll) > 0.001 ? 1 : 0, dt, 10);
      // It squats to reload.
      sink = ease(sink, robot.open > 0 ? 9 : 0, dt, 8);
      const bob = calm ? 0 : Math.sin(walked * Math.PI * 4) * 2.5 * walking;
      const breath = calm || robot.state === 'asleep' ? 0 : Math.sin(clock * 3) * 1.2;
      // The barrel stays at its height while it aims and fires.
      const steady = robot.state === 'warning' || robot.state === 'busy';
      body.y = steady ? 0 : sink + bob + breath;
      for (const step of allLegs) step(walked, walking, body.y);

      barrel.x = PUSHED_IN + 16 * kick;
      if (robot.open > 0) drum.rotation += dt * (calm ? 1.5 : 7);
      drawMuzzle(muzzle, robot, kick, frame);
    },
  };
}

export const rivetron: RigPlan = { spec, build };
