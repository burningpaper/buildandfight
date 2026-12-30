/**
 * The cards that hold up a drive until they're answered: a part just found,
 * "Start the level again?", and the win. While one is up the car waits, with
 * no buttons held. Winning puts the other two away; a boss's prize then goes
 * over the win's card, which waits underneath.
 */
import type { LevelInfo } from '../../../shared/level/levels.ts';
import { BOSS_WORDS } from '../../../shared/names.ts';
import type { BossKind } from '../../../shared/sim/boss/index.ts';
import { BossWin, type Winner } from '../ui/bossWin.ts';
import { ConfirmRestart } from '../ui/confirmRestart.ts';
import { FoundPart, type Find, type FoundChoice } from '../ui/foundPart.ts';
import { LevelComplete } from '../ui/levelComplete.ts';

type Card = FoundPart | ConfirmRestart | LevelComplete | BossWin;

export class DriveCards {
  private found: FoundPart | null = null;
  private confirm: ConfirmRestart | null = null;
  private win: LevelComplete | BossWin | null = null;

  constructor(
    private readonly ui: HTMLElement,
    /** A card is about to cover the driving buttons: let go of them. */
    private readonly letGo: () => void,
  ) {}

  get open(): boolean {
    return Boolean(this.found || this.confirm || this.win);
  }

  /** The win's card is up. */
  get won(): boolean {
    return this.win !== null;
  }

  /** `friends`: the names of the others the level starts again for too. `boss`: the one here, which gets mended. */
  askRestart({ friends, boss }: { friends: readonly string[]; boss: BossKind | undefined }, onRestart: () => void): void {
    if (this.open) return;
    this.confirm = new ConfirmRestart((choice) => {
      this.confirm = null;
      if (choice === 'restart') onRestart();
    }, friends, boss);
    this.show(this.confirm);
  }

  showFound(find: Find, onNow: () => void): void {
    if (this.found || this.win) return;
    this.found = new FoundPart(find, (choice) => {
      this.found = null;
      if (choice === 'fitNow') onNow();
    });
    this.show(this.found);
  }

  /** Over the win's card, if it's up: that can't be tapped until this is answered, and then has the focus again. */
  showPrize(find: Find, onChoose: (choice: FoundChoice) => void): void {
    this.putAwayTheRest();
    const under = this.win;
    this.found = new FoundPart(find, (choice) => {
      this.found = null;
      if (under) {
        under.element.inert = false;
        under.focus();
      }
      onChoose(choice);
    });
    if (under) under.element.inert = true;
    this.show(this.found);
  }

  showLevelComplete(finished: LevelInfo, next: LevelInfo | null, onContinue: () => void): void {
    this.putAwayTheRest();
    this.win = new LevelComplete(finished, next, 'Back to the map', () => {
      this.win = null;
      onContinue();
    });
    this.show(this.win);
  }

  showBossWin(winners: readonly Winner[], boss: BossKind, onChoose: (choice: 'again' | 'garage') => void): void {
    this.putAwayTheRest();
    this.win = new BossWin(winners, BOSS_WORDS[boss].winLine, onChoose);
    this.show(this.win);
  }

  close(): void {
    this.putAwayTheRest();
    this.win?.close();
    this.win = null;
  }

  private putAwayTheRest(): void {
    this.found?.close();
    this.found = null;
    this.confirm?.close();
    this.confirm = null;
  }

  private show(card: Card): void {
    this.letGo();
    this.ui.appendChild(card.element);
    card.focus();
  }
}
