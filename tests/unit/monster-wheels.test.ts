/**
 * Monster wheels: Big Grudge's prize (Stage 113). The biggest wheels in the
 * game. They climb kerbs and roll over logs that stop a plain car, and squash
 * Zipbugs without being bitten. They are slow to get going and never as fast,
 * and everything meant to stop a car still stops them.
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { FROZEN_PEAK } from '../../shared/level/frozenPeak.ts';
import { LONG_LEVELS } from '../../shared/level/registry.ts';
import { climb } from '../../shared/level/sections/hills.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { MOUNTS } from '../../shared/mounts.ts';
import { MOUNT_IDS, PARTS, PART_IDS, STARTER_PARTS, type PartId } from '../../shared/parts.ts';
import { canLeaveGarage, fit, mountsFor, sanitiseBuild, switchBody } from '../../shared/rules/build.ts';
import { buildStats } from '../../shared/rules/stats.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import type { RobotKind } from '../../shared/sim/robots/index.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { Pair } from '../support/pair.ts';
import { bare, flatGround, heavyOneEngine, makeRig, slopeGround, starterFull, type Point } from '../support/physicsHarness.ts';
import { TWO_CANNON_CAR } from '../support/pilots.ts';
import { play } from '../support/play.ts';

const onAxles = (build: Build, rearAxle: PartId, frontAxle: PartId): Build => ({ ...build, parts: { ...build.parts, rearAxle, frontAxle } });
const monster = (build: Build): Build => onAxles(build, 'monster', 'monster');
const MIXES: [string, Build][] = [
  ['two', monster(starterFull)],
  ['one in front', onAxles(starterFull, 'wheel', 'monster')],
  ['one at the back', onAxles(starterFull, 'monster', 'wheel')],
];
const right: RunControls = { ...NO_CONTROLS, right: true };
const has = (events: readonly ExploreEvent[], type: ExploreEvent['type']) => events.some((e) => e.type === type);

describe('fitting monster wheels', () => {
  const owned = new Set<PartId>([...STARTER_PARTS, 'monster', 'spring']);

  it('they come from a boss, and are the biggest and heaviest wheels there are', () => {
    expect(PARTS.monster.source).toBe('boss');
    const others = PART_IDS.filter((id) => mountsFor(id, bare).includes('rearAxle') && id !== 'monster' && id !== 'spring');
    for (const id of others) {
      expect(PARTS.monster.massKg, id).toBeGreaterThan(PARTS[id].massKg);
      expect(MOUNTS.parts.monster!.w, id).toBeGreaterThan(MOUNTS.parts[id]!.w);
    }
  });

  it('go on the axles of a car and nowhere else', () => {
    expect(mountsFor('monster', bare)).toEqual(['rearAxle', 'frontAxle']);
    expect(MOUNT_IDS.filter((mount) => mountsFor('monster', switchBody(bare, 'helicopter')).includes(mount))).toEqual([]);
    expect(MOUNT_IDS.filter((mount) => mountsFor('monster', switchBody(bare, 'walker')).includes(mount))).toEqual([]);
    expect(Object.values(switchBody(monster(bare), 'helicopter').parts)).not.toContain('monster');
  });

  it('count as wheels for leaving the garage, and take a spring', () => {
    expect(canLeaveGarage(monster(bare))).toEqual({ ok: true });
    expect(fit(monster(bare), 'spring', 'frontAxle').springs.frontAxle).toBe(true);
  });

  it('are kept in a saved build only by a player who won them', () => {
    expect(sanitiseBuild(monster(bare), owned).parts.rearAxle).toBe('monster');
    expect(sanitiseBuild(monster(bare), new Set(STARTER_PARTS)).parts.rearAxle).toBeUndefined();
  });

  it('make the speed bar in the garage a little shorter', () => {
    const tuning = defaultTuning();
    expect(buildStats(monster(starterFull), tuning).speed).toBeLessThan(buildStats(starterFull, tuning).speed);
  });
});

describe('a car on monster wheels', () => {
  it('has room for both, and they are drawn as big as they are', () => {
    const { rearAxle, frontAxle } = MOUNTS.mounts;
    const { monsterRadiusM } = defaultTuning();
    expect(monsterRadiusM * 2).toBeLessThan((frontAxle.x - rearAxle.x) / 160);
    // The drawing has a little air round the knobs.
    expect(MOUNTS.parts.monster!.w / 2 / 160).toBeCloseTo(monsterRadiusM, 1);
  });

  it.each(MIXES)('with %s starts clear of the ground, and settles upright and still', (_name, build) => {
    const rig = makeRig(build, flatGround());
    const lowest = Math.min(...rig.car.pose().wheels.map((w) => w.y)) - rig.tuning.monsterRadiusM;
    expect(lowest).toBeGreaterThan(0);
    rig.run(2);
    const { angle, vx, x } = rig.car.pose();
    // A big wheel at one end tilts the car, but well short of tipping it.
    expect(Math.abs(angle)).toBeLessThan((12 * Math.PI) / 180);
    expect(Math.abs(vx)).toBeLessThan(0.05);
    expect(Math.abs(x)).toBeLessThan(0.3);
  });

  const secondsTo = (build: Build, metres: number) => {
    const rig = makeRig(build, flatGround());
    rig.run(1);
    let took = Infinity;
    rig.run(20, right, (t) => {
      if (rig.car.pose().x < metres) return false;
      took = t - 1;
      return true;
    });
    return took;
  };

  it.each(MIXES)('with %s is slower to get going than on plain wheels', (_name, build) => {
    expect(secondsTo(build, 5)).toBeGreaterThan(secondsTo(starterFull, 5) * 1.15);
    expect(secondsTo(build, 40)).toBeGreaterThan(secondsTo(starterFull, 40) * 1.08);
  });

  it("doesn't brake when you let go for a moment and press again", () => {
    const rig = makeRig(monster(starterFull), flatGround());
    rig.run(6, right);
    const before = rig.car.pose().vx;
    rig.run(0.1);
    rig.run(0.5, right);
    expect(rig.car.pose().vx).toBeGreaterThan(before * 0.9);
  });

  it.each([['the starter car', starterFull], ['one with no engine', TWO_CANNON_CAR]])('%s climbs a 20 degree hill from standstill as well as on plain wheels', (_name, build) => {
    const climbed = (b: Build) => {
      const rig = makeRig(b, slopeGround(20, 3));
      rig.run(1);
      rig.run(8, right);
      return rig.car.pose().y;
    };
    expect(climbed(monster(build))).toBeGreaterThan(climbed(build) * 0.8);
    expect(climbed(monster(build))).toBeGreaterThan(4);
  });
});

describe('what they roll over', () => {
  /** A kerb with a sharp corner, met at walking pace. */
  function clearsKerb(build: Build, height: number): boolean {
    const ground: Point[] = [[-30, 0], [6, 0], [6, height], [60, height]];
    const rig = makeRig(build, ground);
    rig.run(1);
    for (let t = 0; t < 12; t += 1 / 60) rig.run(1 / 60, { right: rig.car.pose().vx < 1.8 });
    return rig.car.pose().x > 10;
  }

  /** A crack in the road, deep enough to lose a wheel in, met at the same pace. */
  function crossesCrack(build: Build, width: number): boolean {
    const ground: Point[] = [[-30, 0], [6, 0], [6, -5], [6 + width, -5], [6 + width, 0], [60, 0]];
    const rig = makeRig(build, ground);
    rig.run(1);
    for (let t = 0; t < 12; t += 1 / 60) rig.run(1 / 60, { right: rig.car.pose().vx < 1.8 });
    return rig.car.pose().x > 11;
  }

  it.each([['a bare car', bare], ['the starter car', starterFull], ['a heavy car', heavyOneEngine]])('a 40 cm kerb stops %s on plain wheels, not on monster wheels', (_name, build) => {
    expect(clearsKerb(build, 0.4)).toBe(false);
    expect(clearsKerb(monster(build), 0.4)).toBe(true);
  });

  it('an 80 cm crack swallows a plain wheel, not a monster wheel', () => {
    expect(crossesCrack(bare, 0.8)).toBe(false);
    expect(crossesCrack(monster(bare), 0.8)).toBe(true);
  });

  it('a wall as high as the wheel still stops them', () => {
    expect(clearsKerb(monster(starterFull), 0.8)).toBe(false);
  });

  const LOG_HILL = (() => {
    const b = new LevelBuilder('whispering-woods', -12, 0, 'grass');
    b.road([[30, 0]]).flag('start', 0);
    const up = climb(b, { height: 5, top: 30 });
    b.log({ trigger: 24, from: up.topStart + 3, to: 14 });
    b.finish(6);
    return b.build();
  })();
  function meetsLog(build: Build, controls: RunControls = NO_CONTROLS) {
    const run = new ExploreRun(build, LOG_HILL, defaultTuning(), 'me');
    run.car.placeAt({ x: 25, y: 1.2 });
    const { events } = play(run, () => controls, 12, (e) => has(e, 'logBroken'));
    return { events, health: run.health.value, vx: run.car.pose().vx };
  }

  it('a rolling log knocks a plain car back and hurts it, and goes to bits under a monster wheel', () => {
    expect(meetsLog(bare).events.find((e) => e.type === 'logBroken')).toMatchObject({ hit: true });
    for (const controls of [NO_CONTROLS, right]) {
      const { events, health, vx } = meetsLog(monster(bare), controls);
      expect(events.find((e) => e.type === 'logBroken')).toMatchObject({ hit: false });
      expect(health).toBe(100);
      expect(vx).toBeGreaterThan(-0.1);
    }
  });

  it('a log rolling at the plain end of the car still hurts', () => {
    expect(meetsLog(onAxles(bare, 'monster', 'wheel')).health).toBeLessThan(100);
    expect(meetsLog(onAxles(bare, 'wheel', 'monster')).health).toBe(100);
  });
});

