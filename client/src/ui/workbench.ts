/**
 * The workbench, over the garage, with two pages: Weapons (weaponsPage.ts),
 * where they're built from pieces, and Ammo (ammoPage.ts), where they're
 * reloaded. This is the frame round both: the tabs, the line at the top that
 * says what's happening, and the way out.
 *
 * It's a dialog: Escape or the cross closes it. The arrow keys go from tab to
 * tab. Both pages stay while it's open, so an answer from the server still
 * finds the page that asked.
 */
import type { WeaponId } from '../../../shared/pieces.ts';
import { weaponKinds } from '../../../shared/rules/build.ts';
import type { ProfileClient } from '../net/profileClient.ts';
import { AmmoPage } from './ammoPage.ts';
import type { BenchPage, BenchPageId } from './benchPage.ts';
import { CACHE_CLOSED_URL } from './cacheArt.ts';
import { seenPieces } from './seenPieces.ts';
import { trapTab } from './trapTab.ts';
import { WeaponsPage } from './weaponsPage.ts';
import { newPieces, pagesWithNews, weaponToShow, whereToStart } from './workbenchView.ts';

const TABS: readonly { id: BenchPageId; name: string }[] = [
  { id: 'weapons', name: 'Weapons' },
  { id: 'ammo', name: 'Ammo' },
];

export interface WorkbenchOptions {
  player: ProfileClient;
  /** Shown first. Without it, whichever there's most to say about. */
  first?: WeaponId;
  /** The page it opens at. Without it, Weapons for a `first`, or else wherever there's something to do. */
  page?: BenchPageId;
  /** "Fit it": a weapon they have, to put on the vehicle. */
  onFit(weapon: WeaponId): void;
  onClose(): void;
}

export class Workbench {
  readonly element = document.createElement('div');
  private readonly pages: Record<BenchPageId, BenchPage>;
  private page: BenchPageId;
  private readonly stopListening: () => void;

  constructor(private readonly options: WorkbenchOptions) {
    const { player, first } = options;
    const { profile } = player;
    const fresh = newPieces(profile.foundPieces, seenPieces(profile));
    this.page = options.page ?? (first ? 'weapons' : whereToStart(profile, weaponKinds(profile.build)));
    this.pages = {
      weapons: new WeaponsPage({ player, fresh, first: first ?? weaponToShow(profile, fresh), onFit: options.onFit, say: (text) => this.say('weapons', text) }),
      ammo: new AmmoPage({ player, first, onSeeWeapons: () => this.turnTo('weapons'), say: (text) => this.say('ammo', text) }),
    };
    this.element.className = 'bench-backdrop';
    this.element.innerHTML = this.frame();
    for (const { id } of TABS) this.hang(id);
    this.element.querySelector('.bench__close')!.addEventListener('click', () => options.onClose());
    this.element.querySelector('.bench__tabs')!.addEventListener('keydown', (event) => this.onTabKey(event as KeyboardEvent));
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') options.onClose();
      else trapTab(event, this.element);
    });
    this.markTabs();
    this.stopListening = player.onChange(() => this.playerChanged());
  }

  /** Call once it's in the page. */
  focus(): void {
    this.pages[this.page].focus();
  }

  destroy(): void {
    this.stopListening();
    for (const { id } of TABS) this.pages[id].destroy();
    this.element.remove();
  }

  /** It can hold the focus itself: Safari gives a clicked button none, and Escape would go nowhere. */
  private frame(): string {
    return `
      <div class="bench" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="bench-title" aria-describedby="bench-says">
        <header class="bench__head">
          <h2 class="bench__title" id="bench-title">Workbench</h2>
          <div class="bench__tabs" role="tablist" aria-label="Pages of the workbench">${TABS.map(({ id, name }) => `
            <button type="button" class="bench__tab" role="tab" id="bench-tab-${id}" data-page="${id}" aria-controls="bench-page-${id}">${name}<span class="bench__tab-news" hidden><span aria-hidden="true">!</span><span class="visually-hidden">, something to do</span></span></button>`).join('')}
          </div>
          <p class="bench__says"><img src="${CACHE_CLOSED_URL}" alt=""><span id="bench-says" role="status"></span></p>
          <button type="button" class="soft-button bench__close" aria-label="Close the workbench">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>
          </button>
        </header>
      </div>`;
  }

  /** Puts a page under the tabs, and makes its tab turn to it. */
  private hang(id: BenchPageId): void {
    const { element } = this.pages[id];
    element.id = `bench-page-${id}`;
    element.setAttribute('role', 'tabpanel');
    element.setAttribute('aria-labelledby', `bench-tab-${id}`);
    this.element.querySelector('.bench')!.append(element);
    this.tabOf(id).addEventListener('click', () => this.turnTo(id));
  }

  private turnTo(page: BenchPageId): void {
    if (page === this.page) return;
    this.page = page;
    this.markTabs();
    this.pages[page].focus();
    // The finger is on the tab, or the arrow keys are: they stay there.
    this.tabOf(page).focus({ preventScroll: true });
  }

  private onTabKey(event: KeyboardEvent): void {
    const index = TABS.findIndex(({ id }) => id === this.page);
    const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    this.turnTo(TABS[(to + TABS.length) % TABS.length]!.id);
  }

  private markTabs(): void {
    for (const { id } of TABS) {
      const on = id === this.page;
      const tab = this.tabOf(id);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      this.pages[id].element.hidden = !on;
    }
    this.element.dataset.page = this.page;
    this.say(this.page, this.pages[this.page].hint);
    this.markNews();
  }

  /** A "!" on the tab they aren't looking at, if there's something to do there. */
  private markNews(): void {
    const news = pagesWithNews(this.options.player.profile);
    for (const { id } of TABS) this.tabOf(id).querySelector<HTMLElement>('.bench__tab-news')!.hidden = id === this.page || !news[id];
  }

  private playerChanged(): void {
    for (const { id } of TABS) this.pages[id].refresh();
    this.markNews();
  }

  /** Only the page in sight has anything to say. */
  private say(page: BenchPageId, text: string): void {
    if (page === this.page) this.element.querySelector('#bench-says')!.textContent = text;
  }

  private tabOf(id: BenchPageId): HTMLButtonElement {
    return this.element.querySelector<HTMLButtonElement>(`#bench-tab-${id}`)!;
  }
}
