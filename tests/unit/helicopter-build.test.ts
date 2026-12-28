/**
 * The helicopter body (Stage 44): a build can be a car or a helicopter. A
 * helicopter keeps every part except the ones that ride on axles, needs a
 * cabin and an engine to lift off, and old saves stay cars.
 */
import { describe, expect, it } from 'vitest';
import { bodyOf, cloneBuild, demoBuild, emptyBuild, isHelicopter, type Build } from '../../shared/build.ts';
import { CHASSIS_MASS_KG, PART_IDS, ROTOR_MASS_KG, STARTER_PARTS } from '../../shared/parts.ts';
import { HELICOPTER_ART, MOUNTS, placePart } from '../../shared/mounts.ts';
import { partPlacements } from '../../shared/placements.ts';
import { sanitiseProfile } from '../../shared/profile.ts';
import { canFit, canLeaveGarage, fit, mountsFor, sanitiseBuild, switchBody } from '../../shared/rules/build.ts';
import { buildStats, totalMassKg } from '../../shared/rules/stats.ts';
import { defaultTuning } from '../../shared/tuning.ts';

const starters = new Set(STARTER_PARTS);
const everything = new Set(PART_IDS);
const helicopter = (): Build => switchBody(demoBuild(), 'helicopter');

describe('the body', () => {
  it('is a car unless the build says otherwise', () => {
    expect(bodyOf(emptyBuild())).toBe('car');
    expect(bodyOf(demoBuild())).toBe('car');
    expect(isHelicopter(helicopter())).toBe(true);
  });

  it('survives copying', () => {
    expect(bodyOf(cloneBuild(helicopter()))).toBe('helicopter');
    expect(cloneBuild(demoBuild())).toEqual(demoBuild());
  });
});

describe('switching body', () => {
  it('to a helicopter keeps every part that fits and takes off the wheels and springs', () => {
    const car = fit(fit(demoBuild(), 'spring', 'rearAxle'), 'drill', 'nose');
    const heli = switchBody(car, 'helicopter');
    expect(heli.parts.rearAxle).toBeUndefined();
    expect(heli.parts.frontAxle).toBeUndefined();
    expect(heli.springs).toEqual({});
    for (const mount of ['middle', 'cabinRoof', 'rearDeck', 'back', 'nose'] as const) expect(heli.parts[mount]).toBe(car.parts[mount]);
  });

  it('back to a car keeps the parts and leaves no body field behind', () => {
    const car = switchBody(helicopter(), 'car');
    expect(car.body).toBeUndefined();
    expect(car.parts.middle).toBe('cabin');
  });
});

describe('fitting on a helicopter', () => {
  it('refuses anything on the axles', () => {
    for (const part of ['wheel', 'paddle', 'spikes', 'spring'] as const) {
      expect(canFit(part, 'rearAxle', helicopter())).toBe(false);
      expect(canFit(part, 'frontAxle', helicopter())).toBe(false);
      expect(mountsFor(part, helicopter())).toEqual([]);
    }
    expect(() => fit(helicopter(), 'wheel', 'rearAxle')).toThrow();
  });

  it('accepts every other part where a car would', () => {
    const heli = switchBody(emptyBuild(), 'helicopter');
    const car = emptyBuild();
    for (const part of ['cabin', 'engine', 'cannon', 'booster', 'wing', 'armour', 'drill', 'shield'] as const) {
      expect(mountsFor(part, heli)).toEqual(mountsFor(part, car));
    }
  });
});

describe('leaving the garage in a helicopter', () => {
  it('needs only an engine: it has its own cockpit, and no wheels', () => {
    expect(canLeaveGarage(helicopter())).toEqual({ ok: true });
    const empty = switchBody(emptyBuild(), 'helicopter');
    const check = canLeaveGarage(empty);
    expect(check).toMatchObject({ ok: false, message: 'Add an engine to turn the rotor' });
    if (!check.ok) expect(check.missing[0]!.mounts).toEqual(['rearDeck', 'middle', 'bonnet']);
    expect(canLeaveGarage(fit(empty, 'cabin', 'middle'))).toMatchObject({ ok: false });
    expect(canLeaveGarage(fit(empty, 'engine', 'rearDeck'))).toEqual({ ok: true });
  });
});

