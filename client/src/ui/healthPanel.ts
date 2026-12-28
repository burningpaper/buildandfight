/**
 * Health at the top left (reference/2-explore.png): one dark pill per
 * player with their colour, name, parts count and a health bar. When
 * playing together the other player's pill sits beside yours, fed by the
 * health their device sends with each move.
 */
import type { Build } from '../../../shared/build.ts';
import { MAX_HEALTH } from '../../../shared/sim/health.ts';

export interface PlayerHealth {
  name: string;
  colour: string;
  build: Build;
  health: number;
}

/** Parts fitted to a car, springs included, as the pill's "8 parts". */
export function partsFitted(build: Build): number {
  return Object.values(build.parts).filter(Boolean).length + Object.values(build.springs).filter(Boolean).length;
}

class Pill {
  readonly element = document.createElement('div');
  private shown = -1;

  constructor() {
    this.element.className = 'health-pill';
    this.element.innerHTML = `
      <div class="health-pill__top"><span class="dot"></span><span class="health-pill__name"></span><span class="health-pill__parts"></span></div>
      <div class="health-pill__track" role="meter" aria-valuemin="0" aria-valuemax="${MAX_HEALTH}"><div class="health-pill__fill"></div></div>`;
  }

  show(player: PlayerHealth): void {
    this.element.style.setProperty('--player', player.colour);
    this.element.querySelector('.health-pill__name')!.textContent = player.name;
    const parts = partsFitted(player.build);
    this.element.querySelector('.health-pill__parts')!.textContent = `${parts} part${parts === 1 ? '' : 's'}`;
    const health = Math.round(player.health);
    if (health === this.shown) return;
    // A drop (not the slow top-up) flashes the bar, so a hit is noticed.
    if (health < this.shown) {
      this.element.classList.remove('is-hit');
      void this.element.offsetWidth;
      this.element.classList.add('is-hit');
    }
    this.shown = health;
    this.element.querySelector<HTMLElement>('.health-pill__fill')!.style.width = `${(health / MAX_HEALTH) * 100}%`;
    this.element.classList.toggle('is-low', health <= 30);
    const track = this.element.querySelector('.health-pill__track')!;
    track.setAttribute('aria-valuenow', String(health));
    track.setAttribute('aria-label', `${player.name}'s health`);
  }
}

export class HealthPanel {
  readonly element = document.createElement('div');
  private readonly mine = new Pill();
  private readonly partner = new Pill();

  constructor() {
    this.element.className = 'health-panel';
    this.element.append(this.mine.element, this.partner.element);
    this.partner.element.hidden = true;
  }

  update(mine: PlayerHealth, partner: PlayerHealth | null): void {
    this.mine.show(mine);
    this.partner.element.hidden = partner === null;
    if (partner) this.partner.show(partner);
  }
}
