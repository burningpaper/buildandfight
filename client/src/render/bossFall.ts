/**
 * The boss's last moments: bangs run along it one after another, and then it
 * flies apart. Whoever is waiting to celebrate is told once the bits have
 * landed. Under Reduce Motion there's one still puff, and no chain of flashes.
 */
import { BOSS } from '../../../shared/sim/boss/index.ts';
import type { BossView } from './bossView.ts';
import type { ExplosionView } from './explosionView.ts';

/** Where each bang goes off: seconds after the last hit, metres from its middle, metres up. */
const BANGS = [
  { at: 0, along: 0.4, up: 1.4 },
  { at: 0.35, along: -1, up: 3.4 },
  { at: 0.65, along: 1.1, up: 2.4 },
  { at: 0.9, along: -0.4, up: 0.9 },
] as const;
const BREAKS_AT = 1.2;
/** The last of the bits lands and fades by now. */
const OVER_AT = 3.2;
/** Coming back to a boss beaten earlier, there's nothing to watch. */
const ALREADY_BEATEN_S = 0.4;

export class BossFall {
  /** Seconds since the last hit; null until then. */
  private since: number | null = null;
  private waited = 0;
  private x = 0;
  private bangs = 0;
  private broken = false;
  private celebrate: (() => void) | null = null;

  constructor(
    private readonly boss: Pick<BossView, 'breakApart'>,
    private readonly explosion: Pick<ExplosionView, 'blowUp'>,
    private readonly calm: boolean,
  ) {}

  /** The last hit has landed. */
  start(x: number): void {
    if (this.since !== null || this.broken) return;
    this.since = 0;
    this.x = x;
  }

  /** Calls `celebrate`, once, when it's all over. */
  then(celebrate: () => void): void {
    this.celebrate = celebrate;
    this.waited = 0;
  }

  update(dt: number): void {
    this.waited += dt;
    if (this.since === null) {
      if (!this.celebrate || this.waited < ALREADY_BEATEN_S) return;
      if (!this.broken) this.boss.breakApart();
      this.broken = true;
      return this.finish();
    }
    this.since += dt;
    if (!this.calm) this.setOffBangs(this.since);
    if (!this.broken && this.since >= BREAKS_AT) {
      this.broken = true;
      this.explosion.blowUp(this.boss.breakApart(), this.x, -BOSS.body.height / 3);
    }
    if (this.since >= OVER_AT) this.finish();
  }

  private setOffBangs(since: number): void {
    for (let bang = BANGS[this.bangs]; bang && since >= bang.at; bang = BANGS[this.bangs]) {
      this.explosion.blowUp([], this.x + bang.along, -bang.up);
      this.bangs++;
    }
  }

  private finish(): void {
    const { celebrate } = this;
    this.celebrate = null;
    celebrate?.();
  }
}
