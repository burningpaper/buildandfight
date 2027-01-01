/**
 * Pirate Cove's sections: the sea, and the ships on it.
 *
 * Every deck tilts to and fro with the waves, about its middle, like a slow
 * see-saw. Two kinds of crossing:
 *
 * - `sailAcross`: a row of ships with gaps between, over open sea, ending on
 *   a beach. How far apart two neighbours are in the same wave is what makes
 *   a hop easy or hard: a whole half wave apart, their ends rise and fall
 *   together; nearer than that, one is up while the other is down.
 * - `mooredShip`: a big ship tied up between two quays, with a gangplank at
 *   each end that follows it up and down. There's no gap anywhere, so a fight
 *   can be held on board.
 *
 * A beach runs up out of the water, so whoever falls short of it on the last
 * hop still drives out.
 */
import type { LevelBuilder } from '../builder.ts';
import { BARREL } from '../../sim/twists/pirate/barrels.ts';
import { CANNON } from '../../sim/twists/pirate/cannons.ts';
import { deckHeight } from '../../sim/twists/pirate/decks.ts';
import type { RobotPlacement } from '../../sim/robots/index.ts';
import type { GroundPoint } from '../features.ts';
import { edgeOf } from './volcano.ts';

/** A barge is broad and plain, with a small sail. */
export type ShipLook = 'galleon' | 'sloop' | 'barge';

/** A ship's deck. It turns about (x, y), the middle of its top when level. */
export interface LevelDeck {
  id: string;
  look: ShipLook;
  x: number;
  y: number;
  /** Its top, left to right, from its middle. */
  top: GroundPoint[];
  /** How far it tilts each way. */
  degrees: number;
  /** There and back again, seconds, and how far into that it is at the beginning. */
  period: number;
  start: number;
  /** Tied up: where the gangplanks at its two ends reach the quays. */
  quays?: { left: GroundPoint; right: GroundPoint };
}

/** A cannon that fires at the same spot, over and over. */
export interface LevelShipCannon {
  id: string;
  from: { x: number; y: number };
  /** Where the ball comes down: on a deck, or on land at height `y`. */
  to: { x: number; y: number; deck?: string };
  /** Seconds from one shot to the next, and how far into that it is at the beginning. */
  every: number;
  start: number;
}

/** A barrel rolling to and fro on a deck, `roll` metres each way from `at`, which is measured from the deck's middle. */
export interface LevelBarrel {
  id: string;
  deck: string;
  at: number;
  roll: number;
}

export interface LevelPirates {
  decks: LevelDeck[];
  cannons: LevelShipCannon[];
  barrels: LevelBarrel[];
  /** Palm trees: where each stands, and how big it is. */
  palms: { x: number; y: number; scale: number }[];
  /** Where there's sea to draw, and how high it comes. One that ends on a beach gets shallower from `shore` on. */
  seas: { from: number; to: number; shore?: number }[];
  seaY: number;
}

export const COVE = {
  /** The sea is this far below the quays and the decks. */
  seaBelow: 3.4,
  /** All the waves are this long, seconds. */
  wave: 8,
  /** A beach starts this far under water, and climbs at this angle. */
  beachUnder: 1.3,
  beachDegrees: 15,
  plank: 7,
} as const;
/**
 * A hop, unless a ship says otherwise: metres across and down, and degrees
 * of wave between. Measured with every kind of wheel, at every moment of the
 * wave: any wider, or less far down, and a car can fall short, set out again
 * in time with the waves, and fall short for ever.
 */
const HOP = { gap: 2, step: 0.5, behind: 150 } as const;
/** The bottom of the sea, well below anything that floats. */
const SEA_DEPTH = 26;
/** Water this shallow is driven through, metres. */
const WADE = 0.3;

function piratesOf(b: LevelBuilder, quayY: number): LevelPirates {
  b.pirates ??= { decks: [], cannons: [], barrels: [], palms: [], seas: [], seaY: quayY - COVE.seaBelow };
  return b.pirates;
}

export interface Ship {
  width: number;
  look: ShipLook;
  degrees: number;
  /** Metres of sea before it. */
  gap?: number;
  /** How much lower its deck is than the last one, when both are level. */
  step?: number;
  /** How far behind the last ship it is in the wave, degrees. At 180 the two ends that face each other rise and fall together. */
  behind?: number;
}

const middleOf = (left: number, width: number) => left + width / 2;

/** A deck's top: sloped up at its near end, so a car that drops a little still lands on its wheels. */
function deckTop(width: number, lip: boolean): GroundPoint[] {
  const [left, right] = [-width / 2, width / 2];
  return lip ? [...edgeOf(left, 0), [right, 0]] : [[left, 0], [right, 0]];
}

