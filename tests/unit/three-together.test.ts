/** Three devices in one level (Stage 98), fighting one set of robots or one boss: see tests/support/pair.ts. */
import { describe, expect, it } from 'vitest';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { BOSS, CORE_ID, SHIELD_ID, STOMP, fullShield } from '../../shared/sim/boss/index.ts';
import { forPlayers } from '../../shared/sim/howMany.ts';
import { ROBOTS, TOGETHER_HEALTH, type RobotKind } from '../../shared/sim/robots/index.ts';
import { STRENGTH } from '../../shared/sim/strength.ts';
import { Party, type Device } from '../support/pair.ts';
import { bare, starterFull } from '../support/physicsHarness.ts';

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

const three = (data: LevelData, flags: number[] = [0, 0, 0], build = bare) => {
  const party = new Party(data, [build, build, build], flags);
  const [one, two, last] = party.devices as [Device, Device, Device];
  return { party, one, two, last };
};

const FAR_SNAPJAW = level([{ kind: 'snapjaw', x: 200 }]);
const snapjawFor = (players: number) => ROBOTS.snapjaw.health * forPlayers(TOGETHER_HEALTH, players);

describe('figures for each number of players', () => {
  it('are picked by how many there are, with the ends for anything odd', () => {
    expect([0, 1, 2, 3, 4].map((n) => forPlayers([1, 5, 9], n))).toEqual([1, 1, 5, 9, 9]);
  });

  it('go up with each player, and leave one player as they were', () => {
    for (const figures of [TOGETHER_HEALTH, BOSS.togetherHealth, BOSS.togetherShield]) {
      expect(figures[0]).toBe(1);
      expect(figures[1]).toBeGreaterThan(figures[0]);
      expect(figures[2]).toBeGreaterThan(figures[1]);
    }
  });
});

describe('one set of robots on three devices', () => {
  it('has the runner know where both of the others are, and robots tough for three on every screen', () => {
    const { party, one, two, last } = three(level([{ kind: 'snapjaw', x: 200 }], [0, 30, 60]), [0, 1, 2]);
    party.play(1);
    expect(one.run.partners.map((p) => p.id)).toEqual(['p2', 'p3']);
    for (const [i, device] of [two, last].entries()) expect(one.run.partners[i]!.x).toBeCloseTo(device.run.car.pose().x, 0);
    for (const device of party.devices) expect(device.robot('snapjaw').maxHealth).toBeCloseTo(snapjawFor(3));
  });

  it("lands both followers' hits, and shows them on every screen", () => {
    const { party, one, two, last } = three(FAR_SNAPJAW);
    party.play(1);
    for (const device of [two, last]) device.run.robots.hit('snapjaw', 10);
    party.play(0.3);
    const { health } = one.robot('snapjaw');
    // Its armour takes the same share of each.
    const alone = three(FAR_SNAPJAW);
    alone.party.play(1);
    alone.two.run.robots.hit('snapjaw', 10);
    alone.party.play(0.3);
    expect(snapjawFor(3) - health).toBeCloseTo(2 * (snapjawFor(3) - alone.one.robot('snapjaw').health), 1);
    for (const device of [two, last]) expect(device.robot('snapjaw').health).toBeCloseTo(health, 1);
  });

  it.each([0, 1, 2])('goes for player %i when they are the one nearby, and hurts nobody else', (near) => {
    const flags = [0, 0, 0].map((_, i) => (i === near ? 1 : 0));
    const { party, one } = three(level([{ id: 'a', kind: 'buzzbolt', x: 306 }, { id: 'b', kind: 'buzzbolt', x: 308 }], [0, 300]), flags);
    const device = party.devices[near]!;
    party.play(60, () => device.saw('wrecked').length > 0);
    expect(device.saw('wrecked')).toHaveLength(1);
    expect(one.robot('a').target).toBe(device.id);
    for (const other of party.others(device)) expect(other.run.health.value).toBe(100);
  });

  it('eases off as friends go quiet, and toughens again when they are back', () => {
    const { party, one, two, last } = three(FAR_SNAPJAW);
    party.play(1);
    last.asleep = true;
    party.play(4);
    expect(one.run.partners.map((p) => p.id)).toEqual(['p2']);
    expect(one.robot('snapjaw').maxHealth).toBeCloseTo(snapjawFor(2));
    two.asleep = true;
    party.play(4);
    expect(one.robot('snapjaw').maxHealth).toBeCloseTo(snapjawFor(1));
    two.asleep = last.asleep = false;
    party.play(1);
    expect(one.robot('snapjaw').maxHealth).toBeCloseTo(snapjawFor(3));
  });

  it('forgets a friend who goes to the garage, and keeps the other', () => {
    const { party, one, last } = three(FAR_SNAPJAW);
    party.play(1);
    last.asleep = true;
    const { x, y, angle } = last.run.car.pose();
    const gone = { x, y, angle, vx: 0, vy: 0, place: 'garage', level: null, health: 100, ...last.run.asSeen() };
    for (const listener of one.on.move) listener('p3', gone as never);
    one.step();
    expect(one.run.partners.map((p) => p.id)).toEqual(['p2']);
  });

  /** The runner far off, the second at flag 1, and the third fighting a robot well past it. */
  function fightByTheFlag() {
    const { party, one, two, last } = three(level([{ kind: 'blockhead', x: 360 }], [0, 300]), [0, 1, 1]);
    party.play(0.5);
    last.run.car.placeAt({ x: 352, y: 1 });
    party.play(1);
    expect(one.robot('blockhead').state).not.toBe('asleep');
    return { party, one, two, last };
  }

  it('fights on when one friend comes back at a flag and the other is still there', () => {
    const { party, one, two } = fightByTheFlag();
    two.run.backToCheckpoint();
    party.play(0.1);
    expect(one.robot('blockhead').state).not.toBe('asleep');
    expect(one.saw('robotWoke')).toHaveLength(1);
  });

  it('goes home when a friend comes back at a flag and nobody else is near', () => {
    const { party, one, two, last } = fightByTheFlag();
    last.run.car.placeAt({ x: 0, y: 1 });
    party.play(0.1);
    two.run.backToCheckpoint();
    party.play(0.1);
    expect(one.robot('blockhead').state).toBe('asleep');
  });

  it('carries on from the same fight as each runner goes', () => {
    const { party, one, two, last } = three(FAR_SNAPJAW);
    party.play(1);
    one.run.robots.hit('snapjaw', 30);
    party.play(0.3);
    const share = one.robot('snapjaw').health / snapjawFor(3);
    one.asleep = true;
    party.runner = 'p2';
    party.play(4);
    two.asleep = true;
    party.runner = 'p3';
    party.play(4);
    expect(last.robot('snapjaw').maxHealth).toBeCloseTo(snapjawFor(1));
    expect(last.robot('snapjaw').health / snapjawFor(1)).toBeCloseTo(share, 2);
  });
});

