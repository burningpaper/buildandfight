/**
 * Running out (Stage 148): what a shot takes, what an empty weapon does, and
 * the pop-gun, which is there so that nobody is ever stuck at a fence.
 */
import { describe, expect, it } from 'vitest';
import { CHARGE_SHOTS } from '../../shared/ammo.ts';
import type { Build } from '../../shared/build.ts';
import { LEVEL_DATA } from '../../shared/level/registry.ts';
import { MOUNT_ACCEPTS, type GunId, type MountId } from '../../shared/parts.ts';
import { WEAPON_IDS, type WeaponId } from '../../shared/pieces.ts';
import { switchBody } from '../../shared/rules/build.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { CORK_POWER } from '../../shared/sim/popGun.ts';
import { Tanks } from '../../shared/sim/tanks.ts';
import type { Target } from '../../shared/sim/turrets.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { brawler } from '../support/pilots.ts';
import { play, STEP } from '../support/play.ts';

const HOLD: RunControls = { ...NO_CONTROLS, fire: true };
const level = { ...LEVEL_DATA.get('green-hills')!, robots: [], fights: undefined };
const car = (parts: Build['parts']): Build => ({ parts: { middle: 'cabin', rearAxle: 'wheel', frontAxle: 'wheel', ...parts }, springs: {} });
const ammo = (left: number, ...weapons: WeaponId[]) => Object.fromEntries(weapons.map((weapon) => [weapon, { made: 1, reloads: 0, left }]));
const runWith = (build: Build, tanks?: Tanks) => new ExploreRun(build, level, defaultTuning(), 'me', 0, [], [], 1, 'hard', tanks);
const shotsIn = (events: ExploreEvent[]) => events.filter((e) => ['fired', 'beamFired', 'rocketLaunched', 'sillyFired'].includes(e.type));

/** The most of this weapon people fit: two, or one where there's only one place for it. */
function usual(weapon: WeaponId): Build {
  const places = (Object.keys(MOUNT_ACCEPTS) as MountId[]).filter((mount) => mount !== 'middle' && MOUNT_ACCEPTS[mount].includes(weapon)).slice(0, 2);
  return car(Object.fromEntries(places.map((mount) => [mount, weapon])));
}

describe('a charge', () => {
  it.each(WEAPON_IDS)('of %s is half a level of firing, for the most that are usually fitted', (weapon) => {
    const run = runWith(usual(weapon), new Tanks(ammo(1, weapon)));
    const seconds = (limit: number) => {
      let t = 0;
      while (t < limit && !play(run, () => HOLD, 1).events.some((e) => e.type === 'ranOut')) t++;
      return t;
    };
    const lasted = seconds(120);
    expect(lasted).toBeGreaterThanOrEqual(70);
    expect(lasted).toBeLessThanOrEqual(90);
  });

  it('is shared by two of the same weapon', () => {
    const left = (build: Build) => {
      const run = runWith(build, new Tanks(ammo(1, 'pie')));
      play(run, () => HOLD, 30);
      return 1 - run.guns.tanks.leftIn('pie')!;
    };
    expect(left(car({ bonnet: 'pie', cabinRoof: 'pie' })) / left(car({ bonnet: 'pie' }))).toBeCloseTo(2, 0);
  });

  it('is used by how strong the shots are, so mashing the button costs what its damage is worth', () => {
    const run = runWith(car({ bonnet: 'launcher' }), new Tanks(ammo(1, 'launcher')));
    let power = 0;
    for (let i = 0; i < 300; i++) {
      for (const e of run.step({ ...NO_CONTROLS, fireTapped: i % 6 === 0 }, STEP)) if (e.type === 'rocketLaunched') power += e.power ?? 1;
    }
    expect(power).toBeGreaterThan(1);
    expect(1 - run.guns.tanks.leftIn('launcher')!).toBeCloseTo(power / CHARGE_SHOTS.launcher, 5);
  });

  it('is never used by the cannon, nor in a run that was told nothing', () => {
    expect(new Tanks(ammo(0, 'pie')).isEmpty('cannon')).toBe(false);
    const run = runWith(car({ bonnet: 'pie' }));
    expect(play(run, () => HOLD, 120).events.some((e) => e.type === 'ranOut')).toBe(false);
  });
});

