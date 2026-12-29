/**
 * "Start the level again?" A restart throws away the checkpoints reached,
 * so a stray tap shouldn't do it on its own. Parts found and chests opened
 * are saved on the server and always stay.
 */
export type RestartChoice = 'restart' | 'keepGoing';

export class ConfirmRestart {
  readonly element = document.createElement('div');
  private closed = false;

  /** `friend`: the other player's name, when it restarts for them too. */
  constructor(
    private readonly onChoice: (choice: RestartChoice) => void,
    friend?: string,
  ) {
    this.element.className = 'confirm-backdrop';
    this.element.innerHTML = `
      <div class="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-line">
        <h2 id="confirm-title" class="confirm__title">Start the level again?</h2>
        <p id="confirm-line" class="confirm__line">Back to the very start. You keep every part you've found.</p>
        <div class="confirm__buttons">
          <button type="button" class="soft-button confirm__keep">Keep going</button>
          <button type="button" class="big-button confirm__restart">Start again</button>
        </div>
      </div>`;
    // Set as text: a name is whatever a child typed.
    if (friend) this.element.querySelector('.confirm__line')!.textContent = `You and ${friend} both go back to the very start. You keep every part you've found.`;
    this.element.querySelector('.confirm__keep')!.addEventListener('click', () => this.choose('keepGoing'));
    this.element.querySelector('.confirm__restart')!.addEventListener('click', () => this.choose('restart'));
    this.element.addEventListener('click', (event) => {
      if (event.target === this.element) this.choose('keepGoing');
    });
    this.element.addEventListener('keydown', (event) => this.onKey(event));
  }

  focus(): void {
    this.element.querySelector<HTMLButtonElement>('.confirm__keep')!.focus();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.choose('keepGoing');
      return;
    }
    if (event.key !== 'Tab') return;
    // Keep focus inside the two buttons while the question is up.
    const buttons = [...this.element.querySelectorAll<HTMLButtonElement>('button')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
    buttons[next]!.focus();
    event.preventDefault();
  }

  private choose(choice: RestartChoice): void {
    if (this.closed) return;
    this.closed = true;
    this.element.remove();
    this.onChoice(choice);
  }

  close(): void {
    this.closed = true;
    this.element.remove();
  }
}
