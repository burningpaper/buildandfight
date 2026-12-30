/** One set of robots on two devices (Stage 18): see tests/support/pair.ts. */
import { describe, expect, it } from 'vitest';
import type { LevelData } from '../../shared/level/types.ts';
import { isRobotHit, isRobotNews, isRobotsUpdate } from '../../shared/robotMessages.ts';
import { PICKUP_HEAL, ROBOTS, TOGETHER_HEALTH, makeBullet, type RobotKind } from '../../shared/sim/robots/index.ts';
import { Pair } from '../support/pair.ts';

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

describe('one set of robots on two devices', () => {
  it('shows the follower the robots where the runner has them', () => {
    const pair = new Pair(level([{ kind: 'rumbleball', x: 12 }]));
    pair.play(2.5);
    const [real, copy] = [pair.one.robot('rumbleball'), pair.two.robot('rumbleball')];
    expect(real.x).not.toBeCloseTo(12, 0);
    expect(copy.state).toBe(real.state);
    // A tenth of a second of news and the glide behind it, at rolling speed.
    expect(Math.abs(copy.x - real.x)).toBeLessThan(2);
    expect(pair.two.saw('robotWoke')).toHaveLength(1);
  });

  it('makes robots tougher for two on both screens', () => {
    const pair = new Pair(level([{ kind: 'snapjaw', x: 200 }]));
    pair.play(1);
    for (const device of [pair.one, pair.two]) expect(device.robot('snapjaw').maxHealth).toBeCloseTo(ROBOTS.snapjaw.health * TOGETHER_HEALTH[1]);
  });

  it("the follower's hits land, and a robot it destroys is gone from both", () => {
    const pair = new Pair(level([{ kind: 'snapjaw', x: 200 }]));
    pair.play(1);
    const before = pair.one.robot('snapjaw').health;
    pair.two.run.robots.hit('snapjaw', 0.5);
    pair.two.run.robots.hit('snapjaw', 0.5);
    pair.play(0.3);
    expect(pair.two.sentHits).toHaveLength(1); // small drill bites, sent together
    expect(pair.one.robot('snapjaw').health).toBeLessThan(before);
    expect(pair.two.robot('snapjaw').health).toBeCloseTo(pair.one.robot('snapjaw').health, 1);
    for (let i = 0; i < 40; i++) {
      pair.two.run.robots.hit('snapjaw', 50);
      pair.play(0.1);
    }
    for (const device of [pair.one, pair.two]) {
      expect(device.robot('snapjaw').state).toBe('destroyed');
      expect(device.saw('robotDestroyed')).toHaveLength(1);
      expect(device.run.robots.targets()).toHaveLength(0);
    }
  });

  it('a robot can wreck the follower, whose own device decides', () => {
    // The runner waits at the far flag; the pack is by the follower.
    const pair = new Pair(level([{ id: 'a', kind: 'buzzbolt', x: 6 }, { id: 'b', kind: 'buzzbolt', x: 8 }], [0, 300]), [1, 0]);
    pair.play(60, () => pair.two.saw('wrecked').length > 0);
    expect(pair.two.saw('wrecked')).toHaveLength(1);
    expect(pair.one.run.health.value).toBe(100);
  });

  it("a bullet through the other car on my screen doesn't hurt it", () => {
    const pair = new Pair(level([]));
    pair.play(0.5);
    const { x, y } = pair.two.run.car.pose();
    pair.one.run.robots.bullets.push(makeBullet({ from: { x: x - 2, y }, at: { x, y } } as never));
    pair.one.step();
    for (let i = 0; i < 30; i++) pair.one.step();
    expect(pair.two.run.health.value).toBe(100);
  });

  it('a pickup heals both', () => {
    const pair = new Pair(level([]));
    pair.play(0.5);
    for (const device of [pair.one, pair.two]) device.run.health.hurt(60);
    const [a, b] = [pair.one.run.health.value, pair.two.run.health.value];
    const { x, y } = pair.one.run.car.pose();
    pair.one.run.robots.pickups.push({ id: 'heart', x, y });
    pair.play(0.3);
    expect(pair.one.run.health.value).toBeCloseTo(a + PICKUP_HEAL);
    expect(pair.two.run.health.value).toBeCloseTo(b + PICKUP_HEAL);
  });

  it('carries on from the same fight when the runner goes away', () => {
    const pair = new Pair(level([{ id: 'hurt', kind: 'snapjaw', x: 200 }, { id: 'gone', kind: 'rumbleball', x: 150 }]));
    pair.play(1);
    pair.one.run.robots.hit('hurt', 5);
    for (let i = 0; i < 10; i++) pair.one.run.robots.hit('gone', 50);
    pair.play(0.5);
    const health = pair.one.robot('hurt').health;
    pair.one.asleep = true;
    pair.runner = 'p2';
    pair.play(1);
    expect(pair.two.robot('hurt').health).toBeCloseTo(health, 1);
    expect(pair.two.robot('gone').state).toBe('destroyed');
    // Its hits now count here, with nobody to ask.
    pair.two.run.robots.hit('hurt', 5);
    expect(pair.two.robot('hurt').health).toBeLessThan(health);
    // Alone now, robots go back to their usual health.
    pair.play(4);
    expect(pair.two.robot('hurt').maxHealth).toBe(ROBOTS.snapjaw.health);
    // Back again, the first device follows.
    pair.one.asleep = false;
    pair.play(1);
    expect(pair.one.robot('hurt').health).toBeCloseTo(pair.two.robot('hurt').health, 1);
  });

  it('runs the robots alone when the runner falls silent and nobody says who is next', () => {
    const pair = new Pair(level([{ kind: 'rumbleball', x: 14 }]));
    pair.play(0.5);
    pair.one.asleep = true;
    pair.play(5);
    const before = pair.two.robot('rumbleball').health;
    pair.two.run.robots.hit('rumbleball', 1);
    expect(pair.two.robot('rumbleball').health).toBeLessThan(before);
  });

  it('starts again on both, even when old news arrives after the restart', () => {
    const pair = new Pair(level([{ kind: 'snapjaw', x: 200 }]));
    pair.play(1);
    for (let i = 0; i < 40; i++) {
      pair.one.run.robots.hit('snapjaw', 50);
      pair.play(0.1);
    }
    expect(pair.one.robot('snapjaw').state).toBe('destroyed');
    pair.two.restart();
    pair.one.run.robots.robots.forEach((r) => (r.timer += 1)); // so the old runner says it once more
    pair.play(0.3);
    pair.one.restart();
    pair.play(1.5);
    for (const device of [pair.one, pair.two]) {
      expect(device.robot('snapjaw').state).not.toBe('destroyed');
      expect(device.run.robots.targets()).toHaveLength(1);
    }
  });

  it('keeps talking when nothing changes, in small messages', () => {
    const pair = new Pair(level([{ kind: 'snapjaw', x: 200 }]));
    pair.play(3);
    expect(pair.sizes.length).toBeGreaterThan(20);
    expect(pair.sizes.at(-1)).toBeLessThan(120);
  });
});

