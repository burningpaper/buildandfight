import { describe, expect, it } from 'vitest';
import { emptyBuild, type Build } from '../../shared/build.ts';
import { MOUNT_IDS, PART_IDS, STARTER_PARTS, type MountId, type PartId } from '../../shared/parts.ts';
import {
  BuildRuleError,
  canLeaveGarage,
  fit,
  mountsFor,
  remove,
  sanitiseBuild,
  switchBody,
  tapMount,
} from '../../shared/rules/build.ts';
import { damageAfterParts } from '../../shared/rules/damage.ts';
import { buildStats, totalMassKg } from '../../shared/rules/stats.ts';
import { defaultTuning } from '../../shared/tuning.ts';

const buggy = (): Build => ({
  parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel' },
  springs: {},
});

/** Spec §5's table, plus LEVELS.md §3's paddle and spiked wheels and Milestone 24's two weapons, written out independently of shared/parts.ts. */
const SPEC_TABLE: Record<MountId, PartId[]> = {
  rearDeck: ['cabin', 'engine', 'cannon', 'laser', 'launcher', 'wing', 'propeller'],
  middle: ['cabin', 'engine', 'cannon', 'laser', 'launcher', 'wing', 'propeller'],
  bonnet: ['cabin', 'engine', 'cannon', 'laser', 'launcher', 'wing', 'propeller'],
  cabinRoof: ['engine', 'cannon', 'laser', 'launcher', 'wing', 'propeller'],
  nose: ['armour', 'drill', 'saw', 'shield', 'magnet', 'grab'],
  back: ['booster'],
  rearAxle: ['wheel', 'paddle', 'spikes', 'hover', 'ball', 'monster', 'spring'],
  frontAxle: ['wheel', 'paddle', 'spikes', 'hover', 'ball', 'monster', 'spring'],
  // Only a helicopter has a mast, and these tests build a car.
  rotor: [],
};

describe('which parts go where', () => {
  it.each(PART_IDS)('%s fits only on the mounts in the spec', (part) => {
    const expected = MOUNT_IDS.filter((m) => SPEC_TABLE[m].includes(part));
    expect(mountsFor(part, buggy()).sort()).toEqual(expected.sort());
  });

  it('has no propeller on a helicopter, which has a rotor; a walker may have one', () => {
    const propelled = fit(buggy(), 'propeller', 'bonnet');
    expect(mountsFor('propeller', switchBody(buggy(), 'helicopter'))).toEqual([]);
    expect(switchBody(propelled, 'helicopter').parts.bonnet).toBeUndefined();
    expect(switchBody(propelled, 'walker').parts.bonnet).toBe('propeller');
  });

  it('has no cabin roof without a cabin', () => {
    expect(mountsFor('cannon', emptyBuild())).not.toContain('cabinRoof');
  });

  it('only offers a spring on an axle with a wheel', () => {
    const oneWheel = remove(buggy(), 'frontAxle');
    expect(mountsFor('spring', oneWheel)).toEqual(['rearAxle']);
  });

  it('refuses a part on the wrong mount', () => {
    expect(() => fit(buggy(), 'booster', 'nose')).toThrow(BuildRuleError);
    expect(() => fit(emptyBuild(), 'cannon', 'cabinRoof')).toThrow(BuildRuleError);
  });
});

describe('the cabin', () => {
  it('is only ever fitted once: fitting it elsewhere moves it', () => {
    const moved = fit(buggy(), 'cabin', 'bonnet');
    expect(moved.parts.bonnet).toBe('cabin');
    expect(moved.parts.middle).toBeUndefined();
  });

  it('takes its roof part with it when it moves', () => {
    const withRoof = fit(buggy(), 'cannon', 'cabinRoof');
    expect(fit(withRoof, 'cabin', 'rearDeck').parts.cabinRoof).toBe('cannon');
  });

  it('removing the cabin removes the roof part', () => {
    const withRoof = fit(buggy(), 'engine', 'cabinRoof');
    expect(remove(withRoof, 'middle').parts.cabinRoof).toBeUndefined();
  });

  it('covering the cabin with another part removes the cabin and its roof', () => {
    const withRoof = fit(buggy(), 'wing', 'cabinRoof');
    const covered = fit(withRoof, 'engine', 'middle');
    expect(covered.parts.middle).toBe('engine');
    expect(covered.parts.cabinRoof).toBeUndefined();
  });
});

