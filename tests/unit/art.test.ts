import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOUNTS, cabinRoofPoint, placePart } from '../../shared/mounts.ts';
import { MOUNT_IDS, PART_IDS } from '../../shared/parts.ts';
import { LEVELS } from '../../shared/level/levels.ts';

const art = (...p: string[]) => path.resolve(import.meta.dirname, '../../art', ...p);

/** Parts the design paints in the player's colour; the rest are fixed metal colours. */
const PLAYER_COLOURED = ['cabin', 'wheel', 'engine', 'cannon', 'wing', 'shield'];

/** What the walking robot is drawn from (client/src/render/walkerLegs.ts). */
const WALKER_PIECES = ['walker-hull', 'walker-dome', 'walker-thigh', 'walker-shin', 'walker-foot'];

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

  it.each([...PART_IDS, 'chassis', 'walker', ...WALKER_PIECES])('%s.svg is self-contained', (part) => {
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

/** Every piece the robot rigs (client/src/render/robotRig.ts) build robots from. */
const ROBOT_PIECES = [
  'zipbug',
  'zipbug-wheel',
  'buzzbolt',
  'buzzbolt-rotor',
  'boingo',
  'boingo-spring',
  'boingo-foot',
  'rumbleball',
  'rumbleball-spikes',
  'blockhead',
  'blockhead-wheel',
  'blockhead-shield',
  'snapjaw',
  'snapjaw-back',
  'snapjaw-claw',
  'snapjaw-tail',
];

describe('robot art', () => {
  it.each(ROBOT_PIECES)('%s.svg exists, is self-contained and has a viewBox in art units', (name) => {
    const svg = readFileSync(art('robots', `${name}.svg`), 'utf8');
    expect(svg).not.toMatch(/href=|url\((?!#)/);
    for (const [, id] of svg.matchAll(/url\(#([a-z]+)\)/g)) expect(svg).toContain(`id="${id}"`);
    const box = svg.match(/viewBox="([^"]+)"/)?.[1]?.split(' ').map(Number);
    expect(box).toHaveLength(4);
    expect(box!.every(Number.isFinite)).toBe(true);
  });

  it('has nothing in art/robots that no rig uses', () => {
    const files = readdirSync(art('robots')).map((f) => f.replace(/\.svg$/, ''));
    expect(files.sort()).toEqual([...ROBOT_PIECES].sort());
  });

  it('keeps each moving piece where the guide drew it: wheels centred on their axles', () => {
    expect(readFileSync(art('robots', 'zipbug-wheel.svg'), 'utf8')).toContain('viewBox="29 79 38 38"');
    expect(readFileSync(art('robots', 'blockhead-wheel.svg'), 'utf8')).toContain('viewBox="103 199 50 50"');
  });
});

describe('mounts.json', () => {
  it.each(MOUNT_IDS.filter((m) => m !== 'rotor'))('defines the %s mount', (mount) => {
    expect(MOUNTS.mounts).toHaveProperty(mount);
  });

  it('puts the wheels where the design draws them', () => {
    expect(placePart('wheel', MOUNTS.mounts.rearAxle)).toEqual({ x: 108, y: 206, w: 124, h: 124 });
    expect(placePart('wheel', MOUNTS.mounts.frontAxle)).toEqual({ x: 400, y: 206, w: 124, h: 124 });
  });

  it('keeps the roof where the design puts it when the cabin is in the middle', () => {
    expect(cabinRoofPoint(MOUNTS.mounts.middle)).toMatchObject({ x: 318, y: 72 });
  });

  it('moves the roof with the cabin', () => {
    const middle = cabinRoofPoint(MOUNTS.mounts.middle);
    const bonnet = cabinRoofPoint(MOUNTS.mounts.bonnet);
    expect(bonnet.x - middle.x).toBe(MOUNTS.mounts.bonnet.x - MOUNTS.mounts.middle.x);
  });

  it('matches the wheel radius in the spec (57 units)', () => {
    const wheel = readFileSync(art('parts', 'wheel.svg'), 'utf8');
    expect(wheel).toContain('r="57"');
  });
});

describe('prize pictures on the level map', () => {
  it.each(LEVELS.map((l) => [l.name, l.prizeArt]))('%s has its prize picture', (_name, prize) => {
    const svg = readFileSync(art('prizes', `${prize}.svg`), 'utf8');
    expect(svg).toMatch(/^<svg [^>]*viewBox="/);
  });
});
