/**
 * The grabber, won in Skyscraper Site: it crumples small robots and leaves
 * big ones be, throws over a Blockhead's shield, rests in between, and the
 * other player sees and feels all of it.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Build } from '../../shared/build.ts';
import { chestById } from '../../shared/level/chests.ts';
import type { LevelData } from '../../shared/level/types.ts';
import { MOUNT_IDS } from '../../shared/parts.ts';
import { parseClient } from '../../shared/protocol.ts';
import { canFit, sanitiseBuild } from '../../shared/rules/build.ts';
import { emptyCollection, openChest, ownedParts } from '../../shared/rules/collection.ts';
import { buildStats } from '../../shared/rules/stats.ts';
import { ExploreRun, type ExploreEvent, type RunControls } from '../../shared/sim/exploreRun.ts';
import { GRAB, Grabber, throwAt, type GrabContext } from '../../shared/sim/grabber.ts';
import type { RobotKind } from '../../shared/sim/robots/index.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../shared/tuning.ts';
import { Pair } from '../support/pair.ts';
import { bare } from '../support/physicsHarness.ts';
import { heli, walker } from '../support/pilots.ts';
import { STEP } from '../support/play.ts';

const claw: Build = { ...bare, parts: { ...bare.parts, nose: 'grab' } };
const PRESS: RunControls = { ...NO_CONTROLS, grab: true };

function road(...robots: [RobotKind, number][]): LevelData {
  return {
    id: 'skyscraper-site',
    chains: [{ id: 'ground', points: [[-60, 0], [200, 0]] }],
    strokes: [], earth: [], caves: [], rocks: [], chests: [], caches: [], trees: [], walls: [],
    robots: robots.map(([kind, x], i) => ({ id: `${kind}-${i}`, kind, x, y: 0 })),
    checkpoints: [{ id: 'start', x: 0, y: 0 }],
    gate: null,
    bounds: { left: -60, right: 200, bottom: -40 },
  };
}

function start(level: LevelData, build = claw): ExploreRun {
  const run = new ExploreRun(build, level, defaultTuning(), 'me');
  for (let t = 0; t < 0.6; t += STEP) if (level.robots.length === 0) run.step(NO_CONTROLS, STEP);
  return run;
}
function hold(run: ExploreRun, controls: RunControls, seconds: number): ExploreEvent[] {
  const events: ExploreEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) events.push(...run.step(controls, STEP));
  return events;
}
/** A tap of the button, and then this long to see what comes of it. */
const tap = (run: ExploreRun, after = 0.4) => [...hold(run, PRESS, 0.1), ...hold(run, NO_CONTROLS, after)];
const of = <T extends ExploreEvent['type']>(events: ExploreEvent[], type: T) => events.filter((e): e is Extract<ExploreEvent, { type: T }> => e.type === type);

describe('fitting it', () => {
  it('is found in the top girder chest, and goes on the nose and nowhere else', () => {
    expect(chestById('top-girder')).toMatchObject({ part: 'grab', level: 'skyscraper-site' });
    expect(ownedParts(emptyCollection()).has('grab')).toBe(false);
    expect(MOUNT_IDS.filter((mount) => canFit('grab', mount, bare))).toEqual(['nose']);
    expect(openChest(emptyCollection(), 'top-girder').collection.foundParts).toContain('grab');
  });

  it('is kept in a saved build only by a player who found it', () => {
    expect(sanitiseBuild(claw, ownedParts(emptyCollection())).parts.nose).toBeUndefined();
    expect(sanitiseBuild(claw, new Set([...ownedParts(emptyCollection()), 'grab' as const])).parts.nose).toBe('grab');
  });

  it('counts as a weapon in the garage, but not as much as a cannon', () => {
    const cannon: Build = { ...bare, parts: { ...bare.parts, bonnet: 'cannon' } };
    const firepower = (build: Build) => buildStats(build, defaultTuning()).firepower;
    expect(firepower(claw)).toBeGreaterThan(firepower(bare));
    expect(firepower(claw)).toBeLessThan(firepower(cannon));
  });

  it('works on a helicopter and a walking robot, and does nothing on a build without one', () => {
    for (const body of [heli, walker]) {
      const run = start(road(), { ...body, parts: { ...body.parts, nose: 'grab' } });
      expect(of(tap(run), 'grabbed')[0]).toMatchObject({ what: 'rock' });
      expect(of(tap(run), 'thrown')).toHaveLength(1);
    }
    const run = start(road(), bare);
    expect(run.grabber).toBeNull();
    expect(tap(run)).toEqual([]);
    expect(run.asSeen().carrying).toBe(false);
  });
});

