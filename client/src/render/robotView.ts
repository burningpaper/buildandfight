/**
 * The robots and everything they throw, on screen.
 *
 * Each robot is a rig built from the Robot guide's art (see robotRig.ts),
 * made when it first appears and dropped when it's destroyed. Drawn over
 * them in one Graphics: the red spot under a Buzzbolt about to fire, its
 * bullets, Blockhead's launcher, rockets and their smoke, health bars once a
 * robot is hurt, health pickups, and the pops when robots and rockets burst.
 * What a silly weapon has done to a robot goes on top of it (trickView.ts).
 * Robots on a ceiling (ceiling.ts) are drawn on a side of their own, where
 * everything is the other way up: nothing else here knows about them.
 * The squad owns all the state; this only looks at it (the smoke is the one
 * thing it remembers, as it lingers after a rocket has gone).
 */
import { Container, Graphics } from 'pixi.js';
import { BLOCKHEAD, isUnderground, wayOf, type Bullet, type Pickup, type Robot, type RobotKind, type Rocket } from '../../../shared/sim/robots/index.ts';
import { drawMarks, round } from './robotMarks.ts';
import { RobotRig } from './robotRig.ts';
import type { RigFrame } from './rigParts.ts';
import type { TextureSet } from './textures.ts';
import type { Tether } from './sillyGun.ts';
import { inSight, type View } from './space.ts';
import { TrickView } from './trickView.ts';

const WEAK = 0xff3b3b;
/** Robots' bullets. */
const TRACER = 0xff5a1f;
const HEAL = 0x3fcf6a;
const POP_SECONDS = 0.5;
/** Robots further than this past the edge of the screen aren't drawn, metres. More than the biggest one's reach. */
const OUT_OF_SIGHT_M = 5;
/** A Moltworm trails this far behind its head. */
const WORM_OUT_OF_SIGHT_M = 9;

/** The parts of a squad the view draws. */
export interface RobotScene {
  readonly robots: readonly Robot[];
  readonly rockets: readonly Rocket[];
  readonly bullets: readonly Bullet[];
  readonly pickups: readonly Pickup[];
}

/** Each robot's main colour, from the guide: the colour of its pop. */
const BODY: Record<RobotKind, number> = {
  zipbug: 0x8a4fd8,
  buzzbolt: 0xe0559b,
  boingo: 0x2fb5b0,
  rumbleball: 0x4a55b8,
  blockhead: 0x6f9a3c,
  snapjaw: 0xf2b53a,
  chatterbox: 0xe0559b,
  rivetron: 0xf2b01e,
  stormpuff: 0xa9a3cf,
  saucerer: 0x5a3fc0,
  moltworm: 0xff8a2f,
};

/** Blockhead's launcher is drawn apart from the rest of it, standing straight up: it's put away while a trick hides it or tips it over. */
const HIDES_LAUNCHER: ReadonlySet<Robot['trick']> = new Set(['frozen', 'flung', 'dancing', 'dragged'] as const);

/** How big the pop is when each kind is destroyed. */
export const POP_SIZE: Record<RobotKind, number> = {
  zipbug: 0.5,
  buzzbolt: 0.6,
  boingo: 0.8,
  rumbleball: 0.9,
  blockhead: 1.1,
  snapjaw: 1.8,
  chatterbox: 0.9,
  rivetron: 1.1,
  stormpuff: 1.3,
  saucerer: 1.4,
  moltworm: 1.5,
};

/** A puff of rocket smoke: it grows and fades. */
interface Puff {
  x: number;
  y: number;
  age: number;
}

const PUFF_SECONDS = 0.9;
const ROCKET_BLAST_SIZE = 0.9;

interface Pop {
  x: number;
  y: number;
  size: number;
  colour: number;
  age: number;
}

/** The robots on the floor, or those on ceilings, and what belongs to each of them. */
class Side {
  readonly root = new Container();
  readonly rigs = new Container();
  /** Marks on the ground, behind the robots: where a strike will land. */
  readonly marks = new Graphics();
  /** Over the robots: launchers and health bars. */
  readonly over = new Graphics();
  readonly tricks: TrickView;

