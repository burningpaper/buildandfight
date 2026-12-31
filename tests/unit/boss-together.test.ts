/** One Clankosaurus on two devices (Stage 20b): see tests/support/pair.ts. */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { isRobotNews, isRobotsUpdate } from '../../shared/robotMessages.ts';
import { BOSS, CORE_ID, POUNCE, SHIELD_ID, SPIT, STOMP, SWEEP, WARNING, type BossAttack } from '../../shared/sim/boss/index.ts';
import { STRENGTH } from '../../shared/sim/strength.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { dodger, stander } from '../support/bossPilots.ts';
import { Pair, type Device } from '../support/pair.ts';
import { playTogether } from '../support/pairGame.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';
import { heli, walker } from '../support/pilots.ts';

const FULL_SHIELD = BOSS.shieldHealth * BOSS.togetherShield[1];
const FULL = BOSS.health * BOSS.togetherHealth[1];

/** Both in the arena, at x = 0 (flag 0) or right by the boss at x = 20 (flag 1). The boss waits. */
function inArena(flags: [number, number] = [0, 0], build: Build = starterFull): Pair {
  const { checkpoints } = CLANKOSAURUS_ARENA;
  const near = { id: 'near', x: 20, y: 0 };
  const data: LevelData = { ...CLANKOSAURUS_ARENA, checkpoints: [checkpoints[0]!, near] };
  const pair = new Pair(data, flags, [build, build]);
  pair.play(1);
  bossOf(pair.one).state.timer = 1000;
  pair.play(0.3);
  return pair;
}

/** Ways into the boss's body, metres from its middle. */
const OFFSETS = [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8];
const VEHICLES = [['car', starterFull], ['helicopter', heli], ['walker', walker]] as const;

const bossOf = (device: Device) => device.run.boss!;
const both = (pair: Pair) => [pair.one, pair.two];

/** In a few blows: no one message may carry more than 100. */
function breakShield(pair: Pair, by: Device): void {
  for (let left = FULL_SHIELD; left > 0; left -= 80) {
    by.run.takeHit(SHIELD_ID, 80);
    pair.play(0.1);
  }
}

function attack(pair: Pair, kind: BossAttack): void {
  Object.assign(bossOf(pair.one).state, { phase: 'warning', attack: kind, timer: 0, facing: kind === 'sweep' ? 1 : -1, attacks: bossOf(pair.one).state.attacks + 1 });
}