describe('grabbing', () => {
  it.each(['zipbug', 'buzzbolt'] as const)('a %s in reach is crumpled and held', (kind) => {
    const run = start(road([kind, 3.4]));
    const events = tap(run);
    expect(of(events, 'grabbed')).toMatchObject([{ what: 'robot' }]);
    expect(of(events, 'robotDestroyed')).toMatchObject([{ id: `${kind}-0` }]);
    expect(run.grabber!.holding).toBe('robot');
    expect(run.asSeen().carrying).toBe(true);
  });

  it.each(['blockhead', 'rumbleball', 'boingo', 'snapjaw'] as const)('a %s is too big: it gets a rock instead', (kind) => {
    const run = start(road([kind, 4]));
    const events = hold(run, PRESS, 0.05);
    expect(of(events, 'grabbed')).toMatchObject([{ what: 'rock' }]);
    expect(of(events, 'robotDestroyed')).toEqual([]);
  });

  it('a robot out of reach is left alone', () => {
    const events = hold(start(road(['zipbug', 12])), PRESS, 0.05);
    expect(of(events, 'grabbed')).toMatchObject([{ what: 'rock' }]);
    expect(of(events, 'robotDestroyed')).toEqual([]);
  });

  it('up in the air there is no rock, and it can try again soon', () => {
    const run = start(road());
    run.car.placeAt({ x: 0, y: 9 });
    expect(of(hold(run, PRESS, 0.05), 'grabbed')).toMatchObject([{ what: 'nothing' }]);
    expect(run.grabber!.holding).toBeNull();
    hold(run, NO_CONTROLS, 2);
    expect(of(tap(run), 'grabbed')).toMatchObject([{ what: 'rock' }]);
  });

  it('holding the button down does it once: one press, one grab', () => {
    const run = start(road());
    const events = hold(run, PRESS, 5);
    expect(of(events, 'grabbed')).toHaveLength(1);
    expect(of(events, 'thrown')).toHaveLength(0);
  });

  it('being wrecked opens the claw', () => {
    const run = start(road());
    tap(run);
    run.wreck();
    hold(run, NO_CONTROLS, 5);
    expect(run.wrecked).toBe(false);
    expect(run.grabber!.holding).toBeNull();
  });
});

describe('throwing', () => {
  const context = (over: Partial<GrabContext> = {}): GrabContext => ({ claw: { x: 0, y: 1 }, small: [], targets: [], groundBelow: 1, gravityShare: 1, ...over });
  const target = (x: number, y = 0.6) => ({ id: `t${x}`, x, y, radius: 0.6, shellDamage: 10 }) as unknown as GrabContext['targets'][number];
  function throwWith(over: Partial<GrabContext>) {
    const grabber = new Grabber();
    grabber.step(STEP, true, context());
    for (let t = 0; t < GRAB.closing + 0.1; t += STEP) grabber.step(STEP, false, context(over));
    return { grabber, thrown: grabber.step(STEP, true, context(over)).thrown! };
  }

  it('comes down where it was aimed, near or far, on the Moon too', () => {
    for (const gravityShare of [1, 1 / 3]) {
      const gravity = GRAB.gravity * gravityShare;
      for (const x of [-15, -3, 4, 20]) {
        const { vx, vy } = throwAt({ x: 0, y: 1 }, { x, y: 0.6 }, { vx: 0, vy: 0 }, gravity);
        const seconds = x / vx;
        expect(1 + vy * seconds - (gravity * seconds ** 2) / 2).toBeCloseTo(0.6, 5);
        expect(vy).toBeGreaterThan(0);
      }
    }
  });

  it('goes at the nearest robot, in front or behind, and ahead with none about or none near enough', () => {
    expect(throwWith({ targets: [target(18), target(-7)] }).thrown.vx).toBeLessThan(0);
    expect(throwWith({ targets: [target(18), target(-19)] }).thrown.vx).toBeGreaterThan(0);
    const ahead = throwWith({}).thrown;
    expect(ahead.vx).toBeGreaterThan(0);
    expect(throwWith({ targets: [target(-GRAB.range - 5)] }).thrown.vx).toBeCloseTo(ahead.vx);
  });

  it('rests for about two seconds afterwards, and shows it', () => {
    const { grabber } = throwWith({});
    expect(grabber.charge).toBeLessThan(0.05);
    let rested = 0;
    for (let down = false; grabber.holding === null && rested < 5; rested += STEP) grabber.step(STEP, (down = !down), context());
    expect(rested).toBeGreaterThan(1.9);
    expect(rested).toBeLessThan(2.2);
    expect(grabber.charge).toBe(1);
  });

  it('hits a robot standing off, worth two shells', () => {
    const run = start(road(['boingo', 12]));
    hold(run, PRESS, 0.05);
    hold(run, NO_CONTROLS, 0.4);
    const events = [...hold(run, PRESS, 0.05), ...hold(run, NO_CONTROLS, 2)];
    expect(of(events, 'thrown')).toHaveLength(1);
    const [hit] = of(events, 'shellHit');
    expect(hit?.targetId).toBe('boingo-0');
    expect(hit!.damage % GRAB.shells).toBe(0);
  });

  it("comes down over a Blockhead's shield, where a shell bounces off", () => {
    const run = start(road(['blockhead', 16]));
    hold(run, PRESS, 0.05);
    hold(run, NO_CONTROLS, 0.4);
    const whole = run.robots.robots[0]!.health;
    const events = [...hold(run, PRESS, 0.05), ...hold(run, NO_CONTROLS, 2)];
    expect(of(events, 'robotBlocked')).toEqual([]);
    expect(run.robots.robots[0]!.health).toBeLessThan(whole);
  });
});