  constructor(
    textures: TextureSet,
    readonly way: 1 | -1,
  ) {
    this.tricks = new TrickView(textures, way);
    this.root.scale.y = way;
    this.root.addChild(this.marks, this.rigs, this.tricks.root, this.over);
  }

  start(tethers: readonly Tether[]): void {
    this.marks.clear();
    this.over.clear();
    this.tricks.start(tethers);
  }

  /** The robot in this side's own heights. */
  own(robot: Robot): Robot {
    return this.way === 1 ? robot : { ...robot, y: -robot.y };
  }
}

/** How fast a flyer turns over as it goes to the other side: from standing on its head to upright is 2. */
const TURNS_PER_S = 6;

export class RobotView {
  readonly root = new Container();
  private readonly effects = new Graphics();
  private readonly floor: Side;
  private readonly ceiling: Side;
  private readonly rigs = new Map<string, RobotRig>();
  private readonly pops: Pop[] = [];
  private readonly puffs: Puff[] = [];
  private clock = 0;

  constructor(
    private readonly textures: TextureSet,
    private readonly calm: boolean,
  ) {
    this.floor = new Side(textures, 1);
    this.ceiling = new Side(textures, -1);
    this.root.addChild(this.floor.root, this.ceiling.root, this.effects);
  }

  /** The burst when a robot is destroyed. */
  pop(x: number, y: number, kind: RobotKind): void {
    this.pops.push({ x, y, size: POP_SIZE[kind], colour: BODY[kind], age: 0 });
  }

  /** A rocket burst. One that was shot down makes a smaller pop. */
  rocketBurst(x: number, y: number, shotDown: boolean): void {
    const size = shotDown ? ROCKET_BLAST_SIZE * 0.6 : ROCKET_BLAST_SIZE;
    this.pops.push({ x, y, size, colour: 0xff7a1f, age: 0 });
  }

  /** A robot was hurt: it flashes. */
  hurt(id: string): void {
    this.rigs.get(id)?.hit();
  }

  /**
   * `view` is the part of the level on screen; without one, everybody is drawn.
   * Drawing only those in sight halves the work of a frame: a level has about
   * fifty robots, and each is a dozen pictures. `tethers` are where the
   * plungers' ropes are fixed.
   */
  update(scene: RobotScene, dt: number, view?: View, tethers: readonly Tether[] = []): void {
    this.clock += dt;
    const frame = { dt, clock: this.clock, calm: this.calm };
    const g = this.effects.clear();
    this.floor.start(tethers);
    this.ceiling.start(tethers);
    for (const pickup of scene.pickups) this.drawPickup(g, pickup.x, pickup.y);
    for (const robot of scene.robots) {
      if (robot.state === 'destroyed' || robot.state === 'away') {
        this.drop(robot.id);
        continue;
      }
      const side = wayOf(robot) === 1 ? this.floor : this.ceiling;
      const rig = this.rigFor(robot, side);
      rig.root.visible = !view || inSight(view, robot.x, robot.x, robot.kind === 'moltworm' ? WORM_OUT_OF_SIGHT_M : OUT_OF_SIGHT_M);
      if (!rig.root.visible) continue;
      this.turnOver(rig, dt);
      this.drawRobot(side, side.own(robot), rig, frame);
    }
    this.floor.tricks.finish();
    this.ceiling.tricks.finish();
    this.drawSmoke(g, scene.rockets, dt);
    for (const rocket of scene.rockets) this.drawRocket(g, rocket);
    for (const bullet of scene.bullets) this.drawTracer(g, bullet);
    this.drawPops(g, dt);
  }

