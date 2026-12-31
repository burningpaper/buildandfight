/** Each vehicle keeps its own parts, springs and paint (Stage 126). */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProfileStore } from '../../server/profileStore.ts';
import { BODIES, bodyOf, demoBuild, emptyBuild, type Build } from '../../shared/build.ts';
import { repaint } from '../../shared/paint.ts';
import { PART_IDS, STARTER_PARTS, type PrizeId } from '../../shared/parts.ts';
import { defaultProfile, sanitiseProfile, startedOver } from '../../shared/profile.ts';
import { canLeaveGarage, fit, mountsFor, remove, sanitiseBuild, stripParts, switchBody, tapMount } from '../../shared/rules/build.ts';
import { buildFor, firstBuild, newGarage, sameBuild, sanitiseGarage, withBuild } from '../../shared/rules/builds.ts';
import { makeServer } from '../support/fakeServer.ts';

const all = new Set<PrizeId>([...PART_IDS, 'walker']);
const noWalker = new Set<PrizeId>(PART_IDS);
const monsterCar = fit(fit(fit(demoBuild(), 'monster', 'rearAxle'), 'monster', 'frontAxle'), 'spring', 'rearAxle');
const throughJson = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));

describe('a garage', () => {
  it('starts every vehicle ready to go, with parts everybody has', () => {
    for (const body of BODIES) {
      const build = buildFor(newGarage(), body);
      expect(bodyOf(build)).toBe(body);
      expect(canLeaveGarage(build)).toEqual({ ok: true });
      for (const part of Object.values(build.parts)) expect(STARTER_PARTS).toContain(part);
    }
  });

  it.each(BODIES)('changes nothing else when parts, springs or paint change on the %s', (body) => {
    const others = BODIES.filter((other) => other !== body);
    const start = sanitiseGarage({ build: monsterCar }, all);
    const before = others.map((other) => buildFor(start, other));
    const mine = buildFor(start, body);
    for (const changed of [fit(mine, 'wing', 'bonnet'), remove(mine, 'cabinRoof'), stripParts(mine), repaint(mine, 'body', 'pink'), { ...mine, springs: {} }]) {
      const after = withBuild(start, changed);
      expect(after.build).toBe(changed);
      expect(buildFor(after, body)).toEqual(changed);
      expect(others.map((other) => buildFor(after, other))).toEqual(before);
    }
  });

  it('knows two builds are the same whatever order they were put together in', () => {
    const one = fit(fit(demoBuild(), 'wing', 'bonnet'), 'drill', 'nose');
    const other = fit(fit(demoBuild(), 'drill', 'nose'), 'wing', 'bonnet');
    expect(sameBuild(one, other)).toBe(true);
    expect(sameBuild({ ...one, body: 'car' }, other)).toBe(true);
    for (const changed of [remove(one, 'nose'), repaint(one, 'parts', 'red'), fit(one, 'spring', 'rearAxle')]) expect(sameBuild(one, changed)).toBe(false);
    expect(sameBuild(firstBuild('helicopter'), firstBuild('walker'))).toBe(false);
  });
});

describe('a save from when all vehicles shared their parts', () => {
  const painted = repaint(monsterCar, 'body', 'pink');

  it('gives every vehicle those parts and that paint, as far as they fit', () => {
    const { build, builds } = sanitiseProfile({ foundParts: ['spring', 'monster', 'walker'], build: painted }, 'p1');
    expect(build).toEqual(painted);
    expect(builds).toEqual({ car: painted, helicopter: switchBody(painted, 'helicopter'), walker: switchBody(painted, 'walker') });
  });

  it('puts plain wheels on the car if they were last in something else', () => {
    const flyer = fit(switchBody(demoBuild(), 'helicopter'), 'turbo', 'rotor');
    const { build, builds } = sanitiseGarage({ build: flyer }, all);
    expect(build).toEqual(flyer);
    expect(builds.helicopter).toEqual(flyer);
    expect(builds.car!.parts).toMatchObject({ rearAxle: 'wheel', frontAxle: 'wheel' });
    expect(builds.walker!.parts.rotor).toBeUndefined();
  });

  it('leaves out a walker that has not been found, which starts from the first parts when it is', () => {
    const garage = sanitiseGarage({ build: monsterCar }, noWalker);
    expect(garage.builds.walker).toBeUndefined();
    expect(buildFor(garage, 'walker')).toEqual(firstBuild('walker'));
  });
});

