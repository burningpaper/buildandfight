/** Simple players for checking how hard the levels are. */
import type { Build } from '../../shared/build.ts';
import { PEAK } from '../../shared/level/frozenPeak.ts';
import { HILLS } from '../../shared/level/greenHills.ts';
import { switchBody } from '../../shared/rules/build.ts';
import type { ExploreRun, RunControls } from '../../shared/sim/exploreRun.ts';
import { NO_CONTROLS } from '../../shared/sim/vehicle.ts';
import { sameStorey } from '../../shared/level/tower.ts';
import { starterFull } from './physicsHarness.ts';
import { climbs, onwards } from './towerPilots.ts';

/** The booster gaps on each level, by where the ramp starts and where its lip is. */
const GAPS: Record<string, readonly { rampStart: number; lip: number }[]> = {
  'green-hills': HILLS.gaps,
  'frozen-peak': PEAK.gaps,
};

/** Boosts over every gap, and through sinking sand. */
function boosting(run: ExploreRun): boolean {
  const { x } = run.car.pose();
  return run.car.inSinkingSand() || (GAPS[run.data.id] ?? []).some((gap) => x > gap.rampStart + 1 && x < gap.lip);
}

export const driver = (run: ExploreRun): RunControls => ({ ...NO_CONTROLS, ...onwards(run), boost: boosting(run) });
export const gunner = (run: ExploreRun): RunControls => ({ ...driver(run), fire: true });

export const heli = switchBody(starterFull, 'helicopter');
export const walker = switchBody(starterFull, 'walker');

/**
 * The players' own helicopters, as saved on 2026-12-29. They found holes the
 * simple builds never did, so every new fight is tried with them too.
 */
const flyer = (parts: Build['parts']): Build => ({ parts: { middle: 'cabin', back: 'booster', ...parts }, springs: {}, body: 'helicopter' });
export const SHIELD_FLYER = flyer({ rearDeck: 'engine', bonnet: 'cannon', cabinRoof: 'wing', nose: 'shield', rotor: 'turbo' });
export const TWO_CANNON_FLYER = flyer({ rearDeck: 'cannon', cabinRoof: 'cannon', bonnet: 'engine', nose: 'drill' });

/** The car Player 1 beat Clankosaurus with from the far end of the arena (2026-12-29). */
export const TWO_CANNON_CAR: Build = {
  parts: { middle: 'cabin', bonnet: 'cannon', rearDeck: 'cannon', nose: 'shield', back: 'booster', rearAxle: 'wheel', frontAxle: 'wheel' },
  springs: {},
};

/** A helicopter's two buttons: up, or else down. It holds its height only with neither, and these pilots never let go. */
export const fly = (up: boolean) => ({ lift: up, down: !up });

/** Flies this high above the ground, and comes down low to fight Snapjaw. */
export function pilot(height: number, fire: boolean) {
  return (run: ExploreRun): RunControls => {
    const boss = run.robots.robots.find((r) => r.kind === 'snapjaw')!;
    const nearBoss = boss.state !== 'destroyed' && boss.x - run.car.pose().x < 22;
    const wanted = nearBoss ? 1 : height;
    return { ...NO_CONTROLS, ...onwards(run), fire, ...fly(climbs(run, wanted)) };
  };
}
export const HIGH_M = 20;
export const LOW_M = 2;

/**
 * Holds everything down and never stops: how the levels used to be won (Stage 67).
 * Up a tower it still looks where it's going, or it would only ever fall off.
 */
export const rusher = (run: ExploreRun): RunControls => ({ ...gunner(run), boost: true });

/** A fighter keeps about this far from the robot it's shooting at, metres. */
const FIGHT_FROM_M = 9;
/** How far off it notices robots coming. */
const FIGHT_WITHIN_M = 22;

/** Up against a shut fence with a robot close by. It stays cornered until there's room again. */
const wasCornered = new WeakMap<ExploreRun, boolean>();
function cornered(run: ExploreRun): boolean {
  const { x, y } = run.car.pose();
  const fence = run.fences.fences.find((f) => !f.open && sameStorey(run.data.tower, y, f.fight.y));
  const room = fence ? fence.fight.x - x : Infinity;
  const now = room < (wasCornered.get(run) ? CORNER_ROOM_M : 4);
  wasCornered.set(run, now);
  return now;
}
const CORNER_ROOM_M = 16;