describe('Clankosaurus against three', () => {
  function inArena(flags = [0, 0, 0], build = starterFull) {
    const { checkpoints } = CLANKOSAURUS_ARENA;
    const all = three({ ...CLANKOSAURUS_ARENA, checkpoints: [checkpoints[0]!, { id: 'near', x: 20, y: 0 }] }, flags, build);
    all.party.play(1);
    all.one.run.boss!.state.timer = 1000;
    all.party.play(0.3);
    return all;
  }

  it('is tougher for three, shield and all, and every player’s hits count', () => {
    const { party, one } = inArena();
    const full = BOSS.health * BOSS.togetherHealth[2];
    const shield = BOSS.shieldHealth * BOSS.togetherShield[2];
    for (const device of party.devices) {
      expect(device.run.boss!.state.maxHealth).toBeCloseTo(full);
      expect(fullShield(device.run.boss!.state)).toBe(shield);
    }
    for (let left = shield, i = 0; left > 0; left -= 80, i++) {
      party.devices[i % 3]!.run.takeHit(SHIELD_ID, 80);
      party.play(0.1);
    }
    party.play(0.2);
    for (const device of party.devices) device.run.takeHit(CORE_ID, 20);
    party.play(0.3);
    expect(one.run.boss!.state.health).toBeCloseTo(full - 60, 1);
    for (const device of party.devices) expect(device.run.boss!.state.health).toBeCloseTo(full - 60, 1);
  });

  it('hurts the one under its foot, and neither of the others', () => {
    const { party, one, two, last } = inArena([0, 0, 1], bare);
    Object.assign(one.run.boss!.state, { phase: 'warning', attack: 'stomp', timer: 0, facing: -1, attacks: one.run.boss!.state.attacks + 1 });
    party.play(3);
    expect(last.saw('hurt')).toMatchObject([{ amount: STOMP.damage * STRENGTH.hard[2].bossDamage }]);
    for (const device of [one, two]) expect(device.saw('hurt')).toHaveLength(0);
  });

  it('takes no breather while one of the three is still fighting', () => {
    const { party, one, two, last } = inArena();
    const { state } = one.run.boss!;
    Object.assign(state, { phase: 'warning', attack: 'charge', timer: 0, facing: -1, attacks: state.attacks + 1 });
    party.play(2.2);
    one.run.health.hurt(1000);
    two.run.health.hurt(1000);
    party.play(0.2);
    two.run.backToCheckpoint();
    party.play(0.1);
    expect(last.run.wrecked).toBe(false);
    expect(state.phase).not.toBe('resting');
  });
});
