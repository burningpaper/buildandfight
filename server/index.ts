import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { bonjourName, lanAddresses } from './addresses.ts';
import { DailyCopies } from './dailyCopies.ts';
import { dataDir } from './dataDir.ts';
import { Door } from './door.ts';
import { FightLog } from './fightLog.ts';
import { GameServer } from './gameServer.ts';
import { tellInsideOnly } from './inside.ts';
import { HOST, busyMessage, port } from './port.ts';
import { ProfileStore } from './profileStore.ts';
import { Rooms } from './rooms.ts';
import { readOnlineSettings, type OnlineSettings } from './settings.ts';
import { openSockets } from './sockets.ts';
import { createStaticHandler } from './staticFiles.ts';
import { stopOnSignals } from './stopping.ts';
import { startWatchdog } from './watchdog.ts';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectRoot, 'dist');
/** Long enough to ask for anything on a bad connection. Node waits five minutes. */
const REQUEST_TIMEOUT_MS = 30_000;
const devMode = process.argv.includes('--dev');
const profiles = new ProfileStore(dataDir);
const game = new GameServer(profiles, new FightLog(dataDir));
game.rooms = new Rooms({ loadProfile: (id) => profiles.load(id) });

if (!devMode && !existsSync(path.join(distDir, 'index.html'))) {
  console.error('No built game found in dist/. Run `npm run play` to build and start.');
  process.exit(1);
}

const online = settingsOrStop();
const door = online && new Door(online, path.join(distDir, 'door.html'));
const serveFiles = createStaticHandler(distDir);
const serve = online && door ? tellInsideOnly(() => game.howManyPlaying(), online.addressHeader, door.guard(serveFiles)) : serveFiles;
const httpServer = createServer({ requestTimeout: REQUEST_TIMEOUT_MS }, (req, res) => {
  serve(req, res).catch((error: unknown) => console.error('[server] failed to serve', req.url, error));
});

stopOnSignals({ httpServer, sockets: openSockets(httpServer, game, undefined, door), game, profiles });

httpServer.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(busyMessage(port));
  } else {
    console.error('[server] could not start:', error);
  }
  process.exit(1);
});

// Before anyone can play, so the copies are of how things were left last time.
await profiles.prepare();
await profiles.backUp();
await new DailyCopies(dataDir).start();

httpServer.listen(port, HOST, () => {
  void printWelcome();
});

function settingsOrStop(): OnlineSettings | null {
  try {
    return readOnlineSettings(process.env);
  } catch (error) {
    console.error(`\n  ${(error as Error).message}\n`);
    process.exit(1);
  }
}

async function printWelcome(): Promise<void> {
  if (online) {
    startWatchdog();
    console.log(`[server] the game is online, behind its passcode, on port ${port}`);
    return;
  }
  if (devMode) {
    console.log(`\n  Game server (messages only) on port ${port}. Open the address Vite prints.\n`);
    return;
  }
  const addresses = lanAddresses(os.networkInterfaces());
  const bonjour = bonjourName();
  const main = addresses[0] ? `http://${addresses[0]}:${port}` : `http://localhost:${port}`;
  console.log('\n  Build and Fight is ready!\n');
  console.log(`  On an iPad or iPhone on the same Wi-Fi, open:\n`);
  console.log(`    ${main}`);
  if (bonjour) console.log(`    http://${bonjour}:${port}`);
  for (const extra of addresses.slice(1)) console.log(`    http://${extra}:${port}`);
  console.log(`\n  Or point the camera at this code:\n`);
  try {
    console.log(await QRCode.toString(main, { type: 'terminal', small: true }));
  } catch (error) {
    console.warn('  (could not draw the QR code:', (error as Error).message, ')');
  }
}
