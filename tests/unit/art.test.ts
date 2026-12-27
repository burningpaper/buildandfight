import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOUNTS, cabinRoofPoint, placePart } from '../../shared/mounts.ts';
import { MOUNT_IDS, PART_IDS } from '../../shared/parts.ts';

const art = (...p: string[]) => path.resolve(import.meta.dirname, '../../art', ...p);

/** Parts the design paints in the player's colour; the rest are fixed metal colours. */
const PLAYER_COLOURED = ['cabin', 'wheel', 'engine', 'cannon', 'wing', 'shield'];

describe('art files', () => {
  it.each(PART_IDS)('%s has an SVG and a size in mounts.json', (part) => {
    expect(existsSync(art('parts', `${part}.svg`))).toBe(true);
    expect(MOUNTS.parts[part]).toBeDefined();
  });

  it('has the buggy chassis', () => {
    expect(existsSync(art('parts', 'chassis.svg'))).toBe(true);
  });

  it.each(PLAYER_COLOURED)('%s is painted with currentColor so it can be orange or blue', (part) => {
    expect(readFileSync(art('parts', `${part}.svg`), 'utf8')).toContain('currentColor');
  });

  it.each([...PART_IDS, 'chassis'])('%s.svg is self-contained', (part) => {
    const svg = readFileSync(art('parts', `${part}.svg`), 'utf8');
    expect(svg).not.toMatch(/href=|url\((?!#)/);
    for (const [, id] of svg.matchAll(/url\(#([a-z]+)\)/g)) expect(svg).toContain(`id="${id}"`);
  });

  it.each(['tail', 'spikes', 'legBack', 'body', 'legFront', 'jaw', 'head', 'eye', 'arm', 'core'])(
    'the boss has a movable %s group',
    (group) => {
      expect(readFileSync(art('world', 'boss.svg'), 'utf8')).toContain(`<g id="${group}">`);
    },
  );
});

describe('mounts.json', () => {
  it.each(MOUNT_IDS)('defines the %s mount', (mount) => {
    expect(MOUNTS.mounts[mount]).toBeDefined();
  });

  it('puts the wheels where the design draws them', () => {
    expect(placePart('wheel', MOUNTS.mounts.rearAxle)).toEqual({ x: 108, y: 206, w: 124, h: 124 });
    expect(placePart('wheel', MOUNTS.mounts.frontAxle)).toEqual({ x: 400, y: 206, w: 124, h: 124 });
  });

  it('keeps the roof where the design puts it when the cabin is in the middle', () => {
    expect(cabinRoofPoint('middle')).toMatchObject({ x: 318, y: 72 });
  });

  it('moves the roof with the cabin', () => {
    const middle = cabinRoofPoint('middle');
    const bonnet = cabinRoofPoint('bonnet');
    expect(bonnet.x - middle.x).toBe(MOUNTS.mounts.bonnet.x - MOUNTS.mounts.middle.x);
  });

  it('matches the wheel radius in the spec (57 units)', () => {
    const wheel = readFileSync(art('parts', 'wheel.svg'), 'utf8');
    expect(wheel).toContain('r="57"');
  });
});
