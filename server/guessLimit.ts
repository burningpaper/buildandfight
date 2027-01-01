/** So many wrong guesses in so long, and then no more for a while. */
export interface Allowance {
  guesses: number;
  everyMs: number;
}

/** Past this many guessers, those who can guess again are forgotten, so the list can't grow for ever. */
const MOST_REMEMBERED = 5000;

export class GuessLimit {
  /** When each of them last guessed wrong, oldest first. */
  private readonly wrong = new Map<string, number[]>();

  constructor(
    private readonly allowance: Allowance,
    private readonly now: () => number = Date.now,
  ) {}

  /** How long until this one may guess again, in ms. 0 is now. */
  wait(who: string): number {
    const recent = this.recent(who);
    if (recent.length < this.allowance.guesses) return 0;
    return recent[recent.length - this.allowance.guesses]! + this.allowance.everyMs - this.now();
  }

  missed(who: string): void {
    const recent = this.recent(who);
    recent.push(this.now());
    this.wrong.set(who, recent);
    if (this.wrong.size > MOST_REMEMBERED) this.forgetTheDone();
  }

  /** They got it right, so what came before was only typing. */
  forget(who: string): void {
    this.wrong.delete(who);
  }

  private recent(who: string): number[] {
    const since = this.now() - this.allowance.everyMs;
    return (this.wrong.get(who) ?? []).filter((at) => at > since);
  }

  private forgetTheDone(): void {
    for (const who of [...this.wrong.keys()]) if (this.recent(who).length === 0) this.wrong.delete(who);
  }
}