describe('an empty weapon', () => {
  it('says so once, and fires no more, held or tapped', () => {
    const run = runWith(car({ bonnet: 'pie', cabinRoof: 'cannon' }), new Tanks(ammo(0.01, 'pie')));
    const first = play(run, () => HOLD, 10).events;
    expect(first.filter((e) => e.type === 'ranOut')).toEqual([{ type: 'ranOut', weapon: 'pie' }]);
    const after = [...play(run, () => HOLD, 5).events, ...play(run, () => ({ ...NO_CONTROLS, fireTapped: true }), 2).events];
    expect(after.some((e) => e.type === 'ranOut' || e.type === 'sillyFired')).toBe(false);
    expect(after.some((e) => e.type === 'fired')).toBe(true);
  });

  it('a tap goes to the one that can still fire', () => {
    const run = runWith(car({ bonnet: 'pie', nose: 'slime' }), new Tanks({ ...ammo(0, 'pie'), ...ammo(1, 'slime') }));
    const shots = shotsIn(play(run, () => ({ ...NO_CONTROLS, fireTapped: true }), 1).events);
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.every((e) => e.type === 'sillyFired' && e.shot.kind === 'slime')).toBe(true);
    expect(run.guns.popGunAim).toBeNull();
  });

  it('is still empty after a wreck', () => {
    const run = runWith(car({ bonnet: 'pie' }), new Tanks(ammo(0, 'pie')));
    run.backToCheckpoint();
    expect(run.guns.tanks.isEmpty('pie')).toBe(true);
  });
});

describe('the pop-gun', () => {
  it('comes up when everything aboard is empty, and fires half-strength shells for ever', () => {
    const run = runWith(car({ bonnet: 'pie', nose: 'slime' }), new Tanks(ammo(0, 'pie', 'slime')));
    expect(run.guns.popGunAim).not.toBeNull();
    const shots = shotsIn(play(run, () => HOLD, 30).events);
    expect(shots.length).toBeGreaterThan(40);
    expect(shots.every((e) => e.type === 'fired' && e.power === CORK_POWER)).toBe(true);
  });

  it('hits what it aims at, from a car, a helicopter and a walker', () => {
    for (const body of ['car', 'helicopter', 'walker'] as const) {
      const run = runWith(switchBody(car({ bonnet: 'pie' }), body), new Tanks(ammo(0, 'pie')));
      const { x, y } = run.car.pose();
      const target: Target = { id: 'box', x: x + 9, y: y + 1, radius: 0.8, shellDamage: 10 };
      run.practiceTargets.push(target);
      const hits = play(run, () => HOLD, 4).events.filter((e) => e.type === 'shellHit');
      expect(hits.length, body).toBeGreaterThan(2);
      expect(hits[0], body).toMatchObject({ targetId: 'box', damage: 10 * CORK_POWER });
    }
  });

  it('stays away from a vehicle with a cannon, and from one that never had a gun', () => {
    expect(runWith(car({ bonnet: 'pie', cabinRoof: 'cannon' }), new Tanks(ammo(0, 'pie'))).guns.popGunAim).toBeNull();
    expect(runWith(car({ nose: 'saw' }), new Tanks()).guns.popGunAim).toBeNull();
  });

  it('is there for somebody whose only weapon was ruined and is off the vehicle', () => {
    const run = runWith(car({}), new Tanks({}, true));
    expect(shotsIn(play(run, () => HOLD, 3).events).length).toBeGreaterThan(3);
  });

  it.each(['green-hills', 'dino-volcano', 'castle-siege'] as const)('is enough to get through the first fence of %s', (id) => {
    const weapon: GunId = 'pie';
    const run = new ExploreRun(car({ bonnet: weapon, cabinRoof: weapon, rearDeck: 'engine', back: 'booster', nose: 'armour' }), LEVEL_DATA.get(id)!, defaultTuning(), 'me', 0, [], [], 1, 'hard', new Tanks(ammo(0, weapon)));
    let opened = false;
    for (let t = 0; t < 240 && !opened; t++) opened = play(run, brawler, 1).events.some((e) => e.type === 'fenceOpened');
    expect(opened).toBe(true);
  });
});
