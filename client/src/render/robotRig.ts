/**
 * One robot on screen, put back together from the Robot guide's pieces.
 *
 * Everything inside a rig is in the guide's own art units, the way the
 * symbol was drawn, facing left. The rig's root scales that down to metres
 * and mirrors it when the robot turns right. So a wheel at (48, 98) in the
 * guide is at (48, 98) here, and the numbers below can be checked against
 * `design/Robot guide.html` by eye.
 *
 * A rig shows three things the fight depends on (spec: "every attack is
 * readable"): eyes shut while asleep, an orange glow while it warns, and a
 * red glow on its weak spot while that's open. Everything else is life:
 * wheels roll with the distance actually moved, Buzzbolt's rotor spins,
 * Boingo's spring squashes, Snapjaw's claw rises and reaches.
 */
import { Container, Graphics, Sprite } from 'pixi.js';
import { ROBOTS, type Robot, type RobotKind } from '../../../shared/sim/robots/index.ts';
import { ROBOT_TEXTURE_SCALE, requireTexture, robotArtBox, type TextureSet } from './textures.ts';

export interface RigFrame {
  dt: number;
  clock: number;
  /** Reduce Motion: no bobbing, shaking or pulsing. Wheels still turn as the robot really moves. */
  calm: boolean;
}

/** A circle in art units: an eye or a weak spot. */
interface Spot {
  x: number;
  y: number;
  r: number;
}

interface RigSpec {
  /** Art units to the metre, from the guide's drawing at 42 px per metre. */
  unitsPerMetre: number;
  /** The art point that sits on the robot's position… */
  originX: number;
  originY: number;
  /** …this many metres above the ground under it. */
  originHeight: number;
  eyes: Spot[];
  /** Its red target, if it has one; otherwise its eyes glow when it's open. */
  weakSpot: Spot | null;
  /** The art y of the top of its head, for dizzy stars and the health bar. */
  top: number;
}

const SPECS: Record<RobotKind, RigSpec> = {
  zipbug: { unitsPerMetre: 168.4, originX: 94, originY: 116, originHeight: 0, eyes: [{ x: 56, y: 62, r: 13 }], weakSpot: null, top: 20 },
  buzzbolt: {
    unitsPerMetre: 172.7,
    originX: 110,
    originY: 98,
    originHeight: ROBOTS.buzzbolt.centreHeight,
    eyes: [{ x: 88, y: 98, r: 24 }],
    weakSpot: null,
    top: 20,
  },
  boingo: {
    unitsPerMetre: 168.8,
    originX: 86,
    originY: 264,
    originHeight: 0,
    eyes: [
      { x: 62, y: 56, r: 13 },
      { x: 108, y: 56, r: 13 },
    ],
    weakSpot: null,
    top: 0,
  },
  // Sized so its solid ball is the simulation's 0.7 m radius.
  rumbleball: {
    unitsPerMetre: 90 / ROBOTS.rumbleball.radius,
    originX: 115,
    originY: 115,
    originHeight: ROBOTS.rumbleball.centreHeight,
    eyes: [
      { x: 82, y: 115, r: 16 },
      { x: 142, y: 115, r: 16 },
    ],
    weakSpot: null,
    top: 0,
  },
  blockhead: {
    unitsPerMetre: 127.3,
    originX: 200,
    originY: 262,
    originHeight: 0,
    eyes: [{ x: 134, y: 112, r: 17 }],
    weakSpot: { x: 250, y: 130, r: 19 },
    top: 20,
  },
  snapjaw: {
    unitsPerMetre: 100,
    originX: 280,
    originY: 292,
    originHeight: 0,
    eyes: [
      { x: 184, y: 56, r: 17 },
      { x: 238, y: 42, r: 17 },
    ],
    weakSpot: { x: 330, y: 168, r: 21 },
    top: 14,
  },
};

const WARN = 0xff9a1f;
const WEAK = 0xff3b3b;
const LID = 0x141a33;
const STAR = 0xffd23f;
const ASLEEP_TINT = 0xa9afc0;
const HIT_TINT = 0xff8a8a;
const HIT_SECONDS = 0.14;

