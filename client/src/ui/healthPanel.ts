/**
 * Health at the top left (reference/2-explore.png): one dark pill per
 * player with their colour, name, parts count and a health bar. When
 * playing together each friend's pill sits beside yours, fed by the health
 * their device sends with each move. Two friends' are smaller, one above the
 * other, so they take no more room than one.
 */
import type { Build } from '../../../shared/build.ts';
import type { ProfileId } from '../../../shared/profile.ts';
import { LIVES } from '../../../shared/sim/exploreRun.ts';
import { MAX_HEALTH } from '../../../shared/sim/health.ts';

export interface PlayerHealth {
  name: string;
  colour: string;
  build: Build;
  health: number;
  /** Hearts left, out of LIVES. */
  lives: number;
}

export interface FriendHealth extends PlayerHealth {
  id: ProfileId;
}

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2 12 2 8a5.3 5.3 0 0 1 10-2.6A5.3 5.3 0 0 1 22 8c0 4-3 7.5-10 13Z"/></svg>';

/** Parts fitted to a car, springs included, as the pill's "8 parts". */
export function partsFitted(build: Build): number {
  return Object.values(build.parts).filter(Boolean).length + Object.values(build.springs).filter(Boolean).length;
}

class Pill {
  readonly element = document.createElement('div');
  private readonly name: HTMLElement;
  private readonly parts: HTMLElement;
  private readonly track: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly hearts: HTMLElement;
  private player: PlayerHealth | null = null;
  private shown = -1;
  private livesShown = -1;

  constructor() {
    this.element.className = 'health-pill';
    this.element.innerHTML = `
      <div class="health-pill__top"><span class="dot"></span><span class="health-pill__name"></span><span class="health-pill__parts"></span></div>
      <div class="health-pill__track" role="meter" aria-valuemin="0" aria-valuemax="${MAX_HEALTH}"><div class="health-pill__fill"></div></div>
      <div class="health-pill__lives" role="img">${HEART.repeat(LIVES)}</div>`;
    const find = (part: string) => this.element.querySelector<HTMLElement>(`.health-pill__${part}`)!;
    this.name = find('name');
    this.parts = find('parts');
    this.track = find('track');
    this.fill = find('fill');
    this.hearts = find('lives');
  }

  /** Called every frame, so the page is only touched when something changes. */
  show(player: PlayerHealth): void {
    this.showWho(player);
    this.showLives(player);
    const health = Math.round(player.health);
    if (health === this.shown) return;
    // A drop (not the slow top-up) flashes the bar, so a hit is noticed.
    if (health < this.shown) {
      this.element.classList.remove('is-hit');
      void this.element.offsetWidth;
      this.element.classList.add('is-hit');
    }
    this.shown = health;
    this.fill.style.width = `${(health / MAX_HEALTH) * 100}%`;
    this.element.classList.toggle('is-low', health <= 30);
    this.track.setAttribute('aria-valuenow', String(health));
  }

  private showWho(player: PlayerHealth): void {
    const before = this.player;
    this.player = player;
    if (before?.name === player.name && before.colour === player.colour && before.build === player.build) return;
    this.element.style.setProperty('--player', player.colour);
    this.name.textContent = player.name;
    this.track.setAttribute('aria-label', `${player.name}'s health`);
    const parts = partsFitted(player.build);
    this.parts.textContent = `${parts} part${parts === 1 ? '' : 's'}`;
  }

  private showLives({ name, lives }: PlayerHealth): void {
    if (lives === this.livesShown) return;
    this.livesShown = lives;
    this.hearts.setAttribute('aria-label', `${name}'s lives: ${lives}`);
    [...this.hearts.children].forEach((heart, i) => heart.classList.toggle('is-lost', i >= lives));
  }
}

export class HealthPanel {
  readonly element = document.createElement('div');
  private readonly mine = new Pill();
  private readonly friendsBox = document.createElement('div');
  private readonly friends = new Map<ProfileId, Pill>();

  constructor() {
    this.element.className = 'health-panel';
    this.friendsBox.className = 'health-panel__friends';
    this.element.append(this.mine.element, this.friendsBox);
  }

  /** Called every frame, so the page is only touched when something changes. */
  update(mine: PlayerHealth, friends: readonly FriendHealth[]): void {
    this.mine.show(mine);
    this.matchFriends(friends);
    for (const friend of friends) this.friends.get(friend.id)!.show(friend);
  }

  private matchFriends(friends: readonly FriendHealth[]): void {
    if (friends.length === this.friends.size && friends.every(({ id }) => this.friends.has(id))) return;
    for (const [id, pill] of this.friends) {
      if (friends.some((friend) => friend.id === id)) continue;
      pill.element.remove();
      this.friends.delete(id);
    }
    for (const { id } of friends) if (!this.friends.has(id)) this.friends.set(id, new Pill());
    this.friendsBox.append(...friends.map(({ id }) => this.friends.get(id)!.element));
    this.friendsBox.classList.toggle('is-shared', friends.length > 1);
  }
}
