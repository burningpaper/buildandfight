/** The one port the game runs on, and what to say when something else has it. */
import { createServer } from 'node:net';
import { SERVER_PORT } from '../shared/config.ts';

export const HOST = '0.0.0.0';
export const port = Number(process.env.PORT ?? SERVER_PORT);

export const busyMessage = (busy: number) =>
  `Port ${busy} is busy. Is the game already running? If it is, just open it. If not, try PORT=${busy + 1} npm run play`;

export function isPortBusy(wanted: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', (error: NodeJS.ErrnoException) => (error.code === 'EADDRINUSE' ? resolve(true) : reject(error)));
    probe.listen(wanted, HOST, () => probe.close(() => resolve(false)));
  });
}