/** What a kind's builder hands back: what moves, and how. */
interface Moving {
  /** Where the glows are drawn; it moves with the face (Boingo's head rides its spring). */
  face: Container;
  /** `roll` is how far it moved this frame in metres, signed so that + turns a wheel clockwise in art. */
  animate(robot: Robot, frame: RigFrame, roll: number): void;
}

/** A piece of art as a sprite in art units, turning about (pivotX, pivotY). */
function piece(textures: TextureSet, name: string, pivotX?: number, pivotY?: number): Sprite {
  const box = robotArtBox(name);
  const x = pivotX ?? box.x;
  const y = pivotY ?? box.y;
  const sprite = new Sprite(requireTexture(textures, name));
  sprite.scale.set(1 / ROBOT_TEXTURE_SCALE);
  sprite.anchor.set((x - box.x) / box.w, (y - box.y) / box.h);
  sprite.position.set(x, y);
  return sprite;
}

/** Moves `value` towards `target`, quickly but not in one jump. */
function ease(value: number, target: number, dt: number, rate = 12): number {
  return value + (target - value) * Math.min(1, dt * rate);
}

function wheels(textures: TextureSet, name: string, xs: number[], pivotX: number, y: number): Sprite[] {
  return xs.map((x) => {
    const wheel = piece(textures, name, pivotX, y);
    wheel.x = x;
    return wheel;
  });
}

/** Crouches before a leap, and stretches on the way up. `feet` is the art y that stays on the ground. */
function crouchPose(feet: number): (root: Container, robot: Robot, frame: RigFrame) => void {
  let tall = 1;
  return (root, robot, { dt, clock, calm }) => {
    const target = !robot.leaping ? 1 : robot.state === 'warning' ? 0.68 + (calm ? 0 : 0.03 * Math.sin(clock * 40)) : 1.18;
    tall = ease(tall, target, dt, 16);
    root.scale.y = tall;
    root.y = (1 - tall) * feet;
  };
}

function zipbug(root: Container, t: TextureSet): Moving {
  const shell = piece(t, 'zipbug');
  const rolling = wheels(t, 'zipbug-wheel', [48, 94, 140], 48, 98);
  root.addChild(shell, ...rolling);
  const radius = 18 / SPECS.zipbug.unitsPerMetre;
  const pose = crouchPose(SPECS.zipbug.originY);
  return {
    face: root,
    animate(robot, frame, roll) {
      pose(root, robot, frame);
      for (const wheel of rolling) wheel.rotation += roll / radius;
      // A scurrying bounce while it moves.
      const moving = Math.abs(roll) > 0.002;
      shell.y = moving && !frame.calm ? -Math.abs(Math.sin(frame.clock * 24)) * 3 : 0;
    },
  };
}

function buzzbolt(root: Container, t: TextureSet): Moving {
  const rotor = piece(t, 'buzzbolt-rotor', 110, 30);
  root.addChild(rotor, piece(t, 'buzzbolt'));
  return {
    face: root,
    animate(robot, frame) {
      // Squashing the blades side to side reads as a spin.
      const spin = frame.calm ? 0.75 : 0.2 + 0.8 * Math.abs(Math.cos(frame.clock * 28));
      rotor.scale.x = spin / ROBOT_TEXTURE_SCALE;
      root.y = frame.calm || robot.state === 'asleep' ? 0 : Math.sin(frame.clock * 3) * 5;
    },
  };
}

function boingo(root: Container, t: TextureSet): Moving {
  const spring = piece(t, 'boingo-spring', 86, 240);
  const head = new Container();
  head.addChild(piece(t, 'boingo'));
  root.addChild(spring, piece(t, 'boingo-foot'), head);
  const springLength = 240 - 124;
  let squash = 1;
  return {
    face: head,
    animate(robot, frame) {
      const { dt, clock, calm } = frame;
      if (robot.state === 'stunned' && !calm) {
        // Dizzy: the spring wobbles and settles.
        squash = 1 + 0.2 * Math.sin(robot.timer * 16) * Math.exp(-robot.timer * 1.5);
      } else {
        const target =
          robot.state === 'warning' ? 0.6 + (calm ? 0 : 0.03 * Math.sin(clock * 40)) : robot.state === 'busy' ? 1.2 : calm ? 1 : 1 + 0.04 * Math.sin(clock * 5);
        squash = ease(squash, target, dt, 16);
      }
      spring.scale.y = squash / ROBOT_TEXTURE_SCALE;
      head.y = (1 - squash) * springLength;
    },
  };
}

