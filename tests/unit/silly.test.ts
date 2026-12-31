/** The ten silly weapons (Milestone 31): what each one fires, on every body, against every robot. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { MOUNT_ACCEPTS, type MountId } from '../../shared/parts.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { ROBOTS, type RobotKind } from '../../shared/sim/robots/index.ts';
import { BANANA } from '../../shared/sim/silly/banana.ts';
import { BOOMBOX } from '../../shared/sim/silly/boombox.ts';
import { DUCK } from '../../shared/sim/silly/quack.ts';
import { SILLY, SILLY_IDS, type SillyId } from '../../shared/sim/silly/index.ts';
import type { Target } from '../../shared/sim/turrets.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { Pair } from '../support/pair.ts';
import { fly } from '../support/pilots.ts';
import { QUIET_HILLS, bare } from '../support/physicsHarness.ts';
import { STEP, play } from '../support/play.ts';

const BODIES = ['car', 'helicopter', 'walker'] as const;
const KINDS = Object.keys(ROBOTS) as RobotKind[];
const FIRE = { ...NO_CONTROLS, fire: true };

const mountOf = (id: SillyId): MountId => (['bonnet', 'nose', 'back'] as const).find((mount) => MOUNT_ACCEPTS[mount].includes(id))!;
const armed = (id: SillyId, body: (typeof BODIES)[number] = 'car'): Build =>
  switchBody({ parts: { ...bare.parts, middle: 'cabin', rearDeck: 'engine', [mountOf(id)]: id }, springs: {} }, body);

function flat(robots: LevelData['robots'] = [], more: Partial<LevelData> = {}): LevelData {
  return {
    ...QUIET_HILLS,
    chains: [{ id: 'main', points: [[-100, 20], [-100, 0], [200, 0], [200, 20]] }],
    strokes: [], earth: [], rocks: [], chests: [], caches: [], trees: [], fights: undefined, gate: null,
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    bounds: { left: -100, right: 200, bottom: -20 },
    robots,
    ...more,
  };
}
const newRun = (build: Build, level = flat()) => new ExploreRun(build, level, defaultTuning(), 'me');
const target = (id: string, x: number, y: number, more: Partial<Target> = {}): Target => ({ id, x, y, radius: 0.6, shellDamage: 10, ...more });
const of = <T extends ExploreEvent['type']>(events: ExploreEvent[], type: T) => events.filter((e): e is Extract<ExploreEvent, { type: T }> => e.type === type);
const hitsOn = (events: ExploreEvent[], id: string) => of(events, 'sillyHit').filter((e) => e.targetId === id);
const damageTo = (events: ExploreEvent[], id: string) => hitsOn(events, id).reduce((sum, hit) => sum + hit.damage, 0);

/** Holds Fire at these for a while. */
function shootAt(id: SillyId, targets: Target[], seconds = 6, body: (typeof BODIES)[number] = 'car', controls: RunControls = FIRE) {
  const run = newRun(armed(id, body));
  run.practiceTargets = targets;
  return { run, ...play(run, () => controls, seconds) };
}

describe.each(SILLY_IDS)('%s', (id) => {
  it.each(BODIES)('fires, and hits what is near it, on a %s', (body) => {
    const { events } = shootAt(id, [target('tin', 5.5, 1)], 6, body);
    expect(of(events, 'sillyFired').length).toBeGreaterThan(1);
    expect(hitsOn(events, 'tin').length).toBeGreaterThan(0);
  });

  it('reaches a flyer hanging right overhead', () => {
    expect(hitsOn(shootAt(id, [target('buzz', 0.8, 3.2)]).events, 'buzz').length).toBeGreaterThan(0);
    expect(hitsOn(shootAt(id, [target('high', 0, 4.4, { radius: 0.95 })]).events, 'high').length).toBeGreaterThan(0);
  });

  it('leaves nothing in the air for good, and answers a tap at once', () => {
    const run = newRun(armed(id));
    play(run, () => FIRE, 3);
    play(run, () => NO_CONTROLS, 6);
    expect(run.silliesInSight()).toHaveLength(0);
    const events = [0, 1, 2].flatMap(() => run.step({ ...NO_CONTROLS, fireTapped: true }, STEP));
    expect(of(events, 'sillyFired').length).toBeGreaterThanOrEqual(3);
    expect(of(events, 'sillyFired').at(-1)!.shot.power).toBeLessThan(0.2);
  });

  it('does nothing to anyone when it is only another player’s, seen here', () => {
    const fired = of(play(newRun(armed(id)), () => FIRE, 2.5).events, 'sillyFired').map((e) => e.shot);
    const run = newRun(bare, flat([{ id: 'z', kind: 'boingo', x: 6, y: 0.1 }]));
    const before = run.robots.robots[0]!.health;
    run.addPartnerFire({ sillies: fired });
    const { events } = play(run, () => NO_CONTROLS, 5);
    expect(of(events, 'sillyFired').every((e) => e.friend)).toBe(true);
    expect(of(events, 'sillyEnded').every((e) => e.friend)).toBe(true);
    expect(of(events, 'sillyHit')).toEqual([]);
    expect(run.robots.robots[0]!.health).toBe(before);
    expect(run.silliesInSight()).toHaveLength(0);
  });

  // A pack holds a fence shut until its last robot falls: nobody may be stuck there with the wrong weapon.
  it.each(KINDS)('is enough by itself to beat a %s', (kind) => {
    for (const body of ['car', 'helicopter'] as const) {
      const run = newRun(armed(id, body), flat([{ id: 'r', kind, x: 14, y: 0.1 }]));
      const robot = run.robots.robots[0]!;
      const near = kind === 'snapjaw' ? 4.8 : 4;
      const { seconds } = play(run, () => {
        run.health.reset();
        const gap = robot.x - run.car.pose().x;
        const up = run.car.rotor !== null && run.car.rotor.heightAboveGround() < 1.2;
        return { ...FIRE, right: gap > near + 1, left: gap < near - 2, ...fly(up) };
      }, 120, (events) => events.some((e) => e.type === 'robotDestroyed'));
      expect(robot.state, `on a ${body}, after ${seconds}s`).toBe('destroyed');
    }
  });
});