describe('messages about robots', () => {
  const update = { level: 'green-hills', robots: [], pickups: [], sentAt: 1 };
  const news = { level: 'green-hills', events: [], bullets: [], rockets: [], blows: [] };
  const hit = { level: 'green-hills', id: 'a', damage: 5, shell: null };

  it('accepts good ones', () => {
    expect(isRobotsUpdate(update)).toBe(true);
    expect(isRobotNews({ ...news, blows: [{ to: 'p2', blow: { kind: 'heal', amount: 25 } }] })).toBe(true);
    expect(isRobotHit(hit)).toBe(true);
  });

  it.each([
    ['an unknown level', isRobotsUpdate, { ...update, level: 'nowhere' }],
    ['a broken robot', isRobotsUpdate, { ...update, robots: [{ id: 'a' }] }],
    ['far too many robots', isRobotsUpdate, { ...update, robots: Array(500).fill({ id: 'a' }) }],
    ['a blow of no kind', isRobotNews, { ...news, blows: [{ to: 'p2', blow: { kind: 'tickle' } }] }],
    ['a blow to nobody', isRobotNews, { ...news, blows: [{ to: 'nobody', blow: { kind: 'heal', amount: 1 } }] }],
    ['a monstrous hit', isRobotHit, { ...hit, damage: 1e6 }],
    ['a hit that heals', isRobotHit, { ...hit, damage: -5 }],
    ['nothing at all', isRobotHit, null],
  ])('turns away %s', (_what, isValid, message) => {
    expect(isValid(message)).toBe(false);
  });
});
