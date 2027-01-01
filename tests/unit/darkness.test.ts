/** The dark (client/src/render/darkness.ts): how far lights reach, and that it never gets too dark to play. */
import { describe, expect, it } from 'vitest';
import { DARKEST, LightGrid, lightReach, vehicleLights } from '../../client/src/render/darkness.ts';
import { darkAlong, floorAlong } from '../../client/src/render/world2/spookyManor.ts';
import { SPOOKY_MANOR } from '../../shared/level/world2/spookyManor.ts';
import { fit } from '../../shared/rules/build.ts';
import { starterFull } from '../support/physicsHarness.ts';

const SCREEN = { left: -8, width: 28, bottom: -4, height: 13 };
const pose = { x: 0, y: 1, angle: 0, vx: 0, vy: 0 } as Parameters<typeof vehicleLights>[0]['pose'];
const gridWith = (changes: Partial<typeof pose> = {}, build = starterFull, dark = 0.7) => {
  const grid = new LightGrid();
  grid.start(SCREEN, () => dark);
  for (const light of vehicleLights({ pose: { ...pose, ...changes }, build })) grid.shine(light);
  return grid;
};
const level = SPOOKY_MANOR!;

describe('the dark', () => {
  it('is never pitch black, whatever a level asks for', () => {
    const grid = gridWith({ x: 500 }, starterFull, 1);
    expect(Math.max(...grid.dots)).toBeCloseTo(DARKEST);
  });

  it('gives way to the headlights ahead, and to a pool of light all round', () => {
    const grid = gridWith();
    expect(grid.at(0, 1.5)).toBeLessThan(0.1);
    expect(grid.at(-2, 1.5)).toBeLessThan(0.4);
    expect(grid.at(7, 1)).toBeLessThan(0.3);
    expect(grid.at(-7, 1)).toBeCloseTo(0.7);
    expect(grid.at(7, 8)).toBeCloseTo(0.7);
  });

  it('has the beam point where the vehicle does', () => {
    const grid = gridWith({ angle: 0.7 });
    expect(grid.at(5, 5.5)).toBeLessThan(0.3);
    expect(grid.at(9, 1)).toBeCloseTo(0.7);
  });

  it('lights the way behind when backing up', () => {
    expect(gridWith({ vx: -6 }).at(-7, 1)).toBeLessThan(0.5);
  });

  it('gives way further to a Crystal lamp', () => {
    const lamp = fit(starterFull, 'lamp', 'cabinRoof');
    expect(lightReach(lamp).ahead).toBeGreaterThan(lightReach(starterFull).ahead);
    expect(gridWith({}, lamp).at(15, 1)!).toBeLessThan(gridWith().at(15, 1)! - 0.2);
  });

  it('knows nothing of what is off the screen', () => {
    expect(gridWith().at(200, 1)).toBeNull();
  });

  it('covers the widest screen with bigger dots, not more of them', () => {
    const grid = new LightGrid();
    grid.start({ left: 0, width: 90, bottom: 0, height: 40 }, () => 0.5);
    expect(grid.at(89, 39)).toBe(0.5);
    expect(grid.dot).toBeGreaterThan(0.25);
  });
});

describe("Spooky Manor's dark", () => {
  const darkAt = darkAlong(level.manor!.dark);

  it('is darkest in the cellar, and lighter out of doors', () => {
    const shares = level.manor!.dark.map(({ share }) => share);
    const cellar = level.checkpoints.find(({ id }) => id === 'cellar')!;
    expect(darkAt(cellar.x + 20)).toBeCloseTo(Math.max(...shares));
    expect(darkAt(0)).toBe(shares[0]);
    expect(Math.max(...shares)).toBeLessThan(DARKEST);
  });

  it('never jumps from one shade to the next', () => {
    for (let x = 0; x < level.gate!.x; x += 0.5) expect(Math.abs(darkAt(x + 0.5) - darkAt(x))).toBeLessThan(0.02);
  });

  it('has a floor everywhere along it, loose boards and all', () => {
    const floorAt = floorAlong(level, level.manor!.floors);
    for (let x = 0; x < level.gate!.x; x += 1) expect(floorAt(x), `x = ${x}`).not.toBeNull();
    for (const { from, to, y } of level.manor!.floors) expect(floorAt((from + to) / 2)).toBe(y);
  });
});
