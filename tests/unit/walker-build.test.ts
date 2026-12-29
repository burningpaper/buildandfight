/**
 * The walking robot's body (Stage 53): a third body, found in a chest. It
 * keeps every part except the ones that ride on axles or a mast, and nobody
 * can use it before they've found it.
 */
import { describe, expect, it } from 'vitest';
import { bodyOf, cloneBuild, demoBuild, emptyBuild } from '../../shared/build.ts';
import { ORIGIN_ART_Y, WALKER_ART } from '../../shared/mounts.ts';
import { CHASSIS_MASS_KG, LEGS_MASS_KG, PART_IDS, type PrizeId } from '../../shared/parts.ts';
import { mountPoint, partPlacements } from '../../shared/placements.ts';
import { sanitiseProfile } from '../../shared/profile.ts';
import { canFit, canLeaveGarage, fit, mountsFor, sanitiseBuild, switchBody } from '../../shared/rules/build.ts';
import { emptyCollection, openChest, ownedParts, sanitiseCollection } from '../../shared/rules/collection.ts';
import { buildStats, totalMassKg } from '../../shared/rules/stats.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { kneeOf } from '../../client/src/render/walkerLegs.ts';
import { makeServer } from '../support/fakeServer.ts';
import { TWO_CANNON_FLYER, heli, walker } from '../support/pilots.ts';

const all = new Set<PrizeId>([...PART_IDS, 'walker']);
const partsOnly = new Set<PrizeId>(PART_IDS);

describe('switching to the walker', () => {
  it('takes off wheels, springs and a turbo rotor, and keeps the rest', () => {
    const car = fit(demoBuild(), 'spring', 'rearAxle');
    const legs = switchBody(car, 'walker');
    expect(bodyOf(cloneBuild(legs))).toBe('walker');
    expect(legs.springs).toEqual({});
    expect(Object.keys(legs.parts).sort()).toEqual(['back', 'cabinRoof', 'middle', 'nose', 'rearDeck']);
    expect(switchBody(fit(heli, 'turbo', 'rotor'), 'walker').parts.rotor).toBeUndefined();
    expect(switchBody(TWO_CANNON_FLYER, 'walker').parts).toEqual(TWO_CANNON_FLYER.parts);
  });

  it('refuses anything on axles or a mast, and takes every other part where a car would', () => {
    const legs = switchBody(emptyBuild(), 'walker');
    for (const part of ['wheel', 'paddle', 'spikes', 'hover', 'spring', 'turbo'] as const) expect(mountsFor(part, legs)).toEqual([]);
    expect(canFit('turbo', 'rotor', legs)).toBe(false);
    for (const part of ['cabin', 'engine', 'cannon', 'booster', 'wing', 'armour', 'drill', 'shield'] as const) {
      expect(mountsFor(part, legs)).toEqual(mountsFor(part, emptyBuild()));
    }
  });

  it('needs only an engine to leave', () => {
    const empty = switchBody(emptyBuild(), 'walker');
    expect(canLeaveGarage(empty)).toMatchObject({ ok: false, message: 'Add an engine to work the legs' });
    expect(canLeaveGarage(fit(empty, 'engine', 'middle'))).toEqual({ ok: true });
  });

  it('is rated slower than the car and the helicopter, and just as well armed', () => {
    const tuning = defaultTuning();
    const [car, flyer, legs] = [demoBuild(), switchBody(demoBuild(), 'helicopter'), switchBody(demoBuild(), 'walker')].map((b) => buildStats(b, tuning));
    expect(legs!.speed).toBeLessThan(flyer!.speed);
    expect(legs!.speed).toBeGreaterThan(0);
    expect(legs).toMatchObject({ firepower: car!.firepower, toughness: car!.toughness });
    expect(totalMassKg(switchBody(emptyBuild(), 'walker'))).toBe(CHASSIS_MASS_KG + LEGS_MASS_KG);
  });
});

describe('where things go on it', () => {
  it('has a place for every mount but the axles and mast, and no part hangs below its hull', () => {
    for (const mount of ['rearAxle', 'frontAxle', 'rotor'] as const) expect(mountPoint(walker, mount)).toBeNull();
    const hullBottom = WALKER_ART.hull.y + WALKER_ART.hull.h;
    for (const { rect, part } of partPlacements(walker)) expect(rect.y + rect.h, part).toBeLessThanOrEqual(hullBottom + 20);
    expect(partPlacements(walker)).toHaveLength(Object.keys(walker.parts).length);
  });

  it('moves the roof with the cabin', () => {
    const roof = (cabin: 'rearDeck' | 'bonnet') => mountPoint(fit(switchBody(emptyBuild(), 'walker'), 'cabin', cabin), 'cabinRoof')!;
    expect(roof('bonnet').x - roof('rearDeck').x).toBe(280);
  });

  it('bends its knees outwards, and stretches only when a foot is out of reach', () => {
    const hip = { x: 0, y: 0 };
    expect(kneeOf(hip, { x: 0, y: 130 }, 1).knee.x).toBeGreaterThan(50);
    expect(kneeOf(hip, { x: 0, y: 130 }, -1).knee.x).toBeLessThan(-50);
    expect(kneeOf(hip, { x: 0, y: 130 }, 1).stretch).toBe(1);
    expect(kneeOf(hip, { x: 0, y: 300 }, 1).stretch).toBeGreaterThan(1);
    expect(ORIGIN_ART_Y).toBeLessThan(WALKER_ART.groundY);
  });
});

describe('finding it', () => {
  it('comes from its chest, and is remembered', () => {
    const { collection } = openChest(emptyCollection(), 'walker-chest');
    expect(collection.foundParts).toEqual(['walker']);
    expect(sanitiseCollection(collection)).toEqual(collection);
    expect(ownedParts(collection).has('walker')).toBe(true);
  });

  it('turns into a car for someone who has not found it, keeping their parts', () => {
    expect(sanitiseBuild(walker, partsOnly)).toEqual({ parts: walker.parts, springs: {} });
    expect(sanitiseBuild(walker, all)).toEqual(walker);
    expect(sanitiseBuild({ ...walker, parts: { ...walker.parts, rearAxle: 'wheel', rotor: 'turbo' } }, all)).toEqual(walker);
  });

  it('leaves older saves exactly as they were', () => {
    const saved = { id: 'p1', name: 'Player 1', foundParts: ['drill', 'turbo'], openedChests: ['hilltop'], finishedLevels: ['green-hills'] };
    for (const build of [demoBuild(), TWO_CANNON_FLYER]) {
      const profile = sanitiseProfile({ ...saved, build }, 'p1');
      expect(profile.build).toEqual(build);
      expect(profile.foundParts).toEqual(['drill', 'turbo']);
    }
  });

  it('is refused by the server until its chest is open', async () => {
    const harness = await makeServer();
    const device = harness.device();
    await device.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    const saved = async () => {
      await device.say({ t: 'build', build: walker });
      await device.say({ t: 'hello', profile: 'p1', device: 'ipad' });
      return bodyOf(device.last('profile')!.profile.build);
    };
    expect(await saved()).toBe('car');
    await device.say({ t: 'openChest', chestId: 'walker-chest' });
    expect(device.last('collection')).toMatchObject({ found: 'walker', collection: { foundParts: ['walker'] } });
    expect(await saved()).toBe('walker');
  });
});