  private drawRobot(side: Side, robot: Robot, rig: RobotRig, frame: RigFrame): void {
    rig.update(robot, frame);
    side.tricks.show(robot, rig, frame);
    if (robot.kind === 'buzzbolt' && robot.state === 'warning') this.drawSpot(side.over, robot.x, -robot.y);
    if (robot.kind === 'blockhead' && !HIDES_LAUNCHER.has(robot.trick)) this.drawLauncher(side.over, robot);
    drawMarks(side.marks, robot, frame);
    // Nothing can touch it down there, and a bar would give it away.
    if (!isUnderground(robot)) this.drawHealthBar(side.over, robot, rig.height);
  }

  private rigFor(robot: Robot, side: Side): RobotRig {
    let rig = this.rigs.get(robot.id);
    if (!rig) {
      rig = new RobotRig(robot.kind, this.textures, robot.x);
      this.rigs.set(robot.id, rig);
      side.rigs.addChild(rig.root);
    }
    if (rig.root.parent !== side.rigs) {
      // It has just gone over to this side: the same picture as a moment ago, and then it turns over.
      side.rigs.addChild(rig.root);
      rig.root.scale.y *= -1;
    }
    return rig;
  }

  private turnOver(rig: RobotRig, dt: number): void {
    rig.root.scale.y = this.calm ? 1 : Math.min(1, rig.root.scale.y + TURNS_PER_S * dt);
  }

  private drop(id: string): void {
    const rig = this.rigs.get(id);
    if (!rig) return;
    rig.root.destroy({ children: true });
    this.rigs.delete(id);
  }

  /** The red spot on the ground where a Buzzbolt's bolt will land. */
  private drawSpot(g: Graphics, x: number, groundY: number): void {
    const pulse = this.calm ? 1 : 1 + 0.15 * Math.sin(this.clock * 14);
    round(g, x, groundY, 0.6 * pulse, 0.27).fill({ color: WEAK, alpha: 0.5 });
  }

  /**
   * Blockhead's rocket launcher, on its roof: two tubes pointing up towards
   * the car. Before a salvo it glows red: the warning.
   */
  private drawLauncher(g: Graphics, robot: Robot): void {
    const x = robot.x - robot.facing * 0.2;
    const top = -(robot.y + BLOCKHEAD.launcherHeight);
    const lean = robot.facing * 0.12;
    if (robot.state === 'warning') {
      const pulse = this.calm ? 1 : 1 + 0.2 * Math.sin(this.clock * 18);
      round(g, x + lean, top - 0.05, 0.55 * pulse).fill({ color: WEAK, alpha: 0.35 });
    }
    for (const dx of [-0.14, 0.14]) {
      g.poly([x + dx - 0.1, top + 0.3, x + dx + 0.1, top + 0.3, x + dx + 0.1 + lean, top - 0.05, x + dx - 0.1 + lean, top - 0.05]).fill(0x3b4252);
      const mouth = robot.state === 'warning' ? WEAK : 0x1b1f2a;
      round(g, x + dx + lean, top - 0.05, 0.08).fill(mouth);
    }
    g.roundRect(x - 0.34, top + 0.22, 0.68, 0.16, 0.05).fill(0x5b6577);
  }

  /** A rocket: a white body with a red nose and a flame, pointing where it's going. */
  private drawRocket(g: Graphics, rocket: Rocket): void {
    const speed = Math.hypot(rocket.vx, rocket.vy) || 1;
    // Along and across its heading, in screen space (y down).
    const ax = rocket.vx / speed;
    const ay = -rocket.vy / speed;
    const point = (along: number, across: number): [number, number] => [rocket.x + ax * along - ay * across, -rocket.y + ay * along + ax * across];
    const flicker = this.calm ? 1 : 0.8 + 0.3 * Math.abs(Math.sin(this.clock * 50));
    g.poly([...point(-0.3, -0.09), ...point(-0.3 - 0.35 * flicker, 0), ...point(-0.3, 0.09)]).fill(0xffb347);
    g.poly([...point(-0.3, -0.1), ...point(0.18, -0.1), ...point(0.18, 0.1), ...point(-0.3, 0.1)]).fill(0xf4f6fa);
    g.poly([...point(0.18, -0.1), ...point(0.34, 0), ...point(0.18, 0.1)]).fill(WEAK);
    g.poly([...point(-0.3, -0.1), ...point(-0.36, -0.2), ...point(-0.18, -0.1)]).fill(WEAK);
    g.poly([...point(-0.3, 0.1), ...point(-0.36, 0.2), ...point(-0.18, 0.1)]).fill(WEAK);
  }

