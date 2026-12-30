/**
 * The strip under your vehicle in a garage together (reference/1-garage.png):
 * each friend's vehicle, redrawn as they build, and a line about what they're
 * up to. While there's room in the game, a free place gives the code.
 */
import { isWalker, type Build } from '../../../shared/build.ts';
import { BOSS_PRIZES, PRIZES, type PrizeId } from '../../../shared/parts.ts';
import { PROFILE_IDS, type ProfileId } from '../../../shared/profile.ts';
import { isWeaponId } from '../../../shared/pieces.ts';
import type { RoomMember } from '../../../shared/protocol.ts';
import type { RoomClient } from '../net/roomClient.ts';
import { vehicleSvg } from './vehiclePreview.ts';

export interface PartnerLines {
  title: string;
  line: string;
}

/** What the strip says about a friend. Pure, so it can be tested without a page. */
export function partnerLines(partner: RoomMember, mine: ReadonlySet<PrizeId>): PartnerLines {
  const name = partner.name;
  if (!partner.connected) return { title: `${name} dropped out`, line: 'Waiting for them to come back…' };
  if (partner.place !== 'garage') return { title: `${name} is out exploring`, line: 'Tap Go to join them.' };
  if (partner.ready) return { title: `${name} is ready!`, line: 'Tap Go when you are.' };
  const theirs = partsIn(partner.build).find((part) => !mine.has(part));
  return {
    title: `${name} is building too`,
    line: theirs ? `They ${howGot(theirs)} the ${PRIZES[theirs].name.toLowerCase()}. You haven't yet.` : 'Their vehicle changes as they build.',
  };
}

/** Weapons are built, a boss's prize is won, and the rest is found in chests. */
function howGot(part: PrizeId): string {
  if (isWeaponId(part)) return 'built';
  return BOSS_PRIZES.includes(part) ? 'won' : 'found';
}

/** What the free place says before the code, or null when the game is full. */
export function freePlace(friends: number): string | null {
  const free = PROFILE_IDS.length - 1 - friends;
  if (free <= 0) return null;
  return `${free === 1 ? 'One' : free} more can join:`;
}

/** What they've built with: the walking robot's body counts, as it has to be found too. */
function partsIn(build: Build): PrizeId[] {
  const parts: PrizeId[] = Object.values(build.parts);
  return isWalker(build) ? ['walker', ...parts] : parts;
}

/** One friend's vehicle and words. */
class FriendCard {
  readonly element = document.createElement('div');
  private drawnBuild = '';

  constructor() {
    this.element.className = 'partner-strip__friend';
    this.element.innerHTML = `
      <div class="partner-strip__car" aria-hidden="true"></div>
      <div class="partner-strip__text">
        <h2 class="partner-strip__title"></h2>
        <p class="partner-strip__line"></p>
      </div>`;
  }

  show(friend: RoomMember, mine: ReadonlySet<PrizeId>): void {
    const { title, line } = partnerLines(friend, mine);
    this.element.querySelector('.partner-strip__title')!.textContent = title;
    this.element.querySelector('.partner-strip__line')!.textContent = line;
    this.element.classList.toggle('is-ready', friend.ready && friend.place === 'garage');
    this.element.classList.toggle('is-away', !friend.connected);
    this.element.style.setProperty('--partner', friend.colour);
    const key = JSON.stringify(friend.build) + friend.colour;
    if (key === this.drawnBuild) return;
    this.drawnBuild = key;
    const car = this.element.querySelector<HTMLElement>('.partner-strip__car')!;
    car.innerHTML = vehicleSvg(friend.build, friend.colour, 'partner-strip__svg');
    car.classList.remove('is-changed');
    void car.offsetWidth; // restart the bounce
    car.classList.add('is-changed');
  }
}

export class PartnerStrip {
  readonly element = document.createElement('section');
  private readonly alone = document.createElement('p');
  private readonly free = document.createElement('p');
  private readonly cards = new Map<ProfileId, FriendCard>();
  private readonly stopListening: () => void;

  constructor(
    private readonly room: RoomClient,
    private readonly mine: () => ReadonlySet<PrizeId>,
  ) {
    this.element.className = 'partner-strip';
    this.element.setAttribute('aria-live', 'polite');
    this.alone.className = 'partner-strip__alone';
    this.alone.textContent = "You're on your own for now.";
    this.free.className = 'partner-strip__free';
    this.element.append(this.alone, this.free);
    this.stopListening = room.onChange(() => this.render());
    this.render();
  }

  render(): void {
    const friends = this.room.partners();
    for (const [id, card] of this.cards) {
      if (friends.some((friend) => friend.profile === id)) continue;
      card.element.remove();
      this.cards.delete(id);
    }
    for (const friend of friends) {
      let card = this.cards.get(friend.profile);
      if (!card) {
        card = new FriendCard();
        this.cards.set(friend.profile, card);
        this.free.before(card.element);
      }
      card.show(friend, this.mine());
    }
    this.element.classList.toggle('partner-strip--two', friends.length > 1);
    this.alone.hidden = friends.length > 0;
    const { code } = this.room;
    const words = code && freePlace(friends.length);
    this.free.hidden = !words;
    if (words) this.free.innerHTML = `${words} <strong>${code}</strong>`;
  }

  destroy(): void {
    this.stopListening();
    this.element.remove();
  }
}
