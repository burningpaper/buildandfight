/** What the drive says, and how often. */
import { beforeEach, describe, expect, it } from 'vitest';
import { DriveTips } from '../../client/src/game/driveTips.ts';
import { BIG_GRUDGE_STADIUM } from '../../shared/level/bigGrudge.ts';
import { CLANKOSAURUS_ARENA } from '../../shared/level/clankosaurus.ts';
import type { Build } from '../../shared/build.ts';
import type { RobotKind } from '../../shared/sim/robots/index.ts';
import type { ExploreEvent, ExploreRun } from '../../shared/sim/exploreRun.ts';

let said: string[];
let run: { wrecked: boolean; car: { pose(): { x: number; y: number } }; fences: { holdingUp(): object | null }; isCacheOpen(): boolean; robots: { robots: { id: string; x: number; kind?: RobotKind }[] } };

function tips(parts: Build['parts'] = {}, springs: Build['springs'] = {}, level: ConstructorParameters<typeof DriveTips>[1] = { id: 'green-hills' as const, caches: [] }): DriveTips {
  return new DriveTips({ parts, springs }, level, run as unknown as ExploreRun, (text) => said.push(text), (player) => player === 'p1');
}
const event = (e: object) => e as ExploreEvent;

beforeEach(() => {
  said = [];
  run = { wrecked: false, car: { pose: () => ({ x: 0, y: 0 }) }, fences: { holdingUp: () => null }, isCacheOpen: () => false, robots: { robots: [{ id: 'near', x: 8 }, { id: 'far', x: 60 }] } };
});

describe('advice', () => {
  it('is given once in a drive', () => {
    const tip = tips();
    tip.note(event({ type: 'jellyWarning' }));
    tip.note(event({ type: 'jellyWarning' }));
    expect(said).toEqual(['Keep away from glowing jellyfish!']);
  });

  it('is given once for each valley of lava, and each of the boss’s attacks', () => {
    const tip = tips({}, {}, { id: 'green-hills' as const, caches: [], boss: CLANKOSAURUS_ARENA.boss });
    for (const id of ['a', 'a', 'b']) tip.note(event({ type: 'lavaRising', id }));
    for (const attack of ['stomp', 'charge', 'stomp']) tip.note(event({ type: 'bossWarning', attack }));
    expect(said).toEqual(['The lava is rising! Keep moving!', 'The lava is rising! Keep moving!', 'Back away!', 'Hide in the dip!']);
  });

  it('suits the boss who is here', () => {
    const tip = tips({}, {}, { id: 'green-hills' as const, caches: [], boss: BIG_GRUDGE_STADIUM.boss });
    for (const attack of ['charge', 'snap'] as const) tip.note(event({ type: 'bossWarning', attack }));
    expect(said).toEqual(['Hide in the pit!', 'His jaw! Back away!']);
  });

  it.each([
    ['a saw', { nose: 'saw' }, {}, 'Rolling logs! Saw through them!'],
    ['springs', {}, { rearAxle: true }, 'Rolling logs! Shoot them or hop over!'],
    ['a monster wheel in front', { frontAxle: 'monster' }, { rearAxle: true }, 'Rolling logs! Drive right over them!'],
    ['one at the back only', { rearAxle: 'monster', frontAxle: 'wheel' }, {}, 'Rolling logs! Shoot them!'],
    ['neither', {}, {}, 'Rolling logs! Shoot them!'],
  ] as const)('about logs suits a build with %s', (_what, parts, springs, words) => {
    tips(parts, springs).note(event({ type: 'logRumble' }));
    expect(said).toEqual([words]);
  });

  it('to fit a cannon comes at a shut fence, and only to a car with no weapon', () => {
    const unarmed = tips();
    unarmed.update(0);
    expect(said).toEqual([]);
    run.fences.holdingUp = () => ({});
    unarmed.update(0);
    unarmed.update(0);
    tips({ nose: 'drill' }).update(0);
    expect(said).toEqual(['You need a weapon! Fit one in the garage.']);
  });

  it('about a new robot comes with the first warning nearby, not one far away', () => {
    const tip = tips();
    for (const id of ['far', 'near', 'near']) tip.note(event({ type: 'robotWarning', id, attack: 'erupt' }));
    tip.note(event({ type: 'robotWarning', id: 'near', attack: 'bite' }));
    expect(said).toEqual(['The ground is bubbling! Move!']);
  });

  it.each([
    ['a booster', { back: 'booster' }, 'Boost past it to blow its cloud away!'],
    ['no booster', {}, 'Keep shooting! Its cloud soaks up hits!'],
  ] as const)('about a second lightning strike suits a car with %s', (_what, parts, words) => {
    const tip = tips(parts);
    for (let i = 0; i < 3; i++) tip.note(event({ type: 'robotWarning', id: 'near', attack: 'zap' }));
    expect(said).toEqual(['Lightning! Get off the glowing ground!', words]);
  });

  it('about a weak weapon comes once, with who it is weak against', () => {
    run.robots.robots = [{ id: 'fly', x: 5, kind: 'buzzbolt' }, { id: 'zip', x: 5, kind: 'zipbug' }, { id: 'tank', x: 5, kind: 'blockhead' }];
    const tip = tips({ nose: 'punch', middle: 'snowman' });
    tip.note(event({ type: 'robotHurt', id: 'fly', health: 9, match: 'strong' }));
    tip.note(event({ type: 'robotHurt', id: 'fly', health: 9 }));
    expect(said).toEqual([]);
    for (const id of ['fly', 'fly', 'zip']) tip.note(event({ type: 'robotHurt', id, health: 9, match: 'weak' }));
    tip.update(0);
    expect(said, 'over the title card').toEqual([]);
    tip.sinking(0, 5);
    for (let i = 0; i < 2; i++) tip.update(0);
    expect(said).toEqual(['That weapon is weak against flyers. Try another in the garage!']);
    const lasers = tips({ middle: 'laser' });
    lasers.sinking(0, 5);
    lasers.note(event({ type: 'robotHurt', id: 'tank', health: 9, match: 'weak' }));
    lasers.update(0);
    expect(said[1]).toBe('That weapon is weak against armoured robots. Try another in the garage!');
  });

  it("about a weak weapon isn't for someone whose friend fired it", () => {
    run.robots.robots = [{ id: 'fly', x: 5, kind: 'buzzbolt' }];
    const lasers = tips({ middle: 'laser' });
    lasers.sinking(0, 5);
    lasers.note(event({ type: 'robotHurt', id: 'fly', health: 9, match: 'weak' }));
    lasers.update(0);
    expect(said).toEqual([]);
  });

  it('about a grab is only for the one who was grabbed', () => {
    tips().note(event({ type: 'robotAttacked', attack: 'grab', player: 'p2' }));
    expect(said).toEqual([]);
    for (const attack of ['grab', 'beam']) tips().note(event({ type: 'robotAttacked', attack, player: 'p1' }));
    expect(said).toEqual(['Wiggle free! ◀ ▶', 'Wiggle free! ◀ ▶']);
  });
});

