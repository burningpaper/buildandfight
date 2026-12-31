/** What the silly weapons do to robots (tricks.ts), and strong and weak (weaponStrengths.ts). */
import { describe, expect, it } from 'vitest';
import { GUNS, type GunId } from '../../shared/parts.ts';
import { addGround, createPhysicsWorld } from '../../shared/sim/physicsWorld.ts';
import { ROBOTS, RobotSquad, SHELL_DAMAGE_ON_ROBOTS, TRICKS, TRICK_SECONDS, isHelpless, type Prey, type Robot, type RobotKind } from '../../shared/sim/robots/index.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { GROUP_OF, ROBOT_GROUPS, STRENGTHS, timesAgainst } from '../../shared/weaponStrengths.ts';

const STEP = 1 / 60;
const KINDS = Object.keys(ROBOTS) as RobotKind[];

function car(x: number, more: Partial<Prey> = {}): Prey & { hurts: number } {
  const prey = {
    hurts: 0, id: 'me', x, y: 0.66, vx: 0, steer: 0 as const, alive: () => true, drillBox: null,
    hurt: () => { prey.hurts++; }, heal() {}, shove() {}, hold() {}, ...more,
  };
  return prey;
}

function meet(kind: RobotKind, ground: [number, number][] = [[-60, 0], [80, 0]]) {
  const world = createPhysicsWorld(defaultTuning());
  addGround(world, ground);
  const squad = new RobotSquad(world, [{ id: 'r', kind, x: 10, y: 0.1 }]);
  const robot = squad.robots[0]!;
  let attacked = 0;
  const step = (seconds: number, prey: Prey, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) { attacked += squad.step(STEP, [prey]).filter((e) => e.type === 'robotAttacked').length; each?.(); }
  };
  const hit = (weapon: GunId, damage = 1) => squad.hit('r', damage, { vx: 10, vy: 0, x: robot.x, y: 1 }, { weapon, trick: true });
  return { robot, step, hit, attacks: () => attacked };
}

describe('strong and weak', () => {
  it('has three weapons strong against every group, and somebody weak against each', () => {
    for (const group of ROBOT_GROUPS) {
      expect(GUNS.filter((gun) => STRENGTHS[gun]?.strong === group)).toHaveLength(3);
      expect(GUNS.some((gun) => STRENGTHS[gun]?.weak === group)).toBe(true);
    }
  });

  it('leaves nothing immune, and the cannon the same against everybody', () => {
    for (const kind of KINDS) {
      expect(GROUP_OF[kind]).toBeDefined();
      expect(timesAgainst('cannon', kind)).toBe(1);
      for (const gun of GUNS) expect(timesAgainst(gun, kind)).toBeGreaterThan(0);
    }
  });

  it('counts a hit, and says which it was', () => {
    const { robot, hit } = meet('buzzbolt');
    const before = robot.health;
    expect(hit('laser', 10)).toContainEqual({ type: 'robotHurt', id: 'r', health: before - 15, match: 'strong' });
    expect(hit('quack', 10)).toContainEqual({ type: 'robotHurt', id: 'r', health: before - 20, match: 'weak' });
    expect(hit('cannon', 10)).toContainEqual({ type: 'robotHurt', id: 'r', health: before - 30 });
  });
});

