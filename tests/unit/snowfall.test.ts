/**
 * Frozen Peak's falling snow (client/src/render/snowfall.ts) and its theme:
 * the look comes from the design's Ice artboard.
 */
import { describe, expect, it } from 'vitest';
import { EMBERS, Snowfall } from '../../client/src/render/snowfall.ts';
import { FROZEN_PEAK_THEME, themeFor } from '../../client/src/render/themes.ts';

const seeded = () => {
  let n = 1;
  return () => ((n = (n * 16807) % 2147483647) / 2147483647);
};

describe('falling snow', () => {
  it('drifts down the screen and comes back in at the top', () => {
    const snow = new Snowfall(false, seeded());
    snow.resize(1000, 800);
    snow.update(0, 0, 50);
    const before = snow.positions();
    for (let i = 0; i < 30; i++) snow.update(1 / 60, 0, 50);
    const after = snow.positions();
    const fell = after.filter((p, i) => p.y > before[i]!.y).length;
    expect(fell).toBeGreaterThan(before.length * 0.8);
    for (let i = 0; i < 1200; i++) snow.update(1 / 60, 0, 50);
    for (const p of snow.positions()) {
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(800);
    }
  });

  it('floats up when it is embers', () => {
    const embers = new Snowfall(false, seeded(), EMBERS);
    embers.resize(1000, 800);
    embers.update(0, 0, 50);
    const before = embers.positions();
    for (let i = 0; i < 30; i++) embers.update(1 / 60, 0, 50);
    expect(embers.positions().filter((p, i) => p.y < before[i]!.y).length).toBeGreaterThan(before.length * 0.8);
  });

  it('slides the other way as the camera drives on', () => {
    const snow = new Snowfall(false, seeded());
    snow.resize(1000, 800);
    snow.update(0, 0, 50);
    const before = snow.positions();
    snow.update(1 / 60, 1, 50);
    const moved = snow.positions().filter((p, i) => p.x < before[i]!.x || p.x > before[i]!.x + 500).length;
    expect(moved).toBeGreaterThan(before.length * 0.9);
  });

  it('stays still with Reduce Motion on', () => {
    const snow = new Snowfall(true, seeded());
    snow.resize(1000, 800);
    snow.update(0, 0, 50);
    const before = snow.positions();
    for (let i = 0; i < 60; i++) snow.update(1 / 60, i, 50);
    expect(snow.positions()).toEqual(before);
  });
});

describe("Frozen Peak's look", () => {
  it('wears its own theme, with snow falling, snow-capped mountains and icicles', () => {
    expect(themeFor('frozen-peak')).toBe(FROZEN_PEAK_THEME);
    expect(FROZEN_PEAK_THEME.snowfall).toBe(true);
    expect(FROZEN_PEAK_THEME.sky).toEqual({ top: '#8fc4f0', bottom: '#e6f6ff' });
    const colours = FROZEN_PEAK_THEME.rows.flatMap((row) => (row.kind === 'shapes' ? row.shapes.map((s) => s.colour) : [row.colour]));
    expect(colours).toEqual(expect.arrayContaining(['#a9cbe8', '#ffffff', '#cfeafb']));
    expect(FROZEN_PEAK_THEME.ground.earth).toBe('#5fa6d8');
  });
});
