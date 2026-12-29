import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { SERVER_PORT, SOCKET_PATH } from '../shared/config.ts';
import { bonjourName, lanAddresses } from './addresses.ts';
import { FightLog } from './fightLog.ts';
import { GameServer } from './gameServer.ts';
import { ProfileStore } from './profileStore.ts';
import { Rooms } from './rooms.ts';
import { createStaticHandler } from './staticFiles.ts';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectRoot, 'dist');
const devMode = process.argv.includes('--dev');
const port = Number(process.env.PORT ?? SERVER_PORT);
const dataDir = process.env.DATA_DIR ?? path.join(projectRoot, 'data');
const profiles = new ProfileStore(dataDir);
const game = new GameServer(profiles, new FightLog(dataDir));
game.rooms = new Rooms({ loadProfile: (id) => profiles.load(id) });

if (!devMode && !existsSync(path.join(distDir, 'index.html'))) {
  console.error('No built game found in dist/. Run `npm run play` to build and start.');
  process.exit(1);
}

const serveStatic = createStaticHandler(distDir);
const httpServer = createServer((req, res) => {
  serveStatic(req, res).catch((error: unknown) => {
    console.error('[server] failed to serve', req.url, error);
    if (!res.headersSent) res.writeHead(500).end('Server error');
  });
});

const sockets = new WebSocketServer({ server: httpServer, path: SOCKET_PATH });
sockets.on('connection', (socket) => {
  const session = game.connect({ send: (text) => socket.send(text), close: () => socket.close() });
  socket.on('message', (data) => void game.receive(session, data.toString()));
  socket.on('close', () => game.disconnect(session));
  socket.on('error', (error) => console.warn('[ws] socket error:', error.message));
});

httpServer.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is busy. Is the game already running? Try PORT=8081 npm run play`);
  } else {
    console.error('[server] could not start:', error);
  }
  process.exit(1);
});

httpServer.listen(port, '0.0.0.0', () => {
  void printWelcome();
});

async function printWelcome(): Promise<void> {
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
