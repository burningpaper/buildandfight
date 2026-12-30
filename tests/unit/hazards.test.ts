/**
 * Frozen Peak's dangers (shared/sim/hazards.ts): the giant snowball down the
 * slide and the icicles in the ice tunnel. Both always warn first, a car that
 * keeps going gets away, and neither can catch you at a flag.
 */
import { describe, expect, it } from 'vitest';
import { FROZEN_PEAK, PEAK } from '../../shared/level/frozenPeak.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { ICICLE, SNOWBALL } from '../../shared/sim/hazards.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { starterFull } from '../support/physicsHarness.ts';
import { STEP } from '../support/play.ts';

const QUIET: LevelData = { ...FROZEN_PEAK, robots: [] };
const flagIndex = (id: string) => FROZEN_PEAK.checkpoints.findIndex((c) => c.id === id);
const flagX = (id: string) => FROZEN_PEAK.checkpoints[flagIndex(id)]!.x;
const right: RunControls = { ...NO_CONTROLS, right: true };

function play(run: ExploreRun, seconds: number, controls: (run: ExploreRun) => RunControls) {
  const events: { t: number; e: ExploreEvent }[] = [];
  for (let t = 0; t < seconds; t += STEP) for (const e of run.step(controls(run), STEP)) events.push({ t, e });
  return events;
}

const of = (events: { t: number; e: ExploreEvent }[], type: ExploreEvent['type']) => events.filter(({ e }) => e.type === type);

describe('the giant snowball', () => {
  const fromPeak = () => new ExploreRun(starterFull, QUIET, defaultTuning(), 'me', flagIndex('the-peak'));

  it('rumbles first, and only starts rolling after the rumble', () => {
    const run = fromPeak();
    const events = play(run, 7, () => right);
    const rumble = of(events, 'snowballRumble')[0];
    expect(rumble).toBeDefined();
    const ball = run.hazards.snowballs[0]!;
    expect(ball.state).toBe('rolling');
    // Replay to the moment just before the rumble ends: it hasn't moved.
    const again = fromPeak();
    play(again, rumble!.t + SNOWBALL.rumbleSeconds - 0.1, () => right);
    expect(again.hazards.snowballs[0]!.x).toBeCloseTo(FROZEN_PEAK.hazards!.snowballs[0]!.from, 5);
  });

  it('a car that keeps driving down the slide gets away, and the snowball bursts at the bottom', () => {
    const run = fromPeak();
    const events = play(run, 40, () => right);
    const burst = of(events, 'snowballBurst');
    expect(burst).toHaveLength(1);
    expect(burst[0]!.e).toMatchObject({ hit: false });
    expect(of(events, 'hurt')).toHaveLength(0);
  });

  it('catches a car that holds back on the slide: a big hit and a shove, not a wreck', () => {
    const run = fromPeak();
    // Drive past the trigger, then hold back as if stopping to fight.
    const events = play(run, 30, (r) => (r.car.pose().x < PEAK.slide.start + 20 ? right : { ...NO_CONTROLS, left: true }));
    const burst = of(events, 'snowballBurst');
    expect(burst).toHaveLength(1);
    expect(burst[0]!.e).toMatchObject({ hit: true });
    const hurts = of(events, 'hurt').map(({ e }) => (e.type === 'hurt' ? e.amount : 0));
    expect(Math.max(...hurts)).toBeGreaterThanOrEqual(SNOWBALL.damage * 0.6);
    expect(of(events, 'wrecked')).toHaveLength(0);
  });

  it('bursts before the flag at the bottom, and starts again after a respawn', () => {
    const ball = FROZEN_PEAK.hazards!.snowballs[0]!;
    expect(ball.to).toBeLessThan(flagX('bottom-of-the-slide'));
    expect(ball.trigger).toBeGreaterThan(flagX('the-peak'));
    const run = fromPeak();
    play(run, 6, () => right);
    expect(run.hazards.snowballs[0]!.state).not.toBe('waiting');
    run.backToCheckpoint();
    expect(run.hazards.snowballs[0]!.state).toBe('waiting');
  });
});

describe('the icicles in the ice tunnel', () => {
  const beforeTunnel = () => {
    const run = new ExploreRun(starterFull, QUIET, defaultTuning(), 'me', flagIndex('ice-bridge'));
    return run;
  };

  it('hang well away from every flag', () => {
    for (const icicle of FROZEN_PEAK.hazards!.icicles) {
      for (const flag of FROZEN_PEAK.checkpoints) expect(Math.abs(icicle.x - flag.x), `${icicle.id} by ${flag.id}`).toBeGreaterThan(ICICLE.triggerRange + 4);
    }
  });

  it('always wobble for a second before they drop', () => {
    const run = beforeTunnel();
    const icicle = FROZEN_PEAK.hazards!.icicles[1]!;
    run.car.placeAt({ x: icicle.x, y: icicle.y - 3.6 });
    const events = play(run, 5, () => NO_CONTROLS);
    const wobbles = of(events, 'icicleWobble');
    const shatters = of(events, 'icicleShatter');
    expect(wobbles.length).toBeGreaterThan(0);
    for (const { e, t } of shatters) {
      const wobble = wobbles.find((w) => w.e.type === 'icicleWobble' && e.type === 'icicleShatter' && w.e.id === e.id);
      expect(wobble).toBeDefined();
      expect(t - wobble!.t).toBeGreaterThanOrEqual(ICICLE.wobbleSeconds - 0.02);
    }
  });

  it('hit a car that stops underneath', () => {
    const run = beforeTunnel();
    const icicle = FROZEN_PEAK.hazards!.icicles[1]!;
    run.car.placeAt({ x: icicle.x, y: icicle.y - 3.6 });
    const events = play(run, 5, () => NO_CONTROLS);
    expect(of(events, 'icicleShatter').some(({ e }) => e.type === 'icicleShatter' && e.hit)).toBe(true);
    expect(of(events, 'hurt').length).toBeGreaterThan(0);
  });

  it('miss a car that drives straight through at speed', () => {
    const run = beforeTunnel();
    const events = play(run, 20, () => right);
    expect(run.car.pose().x).toBeGreaterThan(PEAK.tunnel.end);
    expect(of(events, 'icicleShatter').some(({ e }) => e.type === 'icicleShatter' && e.hit)).toBe(false);
  });

  it('grow back after a respawn', () => {
    const run = beforeTunnel();
    const icicle = FROZEN_PEAK.hazards!.icicles[1]!;
    run.car.placeAt({ x: icicle.x, y: icicle.y - 3.6 });
    play(run, 5, () => NO_CONTROLS);
    expect(run.hazards.icicles.some((i) => i.state === 'shattered')).toBe(true);
    run.backToCheckpoint();
    expect(run.hazards.icicles.every((i) => i.state === 'hanging')).toBe(true);
  });
});
