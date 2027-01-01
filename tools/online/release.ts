/**
 * Puts the game on this computer on the internet: `npm run release`.
 * Or an earlier version, if the new one is no good: `npm run release -- v130-1a2b3c4`.
 *
 * A new version takes the game away for a few seconds and ends any game in
 * progress. So it refuses while somebody is playing, unless it's told
 * `--even-if-playing`, for when the game is broken and can't say.
 */
import { pathToFileURL } from 'node:url';
import { CannotDoThat, asCommand, run as realRun, type Run } from './run.ts';

const IMAGES = 'registry.fly.io/buildandfight';
const ANYWAY = '--even-if-playing';
const VERSION = /^v\d+-[0-9a-f]{7,}$/;
/** One computer, and not the spare that Fly.io adds by itself: two would be two worlds. */
const DEPLOY = ['deploy', '--ha=false'];

export async function release(args: string[], run: Run, say: (line: string) => void = console.log): Promise<void> {
  const [earlier, ...rest] = args.filter((arg) => arg !== ANYWAY);
  if (rest.length > 0 || (earlier && !VERSION.test(earlier))) throw new CannotDoThat(`Say nothing, or a version such as v130-1a2b3c4. To see them: fly releases --image`);
  const version = earlier ?? (await versionHere(run));
  if (!earlier) await checkTheGame(run, say);
  // Last, because the tests take a while and somebody may have started.
  if (!args.includes(ANYWAY)) await checkNobodyIsPlaying(run);
  say(`\n  Putting up ${version}...\n`);
  await run.watch('fly', earlier ? [...DEPLOY, '--image', `${IMAGES}:${version}`] : [...DEPLOY, '--remote-only', '--image-label', version]);
  say(`\n  ${version} is up. Every iPad and phone gets it when the page is next loaded.\n`);
}

/** Named as in the release notes: how many commits there are, and which is the last. */
async function versionHere(run: Run): Promise<string> {
  // The design folder never leaves this computer, so what's in it makes no difference.
  const unsaved = (await run.ask('git', ['status', '--porcelain', '--', '.', ':!design'])).trim();
  if (unsaved) throw new CannotDoThat(`There are changes here that aren't committed, so nobody could say which version this is:\n${unsaved}`);
  const count = (await run.ask('git', ['rev-list', '--count', 'HEAD'])).trim();
  const hash = (await run.ask('git', ['rev-parse', '--short=7', 'HEAD'])).trim();
  return `v${count}-${hash}`;
}

async function checkTheGame(run: Run, say: (line: string) => void): Promise<void> {
  say('  Checking the game first...');
  try {
    await Promise.all([run.ask('npm', ['run', 'typecheck']), run.ask('npm', ['run', 'lint'])]);
    await run.watch('npm', ['test', '--', '--maxWorkers=5']);
  } catch (error) {
    throw new CannotDoThat(`Not putting this up, because it doesn't pass its checks.\n${(error as Error).message}`);
  }
}

async function checkNobodyIsPlaying(run: Run): Promise<void> {
  let answer: string;
  try {
    if ((JSON.parse(await run.ask('fly', ['machine', 'list', '--json'])) as unknown[]).length === 0) return; // The very first time.
    answer = (await run.ask('fly', ['ssh', 'console', '-q', '-C', 'node /app/server/howManyPlaying.ts'])).trim();
  } catch (error) {
    throw new CannotDoThat(`Can't tell whether somebody is playing. If the game is broken, and that's why, add ${ANYWAY}.\n${(error as Error).message}`);
  }
  if (!/^\d+$/.test(answer)) throw new CannotDoThat(`Asked how many are playing, and the answer was "${answer}". If the game is broken, add ${ANYWAY}.`);
  if (answer !== '0') throw new CannotDoThat(`${answer === '1' ? 'Somebody is' : `${answer} players are`} playing right now, and this would end their game. Try again later.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await asCommand(() => release(process.argv.slice(2), realRun));
