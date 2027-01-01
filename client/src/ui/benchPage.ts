/** What the workbench's two pages share: how each fits in the dialog, and waiting for the server to answer. */
import type { PrizeId } from '../../../shared/parts.ts';
import type { ProfileClient } from '../net/profileClient.ts';
import { partIconShape, partIconUrl } from './partIcons.ts';

/** Longer than this without an answer, and something is wrong. */
const ANSWER_MS = 8000;
export const NO_ANSWER = "That didn't work. Check the game is still running on the computer, then try again.";

export const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export type BenchPageId = 'weapons' | 'ammo';

export interface BenchPage {
  readonly element: HTMLElement;
  /** What the line at the top says until something happens. */
  readonly hint: string;
  /** The player's things have changed. */
  refresh(): void;
  /** It has just come into sight: whatever they would tap first is ready for the keyboard. */
  focus(): void;
  destroy(): void;
}

export interface BenchPageOptions {
  player: ProfileClient;
  /** Puts words at the top of the workbench. */
  say(text: string): void;
}

/** One thing at a time is asked of the server. */
export class Waiting<Asked> {
  private timer: ReturnType<typeof setTimeout> | null = null;
  asked: Asked | null = null;

  /** `gaveUp` is called if `stop` isn't, in good time. */
  start(asked: Asked, gaveUp: () => void): void {
    this.stop();
    this.asked = asked;
    this.timer = setTimeout(() => {
      this.stop();
      gaveUp();
    }, ANSWER_MS);
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.asked = null;
  }
}

/** The weapon as a dark shape, with the real one over it, uncovered a share for each piece. */
export function weaponPicture(id: PrizeId, colour: string): string {
  const url = partIconUrl(id, colour);
  return `<span class="bench-weapon" style="--shape: ${partIconShape(id)}"><img class="bench-weapon__dark" src="${url}" alt="" draggable="false"><img class="bench-weapon__colour" src="${url}" alt="" draggable="false"></span>`;
}

/** Plays an animation from its start, even if it's playing now. */
export function replay(element: HTMLElement, animation: string): void {
  element.classList.remove(animation);
  void element.offsetWidth;
  element.classList.add(animation);
}
