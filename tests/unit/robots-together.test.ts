/**
 * One set of robots, two players (Stage 18a). "me" is a real car in a real
 * run; "you" is a stand-in the test moves about, as the other device's car is.
 */
import { describe, expect, it } from 'vitest';
import type { LevelData } from '../../shared/level/types.ts';
import { STRENGTH } from '../../shared/sim/strength.ts';
import { ExploreRun, WRECK_SECONDS } from '../../shared/sim/exploreRun.ts';
import {
  BOINGO,
  BUZZBOLT,
  PICKUP_HEAL,
  ROBOTS,
  SNAPJAW,
  SWITCH_TARGET_M,
  TOGETHER_HEALTH,
  launchRocket,
  makeBullet,
  type Prey,
  type RobotKind,
} from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { bare } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';


function level(robots: { id?: string; kind: RobotKind; x: number }[], flags = [0]): LevelData {
  return {
    id: 'green-hills',
    chains: [{ id: 'main', points: [[-100, 10], [-100, 0], [400, 0], [400, 10]] }],
    strokes: [],
    earth: [],
    caves: [],
    rocks: [],
    chests: [], caches: [],
    checkpoints: flags.map((x, i) => ({ id: `flag-${i}`, x, y: 0 })),
    robots: robots.map(({ id, kind, x }) => ({ id: id ?? kind, kind, x, y: 0.5 })),
    gate: { x: 390, y: 0 },
    trees: [],
    walls: [],
    bounds: { left: -100, right: 400, bottom: -20 },
  };
}

interface Friend extends Prey {
  hurts: number[];
  healed: number;
  held: number;
  wrecked: boolean;
}

function friendAt(x: number): Friend {
  const friend: Friend = {
    id: 'you',
    x,
    y: 0.66,
    vx: 0,
    steer: 0,
    drillBox: null,
    hurts: [],
    healed: 0,
    held: 0,
    wrecked: false,
    alive: () => !friend.wrecked,
    hurt: ({ amount }) => friend.hurts.push(amount),
    heal: (amount) => (friend.healed += amount),
    shove: () => {},
    hold: () => friend.held++,
  };
  return friend;
}

function together(data: LevelData, friend: Friend, flag = 0): ExploreRun {
  const run = new ExploreRun(bare, data, defaultTuning(), 'me', flag);
  run.partners = [friend];
  return run;
}

function wait(run: ExploreRun, seconds: number) {
  const events = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...run.step(NO_CONTROLS, STEP));
  return events;
}

const robot = (run: ExploreRun, id: string) => run.robots.robots.find((r) => r.id === id)!;

describe('who a robot goes for', () => {
  it('wakes for the other player, and attacks them, while I am far away', () => {
    const friend = friendAt(100);
    const run = together(level([{ kind: 'buzzbolt', x: 106 }]), friend);
    wait(run, 4);
    expect(robot(run, 'buzzbolt').target).toBe('you');
    expect(friend.hurts.length).toBeGreaterThan(0);
    expect(run.health.value).toBe(100);
  });

  it('goes for the nearer player, and changes only when the other is clearly closer', () => {
    const friend = friendAt(30);
    const run = together(level([{ kind: 'blockhead', x: 12 }]), friend);
    wait(run, 0.2);
    const head = robot(run, 'blockhead');
    expect(head.target).toBe('me');
    const mine = Math.abs(head.x - run.car.pose().x);
    friend.x = head.x + mine - SWITCH_TARGET_M / 2;
    wait(run, 0.2);
    expect(head.target).toBe('me');
    // Right beside it, and long enough for it to finish the salvo it has
    // started: it never switches mid-attack.
    friend.x = head.x + 1;
    wait(run, 1.6);
    expect(head.target).toBe('you');
  });

  it('a Boingo that lands on both of us hurts both', () => {
    const landing = BOINGO.damage * STRENGTH.hard[1].damage;
    const friend = friendAt(0.5);
    const run = together(level([{ kind: 'boingo', x: 5 }]), friend);
    const hurt = wait(run, 3).filter((e) => e.type === 'hurt');
    expect(hurt.some((e) => e.amount === landing)).toBe(true);
    expect(friend.hurts).toContain(landing);
  });

  it('bullets and rockets hit whoever is in the way', () => {
    const friend = friendAt(20);
    const run = together(level([]), friend);
    run.robots.bullets.push(makeBullet({ from: { x: 25, y: 0.8 }, at: { x: 20, y: 0.8 }, speed: BUZZBOLT.shotSpeed, damage: 8, robotId: 'x' }));
    run.robots.rockets.push(launchRocket('r', { x: 10, y: 1 }, 0, 'x', 'you'));
    wait(run, 1);
    expect(friend.hurts).toHaveLength(2);
    expect(run.health.value).toBe(100);
  });

  it('Snapjaw holds only the player it grabbed', () => {
    const friend = friendAt(100 - SNAPJAW.halfWidth - 1.55 - 1);
    const run = together(level([{ kind: 'snapjaw', x: 100 }]), friend);
    const events = wait(run, 1.5);
    expect(events.find((e) => e.type === 'robotAttacked')).toMatchObject({ attack: 'grab', player: 'you' });
    expect(run.robots.holding('you')).toBe(true);
    expect(run.robots.holding('me')).toBe(false);
    expect(friend.held).toBeGreaterThan(0);
    // I can shoot them free.
    run.robots.hit('snapjaw', SNAPJAW.releaseDamage);
    wait(run, 0.1);
    expect(run.robots.holding('you')).toBe(false);
  });

  it('Snapjaw lets go when the player it holds leaves the level', () => {
    const run = together(level([{ kind: 'snapjaw', x: 100 }]), friendAt(100 - SNAPJAW.halfWidth - 1.55 - 1));
    wait(run, 1.5);
    run.partners = [];
    wait(run, 0.1);
    expect(robot(run, 'snapjaw').holding).toBe(false);
    expect(run.robots.holding('me')).toBe(false);
  });
});