describe('what each does', () => {
  it('a banana hits everything in line twice, and is caught', () => {
    const { events } = shootAt('banana', [target('a', 6, 0.9), target('b', 9, 0.9)], SILLY.banana.reload + 1.9);
    const first = of(events, 'sillyFired').length;
    expect(hitsOn(events, 'a').length).toBeGreaterThanOrEqual(2);
    expect(hitsOn(events, 'b').length).toBeGreaterThanOrEqual(2);
    expect(hitsOn(events, 'a').length).toBeLessThanOrEqual(first * 2);
    expect(of(events, 'sillyEnded')[0]!.x).toBeLessThan(3);
    expect(BANANA.lifeSeconds).toBeGreaterThan(BANANA.outSeconds * 2);
  });

  it('a pie gets over a Blockhead’s shield, and it can’t aim after that', () => {
    const run = newRun(armed('pie'), flat([{ id: 'r', kind: 'blockhead', x: 12, y: 0.1 }]));
    const { events } = play(run, () => FIRE, 6, (seen) => seen.some((e) => e.type === 'robotTricked'));
    expect(of(events, 'robotTricked')[0]).toMatchObject({ trick: 'creamed' });
    expect(of(events, 'robotBlocked')).toEqual([]);
  });

  it('music goes round shields and through crowds, as far as the ring and no further, but not through walls', () => {
    const { events } = shootAt('boombox', [target('left', -5, 1), target('right', 5, 1), target('far', BOOMBOX.reachM + 3, 1)], 2);
    expect(hitsOn(events, 'left').length).toBeGreaterThan(0);
    expect(hitsOn(events, 'right').length).toBeGreaterThan(0);
    expect(hitsOn(events, 'far')).toEqual([]);
    const walled = newRun(armed('boombox'), flat([], { chains: [{ id: 'main', points: [[-100, 0], [3, 0], [3, 9], [3.5, 9], [3.5, 0], [200, 0]] }] }));
    walled.practiceTargets = [target('behind', 5, 1)];
    expect(hitsOn(play(walled, () => FIRE, 3).events, 'behind')).toEqual([]);
  });

  it('a duck lands, waddles after a robot behind or in front, and goes bang by it', () => {
    for (const x of [-9, 9]) {
      const { events } = shootAt('quack', [target('tin', x, 0.8)], 5);
      expect(hitsOn(events, 'tin').length).toBeGreaterThan(0);
      expect(Math.abs(of(events, 'sillyEnded')[0]!.x - x)).toBeLessThan(DUCK.blastM + 0.6);
    }
  });

  it('popcorn is far better close up', () => {
    const near = damageTo(shootAt('popcorn', [target('tin', 4.5, 1)]).events, 'tin');
    const far = damageTo(shootAt('popcorn', [target('tin', 9.5, 1)]).events, 'tin');
    expect(near).toBeGreaterThan(far * 1.7);
  });

  it('a punch and a hose leave what is behind them alone', () => {
    for (const id of ['punch', 'slime'] as const) expect(hitsOn(shootAt(id, [target('behind', -4, 1)]).events, 'behind')).toEqual([]);
  });

  it('knocks its robot backwards, and drags it nearer', () => {
    const moved = (id: SillyId, x: number) => {
      const run = newRun(armed(id), flat([{ id: 'r', kind: 'rivetron', x, y: 0.1 }]));
      const robot = run.robots.robots[0]!;
      play(run, () => FIRE, 8, () => robot.trick !== null);
      const from = robot.x;
      play(run, () => NO_CONTROLS, 0.9);
      return robot.x - from;
    };
    expect(moved('punch', 5)).toBeGreaterThan(3);
    expect(moved('plunger', 11)).toBeLessThan(-3);
  });
});

describe('with a friend', () => {
  it.each(SILLY_IDS)('%s counts on whichever device runs the robots, trick and all', (id) => {
    const pair = new Pair(flat([{ id: 'r', kind: 'rivetron', x: 34, y: 0.1 }]), [0, 0], [bare, armed(id)]);
    pair.two.run.car.placeAt({ x: 28, y: 1 });
    pair.two.play = () => FIRE;
    pair.play(5);
    // Let what's in the air land, and the news of it arrive.
    pair.two.play = () => NO_CONTROLS;
    pair.play(5.5);
    expect(pair.two.sentHits.length).toBeGreaterThan(0);
    expect(pair.two.sentHits.every((hit) => hit.weapon === id)).toBe(true);
    const runs = pair.one.robot('r');
    expect(runs.health).toBeLessThan(runs.maxHealth);
    expect(pair.two.robot('r').health).toBeCloseTo(runs.health, 0);
    const tricked = (seen: ExploreEvent[]) => of(seen, 'robotTricked').map((e) => e.trick);
    expect(tricked(pair.two.seen)).toEqual(tricked(pair.one.seen));
  });
});
