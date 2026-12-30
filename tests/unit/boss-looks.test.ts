/**
 * The bosses on screen (client/src/render): the marks show just what each
 * attack hits, and Big Grudge is drawn where the game says he can be hit.
 */
import { Container, Texture } from 'pixi.js';
import { World } from 'planck';
import { describe, expect, it, vi } from 'vitest';
import { bossCues } from '../../client/src/audio/bossCues.ts';
import { showBossEvent } from '../../client/src/render/bossEvents.ts';
import { markSpan } from '../../client/src/render/bossMarks.ts';
import { GRUDGE_PIECE_NAMES, GRUDGE_SPOTS, type GrudgeTextures } from '../../client/src/render/grudgeArt.ts';
import { airInTyre, grudgePose } from '../../client/src/render/grudgePose.ts';
import { GrudgeRig } from '../../client/src/render/grudgeRig.ts';
import { BIG_GRUDGE_STADIUM } from '../../shared/level/bigGrudge.ts';
import { BIG_GRUDGE, BOSS_SPECS, Boss, GRUDGE_ART, GRUDGE_WHEEL, type BossAttack, type BossEvent, type BossState } from '../../shared/sim/boss/index.ts';
import { carBox } from '../../shared/sim/robots/boxes.ts';
import type { Prey } from '../../shared/sim/robots/types.ts';

const STEP = 1 / 60;
const PLACE = BIG_GRUDGE_STADIUM.boss!;

function bossDoing(over: Partial<BossState> = {}): Boss {
  const boss = new Boss(new World(), PLACE, () => {});
  Object.assign(boss.state, over);
  return boss;
}

/** Whether an attack hurts a car held still here. */
function hits(attack: BossAttack, facing: 1 | -1, x: number, y: number): boolean {
  const boss = bossDoing({ phase: 'warning', attack, timer: 0, facing });
  const hurt = vi.fn();
  const prey: Prey = { id: 'me', x, y, vx: 0, steer: 0, alive: () => true, drillBox: null, hurt, heal: vi.fn(), shove: vi.fn(), hold: vi.fn() } as unknown as Prey;
  for (let t = 0; t < 4 && boss.state.phase !== 'resting'; t += STEP) boss.step(STEP, [prey]);
  return hurt.mock.calls.length > 0;
}

describe('the marks of Big Grudge', () => {
  const half = (carBox({ x: 0, y: 0 }).maxX - carBox({ x: 0, y: 0 }).minX) / 2;

  it.each([
    ['snap', 1, 0.6],
    ['snap', -1, 0.6],
    ['flame', 1, 6],
    ['flame', -1, 6],
  ] as const)('%s, facing %i: the mark ends where the hurt does', (attack, facing, y) => {
    const state = bossDoing({ phase: 'warning', attack, facing }).state;
    const [from, to] = markSpan(state, BIG_GRUDGE)!;
    expect(hits(attack, facing, from - half + 0.05, y)).toBe(true);
    expect(hits(attack, facing, from - half - 0.05, y)).toBe(false);
    expect(hits(attack, facing, to + half - 0.05, y)).toBe(true);
    expect(hits(attack, facing, to + half + 0.05, y)).toBe(false);
  });

  it('are as long as his data sheet says', () => {
    const at = (attack: BossAttack, over: Partial<BossState> = {}) => markSpan(bossDoing({ phase: 'warning', attack, x: 10, facing: -1, ...over }).state, BIG_GRUDGE);
    expect(at('snap')).toEqual([10 - BIG_GRUDGE.body.ahead - BIG_GRUDGE.snap!.reach, 10]);
    expect(at('flame')).toEqual([10 - BIG_GRUDGE.flame!.reach, 10 + BIG_GRUDGE.flame!.reach]);
    expect(at('pounce', { aim: { x: 4, y: 0 } })).toEqual([4 - BIG_GRUDGE.body.behind, 4 + BIG_GRUDGE.body.ahead]);
    expect(at('charge')).toBeNull();
  });
});

describe.each([1, -1] as const)('Big Grudge drawn facing %i', (facing) => {
  /** Where one of his pieces is on screen, metres and y up, once he has settled. */
  function drawn(state: BossState, piece: 'core' | 'wheel' | 'rim') {
    const textures = Object.fromEntries(GRUDGE_PIECE_NAMES.map((name) => [name, new Texture({ source: Texture.WHITE.source })])) as unknown as GrudgeTextures;
    const rig = new GrudgeRig(textures);
    new Container().addChild(rig.root);
    for (let i = 0; i < 60; i++) rig.update(state, BIG_GRUDGE.shieldHealth, STEP, i * STEP, true);
    // Both wheels are cut from one drawing: the front one comes last.
    const { x, y } = rig.pieces().filter((p) => p.texture === textures[piece]).at(-1)!;
    return { x, y: -y };
  }

  it('has his core and his tyre where they are hit', () => {
    const boss = bossDoing({ facing });
    for (const [piece, point] of [['core', boss.corePoint], ['wheel', boss.shieldPoint]] as const) {
      const at = drawn(boss.state, piece);
      expect(at.x).toBeCloseTo(point.x, 1);
      expect(at.y).toBeCloseTo(point.y, 1);
    }
  });

  it('brings the core down as far as it is hit when the tyre is flat', () => {
    const boss = bossDoing({ facing, openFor: 6, shield: 0 });
    const at = drawn(boss.state, 'core');
    expect(at.x).toBeCloseTo(boss.corePoint.x, 1);
    expect(at.y).toBeCloseTo(boss.corePoint.y, 1);
    expect(drawn(boss.state, 'rim').y).toBeCloseTo(boss.shieldPoint.y - BIG_GRUDGE.slump, 1);
  });
});

