/** Bouncy wheels (LEVELS.md): Giant's Playroom's prize. "Bounce higher the further you fall." */
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { MOUNT_IDS, PARTS, STARTER_PARTS, type PartId } from '../../shared/parts.ts';
import { canFit, canLeaveGarage, fit, mountsFor, sanitiseBuild, switchBody } from '../../shared/rules/build.ts';
import { emptyCollection, openChest, ownedParts, sanitiseCollection } from '../../shared/rules/collection.ts';
import { buildStats } from '../../shared/rules/stats.ts';
import { ExploreRun } from '../../shared/sim/exploreRun.ts';
import type { Surface } from '../../shared/sim/physicsWorld.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { CHESTS } from '../../shared/level/chests.ts';
import { LevelBuilder } from '../../shared/level/builder.ts';
import { JUMP, ramp } from '../../shared/level/features.ts';
import { bare, flatGround, heavyOneEngine, makeRig, slopeGround, starterFull, type Point, type Rig } from '../support/physicsHarness.ts';

type Axles = { rear?: PartId; front?: PartId };
const withBalls = (build: Build, { rear = 'ball', front = 'ball' }: Axles = {}): Build => ({
  parts: { ...build.parts, rearAxle: rear, frontAxle: front },
  springs: { ...build.springs },
});
const ballCar = withBalls(starterFull);
const heavyBalls = withBalls(heavyOneEngine);
const sprung: Build = { ...ballCar, springs: { rearAxle: true, frontAxle: true } };
/** Everything heavy at one end. */
const noseHeavy = withBalls({ parts: { bonnet: 'engine', nose: 'drill', cabinRoof: 'cannon' }, springs: {} });
const tailHeavy = withBalls({ parts: { rearDeck: 'engine', back: 'booster', cabinRoof: 'engine' }, springs: {} });
const owned = new Set<PartId>([...STARTER_PARTS, 'ball', 'spring']);

/** How high the car's middle stands on flat ground. */
function restHeight(build: Build): number {
  const rig = makeRig(build, flatGround());
  rig.run(2);
  return rig.car.pose().y;
}

const tiltOf = (rig: Rig) => Math.abs(Math.atan2(Math.sin(rig.car.pose().angle), Math.cos(rig.car.pose().angle)));

interface Dropped {
  /** The top of each bounce above where the car stands, metres. */
  peaks: number[];
  worstTilt: number;
  rig: Rig;
}

/** Lets the car fall `metres` onto flat ground and watches it for 8 s. */
function drop(build: Build, metres: number, { hop = false, tuning = defaultTuning(), surface }: { hop?: boolean; tuning?: ReturnType<typeof defaultTuning>; surface?: Surface } = {}): Dropped {
  const rest = restHeight(build);
  const rig = makeRig(build, flatGround(), { x: 0, y: rest + metres }, tuning, surface);
  const peaks: number[] = [];
  let worstTilt = 0;
  let rising = false;
  rig.run(8, { hop }, () => {
    const { y, vy } = rig.car.pose();
    worstTilt = Math.max(worstTilt, tiltOf(rig));
    if (rising && vy <= 0 && y - rest > 0.1) peaks.push(y - rest);
    rising = vy > 0;
  });
  return { peaks, worstTilt, rig };
}

const firstBounce = (build: Build, metres: number) => drop(build, metres).peaks[0] ?? 0;

describe('fitting bouncy wheels', () => {
  it('are found in a chest, and go on an axle and nowhere else', () => {
    expect(PARTS.ball.source).toBe('chest');
    expect(mountsFor('ball', bare)).toEqual(['rearAxle', 'frontAxle']);
    for (const mount of MOUNT_IDS.filter((m) => m !== 'rearAxle' && m !== 'frontAxle')) expect(canFit('ball', mount, bare)).toBe(false);
  });

  it('swap with a wheel, count as one for leaving the garage, and take a spring', () => {
    expect(canLeaveGarage(withBalls(bare))).toEqual({ ok: true });
    const withSpring = fit(fit(bare, 'ball', 'frontAxle'), 'spring', 'frontAxle');
    expect(withSpring.springs.frontAxle).toBe(true);
    expect(fit(withSpring, 'wheel', 'frontAxle').springs.frontAxle).toBe(true);
  });

  it('are kept in a saved build only by a player who found them', () => {
    expect(sanitiseBuild(ballCar, owned).parts.rearAxle).toBe('ball');
    expect(sanitiseBuild(ballCar, new Set(STARTER_PARTS)).parts.rearAxle).toBeUndefined();
  });

  it('show the same speed in the garage as wheels', () => {
    expect(buildStats(ballCar, defaultTuning())).toEqual(buildStats(starterFull, defaultTuning()));
  });
});