describe('health with two players', () => {
  it('is higher for two, and keeps its share when someone joins or leaves', () => {
    const run = together(level([{ kind: 'blockhead', x: 200 }]), friendAt(-50));
    const head = robot(run, 'blockhead');
    run.partners = [];
    wait(run, STEP);
    expect(head.health).toBe(ROBOTS.blockhead.health);
    run.robots.hit('blockhead', ROBOTS.blockhead.health / 2);
    run.partners = [friendAt(-50)];
    wait(run, STEP);
    expect(head.maxHealth).toBeCloseTo(ROBOTS.blockhead.health * TOGETHER_HEALTH[1]);
    expect(head.health / head.maxHealth).toBeCloseTo(0.5);
    run.partners = [];
    wait(run, STEP);
    expect(head.health).toBeCloseTo(ROBOTS.blockhead.health / 2);
  });

  it('a pickup heals everyone still driving', () => {
    const friend = friendAt(200);
    const run = together(level([]), friend);
    run.hurt({ amount: 50, from: { x: 0, y: 0 }, shieldBlocks: false });
    const before = run.health.value;
    run.robots.pickups.push({ id: 'p', x: 200, y: 0 });
    wait(run, STEP);
    expect(friend.healed).toBe(PICKUP_HEAL);
    expect(run.health.value).toBe(before + PICKUP_HEAL);
    expect(run.robots.pickups).toHaveLength(0);
  });
});

describe('when one player is wrecked', () => {
  it('the fight with the other goes on, through the wreck and the return', () => {
    const friend = friendAt(100);
    const run = together(level([{ kind: 'buzzbolt', x: 106 }]), friend);
    wait(run, 3);
    run.wreck();
    const before = friend.hurts.length;
    wait(run, WRECK_SECONDS + 1);
    expect(run.wrecked).toBe(false);
    expect(friend.hurts.length).toBeGreaterThan(before);
    expect(robot(run, 'buzzbolt').state).not.toBe('asleep');
  });

  it('robots turn on the other player', () => {
    const friend = friendAt(-20);
    const run = together(level([{ kind: 'blockhead', x: 10 }]), friend);
    wait(run, 0.5);
    expect(robot(run, 'blockhead').target).toBe('me');
    run.wreck();
    wait(run, 0.2);
    expect(robot(run, 'blockhead').target).toBe('you');
  });

  it('robots at the flag go home, even with the other player beside them', () => {
    const friend = friendAt(4);
    const run = together(level([{ kind: 'blockhead', x: 60 }]), friend);
    const head = robot(run, 'blockhead');
    Object.assign(head, { x: 8, state: 'awake', target: 'you' });
    run.backToCheckpoint();
    expect(head.x).toBe(60);
    expect(head.state).toBe('asleep');
  });

  it('robots nobody is near go home', () => {
    const run = together(level([{ kind: 'blockhead', x: 60 }]), friendAt(-90));
    const head = robot(run, 'blockhead');
    Object.assign(head, { x: 45, state: 'awake', target: 'me' });
    run.backToCheckpoint();
    expect(head.x).toBe(60);
  });
});
