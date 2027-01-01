/**
 * The live connections: who may open one, how big a message may be, and
 * noticing when a device has gone without saying so.
 */
import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { SOCKET_PATH } from '../shared/config.ts';
import type { Door } from './door.ts';
import type { GameServer } from './gameServer.ts';

/** The biggest real message, every robot in a level at once, is well under this. */
const MOST_BYTES = 256 * 1024;
/** Of an address somebody sent, which can be as long as they like. */
const MOST_LOGGED = 100;
const PING_EVERY_MS = 10_000;
/** Pings that may go unanswered before a device counts as gone. */
const MOST_MISSED = 2;

/** With a `door`, only devices that have given the passcode may connect. That's asked first, so strangers can't fill the log. */
export function openSockets(httpServer: Server, game: GameServer, pingEveryMs = PING_EVERY_MS, door: Door | null = null): WebSocketServer {
  const sockets = new WebSocketServer({
    server: httpServer,
    path: SOCKET_PATH,
    maxPayload: MOST_BYTES,
    verifyClient: ({ req }: { req: IncomingMessage }) => (door === null || door.isOpenTo(req)) && isWelcome(req),
  });
  sockets.on('connection', (socket) => {
    const session = game.connect({ send: (text) => socket.send(text), close: () => socket.close() });
    socket.on('message', (data) => void game.receive(session, data.toString()));
    socket.on('close', () => void game.disconnect(session));
    socket.on('error', (error) => console.warn('[ws] socket error:', error.message));
  });
  // The HTTP server's errors turn up here as well, and one that nobody listens for ends the
  // program before index.ts can explain it.
  sockets.on('error', () => {});
  dropTheSilent(sockets, pingEveryMs);
  return sockets;
}

/**
 * An iPad that leaves the Wi-Fi says nothing, and its connection looks fine
 * for minutes. Closing it starts the player's minute to come back, and tells
 * their friend.
 */
function dropTheSilent(sockets: WebSocketServer, everyMs: number): void {
  const missed = new WeakMap<WebSocket, number>();
  sockets.on('connection', (socket) => {
    const isHere = () => missed.set(socket, 0);
    isHere();
    socket.on('pong', isHere);
    socket.on('message', isHere);
  });
  const timer = setInterval(() => {
    for (const socket of sockets.clients) {
      const count = missed.get(socket) ?? 0;
      if (count >= MOST_MISSED) {
        console.log('[ws] a device stopped answering; closing its connection');
        socket.terminate();
        continue;
      }
      missed.set(socket, count + 1);
      if (socket.readyState === socket.OPEN) socket.ping();
    }
  }, everyMs);
  sockets.on('close', () => clearInterval(timer));
}

function isWelcome(req: IncomingMessage): boolean {
  if (isSameHost(req.headers.origin, req.headers.host)) return true;
  console.warn(`[ws] refused a connection: the page came from ${req.headers.origin?.slice(0, MOST_LOGGED)}, but this game is at ${req.headers.host}`);
  return false;
}

/**
 * Browsers say which page is asking. Only our own may, so no other website
 * open on the Wi-Fi can change the children's saves. The page and the server
 * share a name whichever one was typed in: the IP address, the .local name or
 * localhost. The port may differ, because Vite serves the page in development.
 * Something that isn't a browser sends no origin.
 */
export function isSameHost(origin: string | undefined, host: string | undefined): boolean {
  if (origin === undefined) return true;
  try {
    return new URL(origin).hostname === new URL(`http://${host}`).hostname;
  } catch {
    return false;
  }
}