describe('winning bouncy wheels', () => {
  const chest = CHESTS.find(({ part }) => part === 'ball')!;

  it('happens once, and they are kept when the save is read again', () => {
    const won = openChest(emptyCollection(), chest.id);
    expect(won.kind).toBe('found');
    const again = openChest(won.collection, chest.id);
    expect(again.kind).toBe('alreadyOpen');
    expect(again.collection.foundParts).toEqual(['ball']);
    const saved = sanitiseCollection(JSON.parse(JSON.stringify(won.collection)));
    expect(ownedParts(saved).has('ball')).toBe(true);
  });

  it('a save from before they existed still loads, without them', () => {
    const old = { foundParts: ['drill', 'saw'], openedChests: ['hilltop', 'treehouse'], finishedLevels: ['green-hills'] };
    expect(sanitiseCollection(old)).toEqual({ ...old, foundPieces: [], openedCaches: [], goal: null, ammoParts: {}, charges: {}, ammo: {} });
    expect(ownedParts(sanitiseCollection(old)).has('ball')).toBe(false);
  });
});

describe('bouncing', () => {
  it.each([['the starter build', ballCar], ['the heavy build', heavyBalls]])('goes higher the further it fell, up to a limit: %s', (_name, build) => {
    const [one, two, four, eight, sixteen] = [1, 2, 4, 8, 16].map((metres) => firstBounce(build, metres));
    expect(one).toBeGreaterThan(0.15);
    expect(two).toBeGreaterThan(one! + 0.3);
    expect(four).toBeGreaterThan(two! + 0.8);
    expect(eight).toBeGreaterThan(four! + 0.8);
    expect(eight).toBeLessThan(defaultTuning().bounceMaxM);
    expect(sixteen).toBeCloseTo(eight!, 1);
  });

  it('dies away: each bounce is about half the last or less, and then the car stands still', () => {
    const { peaks, rig } = drop(ballCar, 8);
    expect(peaks.length).toBeGreaterThanOrEqual(3);
    expect(peaks.length).toBeLessThanOrEqual(4);
    peaks.slice(1).forEach((peak, i) => expect(peak).toBeLessThan(peaks[i]! * 0.55));
    expect(Math.abs(rig.car.pose().vy)).toBeLessThan(0.05);
    expect(Math.abs(rig.car.pose().vx)).toBeLessThan(0.05);
  });

  it('is more than ordinary wheels do, and half as much with only one', () => {
    const both = firstBounce(ballCar, 4);
    expect(firstBounce(starterFull, 4)).toBeLessThan(0.2);
    for (const one of [{ rear: 'wheel' }, { front: 'wheel' }] as const) {
      const single = firstBounce(withBalls(starterFull, one), 4);
      expect(single).toBeGreaterThan(both * 0.3);
      expect(single).toBeLessThan(both * 0.6);
    }
  });

  it('is exactly the same every time', () => {
    expect(drop(heavyBalls, 5).rig.car.pose()).toEqual(drop(heavyBalls, 5).rig.car.pose());
  });

  it('starts afresh when the car is put somewhere else in the middle of a fall', () => {
    const rest = restHeight(ballCar);
    const rig = makeRig(ballCar, flatGround(), { x: 0, y: rest + 8 });
    rig.run(1.1);
    rig.car.placeAt({ x: 5, y: rest });
    let highest = 0;
    rig.run(2, {}, () => void (highest = Math.max(highest, rig.car.pose().y - rest)));
    expect(highest).toBeLessThan(0.1);
  });
});

describe('a bounce never tips the car', () => {
  const builds: [string, Build][] = [
    ['starter', ballCar],
    ['heavy', heavyBalls],
    ['nose heavy', noseHeavy],
    ['tail heavy', tailHeavy],
    ['ball behind, wheel in front', withBalls(starterFull, { front: 'wheel' })],
    ['wheel behind, ball in front', withBalls(heavyOneEngine, { rear: 'wheel' })],
    ['ball and big spiked wheel', withBalls(tailHeavy, { front: 'spikes' })],
    ['ball and hover pad', withBalls(noseHeavy, { rear: 'hover' })],
  ];

  it.each(builds)('landing level: %s', (_name, build) => {
    for (const metres of [1, 4, 12]) expect(drop(build, metres).worstTilt, `${metres} m`).toBeLessThan(0.2);
  });

  it.each(builds)('landing nose down or tail down at speed, with a button held: %s', (_name, build) => {
    for (const lean of [-0.6, 0.6]) {
      for (const controls of [{}, { right: true }, { left: true }]) {
        const rig = makeRig(build, flatGround(-300, 300), { x: 0, y: 7 });
        for (const body of rig.car.bodies()) body.setLinearVelocity({ x: 12, y: 0 });
        rig.car.chassis.setAngle(lean);
        let worst = 0;
        rig.run(8, controls, () => void (worst = Math.max(worst, tiltOf(rig))));
        expect(worst, `${lean} ${JSON.stringify(controls)}`).toBeLessThan(Math.PI / 2);
      }
    }
  });
});

