/**
 * Room codes: four letters a child can read out and type (spec §9).
 *
 * The alphabet leaves out letters that look like numbers or each other in a
 * rounded font (I, L, O, S, B, Z), so "KQXF" can't be misread. No digits at
 * all, so the iPad keyboard can stay on letters.
 */
export const ROOM_CODE_ALPHABET = 'ACDEFGHJKMNPQRTUVWXY';
export const ROOM_CODE_LENGTH = 4;

/** A fresh code that isn't in `taken`. `random` is injectable for tests. */
export function newRoomCode(taken: ReadonlySet<string>, random: () => number = Math.random): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
    }
    if (!taken.has(code)) return code;
  }
  throw new Error('could not find a free room code');
}

/**
 * Tidies what someone typed: upper case, no spaces or dashes. Returns null if
 * it can't be a code (wrong length, or a letter we never use).
 */
export function normaliseRoomCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== ROOM_CODE_LENGTH) return null;
  return [...code].every((letter) => ROOM_CODE_ALPHABET.includes(letter)) ? code : null;
}

/** The address a second device opens (or scans) to join a room. */
export function joinUrl(origin: string, code: string): string {
  return `${origin}/?join=${code}`;
}
