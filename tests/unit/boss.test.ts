/**
 * Clankosaurus (shared/sim/boss): the shield and the core, the attacks that
 * all warn first and can all be dodged, and a fight that is hard but fair.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { ARENA_DIP, CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { BOSS, CHARGE, CORE_ID, POUNCE, SHIELD_ID, SPIT, STOMP, SWEEP, WARNING, isMending, type BossAttack } from '../../shared/sim/boss/index.ts';
import { ExploreRun, LIVES, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { groundBelow } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { dodger, driller, fight, hangBack, stander } from '../support/bossPilots.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { SHIELD_FLYER, TWO_CANNON_CAR, TWO_CANNON_FLYER, driver, heli, fly } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const withNose = (nose: 'drill' | 'shield'): Build => ({ ...starterFull, parts: { ...starterFull.parts, nose } });
const arena = (build: Build, data: LevelData = CLANKOSAURUS_ARENA) => new ExploreRun(build, data, defaultTuning(), 'me');

/** A vehicle waiting at x, settled, with no robots to be called. */
function waitingAt(build: Build, x: number, height = 0): ExploreRun {
  const y = groundBelow(arena(build).world, x, 5, 10)!;
  const run = arena(build, { ...CLANKOSAURUS_ARENA, robots: [], checkpoints: [{ id: 'here', x, y }] });
  for (let t = 0; t < 2; t += STEP) run.step(hover(run, height), STEP);
  // At its own end, whatever pacing it has done, and in no hurry.
  Object.assign(run.boss!.state, { x: CLANKOSAURUS_ARENA.boss!.x, facing: -1, timer: 1000, shield: BOSS.shieldHealth });
  return run;
}
const hover = (run: ExploreRun, height: number): RunControls => ({ ...NO_CONTROLS, ...fly(run.car.rotor !== null && run.car.rotor.heightAboveGround() < height) });

/** Makes the boss do one attack, and says how much it hurt. */
function attacked(run: ExploreRun, attack: BossAttack, play: (run: ExploreRun) => RunControls = () => NO_CONTROLS): { hurt: number; events: ExploreEvent[] } {
  const { state } = run.boss!;
  const { x, y } = run.car.pose();
  Object.assign(state, { phase: 'warning', attack, timer: 0, facing: attack === 'sweep' ? 1 : -1, aim: attack === 'spit' ? { x, y } : null });
  const events: ExploreEvent[] = [];
  const over = () => state.phase === 'resting' && state.wave === null && run.boss!.lumps.length === 0;
  for (let t = 0; t < WARNING[attack] + 5 && !over(); t += STEP) events.push(...run.step(play(run), STEP));
  const hurt = events.reduce((sum, e) => sum + (e.type === 'hurt' ? e.amount : 0), 0);
  return { hurt, events };
}

const DIP = (ARENA_DIP.floor + ARENA_DIP.floorEnd) / 2;
const has = (events: ExploreEvent[], type: ExploreEvent['type']) => events.some((e) => e.type === type);