describe('steering between bounces', () => {
  it('holding a button leans the car only a little, so it lands flat enough to bounce again', () => {
    const rest = restHeight(ballCar);
    const rig = makeRig(ballCar, flatGround(-300, 300), { x: 0, y: rest + 6 });
    let bounced = false;
    let worst = 0;
    rig.run(1.05);
    rig.run(5, { right: true }, () => {
      bounced ||= rig.car.pose().vy > 1;
      if (bounced) worst = Math.max(worst, tiltOf(rig));
    });
    expect(bounced).toBe(true);
    expect(worst).toBeLessThan((20 * Math.PI) / 180);
    expect(rig.car.pose().vx).toBeGreaterThan(8);
  });
});

describe('driving on bouncy wheels', () => {
  function secondsToCross(build: Build, metres = 40): number {
    const rig = makeRig(build, flatGround());
    rig.run(1);
    let crossed = Infinity;
    rig.run(20, { right: true }, (t) => {
      if (rig.car.pose().x < metres) return false;
      crossed = t - 1;
      return true;
    });
    return crossed;
  }

  it('is as quick as on wheels, and as good at hills', () => {
    const wheels = secondsToCross(starterFull);
    expect(secondsToCross(ballCar)).toBeGreaterThan(wheels * 0.95);
    expect(secondsToCross(ballCar)).toBeLessThan(wheels * 1.05);
    const climbed = (build: Build) => {
      const rig = makeRig(build, slopeGround(25, 2));
      rig.run(1);
      rig.run(6, { right: true });
      return rig.car.pose().y;
    };
    expect(climbed(ballCar)).toBeGreaterThan(climbed(starterFull) * 0.9);
  });

  it('never leaves flat ground', () => {
    const rig = makeRig(ballCar, flatGround());
    rig.run(2);
    const rest = rig.car.pose().y;
    let highest = 0;
    for (const controls of [{ right: true }, { left: true }, {}, { right: true, boost: true }]) {
      rig.run(2, controls, () => void (highest = Math.max(highest, rig.car.pose().y - rest)));
    }
    expect(highest).toBeLessThan(0.1);
  });

  /** The highest the car's middle gets above the ground's own highest point on a stretch, driving flat out. */
  function highest(build: Build, ground: Point[], seconds = 8): number {
    const rig = makeRig(build, ground);
    rig.run(1);
    let top = 0;
    rig.run(seconds, { right: true }, () => void (top = Math.max(top, rig.car.pose().y)));
    return top;
  }

  it('takes bumps, and the foot of a hill at full speed, as wheels do', () => {
    const bumps: Point[] = [[-30, 0], [20, 0]];
    for (let x = 20; x < 100; x += 4) bumps.push([x + 2, 0.3], [x + 4, 0]);
    bumps.push([300, 0]);
    expect(highest(ballCar, bumps)).toBeLessThan(highest(starterFull, bumps) + 0.3);
    const kerb: Point[] = [[-30, 0], [40, 0], [48, 3.7], [300, 3.7]];
    expect(highest(ballCar, kerb)).toBeLessThan(highest(starterFull, kerb) + 0.5);
  });

  it("doesn't bounce off a wall", () => {
    const wall: Point[] = [[-30, 0], [40, 0], [40, 10], [80, 10]];
    expect(highest(ballCar, wall)).toBeLessThan(highest(starterFull, wall) + 0.5);
  });

  it("can't bounce or hop up out of a booster gap", () => {
    const lip = JUMP.lowerRoadDrop;
    const { points } = ramp(20, lip);
    const [lipX, lipY] = points[points.length - 1]!;
    const far = lipX + JUMP.gapWidth;
    const gap: Point[] = [[-40, lip], [20, lip], ...points, [lipX, lipY - lip], [far, lipY - lip], [far, lipY], [far + 100, lipY]];
    for (const [build, hop] of [[ballCar, false], [sprung, true]] as const) {
      const rig = makeRig(build, gap, { x: lipX + 6, y: lipY + 6 });
      rig.run(12, { right: true, hop });
      expect(rig.car.pose().x, `hop ${hop}`).toBeLessThan(far);
    }
  });
});