describe('one Clankosaurus on two devices', () => {
  it('both players see the same boss, tougher for two, and each hit from either counts', () => {
    const pair = inArena();
    expect(bossOf(pair.two).state.maxHealth).toBeCloseTo(FULL);
    breakShield(pair, pair.two);
    pair.play(0.3);
    for (const device of both(pair)) {
      expect(bossOf(device).targets()[0]!.id).toBe(CORE_ID);
      expect(device.saw('shieldBroke')).toHaveLength(1);
    }
    pair.one.run.takeHit(CORE_ID, 30);
    pair.two.run.takeHit(CORE_ID, 40);
    pair.play(0.3);
    for (const device of both(pair)) expect(bossOf(device).state.health).toBeCloseTo(FULL - 70, 1);
  });

  it("the follower's drill grinds the shield", () => {
    const pair = inArena([0, 1], { ...starterFull, parts: { ...starterFull.parts, nose: 'drill' } });
    // Dazed, so it stays put.
    Object.assign(bossOf(pair.one).state, { x: CLANKOSAURUS_ARENA.boss!.x, phase: 'stunned', timer: -1000 });
    pair.two.play = () => ({ ...NO_CONTROLS, right: true });
    pair.play(12, () => pair.two.saw('shieldBroke').length > 0);
    expect(pair.two.saw('shieldBroke')).toHaveLength(1);
    expect(pair.one.saw('shieldBroke')).toHaveLength(1);
  });

  it.each([
    ['stomp', STOMP.damage],
    ['sweep', SWEEP.damage],
  ] as const)('a %s hurts the follower standing in it, once, and not the runner far away', (kind, damage) => {
    const pair = inArena([0, 1], bare);
    attack(pair, kind);
    pair.play(3);
    const hurts = pair.two.saw('hurt');
    expect(hurts).toHaveLength(1);
    expect(hurts[0]).toMatchObject({ amount: damage * STRENGTH.hard[1].bossDamage });
    expect(pair.one.saw('hurt')).toHaveLength(0);
  });

  it('a charge crosses both screens, and ends stunned on both with the core open', () => {
    const pair = inArena();
    attack(pair, 'charge');
    let furthestApart = 0;
    pair.play(8, () => {
      furthestApart = Math.max(furthestApart, Math.abs(bossOf(pair.one).state.x - bossOf(pair.two).state.x));
      return pair.two.saw('bossCrashed').length > 0;
    });
    pair.play(0.5);
    // A fraction of a second behind, at 13 m/s.
    expect(furthestApart).toBeLessThan(2.5);
    for (const device of both(pair)) {
      expect(bossOf(device).state.phase).toBe('stunned');
      expect(bossOf(device).state.x).toBeCloseTo(CLANKOSAURUS_ARENA.boss!.chargeTo, 1);
      expect(bossOf(device).targets()[0]!.id).toBe(CORE_ID);
    }
  });

  it('a leap goes over both screens together, and lands on the follower under it', () => {
    const pair = inArena([1, 0], bare);
    const { x } = pair.two.run.car.pose();
    attack(pair, 'pounce');
    // Its mind is made up already, or it would go for the one nearer.
    Object.assign(bossOf(pair.one).state, { aim: { x, y: 0 }, timer: WARNING.pounce - POUNCE.lockSeconds });
    let apart = 0;
    let highest = 0;
    pair.play(3, () => {
      const [a, b] = both(pair).map((d) => bossOf(d!).state);
      apart = Math.max(apart, Math.abs(a!.x - b!.x));
      highest = Math.max(highest, b!.y);
      return pair.two.saw('bossLanded').length > 0;
    });
    expect(highest).toBeGreaterThan(2);
    expect(apart).toBeLessThan(5);
    expect(pair.two.saw('hurt').length).toBeGreaterThan(0);
    expect(pair.one.saw('hurt')).toHaveLength(0);
  });

  it('its scrap flies on both screens, and hurts the follower it was thrown at', () => {
    const pair = inArena([1, 0]);
    const { x, y } = pair.two.run.car.pose();
    attack(pair, 'spit');
    Object.assign(bossOf(pair.one).state, { aim: { x, y }, timer: WARNING.spit - SPIT.lockSeconds });
    pair.play(1.3);
    expect(bossOf(pair.two).lumps).toHaveLength(3);
    pair.play(2);
    expect(pair.two.saw('lumpLanded')).toHaveLength(3);
    expect(pair.two.saw('hurt').length).toBeGreaterThan(0);
    expect(pair.one.saw('hurt')).toHaveLength(0);
  });

  it('keeps its health when the runner drops out, and when they come back', () => {
    const pair = inArena();
    breakShield(pair, pair.one);
    pair.one.run.takeHit(CORE_ID, 400);
    pair.play(0.3);
    pair.one.asleep = true;
    pair.runner = 'p2';
    // Three seconds without a word, and it's a fight for one: the same share of less health.
    pair.play(4);
    const share = (FULL - 400) / FULL;
    expect(bossOf(pair.two).state.maxHealth).toBe(BOSS.health);
    // It may have mended a little by then, never more than its share.
    const most = share + (400 / FULL) * BOSS.mendShare;
    const now = bossOf(pair.two).state.health / BOSS.health;
    expect(now).toBeGreaterThanOrEqual(share - 0.001);
    expect(now).toBeLessThanOrEqual(most);
    pair.one.asleep = false;
    pair.one.restart();
    pair.play(1);
    expect(bossOf(pair.one).state.health / FULL).toBeGreaterThanOrEqual(now - 0.001);
    expect(bossOf(pair.one).state.health / FULL).toBeLessThanOrEqual(most);
  });

  it('goes home for a breather only when nobody is left fighting', () => {
    const pair = inArena();
    const { state } = bossOf(pair.one);
    attack(pair, 'charge');
    pair.play(2.2);
    pair.two.run.backToCheckpoint();
    pair.play(0.2);
    expect(state.phase).not.toBe('resting');
  });

  it('is beaten once, for both, whoever lands the last hit', () => {
    const pair = inArena();
    breakShield(pair, pair.two);
    pair.play(0.2);
    pair.one.run.robots.callIn();
    pair.play(0.3);
    bossOf(pair.one).state.health = 5;
    pair.two.run.takeHit(CORE_ID, 10);
    pair.play(1);
    for (const device of both(pair)) {
      expect(device.saw('bossDefeated')).toHaveLength(1);
      expect(device.saw('levelFinished')).toHaveLength(1);
      expect(bossOf(device).targets()).toHaveLength(0);
      // The robots it called go with it, on both screens.
      expect(device.run.robots.targets()).toHaveLength(0);
      expect(device.run.robots.robots.every((r) => r.state === 'destroyed')).toBe(true);
    }
  });

  it('two players can beat it, whether or not they dodge', () => {
    const result = playTogether(CLANKOSAURUS_ARENA, { build: starterFull, play: dodger }, { build: starterFull, play: stander }, 900);
    expect(result.finished).toEqual([true, true]);
    expect(result.seconds).toBeGreaterThan(150);
    expect(Math.max(...result.wrecks)).toBeLessThan(25);
  });
});

