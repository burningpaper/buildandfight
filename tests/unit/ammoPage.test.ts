/** What the gauge and the Ammo page of the workbench say, and their pictures (Stage 149). */
import { describe, expect, it } from 'vitest';
import { ammoPartUrl, chargeUrl } from '../../client/src/ui/ammoArt.ts';
import { ammoGauge, gaugeHtml, gaugeWords } from '../../client/src/ui/ammoGauge.ts';
import { benchAmmo, reloadsLeft, weaponToLoad, weaponsToLoad } from '../../client/src/ui/ammoPageView.ts';
import { AMMO_PART_IDS, CHARGE_SHOTS, RELOADS, ammoPartsOf, freshAmmo, type WeaponAmmo } from '../../shared/ammo.ts';
import { WEAPONS, WEAPON_IDS, type WeaponId } from '../../shared/pieces.ts';
import { emptyCollection, type Collection } from '../../shared/rules/collection.ts';

const holding = (left: number, reloads = 0): WeaponAmmo => ({ made: 1, reloads, left });
/** Somebody who has built these, each this full. */
const owning = (ammo: Partial<Record<WeaponId, WeaponAmmo>>, more: Partial<Collection> = {}): Collection => {
  const built = Object.keys(ammo) as WeaponId[];
  return { ...emptyCollection(), foundParts: built, foundPieces: built.flatMap((id) => WEAPONS[id]), ammo, ...more };
};
const partsFor = (weapon: WeaponId, n = 1) => Object.fromEntries(ammoPartsOf(weapon).map((part) => [part, n]));

describe('the gauge', () => {
  it('goes from full, to low, to empty', () => {
    expect(ammoGauge('laser', freshAmmo())).toMatchObject({ share: 1, spare: 0, level: 'fine', last: false, label: `${CHARGE_SHOTS.laser} shots` });
    expect(ammoGauge('laser', holding(0.2))).toMatchObject({ share: 0.2, level: 'low', label: `${CHARGE_SHOTS.laser / 5} shots` });
    expect(ammoGauge('laser', holding(0.0001))).toMatchObject({ level: 'low', label: '1 shot' });
    expect(ammoGauge('laser', holding(0))).toMatchObject({ share: 0, level: 'empty', label: 'Empty' });
  });

  it('never fills past the end: what was loaded on top is shown over it', () => {
    expect(ammoGauge('laser', holding(1.5))).toMatchObject({ share: 1, spare: 0.5, label: `${CHARGE_SHOTS.laser * 1.5} shots` });
  });

  it('on its last charge has a colour of its own, and says so', () => {
    const last = ammoGauge('laser', holding(0.8, RELOADS));
    expect(last.last).toBe(true);
    expect(last.colour).not.toBe(ammoGauge('laser', holding(0.8)).colour);
    expect(gaugeWords(last)).toBe(`${CHARGE_SHOTS.laser * 0.8} shots left. Last ammo, then it's ruined`);
    expect(gaugeHtml(last)).toContain('is-last');
    expect(gaugeWords(ammoGauge('laser', holding(0)))).toBe('Empty');
  });
});

describe('a weapon on the Ammo page', () => {
  it("isn't there until it's built", () => {
    expect(benchAmmo(emptyCollection(), 'laser')).toBeNull();
    // It was ruined: what it had is remembered, but it's gone.
    expect(benchAmmo({ ...emptyCollection(), ammo: { laser: holding(0, RELOADS) } }, 'laser')).toBeNull();
  });

  it('says which parts to find, in words that read well', () => {
    const advice = (weapon: WeaponId, ammoParts = {}) => benchAmmo(owning({ [weapon]: holding(0) }, { ammoParts }), weapon)!.advice;
    expect(advice('laser')).toBe('Find a red ruby and a jar of sparks in the blue boxes.');
    expect(advice('laser', { 'laser-ammo-2': 2 })).toBe('Find a red ruby in the blue boxes.');
    expect(advice('snowman', { 'snowman-ammo-2': 1 })).toBe('Find snowballs in the blue boxes.');
  });

  it('goes from parts, to a charge, to a reload', () => {
    const parts = owning({ laser: holding(0) }, { ammoParts: partsFor('laser') });
    expect(benchAmmo(parts, 'laser')).toMatchObject({ next: 'make', canMake: true, canReload: false, advice: 'Make the ammo first!', charges: 0 });
    const charge = owning({ laser: holding(0) }, { charges: { laser: 1 } });
    expect(benchAmmo(charge, 'laser')).toMatchObject({ next: 'reload', canMake: false, canReload: true, advice: 'Ready to reload!', charges: 1 });
  });

  it("can't be reloaded when it's full, but ammo can be made for later", () => {
    const full = benchAmmo(owning({ laser: holding(1) }, { charges: { laser: 1 } }), 'laser')!;
    expect(full).toMatchObject({ next: null, canReload: false, advice: "It's full!", whyNotReload: "It's full!" });
    expect(benchAmmo(owning({ laser: holding(1) }, { ammoParts: partsFor('laser') }), 'laser')).toMatchObject({ next: 'make', advice: "It's full! Make some ammo for later." });
  });

  it("is worn out after five reloads, whatever there is to load", () => {
    const worn = benchAmmo(owning({ laser: holding(0.5, RELOADS) }, { charges: { laser: 2 }, ammoParts: partsFor('laser') }), 'laser')!;
    expect(worn).toMatchObject({ next: null, canReload: false, reloadsLeft: 0, canMake: true });
    expect(worn.advice).toMatch(/^Worn out: fire the last of it and it's ruined/);
    expect(reloadsLeft(worn)).toBe('No reloads left');
    expect(reloadsLeft(benchAmmo(owning({ laser: holding(1, RELOADS - 1) }), 'laser')!)).toBe('1 reload left');
  });
});

describe('the order of the list', () => {
  const mine = owning({ laser: holding(0.9), pie: holding(0.5), quack: holding(0) });

  it('has the weapons on the vehicle first', () => {
    expect(weaponsToLoad(mine, ['cannon', 'quack'])).toEqual(['quack', 'laser', 'pie']);
  });

  it('opens at an empty one that is aboard, then one to reload, then one to make ammo for, then the first', () => {
    expect(weaponToLoad({ ...mine, charges: { pie: 1 } }, ['quack'])).toBe('quack');
    expect(weaponToLoad({ ...mine, charges: { laser: 1, pie: 1 } }, ['laser'])).toBe('pie');
    expect(weaponToLoad({ ...mine, ammoParts: partsFor('pie') }, ['laser'])).toBe('pie');
    expect(weaponToLoad(mine, ['laser'])).toBe('laser');
    expect(weaponToLoad(emptyCollection(), ['cannon'])).toBeNull();
  });
});

describe('the pictures', () => {
  it('has one for every part, and no two the same', () => {
    expect(new Set(AMMO_PART_IDS.map(ammoPartUrl)).size).toBe(24);
  });

  it('has a charge for every weapon, each with its own label', () => {
    expect(new Set(WEAPON_IDS.map(chargeUrl)).size).toBe(WEAPON_IDS.length);
    for (const id of WEAPON_IDS) expect(decodeURIComponent(chargeUrl(id)), id).toContain('<svg x="19"');
  });
});
