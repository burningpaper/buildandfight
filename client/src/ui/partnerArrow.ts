/**
 * An arrow at the screen edge pointing to a friend when they are out of view
 * (spec §6), in their colour with their name, so nobody gets lost.
 */
export interface ScreenPoint {
  x: number;
  y: number;
}

export interface EdgePoint {
  x: number;
  y: number;
  /** Radians, 0 = pointing right, clockwise (screen y goes down). */
  angle: number;
}

/**
 * Where to put the arrow for a point at (`sx`, `sy`) on a `width` x `height`
 * screen, or null if the point is on screen. The arrow sits `margin` in from
 * the edge (`top` in from the top one), on the line from the screen's centre
 * to the point.
 */
export function edgePoint(sx: number, sy: number, width: number, height: number, margin: number, top = margin): EdgePoint | null {
  if (sx >= 0 && sx <= width && sy >= 0 && sy <= height) return null;
  const cx = width / 2;
  const cy = height / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const halfW = Math.max(1, cx - margin);
  const halfH = Math.max(1, cy - (dy < 0 ? top : margin));
  const scale = Math.min(dx === 0 ? Infinity : halfW / Math.abs(dx), dy === 0 ? Infinity : halfH / Math.abs(dy));
  return { x: cx + dx * scale, y: cy + dy * scale, angle: Math.atan2(dy, dx) };
}

/** Far enough in from the edge for the arrow and the name under it. */
const ARROW_MARGIN = 52;
/** On a phone the health panels, buttons and driving controls are smaller. */
const PHONE_HEIGHT = 500;
/** Under a browser's bars there's less still, and the arrow is smaller too (controls.css). */
const TINY_HEIGHT = 300;
/** Below the health panels and buttons: up a tower, a friend is often straight overhead. */
const arrowTop = (height: number) => (height <= TINY_HEIGHT ? 78 : height <= PHONE_HEIGHT ? 84 : 122);
/** Above the driving controls. */
const arrowBottom = (height: number) => Math.max(arrowTop(height), height - (height <= PHONE_HEIGHT ? 160 : 206));
/** Room for an arrow with a long name under it, so that one doesn't hide the other. */
const ARROW_WIDTH = 150;
const ARROW_HEIGHT = 72;

/** An arrow for each point that's off the screen. Friends in the same direction get theirs side by side. */
export function arrowPoints(points: readonly (ScreenPoint | null)[], width: number, height: number): (EdgePoint | null)[] {
  const top = arrowTop(height);
  const bottom = arrowBottom(height);
  const arrows = points.map((point) => {
    const edge = point && edgePoint(point.x, point.y, width, height, ARROW_MARGIN, top);
    return edge && { ...edge, y: Math.min(edge.y, bottom) };
  });
  const shown = arrows.filter((arrow) => arrow !== null);
  // There are never more than two friends.
  if (shown.length === 2) moveApart(shown[0]!, shown[1]!, { width, top, bottom });
  return arrows;
}

/** How far one name must be from another, over vehicles driving side by side. */
const TAG_HEIGHT = 26;

/**
 * A name over each friend's vehicle that's on the screen, given the top of
 * each vehicle and the arrows. Only with two friends: with one, it's plain
 * who it is.
 */
export function nameTags(tops: readonly (ScreenPoint | null)[], arrows: readonly (EdgePoint | null)[], height: number): (ScreenPoint | null)[] {
  if (tops.length < 2) return tops.map(() => null);
  const highest = arrowTop(height);
  const tags = tops.map((top, i) => (top && !arrows[i] ? { x: top.x, y: Math.max(top.y, highest) } : null));
  const [a, b] = tags;
  if (a && b && Math.abs(a.x - b.x) < ARROW_WIDTH && Math.abs(a.y - b.y) < TAG_HEIGHT) [a.y, b.y] = pair(a.y, b.y, TAG_HEIGHT, highest, Infinity);
  return tags;
}

/** Up and down if there's the height for it, or else sideways. The first friend's is always above, or on the left, so the two don't swap about. */
function moveApart(a: EdgePoint, b: EdgePoint, { width, top, bottom }: { width: number; top: number; bottom: number }): void {
  if (Math.abs(a.x - b.x) >= ARROW_WIDTH || Math.abs(a.y - b.y) >= ARROW_HEIGHT) return;
  if (bottom - top >= ARROW_HEIGHT) [a.y, b.y] = pair(a.y, b.y, ARROW_HEIGHT, top, bottom);
  else [a.x, b.x] = pair(a.x, b.x, ARROW_WIDTH, ARROW_MARGIN, width - ARROW_MARGIN);
}

/** Two places this far apart, around the middle of where they were, and between `min` and `max`. */
function pair(a: number, b: number, gap: number, min: number, max: number): [number, number] {
  const first = Math.min(Math.max((a + b - gap) / 2, min), max - gap);
  return [first, first + gap];
}

export class PartnerArrow {
  readonly element = document.createElement('div');
  private readonly pointer: SVGElement;
  private shown: (ScreenPoint & { angle: number | null }) | null = null;

  constructor() {
    this.element.className = 'partner-arrow';
    this.element.hidden = true;
    this.element.setAttribute('aria-hidden', 'true');
    this.element.innerHTML = `
      <svg class="partner-arrow__point" viewBox="0 0 40 40"><path d="M8 8L34 20L8 32L14 20Z" fill="currentColor" stroke="#141a33" stroke-width="3" stroke-linejoin="round"/></svg>
      <span class="partner-arrow__name"></span>`;
    this.pointer = this.element.querySelector('.partner-arrow__point')!;
  }

  setPartner(name: string, colour: string): void {
    this.element.style.setProperty('--partner', colour);
    this.element.querySelector('.partner-arrow__name')!.textContent = name;
  }

  /** Shows the arrow, or just the name, or neither. Called every frame. */
  show(arrow: EdgePoint | null, tag: ScreenPoint | null): void {
    const point = arrow ?? (tag && { ...tag, angle: null });
    const { shown } = this;
    if (point?.x === shown?.x && point?.y === shown?.y && point?.angle === shown?.angle) return;
    this.shown = point;
    this.element.hidden = point === null;
    if (!point) return;
    this.element.style.transform = `translate(${point.x}px, ${point.y}px)`;
    this.element.classList.toggle('is-tag', point.angle === null);
    if (point.angle !== null) this.pointer.style.transform = `rotate(${point.angle}rad)`;
  }
}
