/**
 * If the game ever hangs, the host notices but does nothing about it: it only
 * starts a program again that has ended. So this ends it. Everybody is cut
 * off, and a few seconds later they're back. Saves are safe even then (see
 * profileStore.ts).
 */
import { Worker } from 'node:worker_threads';

/** Starting up, or a great many saves at once, never takes anything like this long. */
const LOOKS = 6;
const LOOK_EVERY_MS = 5000;

export function startWatchdog({ lookEveryMs = LOOK_EVERY_MS, looks = LOOKS } = {}): void {
  const beats = new SharedArrayBuffer(4);
  const heart = new Int32Array(beats);
  setInterval(() => Atomics.add(heart, 0, 1), lookEveryMs / 2).unref();
  const dog = new Worker(new URL('./watchdogWorker.mjs', import.meta.url), { workerData: { beats, lookEveryMs, looks }, execArgv: [] });
  dog.on('error', (error) => console.error('[watchdog] stopped watching. The game goes on without it:', error));
  dog.unref();
}
