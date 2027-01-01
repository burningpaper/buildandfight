/**
 * Which sound goes with what just happened. The simulation knows nothing
 * about sound; it says "a rocket went off here", and this says "blast, there".
 */
import type { ExploreEvent } from '../../../shared/sim/exploreRun.ts';
import type { RobotAttack, RobotKind } from '../../../shared/sim/robots/index.ts';
import type { TwistEvent } from '../../../shared/sim/twists/index.ts';
import type { GadgetEvent } from '../../../shared/sim/gadgets/index.ts';
import type { SillyId } from '../../../shared/sim/silly/index.ts';
import type { BossKind } from '../../../shared/sim/boss/index.ts';
import { bossCues } from './bossCues.ts';
import type { SoundName } from './recipes.ts';

export interface Point {
  x: number;
  y: number;
}

export interface Cue {
  sound: SoundName;
  /** Where it happened, metres. Without it, it's right here. */
  at?: Point;
  /** Louder or quieter than usual: 1 is usual. */
  gain?: number;
  /** Higher or lower than usual: 1 is usual. */
  pitch?: number;
}

/** How loud a friend's own noises are here. Theirs come out of their own iPad too. */
export const FRIEND_GAIN = 0.4;
/** Damage that sounds as loud as damage gets. */
const BIG_HIT = 25;

/** Bursts and salvos are heard shot by shot instead (NewShots). */
const ATTACKS: Record<RobotAttack, SoundName | null> = {
  bite: 'chomp',
  grab: 'chomp',
  burst: null,
  salvo: null,
  squash: 'stomp',
  ram: 'crash',
  bump: 'crash',
  clatter: 'chomp',
  rivets: null,
  zap: 'blast',
  beam: 'warning',
  slam: 'stomp',
  erupt: 'crash',
};

/** The bigger the robot, the bigger the bang. */
const BANGS: Record<RobotKind, Pick<Cue, 'sound' | 'pitch'>> = {
  zipbug: { sound: 'robotPop', pitch: 1.25 },
  buzzbolt: { sound: 'robotPop', pitch: 1.1 },
  boingo: { sound: 'robotPop', pitch: 0.9 },
  rumbleball: { sound: 'robotBoom', pitch: 1.2 },
  blockhead: { sound: 'robotBoom', pitch: 1 },
  snapjaw: { sound: 'robotBoom', pitch: 0.8 },
  chatterbox: { sound: 'robotPop', pitch: 0.95 },
  rivetron: { sound: 'robotBoom', pitch: 1.15 },
  stormpuff: { sound: 'robotPop', pitch: 0.8 },
  saucerer: { sound: 'robotBoom', pitch: 1.05 },
  moltworm: { sound: 'robotBoom', pitch: 0.9 },
};

/** What each silly weapon sounds like as it fires, hits a robot, and ends, where that's worth a sound. */
const SILLY_SOUNDS: Record<SillyId, { fires: SoundName; hits?: SoundName; ends?: SoundName }> = {
  banana: { fires: 'banana', hits: 'bonk' },
  pie: { fires: 'catapult', ends: 'splat' },
  snowman: { fires: 'snow', ends: 'thud' },
  plunger: { fires: 'thwop', hits: 'thwop' },
  bubble: { fires: 'bubbles', ends: 'pop' },
  punch: { fires: 'boing', hits: 'bonk' },
  slime: { fires: 'squirt', ends: 'splat' },
  boombox: { fires: 'boombox' },
  quack: { fires: 'quack', ends: 'blast' },
  popcorn: { fires: 'popcorn', hits: 'pop' },
};

/** The sounds for one step's events. `robotAt` finds a robot by id; `boss` is whose arena this is. */
export function cuesFor(events: readonly ExploreEvent[], robotAt: (id: string) => Point | undefined, boss?: BossKind): Cue[] {
  // A shot off a shield is a hit as well: just the ting, or the clang drowns it.
  const blocked = events.some((event) => event.type === 'robotBlocked');
  return events.flatMap((event) => (blocked && event.type === 'shellHit' ? [] : [...gunCues(event, blocked), ...sillyCues(event), cueFor(event, robotAt) ?? [], bossCues(event, boss)].flat()));
}

