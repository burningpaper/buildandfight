/**
 * Where Lost Temple's giant boulder is. Somebody sets it off, and from that
 * moment on everything depends on the shared clock alone: it rumbles on its
 * ledge, drops, rolls along the passage at a steady pace, and comes to its
 * end. So whoever knows when it was set off, and how fast, knows where it is.
 *
 * Metres, x right, y up. Seconds.
 */
import type { GroundPoint } from '../../level/features.ts';
import type { LevelChase } from '../../level/types.ts';
import { topNear } from '../movers.ts';

export const BOULDER = {
  radius: 2.5,
  /** How high over the passage it rests before it drops. */
  ledge: 4.4,
  /** It rumbles for at least this long before it lands, and at most this long, however slowly the last of you comes along. */
  leastRumble: 1.3,
  mostRumble: 3,
  /** The end of the rumble is the drop. */
  dropSeconds: 0.5,
  /** In between, it lands once the last of you is this far past it: your head start. */
  headStart: 6,
  /** It never goes slower or faster than this, m/s. */
  slowest: 5,
  fastest: 13.7,
  /** How quickly it gets up to that, m/s². */
  acceleration: 14,
  /** Having just landed, it can't hurt anyone yet, seconds. */
  grace: 0.35,
  /** Falling down the pit takes this long. */
  sinkSeconds: 1.1,
  sinkGravity: 16,
  /** After a chase it's this long before another boulder is ready. */
  restSeconds: 3,
  /** A gate starts to drop this long before the boulder gets to it, and is shut for the last moment of that. */
  gateSeconds: 1.3,
  gateShutSeconds: 0.2,
} as const;

/** All there is to know about one chase. Every device has the same. */
export interface Launch {
  /** When somebody set it off. */
  start: number;
  /** How long it rumbles before it lands. */
  rumble: number;
  pace: number;
  /** When it broke on somebody, or 0. */
  broke: number;
}

export type BoulderPhase = 'resting' | 'rumbling' | 'dropping' | 'rolling' | 'sinking' | 'gone';

export interface BoulderNow {
  phase: BoulderPhase;
  /** Its middle. */
  x: number;
  y: number;
  /** How far it has rolled. */
  rolled: number;
}

/** When to land and how fast to roll, for a group whose last is at `lastX` and whose slowest goes at `speed`. */
export function launchFor(chase: LevelChase, start: number, lastX: number, speed: number): Launch {
  const behind = fromOf(chase) - lastX;
  const pace = clamp(speed * chase.haste, BOULDER.slowest, BOULDER.fastest);
  const rumble = clamp((behind + BOULDER.headStart) / Math.max(speed, BOULDER.slowest), BOULDER.leastRumble, BOULDER.mostRumble);
  return { start, rumble, pace, broke: 0 };
}

const fromOf = (chase: LevelChase) => chase.path[0]![0];
/** Its middle stops here: a doorway stops its edge, and a pit takes all of it. */
export const stopsAt = (chase: LevelChase) => chase.path.at(-1)![0] - (chase.end === 'door' ? BOULDER.radius : 0);

/** How far it has rolled, this long after landing. */
function rolledAfter(pace: number, seconds: number): number {
  const spinUp = pace / BOULDER.acceleration;
  return seconds < spinUp ? (BOULDER.acceleration * seconds ** 2) / 2 : pace * (seconds - spinUp / 2);
}

/** When it gets to `x` on the passage, by the shared clock. */
export function arrivesAt(chase: LevelChase, { start, rumble, pace }: Launch, x: number): number {
  const way = Math.max(0, x - fromOf(chase));
  const spinUp = pace / BOULDER.acceleration;
  const spinUpWay = (pace * spinUp) / 2;
  const seconds = way < spinUpWay ? Math.sqrt((2 * way) / BOULDER.acceleration) : spinUp / 2 + way / pace;
  return start + rumble + seconds;
}

/** When it's over and done with. */
export function endsAt(chase: LevelChase, launch: Launch): number {
  if (launch.broke) return launch.broke;
  return arrivesAt(chase, launch, stopsAt(chase)) + (chase.end === 'pit' ? BOULDER.sinkSeconds : 0);
}

/** Another one is on the ledge. */
export const readyAgain = (chase: LevelChase, launch: Launch | null, time: number): boolean =>
  launch === null || time > endsAt(chase, launch) + BOULDER.restSeconds || time < launch.start - 1;

export function boulderAt(chase: LevelChase, launch: Launch | null, time: number): BoulderNow {
  const from = fromOf(chase);
  const landed = restingHeight(chase.path, from);
  const ledge = { x: from, y: landed + BOULDER.ledge, rolled: 0 };
  if (launch === null || readyAgain(chase, launch, time)) return { phase: 'resting', ...ledge };
  const since = time - launch.start - launch.rumble;
  if (launch.broke && time >= launch.broke) return { phase: 'gone', ...rollingAt(chase, launch.pace, launch.broke - launch.start - launch.rumble) };
  if (since < -BOULDER.dropSeconds) return { phase: 'rumbling', ...ledge };
  if (since < 0) return { phase: 'dropping', ...ledge, y: landed + BOULDER.ledge * (1 - (1 + since / BOULDER.dropSeconds) ** 2) };
  const over = time - arrivesAt(chase, launch, stopsAt(chase));
  if (over < 0) return { phase: 'rolling', ...rollingAt(chase, launch.pace, since) };
  const end = rollingAt(chase, launch.pace, Infinity);
  if (chase.end === 'door' || over > BOULDER.sinkSeconds) return { phase: 'gone', ...end };
  return { phase: 'sinking', ...end, y: end.y - (BOULDER.sinkGravity * over ** 2) / 2 };
}

function rollingAt(chase: LevelChase, pace: number, seconds: number): { x: number; y: number; rolled: number } {
  const from = fromOf(chase);
  const x = Math.min(stopsAt(chase), from + rolledAfter(pace, Math.max(0, seconds)));
  return { x, y: restingHeight(chase.path, x), rolled: x - from };
}

const TOUCH_POINTS = 8;
/** The height of the middle of a ball resting on the path at `x`: as low as it goes with none of it in the ground. */
function restingHeight(path: readonly GroundPoint[], x: number): number {
  let y = -Infinity;
  for (let i = -TOUCH_POINTS; i <= TOUCH_POINTS; i++) {
    const dx = (i / TOUCH_POINTS) * BOULDER.radius;
    y = Math.max(y, topNear(path, x + dx) + Math.sqrt(BOULDER.radius ** 2 - dx ** 2));
  }
  return y;
}

/** How far down a gate is, 0 (up) to 1 (shut), or null once the boulder has been through it. */
export function gateDown(chase: LevelChase, launch: Launch | null, x: number, time: number): number | null {
  if (launch === null || readyAgain(chase, launch, time)) return 0;
  const arrives = arrivesAt(chase, launch, x - BOULDER.radius);
  // One that broke before it got here leaves the gate as it was.
  if (launch.broke && launch.broke < arrives) return 0;
  if (time >= arrives) return null;
  const falling = clamp((time - (arrives - BOULDER.gateSeconds)) / (BOULDER.gateSeconds - BOULDER.gateShutSeconds), 0, 1);
  return falling ** 2;
}

function clamp(value: number, least: number, most: number): number {
  return Math.max(least, Math.min(most, value));
}