describe('how Big Grudge holds himself', () => {
  const warned = (attack: BossAttack, calm: boolean) => grudgePose(bossDoing({ phase: 'warning', attack, timer: 0.8 }).state, BIG_GRUDGE, 1, calm);

  it('takes a different pose for every warning, even with Reduce Motion', () => {
    const poses = (Object.keys(BIG_GRUDGE.warning) as BossAttack[]).map((attack) => JSON.stringify(warned(attack, true)));
    expect(new Set(poses).size).toBe(poses.length);
  });

  it('spins and shakes, but not with Reduce Motion', () => {
    expect(warned('charge', false).spin).toBeGreaterThan(0);
    expect(warned('charge', false).shake).toBeGreaterThan(0);
    for (const attack of Object.keys(BIG_GRUDGE.warning) as BossAttack[]) expect(warned(attack, true)).toMatchObject({ spin: 0, shake: 0 });
    const at = (clock: number) => grudgePose(bossDoing().state, BIG_GRUDGE, clock, true);
    expect(at(0.3)).toEqual(at(1.1));
  });

  it('pumps his tyre up as the opening ends', () => {
    const air = [6, 1.2, 0.8, 0.4, 0.05, 0].map((openFor) => airInTyre(bossDoing({ openFor }).state));
    expect(air.slice(0, 2)).toEqual([0, 0]);
    expect(air.at(-1)).toBe(1);
    expect(air).toEqual([...air].sort((a, b) => a - b));
  });

  it('is drawn with his wheels on the ground, where his numbers put them', () => {
    const { frontAxle, backAxle } = GRUDGE_SPOTS;
    for (const [[x, y], wheel] of [[frontAxle, GRUDGE_WHEEL.front], [backAxle, GRUDGE_WHEEL.back]] as const) {
      expect((GRUDGE_ART.middle - x) * GRUDGE_ART.metresPerUnit).toBeCloseTo(wheel.ahead, 1);
      expect((GRUDGE_ART.ground - y) * GRUDGE_ART.metresPerUnit).toBeCloseTo(wheel.up, 1);
      expect(wheel.up).toBeCloseTo(GRUDGE_WHEEL.radius, 1);
    }
  });
});

describe('what goes with each thing a boss does', () => {
  const at = { x: 5, y: 1 };
  const EVENTS: Record<BossEvent['type'], BossEvent> = {
    bossWarning: { type: 'bossWarning', attack: 'charge' },
    bossStomped: { type: 'bossStomped', x: 5 },
    bossSpat: { type: 'bossSpat', lumps: [] },
    bossLanded: { type: 'bossLanded', x: 5 },
    bossSwept: { type: 'bossSwept', x: 5 },
    bossSnapped: { type: 'bossSnapped', x: 5 },
    bossFlamed: { type: 'bossFlamed', x: 5 },
    bossCrashed: { type: 'bossCrashed', x: 5 },
    bossRoared: { type: 'bossRoared' },
    bossHurt: { type: 'bossHurt', part: 'core', ...at },
    shieldBroke: { type: 'shieldBroke', ...at },
    shieldClosed: { type: 'shieldClosed' },
    bossDefeated: { type: 'bossDefeated', x: 5 },
    lumpLanded: { type: 'lumpLanded', hit: false, ...at },
  };
  /** A sweep and a roar aren't his, and a hit on him has the shell's own clang. */
  const SILENT = ['bossSwept', 'bossRoared', 'bossHurt'];

  it.each(Object.values(EVENTS).filter((e) => !SILENT.includes(e.type)))('Big Grudge is heard: $type', (event) => {
    expect(bossCues(event, 'big-grudge').length).toBeGreaterThan(0);
  });

  it('sounds different for each of his warnings', () => {
    const cues = (Object.keys(BIG_GRUDGE.warning) as BossAttack[]).map((attack) => bossCues({ type: 'bossWarning', attack }, 'big-grudge').at(-1)!.sound);
    expect(new Set(cues).size).toBe(cues.length);
  });

  it('leaves Clankosaurus sounding as he did', () => {
    expect(bossCues(EVENTS.bossWarning, 'clankosaurus')).toEqual([{ sound: 'warning', pitch: 0.6 }]);
    expect(bossCues(EVENTS.shieldBroke, 'clankosaurus')).toEqual([{ sound: 'crash', at: expect.objectContaining(at) as unknown }]);
    expect(bossCues(EVENTS.shieldClosed, 'clankosaurus')).toEqual([]);
  });

  it.each(['bossSnapped', 'bossFlamed', 'shieldBroke', 'bossLanded', 'bossCrashed'] as const)('shakes the screen: %s', (type) => {
    const view = { hit: vi.fn(), shieldBroke: vi.fn(), lumpLanded: vi.fn(), thud: vi.fn() };
    const shakeScreen = vi.fn();
    showBossEvent(EVENTS[type], { view, fall: { start: vi.fn() }, explosion: { shakeScreen } });
    expect(shakeScreen).toHaveBeenCalledOnce();
  });

  it('has a data sheet for every boss that says how long each of its attacks warns', () => {
    for (const spec of Object.values(BOSS_SPECS)) for (const attack of [...spec.near, ...spec.far, ...spec.above]) expect(spec.warning[attack]).toBeGreaterThan(0.5);
  });
});
