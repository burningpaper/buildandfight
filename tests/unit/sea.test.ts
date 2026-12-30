/** Deep Sea's water, on its own: bubble jets, currents and jellyfish, whatever the shared clock says. */
import { describe, expect, it } from 'vitest';
import type { LevelData, LevelJelly, LevelJet } from '../../shared/level/types.ts';
import type { Prey } from '../../shared/sim/robots/index.ts';
import { JELLY, JET, Sea, isBlowing, jellyAt, jetStrength, type SeaEvent } from '../../shared/sim/sea.ts';
import { STEP } from '../support/play.ts';

/** Alone the clock starts at 0. Together it's the server's, far along. */
const CLOCKS = [0, 1.7, 1.8e9 + 3.3];
const steady: LevelJet = { id: 'steady', x: 0, y: 0, top: 6, width: 6 };
const puffing: LevelJet = { ...steady, id: 'puffing', puffs: { blow: 3, rest: 2 } };
const toShip: LevelJet = { ...steady, id: 'to-ship', spill: 3, stopToRide: true };
const jelly: LevelJelly = { id: 'jelly', colour: 'pink', motion: { kind: 'shuttle', stops: [[0, 2], [0, 6]], travel: 4, wait: 1 } };

function water(things: Partial<NonNullable<LevelData['sea']>>): Sea {
  return new Sea({ surfaceY: 40, jets: [], currents: [], jellies: [], ship: { x: 0, y: 0, length: 0 }, plants: [], ...things });
}

function prey(x: number, y: number, alive = true) {
  const hurts: number[] = [];
  const me = { x, y, alive: () => alive, hurt: (attack: { amount: number }) => void hurts.push(attack.amount) } as unknown as Prey;
  return { me, hurts };
}

describe('bubble jets', () => {
  it('lift you while you are in them, slower near the top, and hold you there', () => {
    const sea = water({ jets: [steady] });
    expect(sea.push(0, 0, 1, true)).toEqual({ up: JET.rise, along: 0 });
    expect(sea.push(0, 0, 5.9, true)!.up).toBeLessThan(0.5);
    expect(sea.push(0, 0, 6, true)!.up).toBeCloseTo(0);
    expect(sea.push(0, 0, 6.8, true)!.up).toBeGreaterThanOrEqual(-JET.sink);
    expect(sea.push(0, 4, 1, true)).toBeNull();
    expect(sea.push(0, 0, 9, true)).toBeNull();
  });

  it.each(CLOCKS)('that puff leave you alone while resting, but never drop you half way (clock %f)', (clock) => {
    const blowing = [...Array(300).keys()].map((i) => clock + i / 60).find((t) => isBlowing(puffing, t) && !isBlowing(puffing, t + 2 * STEP))!;
    const caught = water({ jets: [puffing] });
    expect(caught.push(blowing, 0, 1, true)).not.toBeNull();
    expect(caught.push(blowing + 0.5, 0, 3, true)).not.toBeNull();
    expect(water({ jets: [puffing] }).push(blowing + 0.5, 0, 1, true)).toBeNull();
  });

  it('stir before they blow, so you can see your moment coming', () => {
    expect(jetStrength(steady, 12)).toBe(1);
    expect(jetStrength(puffing, 1.5)).toBe(1);
    expect(jetStrength(puffing, 3.5)).toBe(0);
    expect(jetStrength(puffing, 4.9)).toBeGreaterThan(0.2);
  });

  it('to the ship let whoever is steering drive through, and carry whoever stops', () => {
    const sea = water({ jets: [toShip] });
    expect(sea.push(0, 0, 1, true)).toBeNull();
    expect(sea.push(0, 0, 1, false)!.up).toBe(JET.rise);
    expect(sea.carrying).toBe(true);
    // Steering again half way up doesn't drop you, and at the top you can steer once more.
    expect(sea.push(0, 0, 2, true)).not.toBeNull();
    sea.push(0, 0, 5.5, true);
    expect(sea.carrying).toBe(false);
    // At the top it reaches over the edge.
    expect(sea.push(0, 5, 5.5, true)).not.toBeNull();
  });

  it('to the ship draw you to their middle, and keep hold of someone who coasts out', () => {
    const sea = water({ jets: [toShip] });
    expect(sea.push(0, -2.9, 1, false)!.toMiddle).toBeCloseTo(2.9);
    expect(sea.push(0, -4, 2, true)!.toMiddle).toBeCloseTo(4);
    expect(water({ jets: [toShip] }).push(0, -4, 2, false)).toBeNull();
    // At the top they let go, or you could never get onto the ship.
    expect(sea.push(0, 0, 5.5, false)!.toMiddle).toBeUndefined();
  });

  it('say once that they caught you, and once that the ship is coming up', () => {
    const sea = water({ jets: [steady] });
    sea.push(0, 0, 1, true);
    expect(sea.step(STEP, 0, prey(0, 1).me)).toEqual([{ type: 'jetCaught', id: 'steady' }]);
    sea.push(STEP, 0, 1, true);
    expect(sea.step(STEP, STEP, prey(0, 1).me)).toEqual([]);
    const ship = water({ jets: [toShip] });
    expect(ship.step(STEP, 0, prey(-30, 1).me)).toEqual([]);
    expect(ship.step(STEP, 0, prey(-8, 1).me)).toEqual([{ type: 'rideAhead', id: 'to-ship' }]);
    expect(ship.step(STEP, 0, prey(-7, 1).me)).toEqual([]);
  });
});

