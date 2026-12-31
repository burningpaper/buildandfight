/**
 * Chatterbox: wind-up teeth in trainers. Its jaws chatter while its spring
 * lasts, its key turns with them, and its shoes run underneath. Winding up
 * is the warning: an orange ring closes round the key as the spring tightens.
 */
import { Container, Graphics } from 'pixi.js';
import { CHATTERBOX, LEAP, type Robot } from '../../../../shared/sim/robots/index.ts';
import { WARN, atSize, crouchPose, ease, piece, progress, type Moving, type RigFrame, type RigPlan, type RigSpec } from '../rigParts.ts';
import type { TextureSet } from '../textures.ts';

const SOLES = 225;
const spec: RigSpec = {
  unitsPerMetre: 160,
  originX: 110,
  originY: SOLES,
  originHeight: 0,
  eyes: [
    { x: 80, y: 2, r: 17 },
    { x: 130, y: 2, r: 17 },
  ],
  weakSpot: { x: 212, y: 110, r: 10.4 },
  lightGoesOut: true,
  top: -26,
};

const KEY = { x: 240, y: 110 };
const HINGE_X = 196;
const SHOES = [
  { x: 66, y: 214, step: 0 },
  { x: 150, y: 214, step: Math.PI },
];
/** How wide the jaws go in the guide, radians. */
const UPPER = (9 * Math.PI) / 180;
const LOWER = (4 * Math.PI) / 180;

/** How far open its mouth is: 0 is shut, 1 is the guide's widest. */
function gape(robot: Robot, { clock, calm }: RigFrame): number {
  const chatter = (speed: number) => 0.5 - 0.5 * Math.cos(clock * speed);
  const mouthful = robot.recoil > 0 || (robot.leaping && robot.leapHit);
  switch (robot.state) {
    case 'warning':
    case 'asleep':
      return 0;
    case 'stunned':
      return calm ? 1.1 : 0.9 + 0.4 * chatter(4);
    case 'busy':
      if (mouthful) return 0;
      if (robot.leaping) return 2.2;
      return calm ? 1.4 : 2 * chatter(30);
    default:
      return calm ? 0.5 : chatter(21);
  }
}

/** Turns of the key a second, + unwinding. Wound back, it goes the other way. */
function keySpeed(robot: Robot, calm: boolean): number {
  if (robot.state === 'asleep' || robot.state === 'stunned') return 0;
  if (robot.state === 'warning') return -1.6;
  if (robot.state === 'busy') return calm ? 1 : 2.4;
  return 0.8;
}

/** A ring that closes round the key: when it's whole, here it comes. */
function drawWinding(g: Graphics, robot: Robot): void {
  g.clear();
  if (robot.state !== 'warning') return;
  const wound = progress(robot.timer, robot.leaping ? LEAP.warning : CHATTERBOX.warning);
  const from = -Math.PI / 2;
  g.circle(KEY.x, KEY.y, 58).stroke({ color: WARN, width: 12, alpha: 0.3 });
  if (wound <= 0) return;
  const to = from - wound * Math.PI * 2;
  g.moveTo(KEY.x, KEY.y - 58).arc(KEY.x, KEY.y, 58, from, to, true).stroke({ color: WARN, width: 12, cap: 'round' });
}

function build(root: Container, t: TextureSet): Moving {
  const shoes = SHOES.map(({ x, y }) => {
    const shoe = piece(t, 'chatterbox-shoe', 0, 0);
    shoe.position.set(x, y);
    return shoe;
  });
  const shell = new Container();
  const key = piece(t, 'chatterbox-key', KEY.x, KEY.y);
  const lower = piece(t, 'chatterbox-lower', HINGE_X, 120);
  const upper = piece(t, 'chatterbox', HINGE_X, 110);
  const winding = new Graphics();
  shell.addChild(key, piece(t, 'chatterbox-light'), lower, upper, winding);
  // Slumping turns it about its soles.
  shell.pivot.set(spec.originX, SOLES);
  root.addChild(...shoes, shell);

  const crouch = crouchPose(SOLES);
  let open = 0;
  let turn = 0;
  let stride = 0;
  let running = 0;
  let slump = 0;

  return {
    face: shell,
    animate(robot, frame, roll) {
      const { dt, clock, calm } = frame;
      crouch(root, robot, frame);
      open = ease(open, gape(robot, frame), dt, 40);
      upper.rotation = UPPER * open;
      lower.rotation = -LOWER * open;

      turn += keySpeed(robot, calm) * Math.PI * 2 * dt;
      key.scale.y = atSize(Math.cos(turn));
      drawWinding(winding, robot);

      // Quick little steps whatever its speed: real ones would be a blur.
      const moving = Math.abs(roll) > 0.002;
      running = ease(running, moving ? 1 : 0, dt, 14);
      if (moving) stride += dt * (robot.state === 'busy' ? 24 : 14) * -Math.sign(roll);
      slump = ease(slump, robot.state === 'stunned' ? 1 : 0, dt, 9);
      shoes.forEach((shoe, i) => {
        const { x, y, step } = SHOES[i]!;
        const splay = (i === 0 ? -14 : 14) * slump;
        shoe.x = x + splay - Math.cos(stride + step) * 16 * running;
        shoe.y = y - Math.max(0, Math.sin(stride + step)) * 15 * running;
      });

      const wound = robot.state === 'warning' ? progress(robot.timer, CHATTERBOX.warning) : 0;
      const tremble = calm ? 0 : Math.sin(clock * 55) * 2.5 * wound;
      const bounce = calm ? 0 : Math.abs(Math.sin(stride)) * 5 * running;
      // Leaning back as it winds, forward as it runs, and sagging when it's run down.
      const lean = robot.state === 'busy' ? -0.07 * running : 0.09 * wound;
      shell.rotation = ease(shell.rotation, lean - 0.1 * slump, dt, 14);
      shell.scale.y = 1 - 0.13 * slump - 0.05 * wound;
      shell.position.set(spec.originX + tremble, SOLES - bounce + 6 * slump);
    },
  };
}

export const chatterbox: RigPlan = { spec, build };
