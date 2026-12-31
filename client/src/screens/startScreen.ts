/**
 * Start: the game's name, who's playing, then "Play alone" or "Play together"
 * (spec §6). Players are picked by name from a drop-down list, with "New
 * player" at the bottom, and each device remembers who played last. Opened from
 * a scanned QR link, the second button joins that game straight away. A small
 * button in the corner starts the whole game again.
 *
 * Choosing a name only looks. A player is taken when "Play" is tapped, and
 * the server may say no: they could be on another device.
 */
import { DIFFICULTY_WORDS } from '../../../shared/difficulty.ts';
import { FAVOURITE_COLOURS, GAME_NAME } from '../../../shared/names.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import type { PlayerCard } from '../../../shared/protocol.ts';
import type { App, Screen } from '../app.ts';
import { cantPlayLine } from '../net/cantPlay.ts';
import { deviceId, lastPlayer } from '../net/profileClient.ts';
import { difficultyBars } from '../ui/difficultyPicker.ts';
import { PlayerDialog } from '../ui/playerDialog.ts';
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

const NEW = 'new';
/** Without an answer after this long, play anyway: it's saved here until the server's back. */
const ANSWER_MS = 4000;

export class StartScreen implements Screen {
  private readonly root = document.createElement('section');
  /** Everybody, as the server last said. Until it does, whoever played here last. */
  private players: PlayerCard[];
  private chosen: ProfileId | null;
  private dialog: { close(): void } | null = null;
  /** Waiting to hear whether we may play. */
  private stopAsking: (() => void) | null = null;
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    private readonly app: App,
    private readonly actions: StartActions,
  ) {
    const last = lastPlayer();
    this.players = last ? [{ ...last, playing: false }] : [];
    this.chosen = last?.id ?? null;
    this.root.className = 'start screen-enter';
    this.root.innerHTML = `
      <h1 class="start__title">${GAME_NAME}</h1>
      <p class="start__notice" role="status"></p>
      <div class="start__who">
        <span class="start__level" id="who-level"></span>
        <div class="start__car"></div>
        <label class="start__ask" for="who">Who's playing?</label>
        <div class="start__pick">
          <select id="who" class="start__list" aria-describedby="who-level"></select>
          <button type="button" class="start__change">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>
          </button>
        </div>
      </div>
      <div class="start__play">
        <button type="button" class="big-button" data-action="alone">Play alone</button>
        ${actions.playTogether ? `<button type="button" class="big-button big-button--blue" data-action="together">${actions.joinCode ? `Join game ${escapeHtml(actions.joinCode)}` : 'Play together'}</button>` : ''}
      </div>
      <button type="button" class="soft-button start__over">Start the whole game again</button>`;
    this.root.append(soundButton(app.sounds));
    app.ui.appendChild(this.root);
    this.list.addEventListener('change', () => this.listChanged());
    this.root.querySelector('.start__change')!.addEventListener('click', () => this.openPlayerDialog(this.player));
    this.root.querySelector('[data-action="alone"]')!.addEventListener('click', () => this.play((id) => actions.playAlone(id)));
    this.root.querySelector('[data-action="together"]')?.addEventListener('click', () => this.play((id) => actions.playTogether?.(id)));
    this.root.querySelector('.start__over')!.addEventListener('click', () => this.askStartOver());
    this.notice(actions.notice ?? '');
    this.render();
    this.unsubscribe.push(
      app.connection.on('players', ({ players }) => this.hearPlayers(players)),
      app.connection.onOpen(() => app.connection.send({ t: 'listPlayers', device: deviceId() })),
    );
  }

  private get list(): HTMLSelectElement {
    return this.root.querySelector('.start__list')!;
  }

  private get player(): PlayerCard | null {
    return this.players.find((p) => p.id === this.chosen) ?? null;
  }

  private hearPlayers(players: PlayerCard[]): void {
    this.players = players;
    if (!this.player) this.chosen = players.find((p) => !p.playing)?.id ?? players[0]?.id ?? null;
    this.render();
  }

  // ---------------------------------------------------------------- what's on screen

  private render(): void {
    const { player, list } = this;
    const options = this.players.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}${p.playing ? ' (playing)' : ''}</option>`);
    if (!player) options.unshift('<option value="" disabled>Choose a player</option>');
    options.push(`<option value="${NEW}">New player…</option>`);
    // Redrawing a list that's open would shut it.
    const html = options.join('');
    if (list.dataset.drawn !== html) {
      list.innerHTML = html;
      list.dataset.drawn = html;
    }
    list.value = player?.id ?? '';
    this.root.style.setProperty('--player', player?.colour ?? FAVOURITE_COLOURS[0].hex);
    this.renderCar(player);
    this.renderLevel(player);
    const change = this.root.querySelector<HTMLButtonElement>('.start__change')!;
    change.hidden = !player;
    change.setAttribute('aria-label', `Change ${player?.name ?? 'player'}`);
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('.start__play button')) button.disabled = !player || player.playing || this.stopAsking !== null;
    this.root.querySelector<HTMLButtonElement>('.start__over')!.disabled = !player;
    if (player?.playing) this.notice(cantPlayLine(player.name, 'busy'), 'busy');
    else if (this.root.dataset.notice === 'busy') this.notice('');
  }

  private renderCar(player: PlayerCard | null): void {
    const box = this.root.querySelector<HTMLElement>('.start__car')!;
    const look = player ? JSON.stringify([player.id, player.build, player.colour]) : '';
    if (box.dataset.look === look) return;
    box.dataset.look = look;
    box.innerHTML = player ? vehicleSvg(player.build, player.colour, 'start__svg') : '';
  }

  private renderLevel(player: PlayerCard | null): void {
    const tag = this.root.querySelector<HTMLElement>('.start__level')!;
    tag.hidden = !player;
    if (player) tag.innerHTML = `${difficultyBars(player.difficulty)}${DIFFICULTY_WORDS[player.difficulty].name}`;
  }

  private notice(text: string, kind = ''): void {
    const line = this.root.querySelector<HTMLElement>('.start__notice')!;
    if (line.textContent !== text) line.textContent = text;
    this.root.dataset.notice = kind;
  }

  // ---------------------------------------------------------------- choosing and playing

  private listChanged(): void {
    if (this.list.value === NEW) {
      this.list.value = this.chosen ?? '';
      this.openPlayerDialog(null);
      return;
    }
    this.chosen = this.list.value;
    this.notice('');
    this.render();
  }

  /** Takes the player, if the server lets us, and off we go. */
  private play(go: (id: ProfileId) => void): void {
    const id = this.chosen;
    if (!id || this.stopAsking) return;
    const { connection } = this.app;
    const off = [
      connection.on('profile', ({ profile }) => {
        if (profile.id === id) start();
      }),
      connection.on('cantPlay', ({ profile, name, reason }) => {
        if (profile !== id) return;
        done();
        this.app.leavePlayer();
        this.render();
        this.notice(cantPlayLine(name, reason));
        connection.send({ t: 'listPlayers', device: deviceId() });
      }),
    ];
    const timer = setTimeout(() => start(), ANSWER_MS);
    const done = () => {
      clearTimeout(timer);
      for (const stop of off) stop();
      this.stopAsking = null;
    };
    const start = () => {
      done();
      go(id);
    };
    this.stopAsking = done;
    this.render();
    this.app.choosePlayer(id);
  }

  // ---------------------------------------------------------------- the boxes that open

  private openPlayerDialog(player: PlayerCard | null): void {
    if (this.dialog) return;
    // The next colour round, so three new players start out different.
    const suggested = FAVOURITE_COLOURS[this.players.length % FAVOURITE_COLOURS.length]!.hex;
    const dialog = new PlayerDialog(this.app.connection, player, suggested, ({ saved }) => {
      this.dialog = null;
      if (saved) this.chosen = saved;
      this.render();
      this.list.focus();
    });
    this.showDialog(dialog);
  }

  private askStartOver(): void {
    const { player } = this;
    if (this.dialog || !player) return;
    const dialog = new StartOverDialog(this.app.connection, player, this.players, () => {
      this.dialog = null;
      this.root.querySelector<HTMLElement>('.start__over')!.focus();
    });
    this.showDialog(dialog);
  }

  private showDialog(dialog: PlayerDialog | StartOverDialog): void {
    this.dialog = dialog;
    this.root.append(dialog.element);
    dialog.focus();
  }

  destroy(): void {
    for (const off of this.unsubscribe) off();
    this.stopAsking?.();
    this.dialog?.close();
    this.root.remove();
  }
}