/** A row of ships over open sea. Ends on the land behind the beach, `rise` metres above the quay it left. */
export function sailAcross(b: LevelBuilder, options: { id: string; ships: readonly Ship[]; lastGap?: number; rise?: number; flat?: number; phase?: number }) {
  const { id, ships, lastGap = HOP.gap, rise = 0, flat = 4 } = options;
  const [rim, rimY] = b.end;
  const pirates = piratesOf(b, rimY);
  let [x, y] = b.end;
  let phase = options.phase ?? 180;
  const decks = ships.map((ship, i) => {
    const left = x + (ship.gap ?? HOP.gap);
    y -= ship.step ?? HOP.step;
    if (i > 0) phase -= ship.behind ?? HOP.behind;
    const deck: LevelDeck = {
      id: `${id}-${i + 1}`, look: ship.look, x: middleOf(left, ship.width), y, top: deckTop(ship.width, true),
      degrees: ship.degrees, period: COVE.wave, start: startOf(phase),
    };
    pirates.decks.push(deck);
    x = left + ship.width;
    return { deck, left, right: x };
  });
  const beach = land(b, pirates, { from: x + lastGap, topY: rimY + rise, flat });
  pirates.seas.push({ from: rim, to: beach.edge, shore: beach.foot });
  b.water({ id: `${id}-sea`, from: rim, to: beach.dry, y: pirates.seaY });
  return { id, rim, rimY, ships: decks, beach };
}

/** Degrees of a wave, as seconds into it. */
const startOf = (phase: number): number => ((((phase % 360) + 360) % 360) / 360) * COVE.wave;

/** A beach, from under the water up to `topY`. */
function land(b: LevelBuilder, pirates: LevelPirates, { from, topY, flat }: { from: number; topY: number; flat: number }) {
  const [rim, rimY] = b.end;
  const footY = pirates.seaY - COVE.beachUnder;
  const climb = Math.tan((COVE.beachDegrees * Math.PI) / 180);
  // It comes out of the water where the last ship ends, so only its wet part is under that.
  const foot = from - (COVE.beachUnder - WADE) / climb;
  b.valley(foot - rim, footY - rimY, SEA_DEPTH);
  const top = foot + (topY - 0.5 - footY) / climb;
  b.road([[top, topY - 0.5], [top + 1.2, topY - 0.22], [top + 2.6, topY - 0.05], [top + 4, topY], [top + 4 + flat, topY]]);
  return { foot, edge: foot + COVE.beachUnder / climb, dry: foot + (COVE.beachUnder - WADE) / climb, top: top + 4, end: top + 4 + flat };
}

/** A big ship tied up between two quays. Ends on the far quay. */
export function mooredShip(b: LevelBuilder, options: { id: string; width: number; degrees: number; phase?: number; look?: ShipLook }) {
  const { id, width, degrees, phase = 0, look = 'galleon' } = options;
  const [rim, y] = b.end;
  const pirates = piratesOf(b, y);
  const left = rim + COVE.plank;
  const right = left + width;
  const farQuay = right + COVE.plank;
  const deck: LevelDeck = {
    id, look, x: middleOf(left, width), y, top: deckTop(width, false), degrees, period: COVE.wave, start: startOf(phase),
    quays: { left: [rim, y], right: [farQuay, y] },
  };
  pirates.decks.push(deck);
  pirates.seas.push({ from: rim, to: farQuay });
  b.valley(farQuay - rim, 0, SEA_DEPTH);
  return { deck, rim, left, right, farQuay, middle: deck.x };
}

/** A robot on a deck, `at` metres from the deck's left end, where that is when the clock starts. */
export function aboard(b: LevelBuilder, deck: LevelDeck, kind: RobotPlacement['kind'], at: number): void {
  const x = deck.x + deck.top[0]![0] + at;
  b.robotAt({ id: b.freeName(kind), kind, x, y: deckHeight(deck, x, 0)! });
}

/** A barrel on a deck, `at` metres from its left end. */
export function barrel(b: LevelBuilder, deck: LevelDeck, at: number, roll: number = BARREL.roll): void {
  const { barrels } = b.pirates!;
  barrels.push({ id: `barrel-${barrels.length + 1}`, deck: deck.id, at: deck.top[0]![0] + at, roll });
}

/** A cannon at `from` that fires at `toX`, which is on the deck given, or else on the road. */
export function shipCannon(b: LevelBuilder, from: { x: number; y: number }, toX: number, deck?: LevelDeck, start = 0, every: number = CANNON.every): void {
  const { cannons } = b.pirates!;
  const to = deck ? { x: toX, y: deck.y, deck: deck.id } : { x: toX, y: b.heightAt(toX) };
  cannons.push({ id: `cannon-${cannons.length + 1}`, from, to, every, start });
}

/** Palm trees on the road. Call it after the first ship. */
export function palms(b: LevelBuilder, ...at: [x: number, scale: number][]): void {
  for (const [x, scale] of at) b.pirates!.palms.push({ x, y: b.heightAt(x), scale });
}
