/**
 * Which sound goes with what just happened. The simulation knows nothing
 * about sound; it says "a rocket went off here", and this says "blast, there".
 */
import type { ExploreEvent } from '../../../shared/sim/exploreRun.ts';
import type { RobotAttack, RobotKind } from '../../../shared/sim/robots/index.ts';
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
};

/** The bigger the robot, the bigger the bang. */
const BANGS: Record<RobotKind, Pick<Cue, 'sound' | 'pitch'>> = {
  zipbug: { sound: 'robotPop', pitch: 1.25 },
  buzzbolt: { sound: 'robotPop', pitch: 1.1 },
  boingo: { sound: 'robotPop', pitch: 0.9 },
  rumbleball: { sound: 'robotBoom', pitch: 1.2 },
  blockhead: { sound: 'robotBoom', pitch: 1 },
  snapjaw: { sound: 'robotBoom', pitch: 0.8 },
};

/** The sounds for one step's events. `robotAt` finds a robot by id. */
export function cuesFor(events: readonly ExploreEvent[], robotAt: (id: string) => Point | undefined): Cue[] {
  // A shot off a shield is a hit as well: just the ting, or the clang drowns it.
  const blocked = events.some((event) => event.type === 'robotBlocked');
  return events.flatMap((event) => (blocked && event.type === 'shellHit' ? [] : [...gunCues(event, blocked), cueFor(event, robotAt) ?? []].flat()));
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
      return bossCue(event);
  }
}

/** Clankosaurus borrows the robots' sounds, deeper, until he gets a voice of his own (Stage 88). */
function bossCue(event: ExploreEvent): Cue | null {
  switch (event.type) {
    case 'bossWarning':
      return { sound: 'warning', pitch: 0.6 };
    case 'bossSpat':
      return { sound: 'cannon', pitch: 0.6 };
    case 'lumpLanded':
      return { sound: 'thud', at: event };
    case 'bossStomped':
    case 'bossLanded':
      return { sound: 'stomp', at: { x: event.x, y: 0 }, pitch: 0.75 };
    case 'bossCrashed':
      return { sound: 'crash', at: { x: event.x, y: 0 }, pitch: 0.7 };
    case 'shieldBroke':
      return { sound: 'crash', at: event };
    case 'bossDefeated':
      return { sound: 'explosion', at: { x: event.x, y: 0 }, pitch: 0.8 };
    default:
      return null;
  }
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
