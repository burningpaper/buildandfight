import { describe, expect, it, vi } from 'vitest';
import { Eruption, eruptionPower, type Vent } from '../../client/src/render/eruption.ts';
import { DINO_VOLCANO_THEME } from '../../client/src/render/themes.ts';

const VENT: Vent = { x: 900, y: 200, size: 1, every: 11, first: 2, rivers: [[[900, 200], [890, 300], [900, 400]]] };
function run(eruption: Eruption, from: number, to: number): void {
  for (let t = from; t < to; t += 1 / 60) eruption.update(1 / 60, t);
}

describe('the volcano', () => {
  it('grumbles, then blows, dies down, and blows again', () => {
    expect(eruptionPower(VENT, 1)).toBe(0);
    expect(eruptionPower(VENT, 2.4)).toBeCloseTo(1);
    expect(eruptionPower(VENT, 8)).toBe(0);
    expect(eruptionPower(VENT, 13.4)).toBeCloseTo(1);
  });

  it('always smokes, throws far more when it blows, and says so once each time', () => {
    const blew = vi.fn();
    const eruption = new Eruption(VENT, false, blew);
    run(eruption, 0, 1.9);
    const quiet = eruption.airborne;
    expect(quiet.smoke).toBeGreaterThan(2);
    expect(blew).not.toHaveBeenCalled();
    run(eruption, 1.9, 4);
    expect(eruption.airborne.rocks).toBeGreaterThan(quiet.rocks * 2);
    run(eruption, 4, 60);
    expect(blew).toHaveBeenCalledTimes(6);
    // However long the level takes, there's never too much to draw.
    expect(eruption.airborne.rocks).toBeLessThanOrEqual(90);
  });

  it('stays still under Reduce Motion', () => {
    const blew = vi.fn();
    const eruption = new Eruption(VENT, true, blew);
    run(eruption, 0, 20);
    expect(eruption.airborne).toEqual({ rocks: 0, smoke: 0 });
    expect(blew).not.toHaveBeenCalled();
  });

  it('is on Dino Volcano, with others further off', () => {
    const vents = DINO_VOLCANO_THEME.rows.flatMap((row) => (row.kind === 'shapes' ? (row.vents ?? []) : []));
    expect(vents.length).toBe(3);
    expect(Math.max(...vents.map((v) => v.size))).toBe(1);
  });
});