describe('hop and bounce together', () => {
  const hopLimit = defaultTuning().bounceHopMaxM;

  it('holding Hop on landing adds a hop to the bounce, up to a limit', () => {
    const plain = drop(sprung, 2).peaks[0]!;
    const hopped = drop(sprung, 2, { hop: true }).peaks[0]!;
    expect(hopped).toBeGreaterThan(plain + 1);
    for (const metres of [2, 4, 8, 16]) {
      for (const peak of drop(sprung, metres, { hop: true }).peaks) expect(peak).toBeLessThan(hopLimit);
    }
  });

  it('does nothing without a spring', () => {
    expect(drop(ballCar, 4, { hop: true }).peaks).toEqual(drop(ballCar, 4).peaks);
  });

  it('hammering Hop is never more than the limit, whenever the presses come', () => {
    const rest = restHeight(sprung);
    for (let every = 2; every <= 9; every++) {
      const rig = makeRig(sprung, flatGround(), { x: 0, y: rest + 8 });
      let steps = 0;
      let landed = false;
      let highest = 0;
      rig.run(8, {}, () => {
        rig.car.setControls({ ...NO_CONTROLS, hop: Math.floor(steps++ / every) % 2 === 0 });
        landed ||= rig.car.pose().y < rest + 0.1;
        if (landed) highest = Math.max(highest, rig.car.pose().y - rest);
      });
      expect(highest, `every ${every} steps`).toBeLessThan(hopLimit + 0.2);
    }
  });

  it('a hop from standing is the same as on wheels', () => {
    const hopped = (build: Build) => {
      const rest = restHeight(build);
      const rig = makeRig(build, flatGround(), { x: 0, y: rest });
      rig.run(1);
      let highest = 0;
      rig.run(0.9, { hop: true }, () => void (highest = Math.max(highest, rig.car.pose().y - rest)));
      return highest;
    };
    expect(hopped(sprung)).toBeCloseTo(hopped({ ...starterFull, springs: sprung.springs }), 1);
  });
});

describe('bouncing in unusual places', () => {
  it('on the moon: the same limits in metres, and it still settles', () => {
    const tuning = { ...defaultTuning(), gravity: 3.5, airTiltMaxDegrees: 12 };
    const { peaks, worstTilt } = drop(ballCar, 6, { tuning });
    expect(peaks[0]).toBeGreaterThan(1);
    expect(peaks[0]).toBeLessThan(tuning.bounceMaxM);
    expect(worstTilt).toBeLessThan(0.3);
    // A hop alone goes 5.1 m there; a bounce doesn't add to that.
    for (const peak of drop(sprung, 6, { tuning, hop: true }).peaks) expect(peak).toBeLessThan(5.5);
  });

  it.each(['ice', 'sand', 'snow', 'sinking'] as const)('on %s it bounces as anywhere else', (surface) => {
    const { peaks, worstTilt } = drop(ballCar, 4, { surface });
    expect(peaks[0]).toBeCloseTo(firstBounce(ballCar, 4), 0);
    expect(worstTilt).toBeLessThan(0.2);
  });

  it('landing on a downhill is soft, and never throws the car backwards', () => {
    const rig = makeRig(ballCar, [[-30, 0], [10, 0], [200, -90]]);
    rig.run(1);
    let slowest = Infinity;
    rig.run(6, { right: true }, (t) => {
      if (t > 4) slowest = Math.min(slowest, rig.car.pose().vx);
      expect(tiltOf(rig)).toBeLessThan(Math.PI / 2);
    });
    expect(slowest).toBeGreaterThan(5);
  });

  it('on a swaying rope bridge it bounces, stays on, and settles', () => {
    const b = new LevelBuilder('whispering-woods', -12, 0, 'grass');
    b.road([[20, 0]]).flag('start', 0);
    b.valley(16, 0, 6);
    b.bridge({ id: 'test', from: [20, 0], to: [36, 0] }).water({ id: 'pool', from: 20, to: 36, y: -3 });
    b.road([[80, 0]]).finish(6);
    const run = new ExploreRun(heavyBalls, b.build(), defaultTuning(), 'me');
    run.car.placeAt({ x: 28, y: 6 });
    const heights: number[] = [];
    for (let i = 0; i < 60 * 10; i++) {
      expect(run.step(NO_CONTROLS, 1 / 60).some((e) => e.type === 'splashed')).toBe(false);
      heights.push(run.car.pose().y);
    }
    const late = heights.slice(60 * 8);
    expect(Math.max(...late) - Math.min(...late)).toBeLessThan(0.3);
  });

  it('a helicopter or walking robot has no axles for them', () => {
    for (const body of ['helicopter', 'walker'] as const) {
      const other = switchBody(ballCar, body);
      expect(mountsFor('ball', other)).toEqual([]);
      const rig = makeRig(other, flatGround(), { x: 0, y: 4 });
      rig.run(2);
      expect(rig.car.pose().wheels).toEqual([]);
    }
  });
});