describe('tapping mounts', () => {
  it('fits, swaps and removes', () => {
    let build = tapMount(buggy(), 'cannon', 'bonnet');
    expect(build.parts.bonnet).toBe('cannon');
    build = tapMount(build, 'engine', 'bonnet');
    expect(build.parts.bonnet).toBe('engine');
    build = tapMount(build, 'engine', 'bonnet');
    expect(build.parts.bonnet).toBeUndefined();
  });

  it('lets a part be used as many times as there are mounts', () => {
    let build = buggy();
    for (const mount of ['rearDeck', 'bonnet', 'cabinRoof'] as const) build = fit(build, 'cannon', mount);
    expect(Object.values(build.parts).filter((p) => p === 'cannon')).toHaveLength(3);
  });

  it('puts one spring on each axle and removes it with its wheel', () => {
    let build = tapMount(buggy(), 'spring', 'rearAxle');
    build = tapMount(build, 'spring', 'frontAxle');
    expect(build.springs).toEqual({ rearAxle: true, frontAxle: true });
    expect(build.parts.rearAxle).toBe('wheel');
    expect(tapMount(build, 'spring', 'rearAxle').springs.rearAxle).toBeUndefined();
    expect(remove(build, 'frontAxle').springs.frontAxle).toBeUndefined();
  });

  it('never changes the build it was given', () => {
    const before = buggy();
    const copy = JSON.parse(JSON.stringify(before));
    tapMount(before, 'cannon', 'bonnet');
    fit(before, 'cabin', 'bonnet');
    remove(before, 'middle');
    expect(before).toEqual(copy);
  });
});

describe('leaving the garage', () => {
  it('is allowed with a cabin and two wheels', () => {
    expect(canLeaveGarage(buggy())).toEqual({ ok: true });
  });

  it.each([
    [emptyBuild(), 'Add a cabin and wheels'],
    [remove(buggy(), 'middle'), 'Add a cabin'],
    [remove(buggy(), 'rearAxle'), 'Add a wheel'],
    [remove(remove(buggy(), 'rearAxle'), 'frontAxle'), 'Add wheels'],
  ])('says what to add', (build, message) => {
    const check = canLeaveGarage(build);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.message).toBe(message);
  });

  it('points at the mounts that need filling', () => {
    const check = canLeaveGarage(remove(buggy(), 'rearAxle'));
    expect(check.ok === false && check.missing).toEqual([{ part: 'wheel', mounts: ['rearAxle'] }]);
  });
});

describe('cleaning up untrusted builds', () => {
  const starters = new Set<PartId>(STARTER_PARTS);

  it('keeps a legal build as it is', () => {
    const build = fit(buggy(), 'cannon', 'cabinRoof');
    expect(sanitiseBuild(build, starters)).toEqual(build);
  });

  it('drops parts the player has not found', () => {
    const cheaty = { parts: { ...buggy().parts, nose: 'drill' }, springs: { rearAxle: true } };
    const clean = sanitiseBuild(cheaty, starters);
    expect(clean.parts.nose).toBeUndefined();
    expect(clean.springs).toEqual({});
  });

  it('drops nonsense and illegal placements', () => {
    const junk = { parts: { middle: 'cabin', nose: 'booster', wing: 'engine', cabinRoof: 'cabin', rearAxle: 42 } };
    expect(sanitiseBuild(junk, starters)).toEqual({ parts: { middle: 'cabin' }, springs: {} });
    expect(sanitiseBuild(null, starters)).toEqual(emptyBuild());
    expect(sanitiseBuild('nope', starters)).toEqual(emptyBuild());
  });

  it('drops a roof part when there is no cabin', () => {
    expect(sanitiseBuild({ parts: { cabinRoof: 'cannon' } }, starters).parts).toEqual({});
  });
});

describe('stats and damage', () => {
  const tuning = defaultTuning();

  it('adds up mass from the parts table', () => {
    expect(totalMassKg(buggy())).toBe(136);
  });

  it('an engine raises speed, a cannon raises firepower, armour raises toughness', () => {
    const base = buildStats(buggy(), tuning);
    expect(buildStats(fit(buggy(), 'engine', 'rearDeck'), tuning).speed).toBeGreaterThan(base.speed);
    expect(buildStats(fit(buggy(), 'cannon', 'rearDeck'), tuning).firepower).toBeGreaterThan(base.firepower);
    expect(buildStats(fit(buggy(), 'armour', 'nose'), tuning).toughness).toBeGreaterThan(base.toughness);
  });

  it('keeps every bar between 0 and 100', () => {
    let build = buggy();
    for (const m of ['rearDeck', 'bonnet', 'cabinRoof'] as const) build = fit(build, 'engine', m);
    for (const value of Object.values(buildStats(build, tuning))) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });

  it('armour takes 40% off, the shield 25% and blocks scrap from the front', () => {
    expect(damageAfterParts(fit(buggy(), 'armour', 'nose'), { amount: 20, shieldBlocks: false, fromFront: true })).toBe(12);
    const shielded = fit(buggy(), 'shield', 'nose');
    expect(damageAfterParts(shielded, { amount: 20, shieldBlocks: false, fromFront: true })).toBe(15);
    expect(damageAfterParts(shielded, { amount: 15, shieldBlocks: true, fromFront: true })).toBe(0);
    expect(damageAfterParts(shielded, { amount: 16, shieldBlocks: true, fromFront: false })).toBe(12);
    expect(damageAfterParts(buggy(), { amount: 15, shieldBlocks: true, fromFront: true })).toBe(15);
  });
});
