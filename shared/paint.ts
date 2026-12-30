/**
 * The paint shop's rules: which colours there are, and which pictures each of
 * a vehicle's two coats covers.
 *
 * Paint is part of a build. A coat that was never painted is left out, and
 * shows the player's own colour, so saves made before paint look the same.
 * Paint is stored by name, never as a colour code, so nothing but this
 * palette can ever reach the artwork.
 */
import { PLAYER_COLOURS } from './names.ts';

/** In the order the tray shows them. */
export const PAINTS = {
  red: { name: 'Red', hex: '#ff3b4b' },
  orange: { name: 'Orange', hex: PLAYER_COLOURS.p1 },
  yellow: { name: 'Yellow', hex: '#ffd21f' },
  lime: { name: 'Lime', hex: PLAYER_COLOURS.p3 },
  green: { name: 'Green', hex: '#1f9e4d' },
  teal: { name: 'Teal', hex: '#19c9bb' },
  blue: { name: 'Blue', hex: PLAYER_COLOURS.p2 },
  navy: { name: 'Navy', hex: '#2d3fae' },
  purple: { name: 'Purple', hex: '#9149f5' },
  pink: { name: 'Pink', hex: '#ff6fbd' },
  white: { name: 'White', hex: '#f3f6ff' },
  black: { name: 'Black', hex: '#363c50' },
} as const;

export type PaintId = keyof typeof PAINTS;
export const PAINT_IDS = Object.keys(PAINTS) as PaintId[];

/** The body coat covers the car, helicopter or walker and its cabin; the other covers every part bolted on. */
export const COATS = ['body', 'parts'] as const;
export type Coat = (typeof COATS)[number];

export type Paint = Partial<Record<Coat, PaintId>>;

/** The colour each coat is really drawn in. */
export type PaintColours = Record<Coat, string>;

const BODY_ART: ReadonlySet<string> = new Set(['chassis', 'cabin', 'flyer', 'walker', 'walker-hull']);

function isPaintId(value: unknown): value is PaintId {
  return typeof value === 'string' && Object.hasOwn(PAINTS, value);
}

/** The colours to draw a build in. `own` is the player's colour, for any coat not painted. */
export function paintColours(build: { paint?: Paint }, own: string): PaintColours {
  const colour = (coat: Coat) => {
    const id = build.paint?.[coat];
    return id ? PAINTS[id].hex : own;
  };
  return { body: colour('body'), parts: colour('parts') };
}

/** The colour one picture (a file in art/parts, without .svg) is painted. */
export function colourOfArt(art: string, colours: PaintColours): string {
  return BODY_ART.has(art) ? colours.body : colours.parts;
}

/** Paints one coat and leaves the other alone. */
export function repaint<B extends { paint?: Paint }>(build: B, coat: Coat, paint: PaintId): B {
  return { ...build, paint: { ...build.paint, [coat]: paint } };
}

/** Paint from a saved file or a message: only colours on the palette get through. */
export function sanitisePaint(input: unknown): Paint | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const paint: Paint = {};
  for (const coat of COATS) {
    const id = raw[coat];
    if (isPaintId(id)) paint[coat] = id;
  }
  return Object.keys(paint).length ? paint : undefined;
}