  /** A puff behind every rocket each frame; puffs grow and fade, and linger after it bursts. */
  private drawSmoke(g: Graphics, rockets: readonly Rocket[], dt: number): void {
    for (const rocket of rockets) {
      const speed = Math.hypot(rocket.vx, rocket.vy) || 1;
      this.puffs.push({ x: rocket.x - (rocket.vx / speed) * 0.4, y: rocket.y - (rocket.vy / speed) * 0.4, age: 0 });
    }
    const life = this.calm ? PUFF_SECONDS / 2 : PUFF_SECONDS;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i]!;
      puff.age += dt;
      const t = puff.age / life;
      if (t >= 1) {
        this.puffs.splice(i, 1);
        continue;
      }
      round(g, puff.x, -puff.y, 0.12 + 0.35 * t).fill({ color: 0xe9edf3, alpha: 0.55 * (1 - t) });
    }
  }

  /** A bullet as a bright streak, its tail trailing back along its path. */
  private drawTracer(g: Graphics, bullet: Bullet): void {
    // Hot orange with a yellow core: it stands out on sky, grass and sand.
    const tail = 0.055;
    const x0 = bullet.x - bullet.vx * tail;
    const y0 = -(bullet.y - bullet.vy * tail);
    g.moveTo(x0, y0).lineTo(bullet.x, -bullet.y).stroke({ color: TRACER, width: 0.2, alpha: 0.6, cap: 'round' });
    g.moveTo(x0, y0).lineTo(bullet.x, -bullet.y).stroke({ color: 0xffe36b, width: 0.08, cap: 'round' });
  }

  private drawHealthBar(g: Graphics, robot: Robot, height: number): void {
    const full = robot.maxHealth;
    if (robot.health >= full) return;
    const width = robot.kind === 'snapjaw' ? 2.6 : 1.1;
    const x = robot.x - width / 2;
    const y = -(robot.y + robot.lift + height + 0.3);
    g.roundRect(x, y, width, 0.16, 0.08).fill({ color: 0x1b1f2a, alpha: 0.75 });
    g.roundRect(x, y, (width * robot.health) / full, 0.16, 0.08).fill(0xff5a4e);
  }

  private drawPickup(g: Graphics, x: number, y: number): void {
    const bob = this.calm ? 0 : Math.sin(this.clock * 4) * 0.08;
    const cy = -(y + 0.5 + bob);
    round(g, x, cy, 0.38).fill(0xffffff).stroke({ color: HEAL, width: 0.07 });
    g.rect(x - 0.24, cy - 0.08, 0.48, 0.16).fill(HEAL);
    g.rect(x - 0.08, cy - 0.24, 0.16, 0.48).fill(HEAL);
  }

  private drawPops(g: Graphics, dt: number): void {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const pop = this.pops[i]!;
      pop.age += dt;
      const life = pop.age / POP_SECONDS;
      if (life >= 1) {
        this.pops.splice(i, 1);
        continue;
      }
      const spread = this.calm ? 0.6 : 0.4 + life * 1.6;
      round(g, pop.x, -pop.y, pop.size * spread).fill({ color: 0xffb347, alpha: 0.6 * (1 - life) });
      round(g, pop.x, -pop.y, pop.size * spread * 0.55).fill({ color: pop.colour, alpha: 0.7 * (1 - life) });
      // A few bits of scrap flying out.
      for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * Math.PI * 2 + 0.4;
        const d = pop.size * spread * 1.3;
        g.rect(pop.x + Math.cos(angle) * d - 0.07, -pop.y - Math.sin(angle) * d - 0.07, 0.14, 0.14).fill({ color: 0x5b6577, alpha: 1 - life });
      }
    }
  }
}
