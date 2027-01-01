import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOUNTS, cabinRoofPoint, placePart } from '../../shared/mounts.ts';
import { MOUNT_IDS, PART_IDS } from '../../shared/parts.ts';
import { PIECE_IDS } from '../../shared/pieces.ts';
import { SILLY_IDS } from '../../shared/sim/silly/index.ts';
import { gunArt } from '../../shared/sim/turrets.ts';
import { LEVELS } from '../../shared/level/levels.ts';
import { defaultTuning } from '../../shared/tuning.ts';

const art = (...p: string[]) => path.resolve(import.meta.dirname, '../../art', ...p);

/** Parts the design paints in the player's colour; the rest are fixed metal colours. */
const PLAYER_COLOURED = ['cabin', 'wheel', 'monster', 'engine', 'cannon', 'wing', 'shield'];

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

  it.each(['chassis', 'pipes', 'flameBack', 'flameFront', 'body', 'eyes', 'horns', 'spikes', 'flag', 'engine', 'core', 'head', 'jawUpper', 'jawLower', 'wheelFront', 'wheelBack'])(
    'Big Grudge has a movable %s group',
    (group) => {
      expect(readFileSync(art('world', 'grudge.svg'), 'utf8')).toContain(`<g id="${group}" `);
    },
  );

  it.each(['flat', 'rim', 'wear1', 'wear2', 'wear3', 'ram', 'gullet'])('his flat tyre has a %s group', (group) => {
    expect(readFileSync(art('world', 'grudge-tyre.svg'), 'utf8')).toContain(`<g id="${group}" `);
  });

  it.each(['grudge', 'grudge-tyre'])('%s.svg is self-contained, with nothing that runs', (name) => {
    const svg = readFileSync(art('world', `${name}.svg`), 'utf8');
    expect(svg).not.toMatch(/href=|url\((?!#)|<script|\son\w+=|style=/);
    for (const [, id] of svg.matchAll(/url\(#([a-z]+)\)/g)) expect(svg).toContain(`id="${id}"`);
  });
});

/** What every picture copied from the design must be: complete in itself, and nothing that runs. */
function expectSelfContained(svg: string): void {
  expect(svg).not.toMatch(/href=|url\((?!#)|<script|\son\w+=|style=|https?:(?!\/\/www\.w3\.org\/2000\/svg")/);
  for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(svg).toContain(`id="${id}"`);
}

const viewBoxOf = (svg: string) => svg.match(/viewBox="([^"]+)"/)![1]!.split(' ').map(Number) as [number, number, number, number];

describe('the silly weapons', () => {
  /** A weapon's picture, and the pieces of it that move (render/sillyGun.ts). */
  const filesOf = (id: string) => readdirSync(art('parts')).filter((f) => f === `${id}.svg` || f.startsWith(`${id}-`));

  it.each(SILLY_IDS)('%s is drawn at its size in mounts.json, and so are the pieces of it that move', (id) => {
    const { w, h } = MOUNTS.parts[id]!;
    expect(viewBoxOf(readFileSync(art('parts', `${id}.svg`), 'utf8'))).toEqual([0, 0, w, h]);
    for (const file of filesOf(id)) expectSelfContained(readFileSync(art('parts', file), 'utf8'));
  });

  it.each(SILLY_IDS)('%s fits under a low arch on a roof, or on the nose or back', (id) => {
    const { w, h } = MOUNTS.parts[id]!;
    expect(h).toBeLessThanOrEqual(112);
    expect(w).toBeLessThanOrEqual(196);
  });

  it.each(SILLY_IDS)('%s shoots straight ahead of where it turns, and from the end of what is drawn', (id) => {
    const { pivot, muzzle } = gunArt(id);
    for (const share of [pivot.x, pivot.y, muzzle.x, muzzle.y]) {
      expect(share).toBeGreaterThan(0);
      // The pie thrower's arm swings over to a little past its base.
      expect(share).toBeLessThanOrEqual(id === 'pie' ? 1.15 : 1);
    }
    expect(muzzle.y).toBe(pivot.y);
  });

  it('what they fire, and what it leaves on a robot, needs nothing from anywhere else', () => {
    const files = readdirSync(art('shots')).filter((f) => f.endsWith('.svg'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expectSelfContained(readFileSync(art('shots', file), 'utf8'));
  });
});

describe('the pieces weapons are built from', () => {
  it.each(PIECE_IDS)('%s has a square picture that needs nothing from anywhere else', (piece) => {
    const svg = readFileSync(art('pieces', `${piece}.svg`), 'utf8');
    expect(viewBoxOf(svg)).toEqual([0, 0, 100, 100]);
    expectSelfContained(svg);
  });

  it('no two look the same', () => {
    expect(new Set(PIECE_IDS.map((piece) => readFileSync(art('pieces', `${piece}.svg`), 'utf8'))).size).toBe(PIECE_IDS.length);
  });
});

/** Every piece the robot rigs (client/src/render/robotRig.ts and laterRobots/) build robots from. */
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
  'chatterbox',
  'chatterbox-key',
  'chatterbox-light',
  'chatterbox-lower',
  'chatterbox-shoe',
  'rivetron',
  'rivetron-barrel',
  'rivetron-drum',
  'rivetron-foot',
  'rivetron-joint',
  'rivetron-strut',
  'stormpuff',
  'stormpuff-bolt',
  'stormpuff-puff',
  'stormpuff-glow',
  'stormpuff-arc',
  'saucerer',
  'saucerer-beam',
  'saucerer-lamp',
  'moltworm',
  'moltworm-cracks',
  'moltworm-jaw',
  'moltworm-mound',
  'moltworm-segment',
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
  it.each(MOUNT_IDS.filter((m) => m !== 'rotor' && m !== 'belly'))('defines the %s mount', (mount) => {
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

describe('the monster wheel', () => {
  it('is drawn at the size it rolls at, knobs and all', () => {
    const svg = readFileSync(art('parts', 'monster.svg'), 'utf8');
    const { w, h } = MOUNTS.parts.monster!;
    expect(svg).toContain(`viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"`);
    // Drawn at 0.8: the knobs' ends are 115 out, and touch the ground.
    expect(svg).toContain(`translate(${w / 2} ${h / 2}) scale(0.8)`);
    expect(svg).toContain('M-15 -92L-19 -115H11L17 -92Z');
    expect(defaultTuning().monsterRadiusM * 160).toBeCloseTo(115 * 0.8);
  });
});

describe('prize pictures on the level map', () => {
  it.each(LEVELS.map((l) => [l.name, l.prizeArt]))('%s has its prize picture', (_name, prize) => {
    const svg = readFileSync(art('prizes', `${prize}.svg`), 'utf8');
    expect(svg).toMatch(/^<svg [^>]*viewBox="/);
  });

  it("Big Grudge's face is his own, the size of Clankosaurus's, and its ids can't clash", () => {
    const [grudge, clankosaurus] = ['grudge', 'boss'].map((name) => readFileSync(art('prizes', `${name}.svg`), 'utf8'));
    const viewBox = (svg: string) => svg.match(/viewBox="([^"]+)"/)?.[1];
    expect(viewBox(grudge!)).toBe(viewBox(clankosaurus!));
    expect(grudge).not.toMatch(/href=|url\((?!#)/);
    const ids = [...grudge!.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    for (const id of ids) expect(id).toMatch(/^grudge/);
    for (const [, id] of grudge!.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id);
  });
});
