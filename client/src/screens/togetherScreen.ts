/**
 * Play together (spec §6): one player taps "New game" and gets a four-letter
 * code and a QR code; the other types the code or scans it.
 *
 * The screen moves on by itself when the second player arrives, on both
 * devices at once, so nobody has to tap "Go" on a lobby.
 */
import QRCode from 'qrcode';
import type { ProfileId } from '../../../shared/profile.ts';
import { ROOM_CODE_LENGTH, joinUrl, normaliseRoomCode } from '../../../shared/roomCode.ts';
import type { App, Screen } from '../app.ts';
import type { RoomGoneReason, RoomUpdate } from '../net/roomClient.ts';
import { soundButton } from '../ui/soundButton.ts';

export interface TogetherOptions {
  /** A code from a scanned QR link: join it straight away. */
  joinCode?: string;
  onTogether(): void;
  onBack(): void;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export class TogetherScreen implements Screen {
  private readonly root = document.createElement('section');
  private readonly stopListening: () => void;
  private typedCode = '';

  constructor(
    private readonly app: App,
    private readonly options: TogetherOptions,
  ) {
    this.root.className = 'together screen-enter';
    this.root.style.setProperty('--player', app.requirePlayer().profile.colour);
    this.root.innerHTML = this.skeleton();
    this.root.querySelector('.together__header')!.append(soundButton(app.sounds));
    app.ui.appendChild(this.root);
    this.wire();
    this.stopListening = app.room.onChange((update) => this.onRoom(update));
    if (options.joinCode) this.joinCode(options.joinCode);
    else this.onRoom({ room: app.room.room });
  }

  private skeleton(): string {
    return `
      <header class="together__header">
        <button type="button" class="back-button" aria-label="Back to start">
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5L8 12L15 19" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <h1 class="together__title">Play together</h1>
      </header>
      <div class="together__cards">
        <section class="panel together__card together__new" aria-labelledby="together-new-title">
          <h2 id="together-new-title">Start a new game</h2>
          <div class="together__new-start">
            <p class="together__line">You get a code to show the other player.</p>
            <button type="button" class="big-button together__make">New game</button>
          </div>
          <div class="together__waiting" hidden>
            <div class="together__code-row">
              <div class="together__code" role="img"></div>
              <div class="together__qr" aria-hidden="true"></div>
            </div>
            <p class="together__line together__how"></p>
            <p class="together__status" aria-live="polite"><span class="together__pulse" aria-hidden="true"></span><span class="together__status-text"></span></p>
          </div>
        </section>
        <section class="panel together__card together__join" aria-labelledby="together-join-title">
          <h2 id="together-join-title">Join a game</h2>
          <p class="together__line">Type the code from the other screen.</p>
          <form class="together__form" novalidate>
            <label class="visually-hidden" for="together-code">Game code, ${ROOM_CODE_LENGTH} letters</label>
            <div class="together__boxes">
              <input id="together-code" class="together__input" maxlength="${ROOM_CODE_LENGTH}" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" />
              ${'<span class="together__box" aria-hidden="true"></span>'.repeat(ROOM_CODE_LENGTH)}
            </div>
            <button type="submit" class="big-button big-button--blue together__go">Join</button>
          </form>
          <p class="together__error" role="alert"></p>
        </section>
      </div>`;
  }

  private wire(): void {
    this.root.querySelector('.back-button')!.addEventListener('click', () => {
      this.app.room.leave();
      this.options.onBack();
    });
    this.root.querySelector('.together__make')!.addEventListener('click', () => {
      this.showError('');
      this.app.room.create();
    });
    const input = this.root.querySelector<HTMLInputElement>('.together__input')!;
    input.addEventListener('input', () => {
      this.typedCode = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, ROOM_CODE_LENGTH);
      input.value = this.typedCode;
      this.showError('');
      this.renderBoxes();
    });
    this.root.querySelector('.together__form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      this.joinCode(this.typedCode);
    });
    this.renderBoxes();
  }

  private joinCode(typed: string): void {
    const code = normaliseRoomCode(typed);
    if (!code) {
      this.showError(typed.length < ROOM_CODE_LENGTH ? `The code has ${ROOM_CODE_LENGTH} letters.` : "That isn't a game code. Check the letters.");
      return;
    }
    const input = this.root.querySelector<HTMLInputElement>('.together__input')!;
    input.value = this.typedCode = code;
    this.renderBoxes();
    this.showError('');
    this.root.querySelector('.together__go')!.textContent = 'Joining…';
    this.app.room.join(code);
  }

  private onRoom({ room, gone }: RoomUpdate): void {
    this.root.querySelector('.together__go')!.textContent = 'Join';
    if (gone) {
      this.showWaiting(null);
      if (gone !== 'left') this.showError(goneMessage(gone, this.typedCode));
      return;
    }
    if (!room) {
      this.showWaiting(null);
      return;
    }
    if (room.members.length >= 2) {
      this.options.onTogether();
      return;
    }
    this.showWaiting(room.code);
  }

  /** Swaps the New game card between its button and the code to share. */
  private showWaiting(code: string | null): void {
    const start = this.root.querySelector<HTMLElement>('.together__new-start')!;
    const waiting = this.root.querySelector<HTMLElement>('.together__waiting')!;
    this.root.classList.toggle('is-hosting', code !== null);
    start.hidden = code !== null;
    waiting.hidden = code === null;
    this.root.querySelector<HTMLElement>('.together__join')!.hidden = code !== null;
    this.root.querySelector('#together-new-title')!.textContent = code ? 'Your game code' : 'Start a new game';
    if (!code) return;
    const box = this.root.querySelector<HTMLElement>('.together__code')!;
    if (box.dataset.code === code) return;
    box.dataset.code = code;
    box.setAttribute('aria-label', `Game code ${[...code].join(' ')}`);
    box.innerHTML = [...code].map((letter, i) => `<span style="--i:${i}">${letter}</span>`).join('');
    const other = this.otherPlayerName();
    this.root.querySelector('.together__how')!.textContent = `On the other screen, tap Play together and type this code. Or point its camera at the square.`;
    this.root.querySelector('.together__status-text')!.textContent = `Waiting for ${other}…`;
    void this.drawQr(code);
  }

  private async drawQr(code: string): Promise<void> {
    const box = this.root.querySelector<HTMLElement>('.together__qr')!;
    if (LOCAL_HOSTS.has(location.hostname)) {
      // A phone camera can't reach "localhost": that's this computer, not theirs.
      box.innerHTML = '<p class="together__qr-note">Open the game on its Wi-Fi address to use the camera.</p>';
      return;
    }
    try {
      box.innerHTML = await QRCode.toString(joinUrl(location.origin, code), {
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#141a33', light: '#ffffff' },
      });
    } catch (error) {
      console.warn('[together] could not draw the QR code:', error);
      box.innerHTML = '<p class="together__qr-note">Type the code instead.</p>';
    }
  }

  private otherPlayerName(): string {
    const me: ProfileId = this.app.requirePlayer().id;
    return me === 'p1' ? 'Player 2' : 'Player 1';
  }

  private renderBoxes(): void {
    const boxes = this.root.querySelectorAll<HTMLElement>('.together__box');
    boxes.forEach((box, i) => {
      box.textContent = this.typedCode[i] ?? '';
      box.classList.toggle('is-filled', i < this.typedCode.length);
      box.classList.toggle('is-next', i === this.typedCode.length);
    });
  }

  private showError(text: string): void {
    const line = this.root.querySelector<HTMLElement>('.together__error')!;
    line.textContent = text;
    if (text) {
      const boxes = this.root.querySelector<HTMLElement>('.together__boxes')!;
      boxes.classList.remove('is-wrong');
      void boxes.offsetWidth; // restart the shake
      boxes.classList.add('is-wrong');
    }
  }

  destroy(): void {
    this.stopListening();
    this.root.remove();
  }
}

function goneMessage(reason: RoomGoneReason, code: string): string {
  switch (reason) {
    case 'notFound':
      return code ? `No game called ${code}. Check the letters and try again.` : 'That game has ended.';
    case 'full':
      return 'That game already has two players.';
    case 'sameProfile':
      return "You're already in that game on another screen. Go back and pick the other player.";
    case 'left':
      return '';
  }
}
