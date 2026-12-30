/**
 * The strip under your vehicle in a two-player garage (reference/1-garage.png):
 * the other player's vehicle, redrawn as they build, and one line about
 * what they're up to.
 */
import { isWalker, type Build } from '../../../shared/build.ts';
import { PRIZES, type PrizeId } from '../../../shared/parts.ts';
import { isWeaponId } from '../../../shared/pieces.ts';
import type { RoomMember } from '../../../shared/protocol.ts';
import type { RoomClient } from '../net/roomClient.ts';
import { vehicleSvg } from './vehiclePreview.ts';

export interface PartnerLines {
  title: string;
  line: string;
}

/** What the strip says. Pure, so it can be tested without a page. */
export function partnerLines(partner: RoomMember | null, mine: ReadonlySet<PrizeId>): PartnerLines {
  if (!partner) return { title: 'Playing on your own', line: 'The other player left the game.' };
  const name = partner.name;
  if (!partner.connected) return { title: `${name} dropped out`, line: 'Waiting for them to come back…' };
  if (partner.place !== 'garage') return { title: `${name} is out exploring`, line: 'Tap Go to join them.' };
  if (partner.ready) return { title: `${name} is ready!`, line: 'Tap Go when you are.' };
  const theirs = partsIn(partner.build).find((part) => !mine.has(part));
  return {
    title: `${name} is building too`,
    line: theirs ? `They ${isWeaponId(theirs) ? 'built' : 'found'} the ${PRIZES[theirs].name.toLowerCase()}. You haven't yet.` : 'Their vehicle changes as they build.',
  };
}

/** What they've built with: the walking robot's body counts, as it has to be found too. */
function partsIn(build: Build): PrizeId[] {
  const parts: PrizeId[] = Object.values(build.parts);
  return isWalker(build) ? ['walker', ...parts] : parts;
}

export class PartnerStrip {
  readonly element = document.createElement('section');
  private readonly stopListening: () => void;
  private drawnBuild = '';

  constructor(
    private readonly room: RoomClient,
    private readonly mine: () => ReadonlySet<PrizeId>,
  ) {
    this.element.className = 'panel partner-strip';
    this.element.setAttribute('aria-live', 'polite');
    this.element.innerHTML = `
      <div class="partner-strip__car" aria-hidden="true"></div>
      <div class="partner-strip__text">
        <h2 class="partner-strip__title"></h2>
        <p class="partner-strip__line"></p>
      </div>`;
    this.stopListening = room.onChange(() => this.render());
    this.render();
  }

  render(): void {
    const partner = this.room.partner();
    const { title, line } = partnerLines(partner, this.mine());
    this.element.querySelector('.partner-strip__title')!.textContent = title;
    this.element.querySelector('.partner-strip__line')!.textContent = line;
    this.element.classList.toggle('is-ready', partner?.ready === true && partner.place === 'garage');
    this.element.classList.toggle('is-away', !partner?.connected);
    if (!partner) return;
    this.element.style.setProperty('--partner', partner.colour);
    const key = JSON.stringify(partner.build) + partner.colour;
    if (key === this.drawnBuild) return;
    this.drawnBuild = key;
    const car = this.element.querySelector<HTMLElement>('.partner-strip__car')!;
    car.innerHTML = vehicleSvg(partner.build, partner.colour, 'partner-strip__svg');
    car.classList.remove('is-changed');
    void car.offsetWidth; // restart the bounce
    car.classList.add('is-changed');
  }

  destroy(): void {
    this.stopListening();
    this.element.remove();
  }
}
