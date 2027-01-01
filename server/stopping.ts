/**
 * Stopping without losing anything. Ctrl+C sends SIGINT and a host sends
 * SIGTERM, and either would normally end the program on the spot, with a chest
 * just opened still on its way to the disk. So the doors close first, what the
 * players have already asked for is finished, and then it stops. With nobody
 * playing that takes no time at all.
 *
 * A host that has waited 5 seconds pulls the plug. Even that can't damage a
 * save (see profileStore.ts), but giving up just before it leaves a message
 * that says what happened.
 */
import type { Server } from 'node:http';
import type { WebSocket, WebSocketServer } from 'ws';
import type { GameServer } from './gameServer.ts';
import type { ProfileStore } from './profileStore.ts';

const GIVE_UP_AFTER_MS = 4000;
/** A sleeping iPad never says goodbye back, and isn't waited for. */
const HANG_UP_AFTER_MS = 300;
/** Press Ctrl+C once under `npm start`, and the terminal and npm both pass it on. Nobody presses it twice this fast. */
const SAME_PRESS_MS = 150;
/** What browsers are told: the server is going away, and it's nobody's fault. */
const GOING_AWAY = 1001;

export interface Running {
  httpServer: Server;
  sockets: WebSocketServer;
  game: Pick<GameServer, 'settled'>;
  profiles: Pick<ProfileStore, 'settled'>;
}

export interface StoppingOptions {
  signals?: NodeJS.EventEmitter;
  exit?: (code: number) => void;
  giveUpAfterMs?: number;
}

/** The first signal stops the game properly. A second one stops it at once. */
export function stopOnSignals(running: Running, { signals = process, exit = (code) => process.exit(code), giveUpAfterMs = GIVE_UP_AFTER_MS }: StoppingOptions = {}): void {
  let askedAt: number | null = null;
  const stop = () => {
    if (askedAt !== null) {
      if (performance.now() - askedAt > SAME_PRESS_MS) exit(1);
      return;
    }
    askedAt = performance.now();
    void stopCleanly(running, giveUpAfterMs).then(exit);
  };
  signals.on('SIGINT', stop);
  signals.on('SIGTERM', stop);
}

/** Resolves with what the program should exit with: 0 if everything was finished. */
async function stopCleanly(running: Running, giveUpAfterMs: number): Promise<number> {
  console.log('\n  Stopping. Finishing anything that is still being saved...');
  let timer: NodeJS.Timeout | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`still not finished after ${giveUpAfterMs / 1000} seconds`)), giveUpAfterMs);
  });
  try {
    await Promise.race([finish(running), tooLong]);
    console.log('  Everything is saved. Bye!\n');
    return 0;
  } catch (error) {
    console.error('[server] stopped before everything was saved. The last thing somebody did may be lost, but no save is damaged:', error);
    return 1;
  } finally {
    clearTimeout(timer);
  }
}

async function finish({ httpServer, sockets, game, profiles }: Running): Promise<void> {
  httpServer.close();
  sockets.close();
  await Promise.all([...sockets.clients].map(hangUp));
  await game.settled();
  await profiles.settled();
}

/** Resolves once the connection is closed, and so nothing more can arrive on it. */
function hangUp(socket: WebSocket): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => socket.terminate(), HANG_UP_AFTER_MS);
    socket.once('close', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.close(GOING_AWAY, 'the game is stopping');
  });
}
