/**
 * Whether this is the game at home or the game on the internet, and the
 * passcode if it's the second. Anything that looks like the internet with no
 * good passcode is an error: the game must never stand open by mistake.
 */
import { tidyPasscode } from './lock.ts';

/**
 * Strangers get a hundred guesses an hour (see door.ts), and all the time in
 * the world. That's plenty for a favourite password, and hopeless for three
 * words that don't belong together.
 */
const FEWEST_WORDS = 3;
const SHORTEST_WORD = 3;
/** The first thing anybody would try. */
const TOO_OBVIOUS = 'buildandfight';

export interface OnlineSettings {
  passcode: string;
  /** The header in which the host says who is really asking. Without one, it's whoever connected. */
  addressHeader: string | null;
  /** Only for trying the door out on this computer, where there's no https. */
  plainHttp: boolean;
}

type Env = Record<string, string | undefined>;

/** Null at home. Throws, in words for a person, if the settings aren't safe. */
export function readOnlineSettings(env: Env): OnlineSettings | null {
  const typed = env.PASSCODE ?? '';
  const passcode = tidyPasscode(typed);
  const onFly = Boolean(env.FLY_APP_NAME);
  if (env.ONLINE !== '1') {
    if (onFly || typed) throw new Error('This looks like the game on the internet, but ONLINE=1 is not set. Not starting without a lock on the door.');
    return null;
  }
  if (!passcode) throw new Error('The game on the internet needs a passcode. Set PASSCODE, as a secret and not in a file.');
  if (isEasyToGuess(typed)) throw new Error(`The passcode is too easy to guess. Use ${FEWEST_WORDS} different words or more, with spaces between them, that don't belong together.`);
  const plainHttp = env.PLAIN_HTTP === '1';
  if (plainHttp && onFly) throw new Error('PLAIN_HTTP is only for trying things out on your own computer.');
  // Anywhere else on Fly.io is wiped by the next release.
  if (onFly && !env.DATA_DIR) throw new Error('DATA_DIR is not set, so the saves would be lost at the next release. Set it to the folder on the volume.');
  return { passcode, addressHeader: env.ADDRESS_HEADER?.toLowerCase() || (onFly ? 'fly-client-ip' : null), plainHttp };
}

function isEasyToGuess(typed: string): boolean {
  const words = typed.split(/[^\p{L}\p{N}]+/u).map(tidyPasscode).filter((word) => word.length >= SHORTEST_WORD);
  return new Set(words).size < FEWEST_WORDS || tidyPasscode(typed).includes(TOO_OBVIOUS);
}