describe('currents', () => {
  it('push along inside them, add up, and do nothing outside', () => {
    const current = { id: 'one', from: 0, to: 10, low: 0, high: 5, push: 4 };
    const sea = water({ currents: [current, { ...current, id: 'two', from: 5, push: -1 }] });
    expect(sea.push(0, 2, 1, true)).toEqual({ up: null, along: 4 });
    expect(sea.push(0, 7, 1, true)).toEqual({ up: null, along: 3 });
    expect(sea.push(0, 2, 6, true)).toBeNull();
  });
});

describe('jellyfish', () => {
  /** Stays right on top of the jellyfish for `seconds`, or `away` metres from it. */
  function near(clock: number, seconds: number, away = 0, alive = true, jellies = [jelly]) {
    const sea = water({ jellies });
    const events: SeaEvent[] = [];
    let hurts = 0;
    for (let t = clock; t < clock + seconds; t += STEP) {
      const at = jellyAt(jelly, t);
      const { me, hurts: mine } = prey(at.x + away, at.y, alive);
      events.push(...sea.step(STEP, t, me));
      hurts += mine.length;
    }
    return { events, hurts };
  }

  it.each(CLOCKS)('always glow for a good while before they zap (clock %f)', (clock) => {
    let glowed = 0;
    let zaps = 0;
    let before = jellyAt(jelly, clock).phase;
    let whole = false;
    for (let t = clock; t < clock + 20; t += STEP) {
      const { phase } = jellyAt(jelly, t);
      if (phase === 'glowing') glowed = before === 'glowing' ? glowed + STEP : 0;
      if (before === 'calm') whole = true;
      if (phase === 'zapping' && before !== 'zapping') {
        expect(before).toBe('glowing');
        if (whole) expect(glowed).toBeGreaterThan(JELLY.glow - 0.1);
        zaps++;
      }
      before = phase;
    }
    expect(zaps).toBe(4);
  });

  it.each(CLOCKS)('hurt once for each zap, and only up close (clock %f)', (clock) => {
    const close = near(clock, 20);
    expect(close.hurts).toBe(4);
    expect(close.events.filter((e) => e.type === 'jellyZapped' && e.hit)).toHaveLength(4);
    expect(close.events.filter((e) => e.type === 'jellyWarning').length).toBeGreaterThanOrEqual(3);
    expect(near(clock, 20, JELLY.reach + 0.1).hurts).toBe(0);
    expect(near(clock, 20, JELLY.noticedFrom + 1).events).toEqual([]);
  });

  it("leave a wreck alone, and two together don't both hurt", () => {
    expect(near(0, 20, 0, false).hurts).toBe(0);
    expect(near(0, 20, 0, true, [jelly, { ...jelly, id: 'twin' }]).hurts).toBe(4);
  });
});
