/**
 * The made-up randomness behind the painted scenery, from the design's living
 * backgrounds: always the same numbers for the same seed, so a mountain is
 * the same mountain every time. Unlike the design's, the noise here comes
 * round again after `cells` steps, so a painted layer joins up with itself.
 */
export const TAU = Math.PI * 2;

/** A stream of numbers from 0 to 1, the same every time for the same seed. */
export function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One number from 0 to 1 for each n. */
export function hash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** v moved by whole spans until it lies from a up to b. */
export const wrap = (v: number, a: number, b: number): number => a + ((((v - a) % (b - a)) + (b - a)) % (b - a));

function noise(at: number, cells: number, seed: number): number {
  const i = Math.floor(at);
  const f = at - i;
  const u = f * f * (3 - 2 * f);
  const value = (n: number) => hash(wrap(n, 0, cells) + seed * 57);
  return value(i) * (1 - u) + value(i + 1) * u;
}

const OCTAVES = [[1, 0.55], [2.1, 0.27], [4.3, 0.12], [9, 0.06]] as const;

/** Rolling noise from 0 to 1, whose biggest bumps are `size` wide, and which repeats every `period`. */
export function rolling(x: number, size: number, seed: number, period: number): number {
  return OCTAVES.reduce((sum, [finer, share], i) => {
    const cells = Math.max(1, Math.round((period / size) * finer));
    return sum + share * noise((x / period) * cells, cells, seed + i);
  }, 0);
}