function rumbleball(root: Container, t: TextureSet): Moving {
  const spikes = piece(t, 'rumbleball-spikes', 115, 115);
  root.addChild(spikes, piece(t, 'rumbleball'));
  // The bottom of the ball: its middle and its 90-unit radius.
  const pose = crouchPose(SPECS.rumbleball.originY + 90);
  return {
    face: root,
    animate(robot, frame, roll) {
      pose(root, robot, frame);
      spikes.rotation += roll / ROBOTS.rumbleball.radius;
      // Revving up: the spikes spin the way it's about to go, and it shudders.
      if (robot.state === 'warning') {
        spikes.rotation -= frame.dt * 14;
        root.x = frame.calm ? 0 : Math.sin(frame.clock * 60) * 2.5;
      } else root.x = 0;
    },
  };
}

function blockhead(root: Container, t: TextureSet): Moving {
  const treads = wheels(t, 'blockhead-wheel', [128, 176, 224, 272], 128, 224);
  const shield = piece(t, 'blockhead-shield', 39, 250);
  root.addChild(piece(t, 'blockhead'), ...treads, shield);
  const radius = 24 / SPECS.blockhead.unitsPerMetre;
  let lowered = 0;
  return {
    face: root,
    animate(robot, frame, roll) {
      for (const wheel of treads) wheel.rotation += roll / radius;
      // While it peeks, the shield swings down in front like a drawbridge.
      lowered = ease(lowered, robot.open > 0 ? 1 : 0, frame.dt, frame.calm ? 30 : 10);
      shield.rotation = -0.95 * lowered;
    },
  };
}

/** How far Snapjaw's claw tip is in front of its middle, in metres, before it reaches. */
const CLAW_TIP = (280 - 8) / 100;

function snapjaw(root: Container, t: TextureSet): Moving {
  const arm = new Graphics();
  const claw = piece(t, 'snapjaw-claw', 136, 120);
  const tail = piece(t, 'snapjaw-tail', 452, 112);
  root.addChild(piece(t, 'snapjaw-back'), arm, claw, tail, piece(t, 'snapjaw'));
  let lift = 0;
  let reach = 0;
  return {
    face: root,
    animate(robot, frame) {
      const { dt, clock, calm } = frame;
      const wave = (speed: number, size: number) => (calm ? 0 : Math.sin(clock * speed) * size);
      // Raised high while it warns, clamped down and shaking while it holds a car.
      const target = robot.state === 'warning' ? 0.5 + wave(40, 0.03) : robot.holding ? -0.12 + wave(22, 0.08) : robot.cooldown > 0 ? 0.25 : wave(2.5, 0.08);
      lift = ease(lift, target, dt, 14);
      claw.rotation = lift;
      // Its arm stretches out to the car it grabbed.
      const nose = Math.abs(robot.fromX - robot.x) - 1.55;
      reach = ease(reach, robot.holding ? Math.min(1.6, Math.max(0, nose + 0.5 - CLAW_TIP)) : 0, dt, 18);
      claw.x = 136 - reach * SPECS.snapjaw.unitsPerMetre;
      arm.clear();
      if (reach > 0.01) arm.moveTo(128, 120).lineTo(claw.x, claw.y).stroke({ color: 0x4a5368, width: 24, cap: 'round' });
      tail.rotation = wave(3, 0.12);
    },
  };
}

const BUILDERS: Record<RobotKind, (root: Container, textures: TextureSet) => Moving> = {
  zipbug,
  buzzbolt,
  boingo,
  rumbleball,
  blockhead,
  snapjaw,
};

export class RobotRig {
  /** In metres, placed in the world. */
  readonly root = new Container();
  /** Scales art units down to metres, and mirrors. */
  private readonly art = new Container();
  /** In art units: the guide's coordinates. Builders may nudge it (a bob, a shudder). */
  private readonly body = new Container();
  private readonly glow = new Graphics();
  private readonly spec: RigSpec;
  private readonly moving: Moving;
  private lastX: number;
  private hitTime = 0;

