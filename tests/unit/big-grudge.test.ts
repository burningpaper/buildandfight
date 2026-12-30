/**
 * Big Grudge, the monster truck: his own attacks, his tyre and engine, and the
 * fight as a whole. What every boss shares is tested on Clankosaurus (boss.test.ts).
 */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { BIG_GRUDGE_STADIUM, STADIUM_PIT } from '../../shared/level/bigGrudge.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { BIG_GRUDGE, CORE_ID, GRUDGE_WHEEL, SHIELD_ID, type BossAttack } from '../../shared/sim/boss/index.ts';
import { ExploreRun, LIVES, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { dodger, driller, fight, hangBack, stander } from '../support/bossPilots.ts';
import { Pair, type Device } from '../support/pair.ts';
import { playParty, playTogether } from '../support/pairGame.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { TWO_CANNON_CAR, TWO_CANNON_FLYER, driver, fly, heli, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const PLACE = BIG_GRUDGE_STADIUM.boss!;
const PIT = (STADIUM_PIT.floor + STADIUM_PIT.floorEnd) / 2;
const snap = BIG_GRUDGE.snap!;
const flame = BIG_GRUDGE.flame!;
const withNose = (nose: 'drill' | 'saw'): Build => ({ ...starterFull, parts: { ...starterFull.parts, nose } });
const stadium = (build: Build, data: LevelData = BIG_GRUDGE_STADIUM, bossLeft = 1) => new ExploreRun(build, data, defaultTuning(), 'me', 0, [], [], bossLeft);
const hover = (run: ExploreRun, height: number): RunControls => ({ ...NO_CONTROLS, ...fly(run.car.rotor !== null && run.car.rotor.heightAboveGround() < height) });

/** A vehicle waiting at x, settled, with him at his own end and in no hurry. */
function waitingAt(build: Build, x: number, height = 0): ExploreRun {
  const y = groundBelow(stadium(build).world, x, 5, 10)!;
  const run = stadium(build, { ...BIG_GRUDGE_STADIUM, checkpoints: [{ id: 'here', x, y }] });
  for (let t = 0; t < 2; t += STEP) run.step(hover(run, height), STEP);
  Object.assign(run.boss!.state, { x: PLACE.x, facing: -1, timer: 1000, shield: BIG_GRUDGE.shieldHealth });
  return run;
}

/** Makes him do one attack, and says how much it hurt. */
function attacked(run: ExploreRun, attack: BossAttack, play: (run: ExploreRun) => RunControls = () => NO_CONTROLS): { hurt: number; events: ExploreEvent[] } {
  const { state } = run.boss!;
  const { x, y } = run.car.pose();
  Object.assign(state, { phase: 'warning', attack, timer: 0, facing: attack === 'spit' ? 1 : -1, aim: attack === 'spit' ? { x, y } : null });
  const events: ExploreEvent[] = [];
  const over = () => state.phase === 'resting' && run.boss!.lumps.length === 0;
  for (let t = 0; t < BIG_GRUDGE.warning[attack]! + 5 && !over(); t += STEP) events.push(...run.step(play(run), STEP));
  return { hurt: events.reduce((sum, e) => sum + (e.type === 'hurt' ? e.amount : 0), 0), events };
}

const has = (events: ExploreEvent[], type: ExploreEvent['type']) => events.some((e) => e.type === type);

describe('his tyre and his engine', () => {
  it('only the tyre can be shot until it pops; then he slumps and the engine can be hurt, until he pumps it up again', () => {
    const run = waitingAt(bare, 0);
    const boss = run.boss!;
    expect(boss.targets()[0]).toMatchObject({ id: SHIELD_ID, y: GRUDGE_WHEEL.front.up });
    boss.hit(CORE_ID, 50);
    expect(boss.state.health).toBe(BIG_GRUDGE.health);
    boss.hit(SHIELD_ID, BIG_GRUDGE.shieldHealth);
    expect(boss.targets()[0]).toMatchObject({ id: CORE_ID, y: BIG_GRUDGE.core.up - BIG_GRUDGE.slump });
    boss.hit(CORE_ID, 50);
    expect(boss.state.health).toBe(BIG_GRUDGE.health - 50);
    for (let t = 0; t < BIG_GRUDGE.coreOpenSeconds + 0.1; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(boss.targets()[0]!.id).toBe(SHIELD_ID);
    expect(boss.corePoint.y).toBe(BIG_GRUDGE.core.up);
  });

  it('limps on a flat tyre', () => {
    const run = waitingAt(bare, 0);
    const speeds = [false, true].map((flat) => {
      if (flat) run.boss!.hit(SHIELD_ID, BIG_GRUDGE.shieldHealth);
      let fastest = 0;
      for (let t = 0; t < 2; t += STEP) {
        run.step(NO_CONTROLS, STEP);
        fastest = Math.max(fastest, run.boss!.state.speed);
      }
      return fastest;
    });
    expect(speeds[1]).toBeCloseTo(speeds[0]! * BIG_GRUDGE.limp);
  });

  it.each(['drill', 'saw'] as const)('a %s held to a tyre, front or back, pops it far quicker than a cannon could', (nose) => {
    for (const facing of [-1, 1] as const) {
      const run = waitingAt(withNose(nose), 20.5);
      // Dazed, so he stays put.
      Object.assign(run.boss!.state, { x: 25, phase: 'stunned', timer: -1000, facing });
      let touching: number | null = null;
      let popped: number | null = null;
      for (let t = 0; t < 8 && popped === null; t += STEP) {
        const events = run.step({ ...NO_CONTROLS, right: true }, STEP);
        if (has(events, 'bossHurt')) touching ??= t;
        if (has(events, 'shieldBroke')) popped = t;
      }
      expect(popped! - touching!).toBeCloseTo(BIG_GRUDGE.shieldHealth / BIG_GRUDGE.drillPerSecond, 0);
    }
  });
});

describe('his attacks', () => {
  const nose = PLACE.x - BIG_GRUDGE.body.ahead;

  it('snap: bites whoever is right in front, not one who backs off, nor one above it', () => {
    expect(attacked(waitingAt(bare, nose - 2), 'snap').hurt).toBeCloseTo(snap.damage, 1);
    expect(attacked(waitingAt(bare, nose - 2), 'snap', () => ({ ...NO_CONTROLS, left: true })).hurt).toBe(0);
    expect(attacked(waitingAt(bare, PIT), 'snap').hurt).toBe(0);
    expect(attacked(waitingAt(heli, nose - 2, 4), 'snap', (r) => hover(r, 4)).hurt).toBe(0);
  });

  /** A starter helicopter carries armour. */
  const ARMOUR = 0.6;

  it('exhaust fire: burns anyone over him, however high, and only them', () => {
    expect(attacked(waitingAt(heli, PLACE.x, 5.5), 'flame', (r) => hover(r, 5.5)).hurt).toBeCloseTo(flame.damage * ARMOUR, 1);
    expect(attacked(waitingAt(heli, PLACE.x, 7.5), 'flame', (r) => hover(r, 7.5)).hurt).toBeCloseTo(flame.damage * ARMOUR, 1);
    // Off to the side in time, and it goes straight past.
    expect(attacked(waitingAt(heli, PLACE.x, 6), 'flame', (r) => ({ ...hover(r, 6), left: true })).hurt).toBe(0);
    expect(attacked(waitingAt(bare, nose - 1.5), 'flame').hurt).toBe(0);
  });

  it('drives in under a helicopter that hovers over the flat, and breathes fire at it', () => {
    const run = waitingAt(heli, 0, 6);
    run.boss!.state.timer = 3;
    const kinds = new Set<string>();
    let burnt = 0;
    for (let t = 0; t < 40; t += STEP) {
      run.health.reset();
      const { attack } = run.boss!.state;
      for (const e of run.step(hover(run, 6), STEP)) {
        if (e.type === 'bossWarning') kinds.add(e.attack);
        if (e.type === 'hurt' && attack === 'flame') burnt++;
      }
    }
    expect(kinds.has('flame')).toBe(true);
    expect(burnt).toBeGreaterThan(0);
  });

  it('never breathes fire at a car on the ground', () => {
    const run = stadium(starterFull);
    const kinds = new Set<string>();
    for (let t = 0; t < 120; t += STEP) for (const e of run.step(stander(run), STEP)) if (e.type === 'bossWarning') kinds.add(e.attack);
    expect(kinds.has('flame')).toBe(false);
  });

  it('dirt: he turns his back to throw it, it lands on whoever stays put, and moving off late softens it', () => {
    const run = waitingAt(bare, 0);
    run.boss!.state.timer = 0;
    let turned = false;
    for (let t = 0; t < 30 && !turned; t += STEP) {
      run.health.reset();
      turned = run.step(NO_CONTROLS, STEP).some((e) => e.type === 'bossWarning' && e.attack === 'spit') && run.boss!.state.facing === 1;
    }
    expect(turned).toBe(true);
    const still = attacked(waitingAt(bare, 0), 'spit').hurt;
    expect(still).toBeGreaterThanOrEqual(BIG_GRUDGE.spit.damage);
    const late = (r: ExploreRun) => r.boss!.state.phase !== 'warning' || BIG_GRUDGE.warning.spit! - r.boss!.state.timer <= BIG_GRUDGE.spit.lockSeconds;
    expect(attacked(waitingAt(bare, 0), 'spit', (r) => ({ ...NO_CONTROLS, left: late(r) })).hurt).toBeLessThan(still);
  });

  it('charge: runs down a car on the flat, passes over the pit and under a helicopter, and ends dazed in the wall with a popped tyre', () => {
    expect(attacked(waitingAt(bare, 1), 'charge').hurt).toBeCloseTo(BIG_GRUDGE.charge.damage, 1);
    expect(attacked(waitingAt(heli, 1, 6.5), 'charge', (r) => hover(r, 6.5)).hurt).toBe(0);
    const { hurt, events } = attacked(waitingAt(bare, PIT), 'charge');
    expect(hurt).toBe(0);
    expect(has(events, 'bossCrashed')).toBe(true);
    expect(has(events, 'shieldBroke')).toBe(true);
  });

  it('jump: lands on whoever keeps their distance, and only ever on the flat', () => {
    expect(attacked(waitingAt(bare, 0), 'pounce').hurt).toBeGreaterThanOrEqual(BIG_GRUDGE.pounce.damage);
    const run = waitingAt(bare, PIT);
    expect(attacked(run, 'pounce').hurt).toBe(0);
    expect(PLACE.flats.some(([from, to]) => run.boss!.state.x >= from - 0.01 && run.boss!.state.x <= to + 0.01)).toBe(true);
  });

  it('warns for a second or more before every attack, rests at least 2.5 between them, and uses every one but the fire on a car', () => {
    const run = stadium(starterFull);
    const kinds = new Set<string>();
    let ended = -Infinity;
    let before = run.boss!.state.phase;
    for (let t = 0; t < 500 && !run.finished; t += STEP) {
      const events = run.step(hangBack(run), STEP);
      const { phase } = run.boss!.state;
      for (const e of events) {
        if (e.type !== 'bossWarning') continue;
        kinds.add(e.attack);
        expect(t - ended).toBeGreaterThanOrEqual(2.5);
        expect(BIG_GRUDGE.warning[e.attack]).toBeGreaterThanOrEqual(1);
      }
      if (phase === 'resting' && before !== 'resting') ended = t;
      before = phase;
    }
    expect(kinds).toEqual(new Set(['charge', 'spit', 'pounce', 'snap']));
  });
});

describe('the stadium', () => {
  it.each([['stadium', BIG_GRUDGE_STADIUM], ['Clankosaurus’s arena', CLANKOSAURUS_ARENA]] as const)('a car knocked onto its nose in the %s is soon back on its wheels', (_name, data) => {
    const run = stadium(starterFull, data);
    let now = 0;
    let longest = 0;
    for (let t = 0; t < 200; t += STEP) {
      run.step({ ...NO_CONTROLS, fire: true }, STEP);
      now = Math.abs(Math.sin(run.car.pose().angle / 2)) > Math.sin(0.5) ? now + STEP : 0;
      longest = Math.max(longest, now);
    }
    // It was 12 to 17 seconds before standing on end counted as tipped over.
    expect(longest).toBeGreaterThan(1);
    expect(longest).toBeLessThan(4);
  });

  it.each([['car', bare], ['starter car', starterFull], ['walker', walker]] as const)('lets a %s drive over both squashed cars and through the pit, both ways', (_name, build) => {
    // The floor on its own, with nobody in the way.
    const floor = { ...BIG_GRUDGE_STADIUM };
    delete floor.boss;
    const run = stadium(build, floor);
    let furthest = { left: 0, right: 0 };
    for (let t = 0; t < 14; t += STEP) {
      run.step({ ...NO_CONTROLS, right: true }, STEP);
      furthest = { ...furthest, right: Math.max(furthest.right, run.car.pose().x) };
    }
    for (let t = 0; t < 20; t += STEP) {
      run.step({ ...NO_CONTROLS, left: true }, STEP);
      furthest = { ...furthest, left: Math.min(furthest.left, run.car.pose().x) };
    }
    expect(furthest.right).toBeGreaterThan(28);
    expect(furthest.left).toBeLessThan(-7);
  });
});

/** Goes of five lives it takes to beat him. */
function goes(build: Build, play: (run: ExploreRun) => RunControls, most = 8): number {
  let left = 1;
  for (let go = 1; go <= most; go++) {
    const run = stadium(build, BIG_GRUDGE_STADIUM, left);
    run.lives = LIVES;
    for (let t = 0; t < 400 && run.lives > 0 && !run.finished; t += STEP) run.step(play(run), STEP);
    if (run.finished) return go;
    left = run.boss!.healthLeft;
  }
  return Infinity;
}
const high = (run: ExploreRun): RunControls => ({ ...stander(run), ...fly(run.car.rotor!.heightAboveGround() < 7) });

describe('the fight', () => {
  it.each([['car', starterFull], ['helicopter', heli], ['walker', walker]] as const)('a starter %s that reads the warnings beats him, in a go or a few', (_name, build) => {
    expect(goes(build, dodger)).toBeLessThanOrEqual(3);
  });

  it.each([
    ['parking in the pit', starterFull, stander],
    ['hanging back', starterFull, hangBack],
    ['hanging back with two cannons', TWO_CANNON_CAR, hangBack],
    ['hovering', heli, high],
    ['hovering with two cannons', TWO_CANNON_FLYER, high],
  ] as const)('%s never wins in one go, but wears him down in the end', (_name, build, play) => {
    const took = goes(build, play);
    expect(took).toBeGreaterThan(1);
    expect(took).toBeLessThanOrEqual(6);
  });

  it('a drill makes it much quicker, and just driving never wins', () => {
    const drilled = fight(stadium(withNose('drill')), driller, 900);
    expect(drilled.won).toBe(true);
    expect(drilled.seconds).toBeLessThan(fight(stadium(starterFull), stander, 900).seconds * 0.85);
    expect(fight(stadium(starterFull), driver, 120).won).toBe(false);
  });

  it('two good cannons still need a couple of minutes', () => {
    const result = fight(stadium(TWO_CANNON_CAR), dodger);
    expect(result.won).toBe(true);
    expect(result.seconds).toBeGreaterThan(120);
  });
});

describe('on more than one device', () => {
  const bossOf = (device: Device) => device.run.boss!;

  /** The follower right in front of him, the runner far off. He waits. */
  function inStadium(followerAt: number, build: Build): Pair {
    const near = { id: 'near', x: followerAt, y: 0 };
    const pair = new Pair({ ...BIG_GRUDGE_STADIUM, checkpoints: [BIG_GRUDGE_STADIUM.checkpoints[0]!, near] }, [0, 1], [build, build]);
    pair.play(1);
    bossOf(pair.one).state.timer = 1000;
    pair.play(0.3);
    return pair;
  }

  const attack = (pair: Pair, kind: BossAttack) =>
    Object.assign(bossOf(pair.one).state, { phase: 'warning', attack: kind, timer: 0, x: PLACE.x, facing: -1, attacks: bossOf(pair.one).state.attacks + 1 });

  it('his jaw hurts the follower in front of it, once, and not the runner far away', () => {
    const pair = inStadium(PLACE.x - BIG_GRUDGE.body.ahead - 2, bare);
    attack(pair, 'snap');
    pair.play(3);
    expect(pair.two.saw('hurt')).toHaveLength(1);
    expect(pair.two.saw('bossSnapped')).toHaveLength(1);
    expect(pair.one.saw('hurt')).toHaveLength(0);
  });

  it('his fire hurts the follower over him, once', () => {
    const pair = inStadium(PLACE.x, heli);
    pair.two.play = (run) => hover(run, 6);
    pair.play(3);
    attack(pair, 'flame');
    pair.play(3);
    expect(pair.two.saw('hurt')).toHaveLength(1);
    expect(pair.two.saw('bossFlamed')).toHaveLength(1);
    expect(pair.one.saw('hurt')).toHaveLength(0);
  });

  it('pops, slumps and falls on both screens, whoever hit him', () => {
    const pair = inStadium(0, starterFull);
    for (let left = BIG_GRUDGE.shieldHealth * BIG_GRUDGE.togetherShield[1]; left > 0; left -= 80) {
      pair.two.run.takeHit(SHIELD_ID, 80);
      pair.play(0.1);
    }
    pair.play(0.3);
    for (const device of [pair.one, pair.two]) expect(bossOf(device).targets()[0]!.id).toBe(CORE_ID);
    bossOf(pair.one).state.health = 5;
    pair.two.run.takeHit(CORE_ID, 10);
    pair.play(1);
    for (const device of [pair.one, pair.two]) expect(device.saw('levelFinished')).toHaveLength(1);
  });

  it('two players can beat him, whether or not they dodge', () => {
    const result = playTogether(BIG_GRUDGE_STADIUM, { build: starterFull, play: dodger }, { build: starterFull, play: stander }, 900);
    expect(result.finished).toEqual([true, true]);
    expect(result.seconds).toBeGreaterThan(120);
  });

  it('three can too, and he is tougher for them', () => {
    const pilots = [{ build: starterFull, play: dodger }, { build: heli, play: dodger }, { build: walker, play: stander }];
    const result = playParty(BIG_GRUDGE_STADIUM, pilots, 900);
    expect(result.finished).toEqual([true, true, true]);
    expect(result.seconds).toBeGreaterThan(120);
  });
});
