export function wreckWords(seconds: number, lives: number): string {
  if (lives <= 0) return `No lives left! Back to the start in ${seconds}…`;
  if (lives === Infinity) return `Back in ${seconds}…`;
  return lives === 1 ? `Last life! Back in ${seconds}…` : `${lives} lives left. Back in ${seconds}…`;
}

/**
 * The few words the drive screen says out loud: "Checkpoint!", the countdown
 * after a wreck, and the "Stuck?" button. One small element at the top centre,
 * so the messages never pile up on top of each other.
 */
export class DriveNotices {
  readonly element = document.createElement('div');
  private readonly message = document.createElement('p');
  private readonly rescue = document.createElement('button');
  private messageTimer = 0;

  constructor(onRescue: () => void) {
    this.element.className = 'drive-notices';
    this.message.className = 'drive-notice';
    this.message.setAttribute('role', 'status');
    this.message.setAttribute('aria-live', 'polite');
    this.message.hidden = true;
    this.rescue.type = 'button';
    this.rescue.className = 'rescue-button';
    this.rescue.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 21V4M6 4H17L14.5 8L17 12H6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg><span>Stuck? Back to the flag</span>`;
    this.rescue.hidden = true;
    this.rescue.addEventListener('click', () => {
      this.rescue.hidden = true;
      onRescue();
    });
    this.element.append(this.message, this.rescue);
  }

  /** Shows a short message for `seconds`, then hides it. `picture`: what it's about, in front of the words. */
  say(text: string, seconds = 1.6, picture?: string): void {
    this.message.textContent = text;
    if (picture) this.message.prepend(pictureOf(picture));
    this.message.hidden = false;
    this.message.classList.remove('drive-notice--pop');
    void this.message.offsetWidth; // restart the pop animation
    this.message.classList.add('drive-notice--pop');
    this.messageTimer = seconds;
  }

  /** The countdown while a wrecked car is away, and how many lives it has left. Pass 0 seconds to clear it. */
  wreckCountdown(secondsLeft: number, lives: number): void {
    if (secondsLeft <= 0) return;
    const whole = Math.ceil(secondsLeft);
    const text = wreckWords(whole, lives);
    if (this.message.textContent !== text || this.message.hidden) this.say(text, secondsLeft);
  }

  showRescue(show: boolean): void {
    if (this.rescue.hidden === !show) return;
    this.rescue.hidden = !show;
  }

  update(dt: number): void {
    if (this.messageTimer <= 0) return;
    this.messageTimer -= dt;
    if (this.messageTimer <= 0) this.message.hidden = true;
  }
}

function pictureOf(url: string): HTMLImageElement {
  const image = document.createElement('img');
  image.src = url;
  image.alt = '';
  image.className = 'drive-notice__picture';
  return image;
}