  constructor(
    readonly kind: RobotKind,
    textures: TextureSet,
    startX: number,
  ) {
    this.spec = SPECS[kind];
    this.moving = BUILDERS[kind](this.body, textures);
    this.moving.face.addChild(this.glow);
    this.art.addChild(this.body);
    this.root.addChild(this.art);
    this.art.pivot.set(this.spec.originX, this.spec.originY);
    this.lastX = startX;
  }

  /** How high its head is above the ground under it, in metres. */
  get height(): number {
    return (this.spec.originY - this.spec.top) / this.spec.unitsPerMetre + this.spec.originHeight;
  }

  /** A flash and a jolt when it's hurt. */
  hit(): void {
    this.hitTime = HIT_SECONDS;
  }

  update(robot: Robot, frame: RigFrame): void {
    const { spec } = this;
    // The guide draws them facing left; mirror when facing right.
    const flip = robot.facing > 0 ? -1 : 1;
    const moved = robot.x - this.lastX;
    this.lastX = robot.x;
    // A jump of more than a few metres is a restart, not rolling.
    const roll = Math.abs(moved) < 3 ? moved * flip : 0;
    this.moving.animate(robot, frame, roll);

    this.hitTime = Math.max(0, this.hitTime - frame.dt);
    const jolt = frame.calm ? 1 : 1 + 0.08 * (this.hitTime / HIT_SECONDS);
    const scale = jolt / spec.unitsPerMetre;
    this.art.scale.set(scale * flip, scale);
    this.root.position.set(robot.x, -(robot.y + robot.lift + spec.originHeight));
    this.art.tint = this.hitTime > 0 ? HIT_TINT : robot.state === 'asleep' ? ASLEEP_TINT : 0xffffff;
    this.drawGlow(robot, frame);
  }

  private drawGlow(robot: Robot, frame: RigFrame): void {
    const g = this.glow.clear();
    const { eyes, weakSpot } = this.spec;
    const pulse = frame.calm ? 1 : 1 + 0.18 * Math.sin(frame.clock * 16);
    if (robot.state === 'asleep') {
      for (const eye of eyes) {
        g.circle(eye.x, eye.y, eye.r * 1.3).fill(LID);
        g.moveTo(eye.x - eye.r, eye.y + eye.r * 0.2)
          .quadraticCurveTo(eye.x, eye.y + eye.r * 0.7, eye.x + eye.r, eye.y + eye.r * 0.2)
          .stroke({ color: 0x8a93a3, width: eye.r * 0.3, cap: 'round' });
      }
      return;
    }
    if (robot.state === 'warning') {
      for (const eye of eyes) {
        g.circle(eye.x, eye.y, eye.r * 2.2 * pulse).fill({ color: WARN, alpha: 0.35 });
        g.circle(eye.x, eye.y, eye.r * 1.3).stroke({ color: WARN, width: eye.r * 0.35 });
      }
    }
    if (robot.open > 0) {
      for (const spot of weakSpot ? [weakSpot] : eyes) {
        g.circle(spot.x, spot.y, spot.r * 2.4 * pulse).fill({ color: WEAK, alpha: 0.4 });
        g.circle(spot.x, spot.y, spot.r * 1.5).stroke({ color: 0xffe0e0, width: spot.r * 0.25 });
      }
    }
    if (robot.state === 'stunned' || robot.gripped > 0) this.drawStars(g, robot, frame);
  }

  /** Little stars circling its head while it's dizzy. */
  private drawStars(g: Graphics, robot: Robot, frame: RigFrame): void {
    const { eyes, top, unitsPerMetre } = this.spec;
    const cx = eyes.reduce((sum, eye) => sum + eye.x, 0) / eyes.length;
    const size = 0.45 * unitsPerMetre;
    const turn = frame.calm ? 0 : robot.timer * 5;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i / 3) * Math.PI * 2;
      const x = cx + Math.cos(a) * size;
      const y = top - 0.12 * unitsPerMetre + Math.sin(a) * size * 0.3;
      g.star(x, y, 5, size * 0.22, size * 0.1).fill(STAR);
    }
  }
}
