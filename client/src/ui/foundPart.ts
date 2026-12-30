/**
 * The found-a-part moment (spec §6): light pours out, the part spins with
 * its name, and two buttons: "Keep driving" and "Fit it now". A weapon's
 * piece has the same moment, and with the last one, "Build it now". So has a
 * prize won from a boss, over the win's own card.
 *
 * It's a small modal dialog: focus moves to "Keep driving" ("Great!" for a
 * prize), Escape means the same, and focus goes back where it was when it closes.
 */
import { PARTS, PRIZES, type PrizeId } from '../../../shared/parts.ts';
import { PIECE_NAMES, WEAPONS, weaponOf, type PieceId } from '../../../shared/pieces.ts';
import { escapeHtml } from './html.ts';
import { pieceUrl } from './pieceArt.ts';
import { partIconUrl } from './partIcons.ts';
import { trapTab } from './trapTab.ts';

export type FoundChoice = 'keepDriving' | 'fitNow';

/** What the card says about a find. */
export interface Find {
  picture: string;
  name: string;
  does: string;
  /** The yellow button's words. Without it, there's only "Keep driving". */
  now?: string;
  /** For something won, not found: the words over the title, the title, and the white button's. */
  won?: { kicker: string; title: string; keep: string };
}

export function partFind(part: PrizeId, colour: string): Find {
  const { name, does } = PRIZES[part];
  return { picture: partIconUrl(part, colour), name, does, now: part === 'walker' ? 'Try it now' : 'Fit it now' };
}

/** Wheels come in twos: one win is enough for both axles. */
export function prizeFind(part: PrizeId, colour: string): Find {
  return { ...partFind(part, colour), now: 'Fit them now', won: { kicker: 'You won', title: `${PRIZES[part].name}s!`, keep: 'Great!' } };
}

/** `found`: every piece this player has, this one among them. */
export function pieceFind(piece: PieceId, found: readonly PieceId[]): Find {
  const weapon = weaponOf(piece);
  const all = WEAPONS[weapon].length;
  const have = WEAPONS[weapon].filter((id) => found.includes(id)).length;
  const what = PARTS[weapon].name.toLowerCase();
  const done = have === all;
  return {
    picture: pieceUrl(piece),
    name: PIECE_NAMES[piece],
    does: done ? `That's every piece of the ${what}!` : `Piece ${have} of ${all} for the ${what}`,
    ...(done ? { now: 'Build it now' } : {}),
  };
}

export class FoundPart {
  readonly element = document.createElement('div');
  private readonly previousFocus = document.activeElement as HTMLElement | null;
  private closed = false;

  constructor(
    { picture, name, does, now, won }: Find,
    private readonly onChoose: (choice: FoundChoice) => void,
  ) {
    const words = won ?? { kicker: 'You found', title: `The ${name.toLowerCase()}!`, keep: 'Keep driving' };
    this.element.className = 'found';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-labelledby', 'found-title');
    this.element.setAttribute('aria-describedby', 'found-does');
    this.element.innerHTML = `
      <div class="found__card">
        <div class="found__burst" aria-hidden="true">
          <div class="found__rays"></div>
          <img class="found__part" src="${picture}" alt="">
        </div>
        <p class="found__kicker">${words.kicker}</p>
        <h2 class="found__title" id="found-title">${escapeHtml(words.title)}</h2>
        <p class="found__does" id="found-does">${escapeHtml(does)}</p>
        <div class="found__buttons">
          <button type="button" class="soft-button found__keep">${words.keep}</button>
          ${now ? `<button type="button" class="big-button found__fit">${now}</button>` : ''}
        </div>
      </div>`;
    this.element.querySelector('.found__keep')!.addEventListener('click', () => this.choose('keepDriving'));
    this.element.querySelector('.found__fit')?.addEventListener('click', () => this.choose('fitNow'));
    this.element.addEventListener('keydown', this.onKey);
  }

  /** Call once it's in the page. */
  focus(): void {
    this.element.querySelector<HTMLButtonElement>('.found__keep')!.focus();
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.choose('keepDriving');
      return;
    }
    trapTab(event, this.element);
  };

  private choose(choice: FoundChoice): void {
    if (this.closed) return;
    this.closed = true;
    this.close();
    this.onChoose(choice);
  }

  close(): void {
    this.closed = true;
    this.element.removeEventListener('keydown', this.onKey);
    this.element.remove();
    this.previousFocus?.focus?.();
  }
}