const stepsPlayed = new WeakMap<ExploreRun, number>();

/**
 * Plays the way the levels ask: drives until robots come, stops, backs away
 * while it shoots, and goes on when they're beaten. If the fence is still
 * shut and nobody has come, it goes back and looks for whoever is left.
 */
export const fighter = (run: ExploreRun): RunControls => fightFrom(run, FIGHT_FROM_M, 5);

/** The same, with something that only reaches `reachM`: it stays that close. */
export const closeFighter = (reachM: number) => (run: ExploreRun): RunControls => fightFrom(run, reachM - 2, 1);

/** It backs off nearer than `from`, and comes closer `slack` further out than that. */
function fightFrom(run: ExploreRun, from: number, slack: number): RunControls {
  const { x, y } = run.car.pose();
  const here = (thing: { y: number }) => sameStorey(run.data.tower, y, thing.y);
  // Nobody stands off for ever: now and then it just drives on.
  const steps = (stepsPlayed.get(run) ?? 0) + 1;
  stepsPlayed.set(run, steps);
  if ((steps / 60) % 12 > 10.5) return gunner(run);
  const standing = run.robots.robots.filter((r) => r.state !== 'destroyed' && r.state !== 'away' && here(r));
  const near = standing.filter((r) => r.state !== 'asleep' && Math.abs(r.x - x) < FIGHT_WITHIN_M);
  const base = { ...NO_CONTROLS, fire: true };
  const onRamp = boosting(run);
  const closest = near.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  if (closest && !onRamp) {
    // Snapjaw doesn't chase: come close enough to hit it, no closer.
    const apart = Math.abs(closest.x - x);
    const away = closest.x > x ? { left: true } : { right: true };
    const towards = closest.x > x ? { right: true } : { left: true };
    // Backed up against the fence is no place to be: get out past them.
    if (cornered(run)) return { ...base, left: true };
    if (apart < from - 1) return { ...base, ...away };
    return apart > from + slack ? { ...base, ...towards } : base;
  }
  const fence = run.fences.fences.find((f) => !f.open && here(f.fight));
  if (fence && fence.started && fence.fight.x > x) {
    const left = standing.find((r) => fence.fight.robots.includes(r.id));
    if (left) return { ...base, left: left.x < x, right: left.x > x };
  }
  return { ...base, ...onwards(run), boost: onRamp };
}

/** The same, in a helicopter: it fights from just off the ground. */
export const flyingFighter = (run: ExploreRun): RunControls => flying(fighter)(run);
/** Any of these fighters, in a helicopter. */
export const flying = (fights: (run: ExploreRun) => RunControls) => (run: ExploreRun): RunControls => ({ ...fights(run), ...fly(climbs(run, LOW_M)) });

/** The players' own vehicles after they won the saw, as saved on 2026-12-29. */
export const P1_SAW_CAR: Build = {
  parts: { bonnet: 'cabin', cabinRoof: 'cannon', rearDeck: 'cannon', middle: 'engine', back: 'booster', rearAxle: 'spikes', frontAxle: 'spikes', nose: 'saw' },
  springs: {},
};
export const P2_SAW_FLYER = flyer({ rearDeck: 'engine', cabinRoof: 'cannon', bonnet: 'cannon', nose: 'saw' });

/** Fights the way the level asks: stopping, where fences hold the road; on the move everywhere else. */
export const brawler = (run: ExploreRun): RunControls => (run.data.fights ? fighter(run) : gunner(run));

/** The same for a helicopter, which flies at `height` where nothing holds it up. */
export const flyingBrawler = (height: number) => (run: ExploreRun): RunControls => (run.data.fights ? flyingFighter(run) : pilot(height, true)(run));

/**
 * Alone against fences, a test pilot is wrecked more: it never dodges, and a
 * starter build has one cannon. A level with fences may take it this many
 * wrecks, and this long.
 */
export const FENCED = { wrecks: 16, seconds: 900 };
/**
 * The most each of a team may be wrecked, in starter vehicles on Hard. That is
 * the weakest vehicle on the hardest steps there are, and it's harder with
 * friends on purpose (Stage 122), but it can always be done.
 */
export const TEAM_WRECKS = 24;
/** A team with a walker in it: on the skyscraper's ledges it can't get out of the way, and comes to 26. */
export const walkerTeamWrecks = (level: string): number => (level === 'skyscraper-site' ? 28 : TEAM_WRECKS);