describe('messages about the boss', () => {
  const { state } = bossOf(inArena().one);
  const update = (changes: object) => ({ level: 'clankosaurus', robots: [], pickups: [], sentAt: 1, boss: { ...state, ...changes } });
  const news = (event: object) => ({ level: 'clankosaurus', events: [event], bullets: [], rockets: [], blows: [] });

  it('accepts good ones', () => {
    expect(isRobotsUpdate(update({}))).toBe(true);
    expect(isRobotNews(news({ type: 'bossSpat', lumps: [{ x: 1, y: 2, vx: 3, vy: 4, age: 0 }] }))).toBe(true);
    expect(isRobotNews(news({ type: 'bossHurt', part: 'core', x: 1, y: 2 }))).toBe(true);
  });

  it.each([
    ['a phase it has not got', { phase: 'dancing' }],
    ['a warning of nothing', { phase: 'warning', attack: null }],
    ['a rest with an attack in it', { phase: 'resting', attack: 'stomp' }],
    ['a leap to nowhere', { phase: 'attacking', attack: 'pounce', aim: null }],
    ['a spit at nowhere', { phase: 'warning', attack: 'spit', aim: null }],
    ['health that is not a number', { health: 'lots' }],
    ['a wave going nowhere', { wave: { x: 1, from: 0, direction: 0 } }],
  ])('turns away %s', (_what, changes) => {
    expect(isRobotsUpdate(update(changes))).toBe(false);
  });

  it.each([
    ['scrap without a speed', { type: 'bossSpat', lumps: [{ x: 1, y: 2 }] }],
    ['a warning of nothing', { type: 'bossWarning' }],
    ['a hit on its tail', { type: 'bossHurt', part: 'tail', x: 1, y: 2 }],
    ['scrap landing, which each device sees for itself', { type: 'lumpLanded', x: 1, y: 2, hit: true }],
  ])('turns away %s', (_what, event) => {
    expect(isRobotNews(news(event))).toBe(false);
  });
});

describe('coming back at the flag while it stands there, fighting the other player', () => {
  it.each(VEHICLES)('never pushes a %s down through the floor, on either screen', (_name, build) => {
    for (const offset of OFFSETS) {
      for (const who of ['one', 'two'] as const) {
        const pair = inArena([0, 1], build);
        const back = pair[who].run;
        // Nobody is at the flag when it paces over there.
        for (const { run } of both(pair)) run.car.placeAt({ x: 12, y: 1.2 });
        bossOf(pair.one).state.x = offset;
        pair.play(0.3);
        bossOf(pair.one).state.x = offset;
        pair.play(0.3);
        back.car.placeAt({ x: 0, y: 1.2 });
        for (let t = 0; t < 3; t += 0.1) {
          pair.play(0.1);
          expect(back.car.pose().y, `${who}, ${offset} m off, after ${t.toFixed(1)} s`).toBeGreaterThan(0);
        }
      }
    }
  }, 60_000);

  it('is solid again once they have driven out', () => {
    const pair = inArena([0, 1]);
    const { run } = pair.one;
    const boss = bossOf(pair.one);
    boss.state.x = 0;
    boss.state.timer = 1000;
    run.car.placeAt({ x: 0, y: 1.2 });
    pair.play(0.5);
    run.car.placeAt({ x: boss.state.x + 5, y: 1.2 });
    pair.play(0.2);
    pair.one.play = () => ({ ...NO_CONTROLS, left: true });
    pair.play(1.5);
    expect(run.car.pose().x).toBeGreaterThan(boss.state.x + 1.4);
  });

  it('lifts out anyone who gets under the floor all the same', () => {
    const { run } = inArena().one;
    run.car.placeAt({ x: 1, y: -3 });
    run.step(NO_CONTROLS, 1 / 60);
    expect(run.car.pose().y).toBeGreaterThan(0.5);
  });
});
