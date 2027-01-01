/**
 * The on-screen driving buttons, plus keyboard keys for testing on a Mac.
 *
 * Each button tracks its own pointer, so several can be held at once
 * (drive + boost, spec §6). Pointer capture keeps a button held even if the
 * finger slides a little off it; lifting the finger always lets go.
 */
import type { PaintColours } from '../../../shared/paint.ts';
import { NO_CONTROLS, type Controls } from '../../../shared/sim/vehicle.ts';
import type { PartId } from '../../../shared/parts.ts';
import { paintedIconUrl } from '../ui/partIcons.ts';

export type ControlName = keyof Controls | 'fire' | 'grab' | 'flip';
export type HeldControls = Controls & { fire: boolean; grab: boolean; flip: boolean };

const KEYS: Record<string, ControlName> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'boost',
  ShiftLeft: 'boost',
  ArrowUp: 'hop',
  KeyW: 'hop',
  KeyF: 'fire',
  Enter: 'fire',
  ArrowDown: 'down',
  KeyS: 'down',
  KeyE: 'lift',
  KeyG: 'grab',
  KeyQ: 'flip',
};

/** After a hiccup, a pile of old taps doesn't all go off. */
const MOST_TAPS_WAITING = 2;

const ARROW = (d: string) =>
  `<svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export interface ActionButton {
  control: 'boost' | 'fire' | 'hop' | 'lift' | 'down' | 'grab' | 'flip';
  label: string;
  /** The picture on the button: a part, or the helicopter's rotor. Without one, an arrow down. */
  part?: PartId;
}

/** Lift and Down go one above the other, so a thumb finds up and down where they should be. */
const isClimb = (action: ActionButton) => action.control === 'down' || action.control === 'lift';

const actionButton = ({ control, label, part }: ActionButton, colours: PaintColours): string => `
  <button type="button" class="action-button action-button--${control}" data-control="${control}">
    ${part ? `<img src="${paintedIconUrl(part, colours)}" alt="" draggable="false" />` : ARROW('M5 9L12 16L19 9')}
    <span>${label}</span>
  </button>`;

export class TouchControls {
  readonly element: HTMLElement;
  private readonly held: HeldControls = { ...NO_CONTROLS, fire: false, grab: false, flip: false };
  /** Presses of Fire the game hasn't used yet. Counted, so a tap quicker than a frame, or a second thumb, isn't lost. */
  private fireTaps = 0;
  private readonly keyHeld = new Set<ControlName>();
  private readonly buttons = new Map<ControlName, HTMLButtonElement>();
  private readonly chargeShown = new Map<ControlName, number>();
  private readonly onKeyDown = (e: KeyboardEvent) => this.key(e, true);
  private readonly onKeyUp = (e: KeyboardEvent) => this.key(e, false);
  private readonly onBlur = () => this.releaseAll();

  /** Up and W mean Hop; with nothing to hop with, they mean Lift. */
  private readonly upMeansLift: boolean;

  constructor(actions: ActionButton[], colours: PaintColours) {
    this.upMeansLift = actions.some((a) => a.control === 'lift') && !actions.some((a) => a.control === 'hop');
    this.element = document.createElement('div');
    this.element.className = 'controls';
    this.element.innerHTML = `
      <div class="controls__drive">
        <button type="button" class="drive-button" data-control="left" aria-label="Drive left">${ARROW('M15 5L8 12L15 19')}</button>
        <button type="button" class="drive-button" data-control="right" aria-label="Drive right">${ARROW('M9 5L16 12L9 19')}</button>
      </div>
      <div class="controls__actions">
        ${actions.filter((a) => !isClimb(a)).map((a) => actionButton(a, colours)).join('')}
        ${actions.some(isClimb) ? `<div class="controls__climb">${actions.filter(isClimb).map((a) => actionButton(a, colours)).join('')}</div>` : ''}
      </div>`;
    for (const button of this.element.querySelectorAll<HTMLButtonElement>('[data-control]')) {
      const control = button.dataset.control as ControlName;
      this.buttons.set(control, button);
      this.wire(button, control);
    }
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private wire(button: HTMLButtonElement, control: ControlName): void {
    const press = (event: PointerEvent) => {
      event.preventDefault();
      this.press(control);
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
        // Capture only keeps a sliding finger on the button; the press still counts without it.
      }
    };
    const release = () => this.set(control, false);
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    // Keyboard users: Space/Enter on a focused button presses it briefly.
    button.addEventListener('click', (event) => {
      if (event.detail === 0) {
        this.press(control);
        setTimeout(() => this.set(control, false), 150);
      }
    });
  }

  private key(event: KeyboardEvent, down: boolean): void {
    const mapped = KEYS[event.code];
    const control = mapped === 'hop' && this.upMeansLift ? 'lift' : mapped;
    if (!control || (event.target as Element | null)?.closest('input, textarea')) return;
    // A key let go is always let go, wherever the focus has moved to.
    if (this.pressesOtherButton(event)) {
      if (down) return;
    } else {
      event.preventDefault();
    }
    if (down && !event.repeat && control === 'fire') this.countTap();
    if (down) this.keyHeld.add(control);
    else this.keyHeld.delete(control);
    this.set(control, down || this.keyHeld.has(control));
  }

  /** Enter or Space on a button that isn't one of these, such as a card's "Play again": that button's to answer. */
  private pressesOtherButton(event: KeyboardEvent): boolean {
    if (event.code !== 'Enter' && event.code !== 'Space') return false;
    const button = (event.target as Element | null)?.closest('button');
    return button != null && !this.element.contains(button);
  }

  private press(control: ControlName): void {
    if (control === 'fire') this.countTap();
    this.set(control, true);
  }

  private countTap(): void {
    this.fireTaps = Math.min(MOST_TAPS_WAITING, this.fireTaps + 1);
  }

  /** Whether Fire has been pressed since it last said so. Each press counts once. */
  takeFireTap(): boolean {
    if (this.fireTaps === 0) return false;
    this.fireTaps--;
    return true;
  }

  private set(control: ControlName, down: boolean): void {
    this.held[control] = down;
    this.buttons.get(control)?.classList.toggle('is-held', down);
  }

  releaseAll(): void {
    for (const control of Object.keys(this.held) as ControlName[]) this.set(control, false);
    this.keyHeld.clear();
    this.fireTaps = 0;
  }

  read(): HeldControls {
    return { ...this.held };
  }

  /** Puts something over a button, if it's there. It goes with the button, and doesn't catch taps. */
  putOver(control: ControlName, element: HTMLElement): void {
    this.buttons.get(control)?.append(element);
  }

  /** Shows how charged a button is (the booster's recharge ring). Called every frame, so the page is only touched when it changes. */
  setCharge(control: ControlName, charge: number): void {
    const button = this.buttons.get(control);
    if (!button || this.chargeShown.get(control) === charge) return;
    this.chargeShown.set(control, charge);
    button.style.setProperty('--charge', String(charge));
    button.classList.toggle('is-charging', charge < 1);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.element.remove();
  }
}
