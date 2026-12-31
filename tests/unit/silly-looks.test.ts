/**
 * The silly weapons on screen: what moves when they fire, their shots, and
 * what they do to every kind of robot. A place or size that isn't a real
 * number draws nothing and says nothing, so everything is checked for that,
 * with Reduce Motion on as well.
 */
import { Container, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { bodySpan, tumble } from '../../client/src/render/trickView.ts';
import { RobotRig } from '../../client/src/render/robotRig.ts';
import { RobotView } from '../../client/src/render/robotView.ts';
import { SillyGun, armSwing, type Tether } from '../../client/src/render/sillyGun.ts';
import { hanging, zigzag } from '../../client/src/render/sillyLines.ts';
import { SillyView, duckLit, ringAt, tetherFor } from '../../client/src/render/sillyView.ts';
import type { TextureSet } from '../../client/src/render/textures.ts';
import { VehicleView } from '../../client/src/render/vehicleView.ts';
import type { Build } from '../../shared/build.ts';
import { createPhysicsWorld } from '../../shared/sim/physicsWorld.ts';
import { FLYING_KINDS, ROBOTS, TRICKS, TRICK_IDS, TRICK_SECONDS, type Robot, type RobotKind, type TrickId } from '../../shared/sim/robots/index.ts';
import { SILLY_IDS, type SillyId, type SillyShot } from '../../shared/sim/silly/index.ts';
import { Vehicle } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';

class AnyArt extends Map<string, Texture> {
  override get(): Texture {
    return Texture.WHITE;
  }
}
const art: TextureSet = new AnyArt();
const TUNING = defaultTuning();
const DT = 1 / 60;
const KINDS = Object.keys(ROBOTS) as RobotKind[];

function expectRealNumbers(container: Container): void {
  const { x, y, rotation, alpha, scale } = container;
  for (const n of [x, y, rotation, alpha, scale.x, scale.y]) expect(Number.isFinite(n)).toBe(true);
  for (const child of container.children) expectRealNumbers(child);
}

const shot = (kind: SillyId, changes: Partial<SillyShot> = {}): SillyShot => ({ kind, x: 3, y: 2, vx: 12, vy: 1, age: 0.2, fromX: 0, fromY: 1, n: 0, target: null, ...changes });
const tether = (kind: SillyId, x: number, y = 1): Tether => ({ kind, x, y, out: false });
const gunOf = (kind: SillyId, calm = false) => new SillyGun(kind, { x: 100, y: 50, w: 120, h: 100 }, art, calm);
/** How many pictures are showing. */
const showing = (view: SillyView) => view.root.children[1]!.children.filter((sprite) => sprite.visible).length;

describe('a silly weapon on a vehicle', () => {
  it.each(SILLY_IDS)('%s aims all round and fires, calm or not', (kind) => {
    for (const calm of [true, false]) {
      const gun = gunOf(kind, calm);
      for (let i = 0; i < 90; i++) {
        gun.aim((i / 90) * Math.PI * 2);
        if (i === 10) gun.fire();
        gun.update(DT, { x: 0, y: 0 });
        expectRealNumbers(gun.root);
      }
    }
  });

  it('that stands upright faces the other way to shoot backwards; one with a barrel only turns that', () => {
    const facing = (kind: SillyId) => {
      const gun = gunOf(kind);
      gun.aim(Math.PI);
      gun.update(DT, { x: 0, y: 0 });
      return Math.sign(gun.root.scale.x);
    };
    for (const kind of ['banana', 'pie', 'boombox'] as const) expect(facing(kind), kind).toBe(-1);
    for (const kind of ['snowman', 'plunger', 'bubble', 'popcorn', 'slime', 'punch', 'quack'] as const) expect(facing(kind), kind).toBe(1);
  });

  it('is as it was once it has finished firing', () => {
    for (const kind of SILLY_IDS) {
      const gun = gunOf(kind);
      gun.fire();
      for (let i = 0; i < 120; i++) gun.update(DT, { x: 0, y: 0 });
      expect([gun.root.scale.x, gun.root.scale.y, gun.root.rotation], kind).toEqual([1, 1, 0]);
    }
  });

  it("the pie thrower's arm goes over and comes all the way back", () => {
    expect(armSwing(0)).toBe(0);
    expect(armSwing(0.1)).toBeGreaterThan(Math.PI / 2);
    expect(armSwing(5)).toBe(0);
  });

  it('is found by where its shot came from, with two of a kind on one car', () => {
    const build: Build = { parts: { middle: 'cabin', cabinRoof: 'pie', bonnet: 'pie', rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
    const view = new VehicleView(build, art, true);
    view.update(new Vehicle(createPhysicsWorld(TUNING), build, { x: 20, y: 1 }, TUNING, 'mine', -1).pose(), DT);
    const [back, front] = [view.gunNear('pie', { x: 0, y: 1 })!.gun, view.gunNear('pie', { x: 40, y: 1 })!.gun];
    expect(back).not.toBe(front);
    expect(back.at.x).toBeLessThan(front.at.x);
    expect(view.gunNear('snowman', { x: 20, y: 1 })).toBeNull();
  });
});

describe('what the silly weapons fire', () => {
  it.each(SILLY_IDS)('%s is drawn flying, hitting and ending, calm or not', (kind) => {
    for (const calm of [true, false]) {
      const view = new SillyView(art, calm);
      const tethers = [tether(kind, 0)];
      view.update([shot(kind), shot(kind, { vx: -9, turned: true, power: 0.3, n: 3 }), shot(kind, { vx: 0, vy: 0, x: 0, y: 1, age: 0 })], DT, tethers);
      expectRealNumbers(view.root);
      view.hit(kind, 3, 2, 0.5);
      view.ended(kind, 3, 2);
      for (let i = 0; i < 60; i++) {
        view.update([], DT, tethers);
        expectRealNumbers(view.root);
      }
      expect(showing(view)).toBe(0);
    }
  });

  it('uses the same pictures again and again', () => {
    const view = new SillyView(art, false);
    const forty = Array.from({ length: 40 }, (_, n) => shot('popcorn', { n }));
    for (let i = 0; i < 100; i++) view.update(forty, DT);
    expect(view.root.children[1]!.children).toHaveLength(40);
  });

  it('a glove on its spring is gone from the weapon until it is back', () => {
    const view = new SillyView(art, false);
    const mine = tether('punch', 0);
    view.update([shot('punch')], DT, [mine]);
    expect(mine.out).toBe(true);
    view.update([], DT, [mine]);
    expect(mine.out).toBe(false);
  });

  it("a plunger's rope goes to the launcher that fired it", () => {
    const [mine, theirs] = [tether('plunger', 0), tether('plunger', 4)];
    expect(tetherFor([mine, theirs, tether('punch', 3)], 'plunger', { x: 3, y: 1 })).toBe(theirs);
    expect(tetherFor([mine], 'plunger', { x: 40, y: 1 })).toBeNull();
  });

  it('the ring spreads and then stays that big', () => {
    expect(ringAt(0)).toBe(0);
    expect(ringAt(0.2)).toBeGreaterThan(ringAt(0.1));
    expect(ringAt(9)).toBe(ringAt(5));
  });

  it("a duck's light never flashes more than three times in any second", () => {
    const step = 0.01;
    const lit = Array.from({ length: 1500 }, (_, i) => duckLit(i * step));
    const flashes = lit.flatMap((on, i) => (on && !lit[i - 1] ? [i * step] : []));
    for (const from of flashes) expect(flashes.filter((t) => t >= from && t < from + 1).length).toBeLessThanOrEqual(3);
  });

  it('a rope and a spring go from one end to the other', () => {
    const [from, to] = [{ x: 1, y: 2 }, { x: 5, y: -1 }];
    for (const points of [hanging(from, to, 0.3), zigzag(from, to, 0.2)]) {
      expect(points.slice(0, 2)).toEqual([1, 2]);
      expect(points.slice(-2)).toEqual([5, -1]);
    }
    expect(zigzag(from, from, 0.2).every(Number.isFinite)).toBe(true);
  });
});

function tricked(kind: RobotKind, trick: TrickId): Robot {
  return {
    id: kind, kind, x: 10, y: 2, lift: 0, health: 10, maxHealth: 10, target: null, state: kind === 'moltworm' ? 'stunned' : 'awake', facing: -1, homeX: 10, homeY: 2,
    timer: 1, cooldown: 0, recoil: 0, open: kind === 'moltworm' ? 1 : 0, touchRearm: 0, fromX: 8, toX: 10, shots: 0, leapHeight: 3, leapHit: false,
    leaping: false, hopping: false, holding: false, wiggles: 0, lastSteer: 0, heldDamage: 0, gripped: 0, trick, trickTime: TRICK_SECONDS[trick], trickWay: 1, trickRest: 0,
  };
}

describe.each(TRICK_IDS)('a robot that is %s', (trick) => {
  it.each(KINDS)('%s is drawn from start to finish, calm or not', (kind) => {
    for (const calm of [true, false]) {
      const view = new RobotView(art, calm);
      const robot = tricked(kind, trick);
      for (; robot.trickTime > 0; robot.trickTime -= 0.05) {
        view.update({ robots: [robot], rockets: [], bullets: [], pickups: [] }, 0.05, undefined, [tether('plunger', 14)]);
        expectRealNumbers(view.root);
      }
    }
  });
});

describe('where a trick is drawn', () => {
  it.each(KINDS)('%s has its top above its bottom, and only a flyer is off the ground', (kind) => {
    const { bottom, middle, top } = bodySpan(tricked(kind, 'bubbled'), new RobotRig(kind, art, 0).height);
    expect(bottom).toBeLessThan(middle);
    expect(middle).toBeLessThan(top);
    expect(bottom > 0).toBe(FLYING_KINDS.includes(kind));
  });

  it('a punched robot goes twice head over heels, and only leans with Reduce Motion on', () => {
    const at = (gone: number, calm: boolean) => tumble(TRICK_SECONDS.flung - gone, calm);
    expect(at(TRICKS.flingSeconds * 0.99, false)).toBeGreaterThan(Math.PI * 3.9);
    for (const gone of [0, 0.3, 0.7, 1.2]) expect(at(gone, true)).toBeLessThan(1);
  });
});
