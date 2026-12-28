/**
 * Stand-in drawings of the Robot guide's robots until their real art is
 * lifted from the design canvas (Stage 13b): simple shapes in each robot's
 * colours, at the guide's sizes, so the fight is playable now.
 *
 * Each robot shows what it's about to do. Its eyes pulse orange while it
 * warns, and glow red while its weak spot is open ("aim for anything that
 * glows red"). A health bar appears once it's been hit. Bolts, the red
 * spot under a Buzzbolt about to drop, health pickups and the pop when a
 * robot is destroyed are drawn here too. The squad owns all the state.
 */
import { Graphics } from 'pixi.js';
import { ROBOTS, SNAPJAW, type Robot, type RobotKind, type RobotSquad } from '../../../shared/sim/robots/index.ts';

const STEEL_DARK = 0x2b3148;
const EYE_CALM = 0x7fd6ff;
const EYE_WARN = 0xff8a1f;
const WEAK = 0xff3b3b;
const BOLT = 0xffd23f;
const HEAL = 0x3fcf6a;
const POP_SECONDS = 0.5;

/** Each robot's main colour, from the guide. */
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
function round(g: Graphics, x: number, y: number, r: number): Graphics {
  const sides = 32;
  const points: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    points.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return g.poly(points);
}

interface Pop {
  x: number;
  y: number;
  size: number;
  age: number;
}

export class RobotView {
  readonly root = new Graphics();
  private readonly pops: Pop[] = [];
  private clock = 0;

  constructor(private readonly calm: boolean) {}

  /** The burst when a robot is destroyed. */
  pop(x: number, y: number, size: number): void {
    this.pops.push({ x, y, size, age: 0 });
  }

  update(squad: RobotSquad, dt: number): void {
    this.clock += dt;
    const g = this.root.clear();
    for (const pickup of squad.pickups) this.drawPickup(g, pickup.x, pickup.y);
    for (const robot of squad.robots) {
      if (robot.state === 'destroyed') continue;
      this.drawRobot(g, robot);
      this.drawHealthBar(g, robot);
    }
    for (const bolt of squad.bolts) this.drawBolt(g, bolt.x, bolt.y);
    for (const drop of squad.drops) this.drawBolt(g, drop.x, drop.y);
    this.drawPops(g, dt);
  }

  private drawRobot(g: Graphics, robot: Robot): void {
    const base = -(robot.y + robot.lift);
    const colour = BODY[robot.kind];
    switch (robot.kind) {
      case 'zipbug': {
        round(g, robot.x, base - 0.4, 0.45).fill(colour);
        g.rect(robot.x - 0.5, base - 0.4, 1, 0.42).fill(colour);
        for (const dx of [-0.3, 0.05, 0.35]) round(g, robot.x + dx, base - 0.1, 0.1).fill(STEEL_DARK);
        this.drawEyes(g, robot, robot.x + robot.facing * 0.3, base - 0.5, 0.11, 0);
        break;
      }
      case 'buzzbolt': {
        const cy = -(robot.y + ROBOTS.buzzbolt.centreHeight);
        if (robot.state === 'warning') this.drawSpot(g, robot.x, -robot.y);
        const spin = this.calm ? 0.6 : Math.abs(Math.sin(this.clock * 30));
        g.rect(robot.x - 0.7 * spin, cy - 0.62, 1.4 * spin, 0.06).fill(STEEL_DARK);
        g.rect(robot.x - 0.03, cy - 0.62, 0.06, 0.2).fill(STEEL_DARK);
        round(g, robot.x, cy, 0.45).fill(colour);
        this.drawEyes(g, robot, robot.x + robot.facing * 0.15, cy - 0.05, 0.16, 0);
        break;
      }
      case 'boingo': {
        const squash = robot.state === 'warning' ? 0.6 : 1;
        const springTop = base - 0.9 * squash;
        for (let i = 0; i < 4; i++) {
          const y0 = base - (i / 4) * 0.9 * squash;
          const y1 = base - ((i + 1) / 4) * 0.9 * squash;
          g.moveTo(robot.x - 0.22, y0).lineTo(robot.x + 0.22, (y0 + y1) / 2).lineTo(robot.x - 0.22, y1).stroke({ color: BOLT, width: 0.08 });
        }
        g.roundRect(robot.x - 0.42, springTop - 0.65, 0.84, 0.65, 0.12).fill(colour);
        this.drawEyes(g, robot, robot.x, springTop - 0.4, 0.1, 0.18);
        break;
      }
      case 'rumbleball': {
        const core = ROBOTS.rumbleball.radius;
        const cy = base - core;
        const turn = this.calm ? 0 : robot.x / core;
        for (let i = 0; i < 8; i++) {
          const a = turn + (i / 8) * Math.PI * 2;
          g.moveTo(robot.x + Math.cos(a) * core * 0.9, cy + Math.sin(a) * core * 0.9)
            .lineTo(robot.x + Math.cos(a) * (core + 0.22), cy + Math.sin(a) * (core + 0.22))
            .stroke({ color: 0xb8c0cc, width: 0.12, cap: 'round' });
        }
        round(g, robot.x, cy, core).fill(colour);
        g.rect(robot.x - core, cy - 0.15, core * 2, 0.3).fill(STEEL_DARK);
        this.drawEyes(g, robot, robot.x, cy, 0.11, 0.22);
        break;
      }
      case 'blockhead': {
        g.roundRect(robot.x - 1, base - 1.7, 2, 1.25, 0.15).fill(colour);
        g.roundRect(robot.x - 1.05, base - 0.5, 2.1, 0.5, 0.25).fill(STEEL_DARK);
        this.drawEyes(g, robot, robot.x + robot.facing * 0.3, base - 1.15, 0.16, 0);
        // The shield, at its front. It drops while Blockhead peeks after firing.
        const peeking = robot.open > 0;
        const sx = robot.x + robot.facing * 1.25;
        const top = peeking ? base - 1.0 : base - 2.2;
        g.roundRect(sx - 0.17, top, 0.34, peeking ? 1.0 : 2.2, 0.1).fill(0xd9dde6);
        g.rect(sx - 0.17, top + 0.3, 0.34, 0.2).fill(BOLT);
        break;
      }
      case 'snapjaw': {
        const w = SNAPJAW.halfWidth;
        g.roundRect(robot.x - w, base - SNAPJAW.height, w * 2, SNAPJAW.height - 0.5, 0.6).fill(colour);
        for (const dx of [-1.4, -0.5, 0.5, 1.4]) g.moveTo(robot.x + dx, base - 0.6).lineTo(robot.x + dx * 1.2, base).stroke({ color: STEEL_DARK, width: 0.14 });
        // Claws reach towards the car; open wide while warning, closed when holding.
        const open = robot.state === 'warning' ? 0.6 : robot.holding ? 0.1 : 0.3;
        const cx = robot.x + robot.facing * (w + 0.7);
        for (const side of [-1, 1]) {
          g.moveTo(robot.x + robot.facing * w, base - 1.2)
            .lineTo(cx, base - 1.2 + side * open)
            .lineTo(cx + robot.facing * 0.6, base - 1.2)
            .stroke({ color: 0xd98a1a, width: 0.22, cap: 'round', join: 'round' });
        }
        this.drawEyes(g, robot, robot.x + robot.facing * 0.8, base - SNAPJAW.height - 0.15, 0.18, 0.4);
        // Its red target, where shells do their damage.
        round(g, robot.x, base - ROBOTS.snapjaw.centreHeight, 0.4).fill(0xffffff);
        round(g, robot.x, base - ROBOTS.snapjaw.centreHeight, 0.26).fill(WEAK);
        break;
      }
    }
  }

