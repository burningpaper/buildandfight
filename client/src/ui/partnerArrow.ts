/**
 * An arrow at the screen edge pointing to the other player when they are out
 * of view (spec §6), in their colour with their name, so nobody gets lost.
 */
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
/** Below the health bars and buttons: up a tower, a friend is often straight overhead. */
const ARROW_TOP = 122;

export class PartnerArrow {
  readonly element = document.createElement('div');
  private readonly pointer: SVGElement;
  private shown: EdgePoint | null = null;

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

  /** Points at the partner's screen position; hides when they're on screen (or `null`). Called every frame. */
  update(screen: { x: number; y: number } | null, width: number, height: number): void {
    const point = screen ? edgePoint(screen.x, screen.y, width, height, ARROW_MARGIN, ARROW_TOP) : null;
    const { shown } = this;
    if (point?.x === shown?.x && point?.y === shown?.y && point?.angle === shown?.angle) return;
    this.shown = point;
    this.element.hidden = point === null;
    if (!point) return;
    this.element.style.transform = `translate(${point.x}px, ${point.y}px)`;
    this.pointer.style.transform = `rotate(${point.angle}rad)`;
  }
}
