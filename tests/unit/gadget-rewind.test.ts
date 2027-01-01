/**
 * The Rewind button (sim/gadgets/rewind.ts): once after every flag, a wreck
 * is wound back three seconds. Tried in every level there is, the arenas too,
 * because where you were three seconds ago may be no place to be now.
 */
import { describe, expect, it } from 'vitest';
import { isGadgetsShown } from '../../shared/sim/gadgets/index.ts';
import type { Build } from '../../shared/build.ts';
import { LEVEL_DATA, levelData } from '../../shared/level/registry.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { REWIND } from '../../shared/sim/gadgets/rewind.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { footingBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { Party } from '../support/pair.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { driver, fly, heli, walker } from '../support/pilots.ts';
import { STEP, play } from '../support/play.ts';
import { climbs } from '../support/towerPilots.ts';

const withButton = (build: Build): Build => ({ ...build, parts: { ...build.parts, rearDeck: 'rewind', middle: 'engine' } });
const CAR = withButton(starterFull);
const VEHICLES = [['car', CAR], ['helicopter', withButton(heli)], ['walker', withButton(walker)]] as const;

const WRECKER = { amount: 1000, from: { x: 1e4, y: 1 }, shieldBlocks: false };
const quiet = (level: LevelData): LevelData => ({ ...level, robots: [], fights: undefined });
const HILLS = quiet(levelData('green-hills'));
const start = (level = HILLS, build: Build = CAR, flag = 0) => Object.assign(new ExploreRun(build, level, defaultTuning(), 'me', flag), { lives: 5 });
const right = (): RunControls => ({ ...NO_CONTROLS, right: true });
const still = (): RunControls => NO_CONTROLS;
const shown = (run: ExploreRun) => run.gadgetsShown().rewind!;
const types = (events: readonly ExploreEvent[]) => events.map((e) => e.type);
/** From the hit until it's over. */
const windBack = (run: ExploreRun) => [...run.hurt(WRECKER), ...play(run, still, REWIND.seconds + 0.1).events];

describe('the rewind button', () => {
  it('takes you back to where you were three seconds ago, mended, and costs no life', () => {
    const run = start();
    play(run, right, 1);
    const before = run.car.at().x;
    play(run, right, REWIND.back);
    const events = windBack(run);
    expect(types(events)).not.toContain('wrecked');
    expect(events.filter((e) => e.type === 'gadget')).toMatchObject([{ gadget: 'rewind', what: 'rewound' }]);
    expect(run.car.at().x).toBeCloseTo(before, 0);
    expect(run.health.value).toBe(MAX_HEALTH);
    expect(run.lives).toBe(5);
    expect(run.wrecked).toBe(false);
  });

  it('is seen going back along the way it came', () => {
    const run = start();
    play(run, right, 4);
    run.hurt(WRECKER);
    const xs: number[] = [run.car.at().x];
    play(run, right, REWIND.seconds, () => {
      xs.push(run.car.at().x);
      return false;
    });
    expect(shown(run)[0]).toBeLessThan(0.1);
    for (let i = 3; i < xs.length; i++) expect(xs[i]!).toBeLessThanOrEqual(xs[i - 1]! + 0.05);
    for (let i = 1; i < xs.length; i++) expect(Math.abs(xs[i]! - xs[i - 1]!)).toBeLessThan(2.5);
  });

  it('keeps you safe for a moment after, and no longer', () => {
    const run = start();
    play(run, right, 4);
    windBack(run);
    expect(run.hurt(WRECKER)).toEqual([]);
    play(run, still, REWIND.safeSeconds);
    expect(types(run.hurt(WRECKER))).toContain('wrecked');
    expect(run.lives).toBe(4);
  });

  it('is ready again at the next flag, and not before: not even after a wreck', () => {
    const run = start();
    windBack(run);
    expect(shown(run)[1]).toBe(0);
    play(run, still, REWIND.safeSeconds);
    run.hurt(WRECKER);
    play(run, still, 4);
    expect(run.wrecked).toBe(false);
    expect(shown(run)[1]).toBe(0);
    const next = HILLS.checkpoints[1]!;
    run.car.placeAt({ x: next.x + 1, y: next.y + 1.2 });
    play(run, still, 0.5);
    expect(shown(run)).toEqual([0, 1, 0]);
    windBack(run);
    expect(run.wrecked).toBe(false);
  });

  it('drives on as usual afterwards', () => {
    const run = start();
    play(run, right, 4);
    windBack(run);
    const from = run.car.at().x;
    play(run, right, 2);
    expect(run.car.at().x).toBeGreaterThan(from + 5);
  });

  it('tells the other screens what they need to draw it', () => {
    const run = start();
    expect(shown(run)).toEqual([0, 1, 0]);
    run.hurt(WRECKER);
    play(run, still, REWIND.seconds / 2);
    expect(shown(run)[0]).toBeCloseTo(0.5, 1);
    expect(isGadgetsShown(run.gadgetsShown())).toBe(true);
  });

  it('works straight away, with nowhere to go back to', () => {
    const run = start();
    windBack(run);
    expect(run.wrecked).toBe(false);
    expect(run.car.at().x).toBeCloseTo(0, 0);
  });
});

describe.each(['snapjaw', 'saucerer'] as const)('held by a %s', (kind) => {
  const level: LevelData = { ...HILLS, robots: [{ id: 'holder', kind, x: 14, y: 0 }] };
  const caught = (run: ExploreRun) => run.robots.holding(run.robots.robots[0]!.target ?? '');

  it('it is let go of, and goes back', () => {
    const run = start(level);
    const park = () => (run.car.at().x < 11 ? right() : still());
    play(run, park, 20, () => caught(run));
    expect(caught(run)).toBe(true);
    windBack(run);
    expect(run.wrecked).toBe(false);
    expect(caught(run)).toBe(false);
  });

  it('so it is when somebody else runs the robots', () => {
    const party = new Party(level, [starterFull, CAR]);
    const [, mine] = party.devices;
    mine!.play = (run) => (run.car.at().x < 11 ? right() : still());
    party.devices[0]!.run.car.placeAt({ x: -8, y: 1 });
    party.play(30, () => mine!.run.robots.holding(mine!.id));
    expect(mine!.run.robots.holding(mine!.id)).toBe(true);
    mine!.seen.push(...mine!.run.hurt(WRECKER));
    mine!.play = still;
    party.play(1.5);
    expect(mine!.saw('wrecked')).toHaveLength(0);
    expect(mine!.run.robots.holding(mine!.id)).toBe(false);
    expect(mine!.run.car.at().y).toBeLessThan(2);
  });
});

describe.each([...LEVEL_DATA.values()].map((level) => [level.id, level] as const))('in %s', (_id, level) => {
  const onwards = (run: ExploreRun): RunControls => ({ ...driver(run), ...(run.car.rotor ? fly(climbs(run, 2)) : {}) });

  it.each(VEHICLES)('puts a %s down somewhere it can stay, wherever it was hit', (_name, build) => {
    // Every flag, and a different while after each.
    for (let flag = 0; flag < level.checkpoints.length; flag++) {
      for (const seconds of [2 + ((flag * 1.3) % 4), 7.5]) {
        const where = `${level.checkpoints[flag]!.id}, ${seconds.toFixed(1)} s`;
        const run = start({ ...quiet(level), sea: level.sea && { ...level.sea, jellies: [] }, hazards: undefined, wreckingBalls: undefined, signals: undefined }, build, flag);
        const before = play(run, onwards, seconds, (events) => types(events).includes('respawned'));
        if (run.finished || types(before.events).includes('respawned')) continue;
        const events = windBack(run);
        expect(types(events), where).not.toContain('wrecked');
        expect(run.health.value, where).toBe(MAX_HEALTH);
        const landed = play(run, still, 3).events;
        expect(types(landed), where).not.toContain('respawned');
        const { x, y } = run.car.at();
        // Under water, bubbles may have it. Put down on a gravity pad, it's up on the ceiling by now.
        if (!run.car.rotor && !level.sea) expect(footingBelow(run.world, x, y, 4, run.car.down), where).not.toBeNull();
        expect(Math.abs(run.car.lean()), where).toBeLessThan(0.9);
      }
    }
  }, 60_000);
});

it('never counts the steps it takes: a run with the button steps on through a hit from outside', () => {
  const run = start();
  run.takeBlow({ kind: 'hurt', attack: WRECKER });
  for (let i = 0; i < 5; i++) run.step(NO_CONTROLS, STEP);
  expect(run.wrecked).toBe(false);
});