function flatLevel(kind: RobotKind, x: number): LevelData {
  return {
    id: 'green-hills',
    chains: [{ id: 'main', points: [[-100, 10], [-100, 0], [300, 0], [300, 10]] }],
    strokes: [], earth: [], caves: [], rocks: [], chests: [], caches: [], trees: [], walls: [],
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    robots: [{ id: kind, kind, x, y: 0.5 }],
    gate: { x: 290, y: 0 },
    bounds: { left: -100, right: 300, bottom: -20 },
  };
}
/** Rolls along slower than a plain car needs to squash a Zipbug. */
const creep = (way: 'left' | 'right') => (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, [way]: Math.abs(run.car.pose().vx) < 1.2 });

describe('Zipbugs', () => {
  function meetsBug(build: Build, x: number, player: (run: ExploreRun) => RunControls, seconds = 6) {
    const run = new ExploreRun(build, flatLevel('zipbug', x), defaultTuning(), 'me');
    const { events } = play(run, player, seconds, (e) => has(e, 'robotDestroyed'));
    return { events, health: run.health.value };
  }

  it('are squashed at any speed, without a bite, where a plain car is bitten', () => {
    const plain = meetsBug(bare, 10, creep('right'));
    expect(has(plain.events, 'robotDestroyed')).toBe(false);
    expect(plain.health).toBeLessThan(100);
    const big = meetsBug(monster(bare), 10, creep('right'));
    expect(big.events.filter((e) => e.type === 'robotDestroyed')).toHaveLength(1);
    expect(big.health).toBe(100);
  });

  it('are squashed at full speed without a bite either', () => {
    expect(meetsBug(bare, 40, () => right)).toMatchObject({ health: 85 });
    const big = meetsBug(monster(bare), 40, () => right);
    expect(has(big.events, 'robotDestroyed')).toBe(true);
    expect(big.health).toBe(100);
  });

  it('are squashed backwards by the back wheel, and only by the end with the monster wheel', () => {
    expect(meetsBug(monster(bare), -10, creep('left')).health).toBe(100);
    expect(meetsBug(onAxles(bare, 'monster', 'wheel'), -10, creep('left')).health).toBe(100);
    expect(meetsBug(onAxles(bare, 'wheel', 'monster'), -10, creep('left')).health).toBeLessThan(100);
    expect(meetsBug(onAxles(bare, 'monster', 'wheel'), 10, creep('right')).health).toBeLessThan(100);
  });

  it('still bite a car that stands still: it has to roll', () => {
    const { events, health } = meetsBug(monster(bare), 6, () => NO_CONTROLS);
    expect(has(events, 'robotDestroyed')).toBe(false);
    expect(health).toBeLessThan(100);
  });

  it("are squashed on both screens by the car of a player whose device doesn't run the robots", () => {
    const pair = new Pair(flatLevel('zipbug', 14), [0, 0], [bare, monster(bare)]);
    pair.one.run.car.placeAt({ x: -40, y: 1.2 });
    pair.two.play = creep('right');
    pair.play(8, () => pair.two.saw('robotDestroyed').length > 0);
    for (const device of [pair.one, pair.two]) {
      expect(device.robot('zipbug').state).toBe('destroyed');
      expect(device.saw('robotDestroyed')).toHaveLength(1);
      expect(device.run.health.value).toBe(100);
    }
  });
});

