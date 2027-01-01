/**
 * The lock on the game's door: whether a passcode is the right one, and the
 * signed cookie that lets a device in again without asking.
 *
 * The cookie holds a date and a signature, and nothing about who it is. The
 * key for the signature is made from the passcode, so a new passcode shuts out
 * every cookie made with the old one, and there's no second secret to look
 * after. Making the key is slow on purpose: somebody who got hold of a cookie
 * can't try out passcodes against it at any speed.
 */
import { createHash, createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

/** As long as browsers keep a cookie: 400 days. */
export const LET_IN_FOR_SECONDS = 400 * 24 * 60 * 60;
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** A child types it on an iPad: capitals, spaces and dashes don't matter. */
export const tidyPasscode = (typed: string): string => typed.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export class Lock {
  private readonly right: Buffer;
  private readonly key: Buffer;

  constructor(
    passcode: string,
    /** The time in ms. */
    private readonly now: () => number = Date.now,
  ) {
    this.right = digest(tidyPasscode(passcode));
    this.key = scryptSync(tidyPasscode(passcode), 'build-and-fight door v1', 32, COST);
  }

  /** Takes as long for a near miss as for a wild guess. */
  opensWith(typed: string): boolean {
    return timingSafeEqual(digest(tidyPasscode(typed)), this.right);
  }

  /** What a device keeps, to be let in again. */
  newPass(): string {
    const until = Math.floor(this.now() / 1000) + LET_IN_FOR_SECONDS;
    return `${until}.${this.sign(until)}`;
  }

  accepts(pass: string | undefined): boolean {
    const [, until, signature] = /^(\d{1,12})\.([\w-]{43})$/.exec(pass ?? '') ?? [];
    if (!until || !signature) return false;
    const genuine = timingSafeEqual(Buffer.from(signature), Buffer.from(this.sign(Number(until))));
    return genuine && Number(until) > this.now() / 1000;
  }

  private sign(until: number): string {
    return createHmac('sha256', this.key).update(`let in until ${until}`).digest('base64url');
  }
}

const digest = (text: string): Buffer => createHash('sha256').update(text).digest();
