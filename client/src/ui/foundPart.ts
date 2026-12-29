/**
 * The found-a-part moment (spec §6): light pours out, the part spins with
 * its name, and two buttons: "Keep driving" and "Fit it now".
 *
 * It's a small modal dialog: focus moves to "Keep driving", Escape means the
 * same, and focus goes back where it was when it closes.
 */
import { PRIZES, type PrizeId } from '../../../shared/parts.ts';
import { escapeHtml } from './html.ts';
import { partIconUrl } from './partIcons.ts';

export type FoundChoice = 'keepDriving' | 'fitNow';

export class FoundPart {
  readonly element = document.createElement('div');
  private readonly previousFocus = document.activeElement as HTMLElement | null;
  private closed = false;

  constructor(
    part: PrizeId,
    colour: string,
    private readonly onChoose: (choice: FoundChoice) => void,
  ) {
    const { name, does } = PRIZES[part];
    this.element.className = 'found';
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-labelledby', 'found-title');
    this.element.setAttribute('aria-describedby', 'found-does');
    this.element.innerHTML = `
      <div class="found__card">
        <div class="found__burst" aria-hidden="true">
          <div class="found__rays"></div>
          <img class="found__part" src="${partIconUrl(part, colour)}" alt="">
        </div>
        <p class="found__kicker">You found</p>
        <h2 class="found__title" id="found-title">The ${escapeHtml(name.toLowerCase())}!</h2>
        <p class="found__does" id="found-does">${escapeHtml(does)}</p>
        <div class="found__buttons">
          <button type="button" class="soft-button found__keep">Keep driving</button>
          <button type="button" class="big-button found__fit">${part === 'walker' ? 'Try it now' : 'Fit it now'}</button>
        </div>
      </div>`;
    this.element.querySelector('.found__keep')!.addEventListener('click', () => this.choose('keepDriving'));
    this.element.querySelector('.found__fit')!.addEventListener('click', () => this.choose('fitNow'));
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
    if (event.key !== 'Tab') return;
    // Keep Tab inside the two buttons while the dialog is open.
    const buttons = [...this.element.querySelectorAll<HTMLButtonElement>('button')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
    event.preventDefault();
    buttons[next]!.focus();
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
