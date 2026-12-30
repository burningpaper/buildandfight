/**
 * Runs before `npm run play` builds. Building replaces the files in dist/, so
 * a second start would swap them under a game that's being played.
 */
import { busyMessage, isPortBusy, port } from './port.ts';

if (await isPortBusy(port)) {
  console.error(busyMessage(port));
  process.exit(1);
}