describe('a garage in a save', () => {
  it('comes back exactly, whatever was built', () => {
    let seed = 1;
    const random = (most: number) => (seed = (seed * 48271) % 2147483647) % most;
    const anything = (start: Build): Build => {
      let build = start;
      for (let i = 0; i < 12; i++) {
        const part = PART_IDS[random(PART_IDS.length)]!;
        const mounts = mountsFor(part, build);
        if (mounts.length) build = tapMount(build, part, mounts[random(mounts.length)]!);
      }
      return build;
    };
    for (let i = 0; i < 500; i++) {
      let garage = newGarage();
      for (const body of BODIES) garage = withBuild(garage, anything(switchBody(emptyBuild(), body)));
      garage = withBuild(garage, garage.builds[BODIES[random(3)]!]!);
      expect(sanitiseGarage(throughJson(garage) as object, all)).toEqual(garage);
    }
  });

  it('is made safe: only known vehicles, and parts they own that fit', () => {
    const builds = {
      car: { parts: { nose: 'laser', middle: 'cabin', rotor: 'turbo' }, springs: { rearAxle: true } },
      helicopter: { body: 'car', parts: { rearAxle: 'wheel', middle: 'engine' } },
      walker: { body: 'walker', parts: { middle: 'engine' } },
      rocketship: { parts: { middle: 'engine' } },
    };
    const { build, builds: safe } = sanitiseGarage({ build: demoBuild(), builds }, new Set(STARTER_PARTS));
    expect(build).toEqual(demoBuild());
    expect(safe).toEqual({ car: demoBuild(), helicopter: { body: 'helicopter', parts: { middle: 'engine' }, springs: {} } });
  });

  it.each([null, 7, 'junk', [], { car: 'junk', helicopter: null }])('still has the vehicle in use if the rest is %j', (builds) => {
    const garage = sanitiseGarage({ build: monsterCar, builds }, all);
    expect(garage.build).toEqual(monsterCar);
    expect(garage.builds.car).toEqual(monsterCar);
    for (const body of BODIES) expect(canLeaveGarage(buildFor(garage, body))).toEqual({ ok: true });
  });
});

describe('on the server', () => {
  const heli = fit(firstBuild('helicopter'), 'wing', 'bonnet');
  const bareCar = remove(demoBuild(), 'cabinRoof');

  it('each vehicle is saved for itself, and the last one sent is in use', async () => {
    const { device, dir } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'build', build: bareCar, n: 1 });
    expect(ipad.last('buildSaved')).toEqual({ t: 'buildSaved', n: 1 });
    await ipad.say({ t: 'build', build: heli, n: 2 });
    expect(ipad.last('buildSaved')).toEqual({ t: 'buildSaved', n: 2 });
    const { build, builds } = await new ProfileStore(dir).load('p1');
    expect(build).toEqual(heli);
    expect(builds).toEqual({ car: bareCar, helicopter: heli });
    // Changed on disk already when it says so.
    expect((JSON.parse(await readFile(path.join(dir, 'p1.json'), 'utf8')) as { builds: unknown }).builds).toEqual({ car: bareCar, helicopter: heli });
  });

  it("a walker nobody has found can't replace the car, and isn't said to be saved", async () => {
    const { device, dir } = await makeServer();
    const ipad = device();
    await ipad.say({ t: 'hello', profile: 'p1', device: 'ipad' });
    await ipad.say({ t: 'build', build: firstBuild('walker'), n: 1 });
    expect(ipad.last('buildSaved')).toBeUndefined();
    expect((await new ProfileStore(dir).load('p1')).build).toEqual(demoBuild());
  });

  it('all of them go back to the start with the whole game', () => {
    const played = withBuild(withBuild(defaultProfile('p1'), monsterCar), heli);
    const { build, builds } = startedOver(played, 5);
    expect({ build, builds }).toEqual(newGarage());
    expect(sanitiseBuild(build, new Set(STARTER_PARTS))).toEqual(build);
  });
});