describe('together', () => {
  it('a robot run by the other device is crumpled there too, once, by a message', () => {
    const pair = new Pair(road(['zipbug', 40]), [0, 0], [bare, claw]);
    pair.play(0.5);
    // Player 1's device runs the robots. Player 2 drives up to one.
    pair.two.run.car.placeAt({ x: 36, y: 1 });
    pair.one.run.car.placeAt({ x: -40, y: 1 });
    pair.two.play = (run) => {
      const { x, y } = run.car.clawAt()!;
      const near = run.robots.robots.some((robot) => robot.state !== 'destroyed' && Math.hypot(robot.x - x, robot.y - y) < GRAB.reach - 0.5);
      return { ...NO_CONTROLS, grab: near };
    };
    pair.play(8, () => pair.one.robot('zipbug-0').state === 'destroyed');
    pair.play(0.5);
    expect(pair.two.sentHits.filter((hit) => hit.damage === GRAB.crumple)).toHaveLength(1);
    for (const device of [pair.one, pair.two]) {
      expect(device.robot('zipbug-0').state).toBe('destroyed');
      expect(device.saw('robotDestroyed')).toHaveLength(1);
    }
    expect(pair.two.run.grabber!.holding).toBe('robot');
  });

  it('what it holds and what it throws are told to the other player, and nonsense is turned away', () => {
    const run = start(road());
    tap(run);
    const move = { ...run.car.pose(), wheels: [], aims: [], boosting: false, wrecked: false, place: 'level', level: 'skyscraper-site', health: 100, shots: [] };
    const said = (state: object) => parseClient(JSON.stringify({ t: 'move', state: { ...move, ...state } }));
    expect(run.asSeen().carrying).toBe(true);
    expect(said({ carrying: 'yes' })).toBeNull();
    expect(said({ shots: [{ x: 0, y: 1, vx: 2, vy: 3, rock: 'big' }] })).toBeNull();
  });

  it("the other player's rock flies here in the same arc, and hurts nothing twice", () => {
    const [thrower, watcher] = [start(road(['boingo', 12])), start(road(['boingo', 12]))];
    const rock = { x: 2, y: 1, ...throwAt({ x: 2, y: 1 }, { x: 12, y: 0.6 }, { vx: 0, vy: 0 }, GRAB.gravity), rock: true };
    watcher.addPartnerShells([rock]);
    const seen = watcher.shellsInSight();
    expect(seen).toMatchObject([{ rock: true }]);
    const events = hold(watcher, NO_CONTROLS, 1.5);
    expect(watcher.robots.robots[0]!.health).toBe(thrower.robots.robots[0]!.health);
    expect(of(events, 'shellHit')).toEqual([]);
  });
});

it('is drawn from its own pieces, so the claw can open and shut', () => {
  const parts = path.resolve(import.meta.dirname, '../../art/parts');
  const frame = /viewBox="([^"]+)"/;
  const whole = readFileSync(path.join(parts, 'grab.svg'), 'utf8').match(frame)?.[1];
  for (const piece of ['grab-arm', 'grab-jaw-top', 'grab-jaw-bottom', 'grab-pin']) {
    expect(existsSync(path.join(parts, `${piece}.svg`))).toBe(true);
    const svg = readFileSync(path.join(parts, `${piece}.svg`), 'utf8');
    expect(svg.match(frame)?.[1], piece).toBe(whole);
    expect(svg).not.toMatch(/href=|url\((?!#)/);
  }
});
