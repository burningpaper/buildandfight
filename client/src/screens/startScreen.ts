/**
 * Start: the game's name, two big player buttons (names can be changed),
 * then "Play alone" or "Play together" (spec §6). Opened from a scanned QR
 * link, the second button joins that game straight away. A small button in the
 * corner starts the whole game again.
 */
import { GAME_NAME } from '../../../shared/names.ts';
import { MAX_NAME_LENGTH, PROFILE_IDS, defaultProfile, type ProfileId } from '../../../shared/profile.ts';
import type { App, Screen } from '../app.ts';
import { lastChosenProfile } from '../net/profileClient.ts';
import { StartOverDialog } from '../ui/startOverDialog.ts';
import { soundButton } from '../ui/soundButton.ts';
import { vehicleSvg } from '../ui/vehiclePreview.ts';
import { escapeHtml } from '../ui/html.ts';

export interface StartActions {
  playAlone(id: ProfileId): void;
  playTogether?(id: ProfileId): void;
  /** The code from a scanned QR link, if this page was opened from one. */
  joinCode?: string;
  /** Why we're back here, if nobody asked to be. */
  notice?: string;
}

export class StartScreen implements Screen {
  private readonly root = document.createElement('section');
  private chosen: ProfileId;
  private dialog: StartOverDialog | null = null;
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    private readonly app: App,
    private readonly actions: StartActions,
  ) {
    this.chosen = app.player?.id ?? lastChosenProfile() ?? 'p1';
    this.root.className = 'start screen-enter';
    this.root.innerHTML = `
      <h1 class="start__title">${GAME_NAME}</h1>
      ${actions.notice ? `<p class="start__notice" role="status">${escapeHtml(actions.notice)}</p>` : ''}
      <p class="start__ask">Who's playing?</p>
      <div class="start__players" role="radiogroup" aria-label="Choose your player">
        ${PROFILE_IDS.map((id) => this.playerCard(id)).join('')}
      </div>
      <div class="start__play">
        <button type="button" class="big-button" data-action="alone">Play alone</button>
        ${actions.playTogether ? `<button type="button" class="big-button big-button--blue" data-action="together">${actions.joinCode ? `Join game ${actions.joinCode}` : 'Play together'}</button>` : ''}
      </div>
      <button type="button" class="soft-button start__over">Start the whole game again</button>`;
    this.root.append(soundButton(app.sounds));
    app.ui.appendChild(this.root);
    for (const id of PROFILE_IDS) this.wireCard(id);
    this.root.querySelector('[data-action="alone"]')!.addEventListener('click', () => actions.playAlone(this.chosen));
    this.root.querySelector('[data-action="together"]')?.addEventListener('click', () => actions.playTogether?.(this.chosen));
    this.root.querySelector('.start__over')!.addEventListener('click', () => this.askStartOver());
    this.select(this.chosen);
    // Show each player's saved name once the server sends it.
    this.unsubscribe.push(
      app.connection.on('players', ({ players }) => {
        for (const p of players) this.setName(p.id, p.name);
      }),
      app.connection.onOpen(() => app.connection.send({ t: 'listPlayers' })),
    );
  }

  private playerCard(id: ProfileId): string {
    const profile = defaultProfile(id);
    return `
      <div class="player-card" data-player="${id}" style="--player:${profile.colour}">
        <button type="button" class="player-card__pick" role="radio" aria-checked="false">
          ${vehicleSvg(profile.build, profile.colour, 'player-card__car')}
          <span class="player-card__name">${escapeHtml(profile.name)}</span>
        </button>
        <button type="button" class="player-card__rename" aria-label="Change ${escapeHtml(profile.name)}'s name">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>
        </button>
      </div>`;
  }

  private wireCard(id: ProfileId): void {
    const card = this.root.querySelector<HTMLElement>(`[data-player="${id}"]`)!;
    card.querySelector('.player-card__pick')!.addEventListener('click', () => this.select(id));
    card.querySelector('.player-card__rename')!.addEventListener('click', () => this.startRename(id, card));
  }

  private select(id: ProfileId): void {
    this.chosen = id;
    this.app.choosePlayer(id);
    for (const card of this.root.querySelectorAll<HTMLElement>('.player-card')) {
      const on = card.dataset.player === id;
      card.classList.toggle('is-chosen', on);
      card.querySelector('.player-card__pick')!.setAttribute('aria-checked', String(on));
    }
  }

  private askStartOver(): void {
    if (this.dialog) return;
    const players = PROFILE_IDS.map((id) => ({
      id,
      name: this.root.querySelector(`[data-player="${id}"] .player-card__name`)?.textContent ?? defaultProfile(id).name,
      colour: defaultProfile(id).colour,
    }));
    this.dialog = new StartOverDialog(this.app.connection, players, () => {
      this.dialog = null;
      this.root.querySelector<HTMLElement>('.start__over')!.focus();
    });
    this.root.append(this.dialog.element);
    this.dialog.focus();
  }

  private setName(id: ProfileId, name: string): void {
    const card = this.root.querySelector<HTMLElement>(`[data-player="${id}"]`);
    const label = card?.querySelector('.player-card__name');
    if (label && !card?.querySelector('input')) label.textContent = name;
    card?.querySelector('.player-card__rename')?.setAttribute('aria-label', `Change ${name}'s name`);
  }

  private startRename(id: ProfileId, card: HTMLElement): void {
    const label = card.querySelector<HTMLElement>('.player-card__name')!;
    const input = document.createElement('input');
    input.className = 'player-card__input';
    input.maxLength = MAX_NAME_LENGTH;
    input.value = label.textContent ?? '';
    input.setAttribute('aria-label', 'New name');
    input.enterKeyHint = 'done';
    label.replaceWith(input);
    input.focus();
    input.select();
    const finish = (save: boolean) => {
      const name = input.value.trim();
      input.replaceWith(label);
      if (save && name) {
        label.textContent = name;
        this.app.connection.send({ t: 'rename', profile: id, name });
      }
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true), { once: true });
  }

  destroy(): void {
    for (const off of this.unsubscribe) off();
    this.dialog?.close();
    this.root.remove();
  }
}
