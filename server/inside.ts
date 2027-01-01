/**
 * How many are playing, for whoever wants to put up a new version (see
 * tools/online/release.ts): that ends every game in progress. It's nobody
 * else's business, so only a program on this same computer gets an answer.
 * Everybody else meets the door, as they do at any address.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';

type Serve = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

export const PLAYING_PATH = '/playing';
const THIS_COMPUTER = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** `addressHeader` is the one the host adds to everything that comes from outside. */
export function tellInsideOnly(playing: () => number, addressHeader: string | null, serve: Serve): Serve {
  const isInside = (req: IncomingMessage) =>
    addressHeader !== null && req.headers[addressHeader] === undefined && THIS_COMPUTER.has(req.socket.remoteAddress ?? '');
  return async (req, res) => {
    if (req.url !== PLAYING_PATH || !isInside(req)) return serve(req, res);
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end(String(playing()));
  };
}