describe('the shield and the core', () => {
  it('only the shield can be shot until it breaks; then the core is open for 8 seconds', () => {
    const run = waitingAt(bare, 0);
    const boss = run.boss!;
    expect(boss.targets()[0]).toMatchObject({ id: SHIELD_ID, shellDamage: BOSS.shellOnShield });
    boss.hit(CORE_ID, 50);
    expect(boss.state.health).toBe(BOSS.health);
    expect(boss.hit(SHIELD_ID, BOSS.shieldHealth).map((e) => e.type)).toEqual(['bossHurt', 'shieldBroke']);
    expect(boss.targets()[0]).toMatchObject({ id: CORE_ID, shellDamage: BOSS.shellOnCore });
    boss.hit(CORE_ID, 50);
    expect(boss.state.health).toBe(BOSS.health - 50);
    const closed: number[] = [];
    for (let t = 0; t < 9; t += STEP) if (has(run.step(NO_CONTROLS, STEP), 'shieldClosed')) closed.push(t);
    expect(closed).toHaveLength(1);
    expect(closed[0]).toBeCloseTo(BOSS.coreOpenSeconds, 1);
    expect(boss.state.shield).toBe(BOSS.shieldHealth);
  });

  it('slams shut once the core has lost enough, however fast the shells come', () => {
    const { boss } = waitingAt(bare, 0);
    boss!.hit(SHIELD_ID, BOSS.shieldHealth);
    for (let i = 0; i < 40; i++) boss!.hit(CORE_ID, BOSS.shellOnCore);
    const lost = BOSS.health - boss!.state.health;
    expect(lost).toBeGreaterThanOrEqual(BOSS.health * BOSS.mostPerOpening);
    expect(lost).toBeLessThan(BOSS.health * BOSS.mostPerOpening + BOSS.shellOnCore);
    expect(boss!.state).toMatchObject({ openFor: 0, shield: BOSS.shieldHealth });
  });

  it('mends a quarter of what an opening cost it once its shield is up again, and no more', () => {
    const run = waitingAt(bare, DIP);
    const boss = run.boss!;
    boss.hit(SHIELD_ID, BOSS.shieldHealth);
    boss.hit(CORE_ID, 80);
    for (let t = 0; t < BOSS.coreOpenSeconds; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(boss.state.health).toBe(BOSS.health - 80);
    expect(isMending(boss.state)).toBe(false);
    for (let t = 0; t < BOSS.mendAfter + 1; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(isMending(boss.state)).toBe(true);
    for (let t = 0; t < 30; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(boss.state.health).toBeCloseTo(BOSS.health - 80 * (1 - BOSS.mendShare), 5);
  });

  it('paces while it rests, is solid all the while, and stops short of a car', () => {
    const run = waitingAt(bare, 0);
    const seen = new Set<number>();
    for (let t = 0; t < 4; t += STEP) {
      run.step(NO_CONTROLS, STEP);
      seen.add(Math.round(run.boss!.state.x));
    }
    expect(seen.size).toBeGreaterThan(3);
    const close = waitingAt(bare, 22);
    for (let t = 0; t < 6; t += STEP) close.step({ ...NO_CONTROLS, right: true }, STEP);
    expect(close.car.pose().x).toBeLessThan(close.boss!.state.x);
  });

  it('a drill held to its front leg breaks the shield in about 4 seconds', () => {
    const run = waitingAt(withNose('drill'), 21);
    // Dazed, so it stays put.
    Object.assign(run.boss!.state, { phase: 'stunned', timer: -1000 });
    let touching: number | null = null;
    for (let t = 0; t < 8; t += STEP) {
      const events = run.step({ ...NO_CONTROLS, right: true }, STEP);
      if (has(events, 'bossHurt')) touching ??= t;
      if (!has(events, 'shieldBroke')) continue;
      expect(t - touching!).toBeCloseTo(BOSS.shieldHealth / BOSS.drillPerSecond, 0);
      return;
    }
    throw new Error('the shield never broke');
  });
});

describe('its attacks', () => {
  it('stomp: catches a car close by, not one that backed off, nor a helicopter in the air', () => {
    expect(attacked(waitingAt(bare, 20), 'stomp').hurt).toBeCloseTo(STOMP.damage, 1);
    expect(attacked(waitingAt(bare, ARENA_DIP.start - 2), 'stomp').hurt).toBe(0);
    expect(attacked(waitingAt(bare, 21), 'stomp', () => ({ ...NO_CONTROLS, left: true })).hurt).toBe(0);
    expect(attacked(waitingAt(heli, 20, 2), 'stomp', (r) => hover(r, 2)).hurt).toBe(0);
  });

  it('scrap spit: lands where you are going, and moving off late softens it', () => {
    expect(attacked(waitingAt(bare, 0), 'spit').hurt).toBeGreaterThanOrEqual(SPIT.damage);
    const late = (run: ExploreRun) => run.boss!.state.phase !== 'warning' || WARNING.spit - run.boss!.state.timer <= SPIT.lockSeconds;
    const still = attacked(waitingAt(bare, 0), 'spit').hurt;
    expect(attacked(waitingAt(bare, 0), 'spit', (r) => ({ ...NO_CONTROLS, left: late(r) })).hurt).toBeLessThan(still);
    expect(attacked(waitingAt(heli, 0, 2), 'spit', (r) => ({ ...hover(r, 2), right: late(r) && r.car.pose().x < 8 })).hurt).toBeLessThan(still);
    // Simply driving on, as used to work, doesn't.
    const aims: number[] = [];
    attacked(waitingAt(bare, -4), 'spit', (r) => {
      if (r.boss!.state.aim) aims.push(r.boss!.state.aim.x - r.car.pose().x);
      return { ...NO_CONTROLS, right: true };
    });
    expect(Math.max(...aims)).toBeGreaterThan(2);
  });

  it('scrap spit: a shield on the nose softens it, but no longer stops it', () => {
    const behindShield = attacked(waitingAt(withNose('shield'), 0), 'spit').hurt;
    expect(behindShield).toBeGreaterThan(0);
    expect(behindShield).toBeLessThan(attacked(waitingAt(bare, 0), 'spit').hurt);
  });

  it('spits at a helicopter up high, and never wastes a charge on it', () => {
    const run = arena(heli);
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t += STEP) {
      for (const e of run.step(hover(run, 7), STEP)) if (e.type === 'bossWarning' && t > 5) kinds.add(e.attack);
    }
    expect(kinds).toEqual(new Set(['spit']));
  });

  it('tail sweep: reaches cars behind it; the dip, distance and height are safe', () => {
    expect(attacked(waitingAt(bare, 21), 'sweep').hurt).toBeCloseTo(SWEEP.damage, 1);
    expect(attacked(waitingAt(bare, DIP), 'sweep').hurt).toBe(0);
    expect(attacked(waitingAt(bare, 21), 'sweep', () => ({ ...NO_CONTROLS, left: true })).hurt).toBe(0);
    expect(attacked(waitingAt(heli, 21, 4), 'sweep', (r) => hover(r, 4)).hurt).toBe(0);
  });

  it('charge: runs down a car on the flat; passes over one in the dip and under a helicopter', () => {
    expect(attacked(waitingAt(bare, 1), 'charge').hurt).toBeCloseTo(CHARGE.damage, 1);
    expect(attacked(waitingAt(bare, DIP), 'charge').hurt).toBe(0);
    expect(attacked(waitingAt(heli, 1, 6.5), 'charge', (r) => hover(r, 6.5)).hurt).toBe(0);
  });

  it('charge: ends in the wall, with its core open while it is stunned; then it gets on with it', () => {
    const run = waitingAt(bare, DIP);
    const { events } = attacked(run, 'charge');
    expect(has(events, 'bossCrashed')).toBe(true);
    expect(has(events, 'shieldBroke')).toBe(true);
    for (let t = 0; t < 12 && run.boss!.state.phase !== 'resting'; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(run.boss!.state).toMatchObject({ phase: 'resting' });
  });

  it('pounce: lands on whoever keeps their distance, and only ever on the flat', () => {
    const far = attacked(waitingAt(bare, 0), 'pounce');
    expect(far.hurt).toBeGreaterThanOrEqual(POUNCE.damage);
    expect(has(far.events, 'bossLanded')).toBe(true);
    const dip = waitingAt(bare, DIP);
    expect(attacked(dip, 'pounce').hurt).toBe(0);
    expect(dip.boss!.state.y).toBe(0);
    expect(CLANKOSAURUS_ARENA.boss!.flats.some(([from, to]) => dip.boss!.state.x >= from && dip.boss!.state.x <= to)).toBe(true);
  });

  it('roars once, at half health, and only then do its robots come', () => {
    const run = arena(bare);
    expect(run.robots.robots.length).toBeGreaterThanOrEqual(4);
    expect(run.robots.robots.every((r) => r.state === 'away')).toBe(true);
    expect(run.targets().map((t) => t.id)).toEqual([SHIELD_ID]);
    Object.assign(run.boss!.state, { health: BOSS.health / 2, mendTo: BOSS.health / 2 });
    let roars = 0;
    const woken = new Set<string>();
    for (let t = 0; t < 40; t += STEP) {
      run.health.reset();
      for (const e of run.step(NO_CONTROLS, STEP)) {
        if (e.type === 'bossRoared') roars++;
        if (e.type === 'robotWoke') woken.add(e.id);
      }
      if (t < 4) continue;
      expect(run.robots.robots.some((r) => r.state === 'away')).toBe(roars === 0);
    }
    expect(roars).toBe(1);
    // Each says it has woken, like any other robot.
    expect([...woken].sort()).toEqual(run.robots.robots.map((r) => r.id).sort());
  });
});

describe('the fight', () => {
  it('warns for a second or more before every attack, and rests at least 2.5 seconds between them', () => {
    const run = arena(starterFull);
    let ended = -Infinity;
    let warnedAt = -Infinity;
    let before = run.boss!.state.phase;
    const kinds = new Set<string>();
    for (let t = 0; t < 700 && !run.finished; t += STEP) {
      const events = run.step(stander(run), STEP);
      const { phase } = run.boss!.state;
      for (const e of events) {
        if (e.type === 'bossWarning') {
          kinds.add(e.attack);
          expect(t - ended).toBeGreaterThanOrEqual(2.5);
          warnedAt = t;
        }
        if (['bossStomped', 'bossSwept', 'bossRoared'].includes(e.type)) expect(t - warnedAt).toBeGreaterThanOrEqual(0.98);
      }
      if (phase === 'resting' && before !== 'resting') ended = t;
      before = phase;
    }
    expect(kinds).toEqual(new Set(['spit', 'charge', 'roar', 'pounce', 'stomp', 'sweep']));
  });

  it('starts the next go as hurt as the last one left it, with its shield up, and never mends past that', () => {
    const run = new ExploreRun(starterFull, CLANKOSAURUS_ARENA, defaultTuning(), 'me', 0, [], [], 0.6);
    const boss = run.boss!;
    expect(boss.healthLeft).toBeCloseTo(0.6);
    expect(boss.state).toMatchObject({ shield: BOSS.shieldHealth, maxHealth: BOSS.health });
    for (let t = 0; t < 10; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(boss.healthLeft).toBeCloseTo(0.6);
  });

  it('wins against a starter car that never dodges on five lives, but a few goes wear it down', () => {
    const left = [1];
    while (left.at(-1)! > 0 && left.length <= 8) {
      const run = new ExploreRun(starterFull, CLANKOSAURUS_ARENA, defaultTuning(), 'me', 0, [], [], left.at(-1));
      run.lives = LIVES;
      for (let t = 0; t < 300 && run.lives > 0 && !run.finished; t += STEP) run.step(stander(run), STEP);
      left.push(run.finished ? 0 : run.boss!.healthLeft);
    }
    expect(left[1]).toBeGreaterThan(0);
    expect(left).toEqual([...left].sort((a, b) => b - a));
    expect(left.at(-1)).toBe(0);
  });

  it('keeps its damage when you are wrecked, and goes back to its end', () => {
    const run = arena(bare);
    Object.assign(run.boss!.state, { x: 5, phase: 'stunned', health: 400, mendTo: 400 });
    run.wreck();
    for (let t = 0; t < 3.2; t += STEP) run.step(NO_CONTROLS, STEP);
    expect(run.wrecked).toBe(false);
    expect(run.boss!.state).toMatchObject({ health: 400, phase: 'resting' });
    // Back at its own end, give or take the pacing it does there.
    expect(run.boss!.state.x).toBeGreaterThan(19);
  });

  it.each([['car', starterFull], ['helicopter', heli]])('does not push a %s through the floor if it was standing on the flag when you come back', (_name, build) => {
    for (const x of [-1, -0.5, 0, 0.5, 1]) {
      const run = arena(build);
      run.car.placeAt({ x: 12, y: 1.2 });
      Object.assign(run.boss!.state, { x, phase: 'resting', timer: 1000 });
      run.step(NO_CONTROLS, STEP);
      run.wreck();
      while (run.wrecked) run.step(NO_CONTROLS, STEP);
      const lifted = vi.spyOn(run.car, 'placeAt');
      for (let t = 0; t < 2; t += STEP) {
        run.step(NO_CONTROLS, STEP);
        expect(run.car.pose().y, `boss at ${x}`).toBeGreaterThan(0);
      }
      expect(lifted).not.toHaveBeenCalled();
    }
  });

  it.each([['car', starterFull], ['helicopter', heli]])('wrecks a starter %s that ignores the warnings again and again, but it still wins', (_name, build) => {
    const result = fight(arena(build), stander, 900);
    expect(result.won).toBe(true);
    expect(result.wrecks).toBeGreaterThanOrEqual(12);
    expect(result.seconds).toBeGreaterThan(400);
  });

  it.each([['car', starterFull], ['helicopter', heli]])('is kinder to a starter %s that reads them', (_name, build) => {
    const careful = fight(arena(build), dodger, 900);
    const careless = fight(arena(build), stander, 900);
    expect(careful.won).toBe(true);
    expect(careful.wrecks).toBeLessThan(careless.wrecks);
    expect(careful.hurt).toBeLessThan(careless.hurt * 0.85);
  });

  /**
   * What the first players really brought (2026-12-29), and beat it with ease:
   * hovering up high behind a shield without a scratch, or with two cannons,
   * in a minute.
   */
  it.each([['a shield', SHIELD_FLYER], ['two cannons', TWO_CANNON_FLYER]])('punishes a helicopter with %s for just hovering', (_name, build) => {
    const result = fight(arena(build), (run) => ({ ...stander(run), ...fly(run.car.rotor!.heightAboveGround() < 7) }), 200);
    expect(result.wrecks).toBeGreaterThanOrEqual(5);
    // It took one of them 66 seconds, once.
    expect(result.seconds).toBeGreaterThan(120);
  });

  /**
   * How Player 1 really beat it (2026-12-29): two cannons and a shield, parked
   * at the far end. That took 130 seconds and 4 wrecks.
   */
  it('gives nobody a safe place to hang back, and moves about while they try', () => {
    const run = arena(TWO_CANNON_CAR);
    const far = fight(run, hangBack, 900);
    const careful = fight(arena(TWO_CANNON_CAR), dodger);
    expect(careful.won).toBe(true);
    expect(careful.seconds).toBeGreaterThan(150);
    expect(far.wrecks).toBeGreaterThanOrEqual(8);
    expect(far.wrecks).toBeGreaterThan(careful.wrecks);
  });

  it('is clearly quicker with a drill', () => {
    const drilled = fight(arena(withNose('drill')), driller, 900);
    expect(drilled.won).toBe(true);
    expect(drilled.seconds).toBeLessThan(fight(arena(starterFull), stander, 900).seconds * 0.85);
  });

  it('is never won by just driving', () => {
    expect(fight(arena(starterFull), driver, 120).won).toBe(false);
  });

  it('says the level is finished, once', () => {
    const run = arena(bare);
    run.boss!.hit(SHIELD_ID, BOSS.shieldHealth);
    run.boss!.hit(CORE_ID, BOSS.health);
    const events: ExploreEvent[] = [];
    for (let t = 0; t < 2; t += STEP) events.push(...run.step(NO_CONTROLS, STEP));
    expect(events.filter((e) => e.type === 'levelFinished')).toHaveLength(1);
    expect(run.targets()).toEqual([]);
  });
});
