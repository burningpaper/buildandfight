/**
 * The robots and everything they throw, on screen.
 *
 * Each robot is a rig built from the Robot guide's art (see robotRig.ts),
 * made when it first appears and dropped when it's destroyed. Drawn over
 * them in one Graphics: the red spot under a Buzzbolt about to drop, bolts,
 * health bars once a robot is hurt, health pickups, and the pop when a
 * robot is destroyed. The squad owns all the state; this only looks at it.
 */
import { Container, Graphics } from 'pixi.js';
import { ROBOTS, type Bolt, type Bullet, type Pickup, type Robot, type RobotKind } from '../../../shared/sim/robots/index.ts';
import { RobotRig } from './robotRig.ts';
import type { TextureSet } from './textures.ts';

const WEAK = 0xff3b3b;
const BOLT = 0xffd23f;
/** Robots' bullets. */
const TRACER = 0xff5a1f;
const HEAL = 0x3fcf6a;
const POP_SECONDS = 0.5;

/** The parts of a squad the view draws. */
export interface RobotScene {
  readonly robots: readonly Robot[];
  readonly bolts: readonly Bolt[];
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
};

/** How big the pop is when each kind is destroyed. */
export const POP_SIZE: Record<RobotKind, number> = {
  zipbug: 0.5,
  buzzbolt: 0.6,
  boingo: 0.8,
  rumbleball: 0.9,
  blockhead: 1.1,
  snapjaw: 1.8,
};

/**
 * A smooth circle. Pixi picks how many sides a circle gets from its radius in
 * local units, and ours are metres, so its own circles come out as polygons.
 */
function round(g: Graphics, x: number, y: number, r: number, squash = 1): Graphics {
  const sides = 32;
  const points: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    points.push(x + Math.cos(a) * r, y + Math.sin(a) * r * squash);
  }
  return g.poly(points);
}

interface Pop {
  x: number;
  y: number;
  size: number;
  colour: number;
  age: number;
}

export class RobotView {
  readonly root = new Container();
  private readonly rigLayer = new Container();
  private readonly effects = new Graphics();
  private readonly rigs = new Map<string, RobotRig>();
  private readonly pops: Pop[] = [];
  private clock = 0;

  constructor(
    private readonly textures: TextureSet,
    private readonly calm: boolean,
  ) {
    this.root.addChild(this.rigLayer, this.effects);
  }

  /** The burst when a robot is destroyed. */
  pop(x: number, y: number, kind: RobotKind): void {
    this.pops.push({ x, y, size: POP_SIZE[kind], colour: BODY[kind], age: 0 });
  }

  /** A robot was hurt: it flashes. */
  hurt(id: string): void {
    this.rigs.get(id)?.hit();
  }

  update(scene: RobotScene, dt: number): void {
    this.clock += dt;
    const frame = { dt, clock: this.clock, calm: this.calm };
    const g = this.effects.clear();
    for (const pickup of scene.pickups) this.drawPickup(g, pickup.x, pickup.y);
    for (const robot of scene.robots) {
      if (robot.state === 'destroyed') {
        this.drop(robot.id);
        continue;
      }
      const rig = this.rigFor(robot);
      rig.update(robot, frame);
      if (robot.kind === 'buzzbolt' && robot.state === 'warning') this.drawSpot(g, robot.x, -robot.y);
      this.drawHealthBar(g, robot, rig.height);
    }
    for (const bolt of scene.bolts) this.drawBolt(g, bolt.x, bolt.y);
    for (const bullet of scene.bullets) this.drawTracer(g, bullet);
    this.drawPops(g, dt);
  }

  private rigFor(robot: Robot): RobotRig {
    let rig = this.rigs.get(robot.id);
    if (!rig) {
      rig = new RobotRig(robot.kind, this.textures, robot.x);
      this.rigs.set(robot.id, rig);
      this.rigLayer.addChild(rig.root);
    }
    return rig;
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

  private drawBolt(g: Graphics, x: number, y: number): void {
    round(g, x, -y, 0.22).fill({ color: BOLT, alpha: 0.35 });
    round(g, x, -y, 0.12).fill(0xfffbe0);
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
    const full = ROBOTS[robot.kind].health;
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