describe('what still stops them', () => {
  const flatOut = () => ({ ...right, boost: true });

  it.each(LONG_LEVELS.map((level) => [level.id, level] as const))('a shut fence in %s, until its robots are beaten', (_id, level) => {
    const fight = level.fights![0]!;
    const run = new ExploreRun(monster(bare), level, defaultTuning(), 'me');
    run.car.placeAt({ x: fight.x - 12, y: fight.y + 1.2 });
    const fence = run.fences.fences[0]!;
    let furthest = -Infinity;
    play(run, flatOut, 8, () => {
      if (!fence.open) furthest = Math.max(furthest, run.car.pose().x);
      return fence.open;
    });
    expect(furthest).toBeGreaterThan(fight.x - 12);
    expect(furthest).toBeLessThan(fight.x);
  });

  it('Snapjaw, who catches whoever drives at him', () => {
    const run = new ExploreRun(monster(starterFull), flatLevel('snapjaw', 30), defaultTuning(), 'me');
    const { events } = play(run, flatOut, 6);
    expect(run.robots.robots[0]!.state).not.toBe('destroyed');
    expect(run.car.pose().x).toBeLessThan(run.robots.robots[0]!.x);
    expect(events.some((e) => e.type === 'robotAttacked' && e.attack === 'grab')).toBe(true);
  });
});

it('they get away from Frozen Peak\'s snowball, though their top speed is lower', () => {
  const run = new ExploreRun(monster(bare), { ...FROZEN_PEAK, robots: [], fights: undefined }, defaultTuning(), 'me');
  const { from } = FROZEN_PEAK.hazards!.snowballs![0]!;
  run.car.placeAt({ x: from - 12, y: groundBelow(run.world, from - 12, 200, 400)! + 1.2 });
  const { events } = play(run, () => right, 30, (e) => has(e, 'snowballBurst'));
  expect(events.find((e) => e.type === 'snowballBurst')).toMatchObject({ hit: false });
});