describe('cleaning builds from saves and messages', () => {
  it('keeps a helicopter a helicopter, and drops wheels a cheat put on it', () => {
    const saved = { body: 'helicopter', parts: { middle: 'cabin', rearDeck: 'engine', rearAxle: 'wheel' }, springs: { rearAxle: true } };
    const clean = sanitiseBuild(saved, starters);
    expect(clean).toEqual({ body: 'helicopter', parts: { middle: 'cabin', rearDeck: 'engine' }, springs: {} });
  });

  it('treats an unknown body as a car', () => {
    for (const body of ['boat', 42, null, { evil: true }]) {
      expect(sanitiseBuild({ body, parts: { middle: 'cabin' } }, starters)).toEqual({ parts: { middle: 'cabin' }, springs: {} });
    }
  });

  it('loads an old save, made before helicopters, as the same car', () => {
    const old = { name: 'Sam', foundParts: [], openedChests: [], build: demoBuild() };
    const profile = sanitiseProfile(old, 'p1');
    expect(profile.build).toEqual(demoBuild());
    expect(bodyOf(profile.build)).toBe('car');
  });

  it('loads a saved helicopter as a helicopter', () => {
    const profile = sanitiseProfile({ build: helicopter() }, 'p2');
    expect(bodyOf(profile.build)).toBe('helicopter');
    expect(sanitiseBuild(helicopter(), everything)).toEqual(helicopter());
  });
});

describe('stats', () => {
  it('adds the rotor to the weight, and takes the wheels off', () => {
    const car = demoBuild();
    expect(totalMassKg(helicopter())).toBe(totalMassKg(car) - 16 + ROTOR_MASS_KG);
    expect(totalMassKg(switchBody(emptyBuild(), 'helicopter'))).toBe(CHASSIS_MASS_KG + ROTOR_MASS_KG);
  });

  it('a helicopter is a bit slower than the same car, and has no speed without an engine', () => {
    const tuning = defaultTuning();
    const car = buildStats(demoBuild(), tuning);
    const heli = buildStats(helicopter(), tuning);
    expect(heli.speed).toBeGreaterThan(0);
    expect(heli.speed).toBeLessThan(car.speed);
    expect(heli.firepower).toBe(car.firepower);
    expect(heli.toughness).toBe(car.toughness);
    const noEngine = fit(switchBody(emptyBuild(), 'helicopter'), 'cabin', 'middle');
    expect(buildStats(noEngine, tuning).speed).toBe(0);
  });
});

describe('where parts sit on a helicopter', () => {
  const backOf = (build: Build) => partPlacements(fit(build, 'booster', 'back')).find((p) => p.mount === 'back')!.rect;

  it('tucks the booster under the tail, touching the body, not floating behind it', () => {
    const { body } = HELICOPTER_ART;
    const booster = backOf(switchBody(emptyBuild(), 'helicopter'));
    // Its front end is over the body, and it hangs no lower than the skids.
    expect(booster.x + booster.w).toBeGreaterThan(body.x + 100);
    expect(booster.y + booster.h).toBeLessThan(body.y + body.h * 0.9);
  });

  it('leaves a car’s booster where it was', () => {
    expect(backOf(emptyBuild())).toEqual(placePart('booster', MOUNTS.mounts.back));
  });
});

describe('the turbo rotor', () => {
  const turboHelicopter = (): Build => fit(helicopter(), 'turbo', 'rotor');

  it('fits the mast of a helicopter, and nothing on a car', () => {
    expect(mountsFor('turbo', helicopter())).toEqual(['rotor']);
    expect(mountsFor('turbo', demoBuild())).toEqual([]);
    expect(canFit('engine', 'rotor', helicopter())).toBe(false);
  });

  it('comes off when the helicopter becomes a car, and never gets saved on one', () => {
    expect(switchBody(turboHelicopter(), 'car').parts.rotor).toBeUndefined();
    const cheeky = { parts: { ...demoBuild().parts, rotor: 'turbo' }, springs: {} };
    expect(sanitiseBuild(cheeky, everything).parts.rotor).toBeUndefined();
  });

  it('is only kept in a save by someone who has found it', () => {
    expect(sanitiseBuild(turboHelicopter(), everything).parts.rotor).toBe('turbo');
    expect(sanitiseBuild(turboHelicopter(), starters).parts.rotor).toBeUndefined();
  });

  it('replaces the blades, so it adds weight but no box to bump into things', () => {
    expect(totalMassKg(turboHelicopter())).toBeGreaterThan(totalMassKg(helicopter()));
    expect(partPlacements(turboHelicopter()).map((p) => p.mount)).not.toContain('rotor');
  });
});
