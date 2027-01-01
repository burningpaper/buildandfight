/** The Ghost engine: see-through for a moment after a hit, and no safer than that. */
import { describe, expect, it } from 'vitest';
import { levelData } from '../../shared/level/registry.ts';
import { fit } from '../../shared/rules/build.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import { GHOST } from '../../shared/sim/gadgets/ghost.ts';
import { MAX_HEALTH } from '../../shared/sim/health.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { play } from '../support/play.ts';

const haunted = fit(starterFull, 'ghost', 'rearDeck');
const HIT = { amount: 10, from: { x: -50, y: 1 }, shieldBlocks: false };

const start = (build = haunted) => new ExploreRun(build, { ...levelData('green-hills'), robots: [], fights: undefined }, defaultTuning(), 'me');
const wait = (run: ExploreRun, seconds: number) => play(run, () => NO_CONTROLS, seconds).events;
const shown = (run: ExploreRun) => run.gadgetsShown().ghost!;

describe('the ghost engine', () => {
  it('lets the first hit hurt, and then nothing for a moment', () => {
    const run = start();
    expect(run.hurt(HIT)).toMatchObject([{ type: 'hurt' }]);
    const after = run.health.value;
    expect(after).toBeLessThan(MAX_HEALTH);
    for (let i = 0; i < 5; i++) expect(run.hurt(HIT)).toEqual([]);
    expect(run.health.value).toBe(after);
    expect(shown(run)[0]).toBe(1);
  });

  it('says so once each time, and shows how much of it is left', () => {
    const run = start();
    run.hurt(HIT);
    const events = wait(run, GHOST.seconds / 2);
    expect(events.filter((e) => e.type === 'gadget')).toMatchObject([{ gadget: 'ghost', what: 'ghost' }]);
    expect(shown(run)[0]).toBeCloseTo(0.5, 1);
    wait(run, GHOST.seconds);
    expect(shown(run)[0]).toBe(0);
  });

  it('has to charge up before it works again', () => {
    const run = start();
    run.hurt(HIT);
    wait(run, GHOST.seconds + 0.1);
    const before = run.health.value;
    for (let i = 0; i < 3; i++) run.hurt(HIT);
    expect(run.health.value).toBeLessThan(before - 15);
    wait(run, GHOST.charge);
    expect(shown(run)).toEqual([0, 1]);
    run.hurt(HIT);
    expect(shown(run)[0]).toBe(1);
  });

  it('is not woken by a hit that did nothing', () => {
    const run = start();
    run.hurt({ ...HIT, amount: 0 });
    expect(shown(run)).toEqual([0, 1]);
  });

  it('comes back charged after a wreck', () => {
    const run = start();
    run.hurt(HIT);
    run.backToCheckpoint();
    expect(shown(run)).toEqual([0, 1]);
  });
});