  /** One eye, or two `gap` apart. Orange pulse while warning; red while its weak spot is open. */
  private drawEyes(g: Graphics, robot: Robot, x: number, y: number, size: number, gap: number): void {
    const warning = robot.state === 'warning';
    const weak = robot.open > 0;
    const pulse = (warning || weak) && !this.calm ? 1 + 0.35 * Math.sin(this.clock * 18) : 1;
    const eyes = gap > 0 ? [x - gap / 2, x + gap / 2] : [x];
    for (const ex of eyes) {
      if (warning || weak) round(g, ex, y, size * 2.2 * pulse).fill({ color: weak ? WEAK : EYE_WARN, alpha: 0.3 });
      const colour = weak ? WEAK : warning ? EYE_WARN : robot.state === 'asleep' ? 0x8a93a3 : EYE_CALM;
      round(g, ex, y, size).fill(colour);
    }
  }

  /** The red spot on the ground where a Buzzbolt's bolt will land. */
  private drawSpot(g: Graphics, x: number, groundY: number): void {
    const pulse = this.calm ? 1 : 1 + 0.15 * Math.sin(this.clock * 14);
    g.ellipse(x, groundY, 0.6 * pulse, 0.16 * pulse).fill({ color: WEAK, alpha: 0.5 });
  }

  private drawBolt(g: Graphics, x: number, y: number): void {
    round(g, x, -y, 0.22).fill({ color: BOLT, alpha: 0.35 });
    round(g, x, -y, 0.12).fill(0xfffbe0);
  }

  private drawHealthBar(g: Graphics, robot: Robot): void {
    const full = ROBOTS[robot.kind].health;
    if (robot.health >= full) return;
    const stats = ROBOTS[robot.kind];
    const big = robot.kind === 'snapjaw';
    const height = big ? SNAPJAW.height + 0.7 : stats.centreHeight + stats.radius + 0.5;
    const width = big ? 2.6 : 1.1;
    const x = robot.x - width / 2;
    const y = -(robot.y + robot.lift + height);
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
      // A few bits of scrap flying out.
      for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * Math.PI * 2 + 0.4;
        const d = pop.size * spread * 1.3;
        g.rect(pop.x + Math.cos(angle) * d - 0.07, -pop.y - Math.sin(angle) * d - 0.07, 0.14, 0.14).fill({ color: 0x5b6577, alpha: 1 - life });
      }
    }
  }
}
