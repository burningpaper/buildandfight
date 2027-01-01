/**
 * Sets the passcode of the game on the internet: `npm run set-passcode`.
 *
 * It's typed here and goes straight to Fly.io's secrets: not on the screen,
 * not in a file, and not in the terminal's history. It's checked by the same
 * rule as the server's, which wouldn't start with one that's easy to guess.
 * A new one asks every device again, and restarts the game.
 */
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { tidyPasscode } from '../../server/lock.ts';
import { readOnlineSettings } from '../../server/settings.ts';
import { CannotDoThat, asCommand, run as realRun, type Run } from './run.ts';

export async function setPasscode(askFor: (question: string) => Promise<string>, run: Run, say: (line: string) => void = console.log): Promise<void> {
  const passcode = (await askFor('The passcode, three words or more with spaces between them: ')).trim();
  try {
    readOnlineSettings({ ONLINE: '1', PASSCODE: passcode });
  } catch (error) {
    throw new CannotDoThat((error as Error).message);
  }
  if (tidyPasscode(await askFor('And once more: ')) !== tidyPasscode(passcode)) throw new CannotDoThat("Those two aren't the same. Nothing was changed.");
  say('\n  Telling Fly.io...');
  await run.tell('fly', ['secrets', 'set', 'PASSCODE=-'], passcode);
  say('  Done. Every device will be asked for it.\n');
}

/** Shows the question, and none of what's typed. */
function askQuietly(question: string): Promise<string> {
  if (!process.stdin.isTTY) throw new CannotDoThat('This has to be typed by a person, in a terminal.');
  return new Promise((resolve, reject) => {
    process.stdout.write(`  ${question}`);
    const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
    const lines = createInterface({ input: process.stdin, output: nowhere, terminal: true });
    lines.on('SIGINT', () => {
      lines.close();
      reject(new CannotDoThat('Stopped. Nothing was changed.'));
    });
    lines.question('', (answer) => {
      lines.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await asCommand(() => setPasscode(askQuietly, realRun));
