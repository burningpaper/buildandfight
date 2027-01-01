/**
 * The watchdog's own thread (see watchdog.ts), so that it's awake when the
 * game isn't. It counts its own looks and not the time: if the whole computer
 * is paused, both stand still, and nobody is to blame.
 */
import { writeSync } from 'node:fs';
import process from 'node:process';
import { setInterval } from 'node:timers';
import { workerData } from 'node:worker_threads';

const { beats, lookEveryMs, looks } = workerData;
const heart = new Int32Array(beats);
let last = Atomics.load(heart, 0);
let missed = 0;

setInterval(() => {
  const now = Atomics.load(heart, 0);
  missed = now === last ? missed + 1 : 0;
  last = now;
  if (missed < looks) return;
  // Straight to the log: console would go by way of the thread that hangs.
  writeSync(2, '[watchdog] the game has stopped answering. Ending it, to be started again\n');
  process.kill(process.pid, 'SIGKILL');
}, lookEveryMs);