describe('tricks', () => {
  it('freezes a robot, which then hurts nobody until it melts', () => {
    const { robot, step, hit } = meet('zipbug');
    const prey = car(9);
    expect(hit('snowman')).toContainEqual({ type: 'robotTricked', id: 'r', trick: 'frozen' });
    const { x } = robot;
    step(TRICK_SECONDS.frozen - 0.1, prey);
    expect(robot.x).toBe(x);
    expect(prey.hurts).toBe(0);
    step(2, prey);
    expect(robot.trick).toBeNull();
    expect(prey.hurts).toBeGreaterThan(0);
  });

  it('shrugs tricks off for a while after one, but not the damage', () => {
    const { robot, step, hit } = meet('blockhead');
    robot.open = 1;
    hit('snowman');
    step(TRICK_SECONDS.frozen + 0.1, car(-5));
    const { health } = robot;
    robot.open = 1;
    expect(hit('boombox').some((e) => e.type === 'robotTricked')).toBe(false);
    expect(robot.health).toBeLessThan(health);
    step(TRICKS.rest, car(-5));
    robot.open = 1;
    expect(hit('boombox').some((e) => e.type === 'robotTricked')).toBe(true);
  });

  it('drags a robot up to whoever is pulling, and no nearer, shield or not', () => {
    const { robot, step, hit } = meet('blockhead');
    step(0.2, car(0));
    expect(hit('plunger').some((e) => e.type === 'robotBlocked')).toBe(false);
    expect(robot.trick).toBe('dragged');
    let nearest = Infinity;
    step(TRICK_SECONDS.dragged - 0.05, car(0), () => { nearest = Math.min(nearest, robot.x); });
    expect(nearest).toBeLessThan(5);
    expect(nearest).toBeGreaterThanOrEqual(TRICKS.dragToM - 0.01);
  });

  it('floats a small robot in a bubble and lets it down again; a big one only goes slowly', () => {
    const small = meet('boingo');
    small.hit('bubble');
    let top = 0;
    let last = 0;
    small.step(TRICK_SECONDS.bubbled + 0.05, car(-20), () => { if (small.robot.trick) [top, last] = [Math.max(top, small.robot.lift), small.robot.lift]; });
    expect(top).toBeGreaterThan(1.5);
    expect(small.robot.trick).toBeNull();
    expect(last).toBeLessThan(0.1);
    const big = meet('rivetron');
    big.hit('bubble');
    expect(big.robot.trick).toBe('bubbly');
    expect(isHelpless(big.robot)).toBe(false);
  });

  it('can hurt a Boingo in a bubble, though not one that has leapt', () => {
    const { robot, step, hit } = meet('boingo');
    hit('bubble');
    step(1, car(-20));
    const { health } = robot;
    hit('cannon', 10);
    expect(robot.health).toBe(health - 10);
  });

  it('knocks a robot away, but not over an edge', () => {
    const open = meet('boingo');
    open.hit('punch');
    open.step(TRICK_SECONDS.flung - 0.1, car(-20));
    expect(open.robot.x).toBeGreaterThan(15);
    const edge = meet('boingo', [[-60, 0], [12, 0]]);
    edge.hit('punch');
    edge.step(TRICK_SECONDS.flung, car(-20));
    expect(edge.robot.x).toBeLessThanOrEqual(12);
    expect(edge.robot.y).toBeCloseTo(0);
  });

  it('spoils the aim of one with cream in its eyes', () => {
    const shotsHit = (creamed: boolean) => {
      const { robot, step, hit } = meet('buzzbolt');
      const prey = car(6);
      step(0.1, prey);
      if (creamed) hit('pie');
      step(TRICK_SECONDS.creamed - 0.3, prey);
      expect(robot.trick).toBe(creamed ? 'creamed' : null);
      return prey.hurts;
    };
    expect(shotsHit(false)).toBeGreaterThan(0);
    expect(shotsHit(true)).toBe(0);
  });

  it('opens Snapjaw’s jaws, and never moves it', () => {
    for (const weapon of ['punch', 'plunger'] as const) {
      const { robot, hit } = meet('snapjaw');
      expect(hit(weapon).some((e) => e.type === 'robotTricked')).toBe(false);
      expect(robot.trick).toBeNull();
    }
    const { robot, step, hit } = meet('snapjaw');
    step(4, car(7.4));
    robot.holding = true;
    robot.target = 'me';
    expect(hit('snowman')).toContainEqual({ type: 'robotLetGo', id: 'r' });
    expect(robot.holding).toBe(false);
  });

  it.each(KINDS)('leaves a %s able to fight, and on its feet, after every trick', (kind) => {
    for (const weapon of ['pie', 'snowman', 'plunger', 'bubble', 'punch', 'slime', 'boombox'] as const) {
      for (const wait of [0, 1.2, 2.4]) {
        const { robot, step, hit, attacks } = meet(kind);
        const prey = car(6);
        step(wait, prey);
        hit(weapon);
        const before = attacks();
        step(16, prey);
        expect(robot.trick, weapon).toBeNull();
        expect(Number.isFinite(robot.x + robot.y + robot.lift)).toBe(true);
        expect(robot.lift, weapon).toBeGreaterThanOrEqual(-0.01);
        expect(attacks() - before, `${weapon} after ${wait}s`).toBeGreaterThan(0);
      }
    }
  });

  it('lets every weapon finish every robot', () => {
    for (const kind of KINDS) for (const weapon of GUNS) {
      const { robot, step, hit } = meet(kind);
      const prey = car(6);
      for (let t = 0; t < 400 && (robot as Robot).state !== 'destroyed'; t++) {
        hit(weapon, SHELL_DAMAGE_ON_ROBOTS);
        step(0.3, prey);
      }
      expect(robot.state, `${weapon} on ${kind}`).toBe('destroyed');
    }
  });
});
