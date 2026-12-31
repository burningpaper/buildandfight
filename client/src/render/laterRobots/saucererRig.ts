/**
 * Saucerer: a flying saucer in a wizard's hat. Its beam is part of the rig,
 * stretched to reach the ground from however high it flies. The whole cone
 * shows faintly from the first moment, so you can see where not to be, and a
 * brighter one comes down inside it: when that reaches the ground, you're caught.
 */
import { Container, Graphics } from 'pixi.js';
import { ROBOTS, SAUCERER, type Robot } from '../../../../shared/sim/robots/index.ts';
import { ease, piece, progress, type Moving, type RigFrame, type RigPlan, type RigSpec } from '../rigParts.ts';
import { ROBOT_TEXTURE_SCALE, type TextureSet } from '../textures.ts';

const UNITS = 120;
const spec: RigSpec = {
  unitsPerMetre: UNITS,
  originX: 172,
  originY: 118,
  originHeight: ROBOTS.saucerer.centreHeight,
  eyes: [
    { x: 161, y: 78, r: 9 },
    { x: 184, y: 78, r: 9 },
  ],
  weakSpot: { x: 172, y: 172, r: 12 },
  lightGoesOut: true,
  top: -78,
};

const BEAM = { colour: 0x7dfcd0, rim: 0xd8fff2, topY: 184, topHalf: 36, bottomHalf: SAUCERER.beamHalfWidth * UNITS };
/** The beam's picture reaches the ground when it hovers at its usual height. */
const BEAM_DRAWN = 438;

const GREEN = 0x7dfcd0;
const YELLOW = 0xffd84d;
const VIOLET = 0xc79bff;
/** The lamps round its rim; each colour blinks a third of a turn after the last. */
const LAMPS: [number, number, number][] = [
  [44, 126, GREEN],
  [92, 133, YELLOW],
  [146, 137, VIOLET],
  [200, 137, GREEN],
  [254, 133, YELLOW],
  [302, 126, VIOLET],
];
const BLINK_DELAY = new Map([
  [GREEN, 0],
  [YELLOW, 0.33],
  [VIOLET, 0.66],
]);

/** A ring round the beam, `down` of the way from the saucer (0) to the ground (1). */
function ring(g: Graphics, length: number, down: number, alpha: number, width = 6): void {
  const half = BEAM.topHalf + (BEAM.bottomHalf - BEAM.topHalf) * down;
  g.ellipse(spec.originX, BEAM.topY + length * down, half, half * 0.14).stroke({ color: BEAM.rim, width, alpha });
}

/** The bright part, coming down, and the ring on the ground it is heading for. */
function drawFilling(g: Graphics, length: number, down: number): void {
  const half = BEAM.topHalf + (BEAM.bottomHalf - BEAM.topHalf) * down;
  const x = spec.originX;
  const y = BEAM.topY + length * down;
  g.poly([x - BEAM.topHalf, BEAM.topY, x + BEAM.topHalf, BEAM.topY, x + half, y, x - half, y]).fill({ color: BEAM.colour, alpha: 0.55 });
  ring(g, length, down, 1, 9);
  g.ellipse(x, BEAM.topY + length, BEAM.bottomHalf, BEAM.bottomHalf * 0.14).fill({ color: BEAM.colour, alpha: 0.15 + 0.35 * down });
  ring(g, length, 1, 0.9);
}

/** Rings that rise up the beam with whoever is in it. */
function drawRising(g: Graphics, length: number, { clock, calm }: RigFrame): void {
  ring(g, length, 1, 1);
  for (let i = 0; i < 3; i++) {
    const risen = calm ? (i + 0.5) / 3 : (clock / 1.8 + i / 3) % 1;
    ring(g, length, 1 - risen, Math.min(1, 3 * risen, 3 * (1 - risen)));
  }
}

function build(root: Container, t: TextureSet): Moving {
  const beam = piece(t, 'saucerer-beam', spec.originX, BEAM.topY);
  const light = new Graphics();
  const ship = new Container();
  const lamps = LAMPS.map(([x, y, colour]) => {
    const lamp = piece(t, 'saucerer-lamp', 0, 0);
    lamp.position.set(x, y);
    lamp.tint = colour;
    return lamp;
  });
  ship.addChild(piece(t, 'saucerer'), ...lamps);
  ship.pivot.set(spec.originX, spec.originY);
  root.addChild(beam, light, ship);

  const showBeam = (robot: Robot, frame: RigFrame) => {
    const filling = robot.state === 'warning';
    light.clear();
    beam.visible = filling || robot.holding;
    if (!beam.visible) return;
    const length = spec.originY + (spec.originHeight + robot.lift) * UNITS - BEAM.topY;
    beam.scale.y = length / BEAM_DRAWN / ROBOT_TEXTURE_SCALE;
    beam.alpha = filling ? 0.55 : frame.calm ? 1 : 0.9 + 0.1 * Math.sin(frame.clock * 3.7);
    if (filling) drawFilling(light, length, progress(robot.timer, SAUCERER.warning));
    else drawRising(light, length, frame);
  };

  let wobble = 0;
  return {
    face: ship,
    animate(robot, frame) {
      const { dt, clock, calm } = frame;
      const asleep = robot.state === 'asleep';
      showBeam(robot, frame);
      wobble = ease(wobble, robot.state === 'stunned' ? 1 : 0, dt, 8);
      const swing = calm || asleep ? 0 : Math.sin(clock * 1.43);
      // Dizzy, it hangs askew; unless motion is reduced it rocks like a dropped plate as well.
      const rock = calm ? 0.16 : 0.24 * Math.sin(robot.timer * 7);
      ship.rotation = swing * 0.026 * (1 - wobble) + rock * wobble;
      ship.position.set(spec.originX, spec.originY + swing * 7 + wobble * 12);
      lamps.forEach((lamp, i) => {
        const delay = BLINK_DELAY.get(LAMPS[i]![2]) ?? 0;
        lamp.alpha = asleep ? 0.2 : calm ? 0.8 : 0.72 + 0.28 * Math.sin((clock + delay) * Math.PI * 2);
      });
    },
  };
}

export const saucerer: RigPlan = { spec, build };