/** The laser cannon and the rocket launcher, mine or another player's. */
function gunCues(event: ExploreEvent, blocked: boolean): Cue[] {
  switch (event.type) {
    case 'beamFired': {
      const hit = blocked ? undefined : event.hits[0];
      return [{ sound: 'laser', at: event, ...shotSound(event.power, event.friend && FRIEND_GAIN) }, ...(hit ? [{ sound: 'clang' as const, at: hit, pitch: 1.3 }] : [])];
    }
    case 'rocketLaunched':
      return [{ sound: 'launch', at: event, ...shotSound(event.power, event.friend && FRIEND_GAIN) }];
    case 'rocketBurst':
      return [{ sound: event.armed ? 'blast' : 'thud', at: event, ...shotSound(event.power, event.friend && FRIEND_GAIN) }];
    default:
      return [];
  }
}

function sillyCues(event: ExploreEvent): Cue[] {
  switch (event.type) {
    case 'sillyFired': {
      const { shot, friend } = event;
      // A spray is one sound, however many it's made of.
      return shot.n === 0 ? [{ sound: SILLY_SOUNDS[shot.kind].fires, at: { x: shot.x, y: shot.y }, ...shotSound(shot.power, friend && FRIEND_GAIN) }] : [];
    }
    case 'sillyHit': {
      const sound = SILLY_SOUNDS[event.kind].hits;
      return sound ? [{ sound, at: event, ...shotSound(event.power) }] : [];
    }
    case 'sillyEnded': {
      const sound = SILLY_SOUNDS[event.kind].ends;
      return sound ? [{ sound, at: event, ...shotSound(event.power, event.friend && FRIEND_GAIN) }] : [];
    }
    default:
      return [];
  }
}

/** A quick shot is higher and quieter than a full one. `gain`: how loud a full one would be. */
export function shotSound(power = 1, gain = 1): Pick<Cue, 'gain' | 'pitch'> {
  const loud = gain * (0.6 + 0.4 * power);
  return { ...(loud < 1 ? { gain: loud } : {}), ...(power < 1 ? { pitch: 1.35 - 0.35 * power } : {}) };
}

function cueFor(event: ExploreEvent, robotAt: (id: string) => Point | undefined): Cue | null {
  switch (event.type) {
    case 'fired':
      return { sound: 'cannon', at: event, ...shotSound(event.power) };
    case 'shellHit':
      return { sound: 'clang', at: event };
    case 'shellLanded':
      return { sound: 'thud', at: event };
    case 'robotBlocked':
      return { sound: 'ting', at: event };
    case 'robotTricked':
      return event.trick === 'frozen' ? { sound: 'freeze', at: robotAt(event.id) } : null;
    case 'robotWarning':
      return { sound: 'warning', at: robotAt(event.id) };
    case 'robotAttacked': {
      const sound = ATTACKS[event.attack];
      return sound && { sound, at: event };
    }
    case 'rocketExploded':
      return { sound: 'blast', at: event };
    case 'robotDestroyed':
      return { ...BANGS[event.kind], at: event };
    case 'hurt':
      return { sound: 'hurt', gain: 0.5 + 0.5 * Math.min(1, event.amount / BIG_HIT) };
    case 'wrecked':
      return { sound: 'explosion' };
    case 'pickupTaken':
      return { sound: 'health', at: event };
    case 'fightStarted':
      return { sound: 'fenceUp' };
    case 'fenceOpened':
      return { sound: 'fenceDown' };
    default:
      return null;
  }
}

/** What a level's twist or a gadget sounds like is with its words. */
export function wordCues(events: readonly ExploreEvent[], words: (event: TwistEvent | GadgetEvent) => { sound?: Omit<Cue, 'at'> } | undefined): Cue[] {
  return events.flatMap((event) => {
    const sound = event.type === 'twist' || event.type === 'gadget' ? words(event)?.sound : undefined;
    return sound ? [{ ...sound, at: event as Point }] : [];
  });
}

/** Hears each robot bullet and rocket as it first appears, whichever device's robots fired it. */
export class NewShots {
  private readonly heard = new WeakSet<object>();

  listen(bullets: readonly Point[], rockets: readonly Point[]): Cue[] {
    return [...this.fresh(bullets, 'blaster'), ...this.fresh(rockets, 'rocket')];
  }

  private fresh(shots: readonly Point[], sound: SoundName): Cue[] {
    const cues: Cue[] = [];
    for (const shot of shots) {
      if (this.heard.has(shot)) continue;
      this.heard.add(shot);
      cues.push({ sound, at: { x: shot.x, y: shot.y } });
    }
    return cues;
  }
}