it('repeats "Keep driving!" every so often while the car sinks, but not every frame', () => {
  const tip = tips();
  for (let t = 0; t < 2; t += 0.1) tip.sinking(0.2, 0.1);
  expect(said).toEqual([]);
  for (let t = 0; t < 3; t += 0.1) tip.sinking(0.5, 0.1);
  expect(said).toHaveLength(2);
});

it('says "Go!" after a wreck, but not over the news of being swallowed', () => {
  const tip = tips();
  tip.note(event({ type: 'sunk' }));
  tip.note(event({ type: 'respawned' }));
  expect(said).toEqual(['The sand swallowed you! Back to the flag.']);
  tip.note(event({ type: 'respawned' }));
  expect(said.at(-1)).toBe('Go!');
});

describe('a hidden cache', () => {
  const at = (y: number) => ({ id: 'green-hills' as const, caches: [{ id: 'c', x: 5, y }] });

  it('up on a ledge: says how to get to it, once', () => {
    const tip = tips({}, {}, at(3.4));
    for (let i = 0; i < 3; i++) tip.update(0);
    expect(said.filter((words) => words.includes('secret box'))).toEqual(['A secret box! Drive past, then turn round!']);
  });

  it('down a hollow: says where to look', () => {
    tips({}, {}, at(-3)).update(0);
    expect(said).toContain('A secret box! Look down below!');
  });

  it('is never a blue one: those are on the road, for everybody', () => {
    tips({}, {}, { id: 'green-hills', caches: [{ id: 'c', x: 5, y: -3, ammo: true }] }).update(0);
    expect(said).not.toContain('A secret box! Look down below!');
  });

  it('far off, or open already, goes unmentioned', () => {
    tips({}, {}, at(30)).update(0);
    run.isCacheOpen = () => true;
    tips({}, {}, at(3)).update(0);
    expect(said.filter((words) => words.includes('secret box'))).toEqual([]);
  });
});
