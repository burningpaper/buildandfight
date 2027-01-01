/**
 * The door of the game on the internet. Everything a browser asks for comes
 * past here first, and so does every live connection. Without the cookie that
 * the passcode earns, there's one page to see (client/public/door.html), and
 * it gives nothing away: no names, no game, no hint of what's behind it. That
 * goes for the page's comments too, which anybody can read.
 *
 * At home there's no door, and none of this runs.
 */
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { GuessLimit } from './guessLimit.ts';
import { LET_IN_FOR_SECONDS, Lock } from './lock.ts';
import type { OnlineSettings } from './settings.ts';

type Serve = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

const MINUTE = 60_000;
/** A child mistypes a few times. A machine tries thousands. */
const EACH = { guesses: 10, everyMs: 15 * MINUTE };
/** From everywhere together, for a machine with many addresses. Devices already in don't notice. */
const ALTOGETHER = { guesses: 100, everyMs: 60 * MINUTE };
const EVERYBODY = 'everybody';
/** A passcode is short. Nobody needs to send more than this. */
const MOST_BYTES = 1000;

/** What the door page is drawn with. They're the same two fonts on a thousand websites. */
const FOR_ANYBODY = new Set(['/fonts/lilita-one-latin.woff2', '/fonts/nunito-latin.woff2']);

const HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
};
const HTTPS_ONLY = 'max-age=31536000';

export class Door {
  private readonly lock: Lock;
  private readonly each: GuessLimit;
  private readonly altogether: GuessLimit;
  private readonly page: Buffer;
  private readonly cookie: string;

  constructor(
    private readonly settings: OnlineSettings,
    pagePath: string,
    now: () => number = Date.now,
  ) {
    this.lock = new Lock(settings.passcode, now);
    this.each = new GuessLimit(EACH, now);
    this.altogether = new GuessLimit(ALTOGETHER, now);
    this.page = readFileSync(pagePath);
    // The name itself makes a browser refuse one that didn't come over https, or from a neighbouring site.
    this.cookie = settings.plainHttp ? 'door' : '__Host-door';
  }

  /** Whether this request comes from a device that has given the passcode. */
  isOpenTo(req: IncomingMessage): boolean {
    return this.lock.accepts(cookiesOf(req).get(this.cookie));
  }

  /** Puts the door in front of `serve`. */
  guard(serve: Serve): Serve {
    return async (req, res) => {
      for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
      if (!this.settings.plainHttp) res.setHeader('Strict-Transport-Security', HTTPS_ONLY);
      const path = (req.url ?? '/').split('?')[0]!;
      if (path === '/healthz') return answer(res, 200, 'ok');
      if (path === '/door') return this.knock(req, res);
      if (!FOR_ANYBODY.has(path) && !this.isOpenTo(req)) return this.showDoor(req, res);
      return serve(req, res);
    };
  }

  /** The door stands at whatever address they came to, so a friend's invitation still works once they're in. */
  private showDoor(req: IncomingMessage, res: ServerResponse): void {
    const wantsPage = req.method === 'GET' && String(req.headers.accept ?? '').includes('text/html');
    res.setHeader('Cache-Control', 'no-store');
    if (!wantsPage) return answer(res, 401, 'Closed');
    res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': this.page.length }).end(this.page);
  }

  private async knock(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return answer(res, 405, 'Closed');
    const who = this.addressOf(req);
    const wait = this.waitFor(who);
    if (wait > 0) return tooMany(res, wait);
    let typed: string | null;
    try {
      typed = await readShort(req);
    } catch (error) {
      // They left before they'd finished. Nothing is wrong, and nobody is waiting for an answer.
      if ((error as NodeJS.ErrnoException).code === 'ECONNRESET') return;
      throw error;
    }
    // Others may have guessed while this one was arriving.
    if (this.waitFor(who) > 0) return tooMany(res, this.waitFor(who));
    if (typed === null || !this.lock.opensWith(typed)) {
      this.each.missed(who);
      this.altogether.missed(EVERYBODY);
      console.warn('[door] a wrong passcode');
      return answer(res, 403, 'Wrong');
    }
    this.each.forget(who);
    res.setHeader('Set-Cookie', this.newCookie());
    answer(res, 200, 'Come in');
  }

  private waitFor(who: string): number {
    return Math.max(this.each.wait(who), this.altogether.wait(EVERYBODY));
  }

  private newCookie(): string {
    const secure = this.settings.plainHttp ? '' : '; Secure';
    return `${this.cookie}=${this.lock.newPass()}; Path=/; Max-Age=${LET_IN_FOR_SECONDS}; HttpOnly; SameSite=Lax${secure}`;
  }

  private addressOf(req: IncomingMessage): string {
    const { addressHeader } = this.settings;
    const told = addressHeader ? req.headers[addressHeader] : undefined;
    return neighbourhood(typeof told === 'string' ? told : (req.socket.remoteAddress ?? 'unknown'));
  }
}

/** One home has billions of addresses of the new, long kind, all starting alike. The start is who they are. */
export function neighbourhood(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address.replace(/^::ffff:/i, '');
  const [start = '', end] = address.split('::');
  const first = start.split(':').filter(Boolean);
  const last = (end ?? '').split(':').filter(Boolean);
  const gap = end === undefined ? [] : Array<string>(Math.max(0, 8 - first.length - last.length)).fill('0');
  return [...first, ...gap, ...last].slice(0, 4).map((part) => parseInt(part, 16).toString(16)).join(':');
}

function cookiesOf(req: IncomingMessage): Map<string, string> {
  const pairs = (req.headers.cookie ?? '').split(';').map((pair) => pair.trim().split('='));
  return new Map(pairs.map(([name = '', ...value]) => [name, value.join('=')]));
}

/** What they sent, or null if it's far too long to be a passcode. */
async function readShort(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    bytes += chunk.length;
    if (bytes > MOST_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function tooMany(res: ServerResponse, waitMs: number): void {
  res.setHeader('Retry-After', Math.ceil(waitMs / 1000));
  answer(res, 429, 'Too many');
}

function answer(res: ServerResponse, status: number, words: string): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(words);
}
