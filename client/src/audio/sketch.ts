/**
 * Sounds drawn from nothing: a sketch is a blank stretch of silence, and each
 * method lays something over it. A tone that falls, a rush of noise, a struck
 * piece of metal, a scatter of debris.
 *
 * It's plain arithmetic on numbers, with no browser in it, so the tests can
 * measure every sound the game makes without anybody having to listen.
 */
export const SAMPLE_RATE = 44_100;

/** Where something starts in the sketch and how it dies away. */
interface Shape {
  /** When it starts, seconds. */
  at?: number;
  gain: number;
  /** Seconds to reach full strength. */
  attack?: number;
  /** Seconds to die away to about a third. */
  decay: number;
}

export interface Tone extends Shape {
  /** Pitch at the start and at the end of its slide, Hz. */
  from: number;
  to?: number;
  /** How quickly it slides, seconds. */
  slide?: number;
  wave?: 'sine' | 'triangle' | 'square' | 'saw';
}

export interface Noise extends Shape {
  /** Only what's below this is heard: at the start, and where it settles, Hz. */
  below: number;
  settle?: number;
  /** Only what's above this is heard, Hz. */
  above?: number;
}

export interface Ring extends Shape {
  /** The lowest note, Hz. */
  pitch: number;
  /** The other notes, as multiples of it. Uneven ones sound like metal. */
  notes: readonly number[];
}

export interface Debris extends Shape {
  /** How long bits keep landing, seconds. */
  lasts: number;
  bits: number;
  pitch: number;
}

const TAU = Math.PI * 2;
/** Long after `decay` there's nothing left to hear. */
const DECAYS_HEARD = 7;

const WAVES: Record<NonNullable<Tone['wave']>, (turn: number) => number> = {
  sine: (t) => Math.sin(t * TAU),
  triangle: (t) => 1 - 4 * Math.abs(t - 0.5),
  square: (t) => (t < 0.5 ? 0.7 : -0.7),
  saw: (t) => 2 * t - 1,
};

/** The same "random" numbers every time, so a sound is the same on both iPads and in the tests. */
function steadyRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export class Sketch {
  readonly samples: Float32Array<ArrayBuffer>;
  private readonly random: () => number;

  constructor(seconds: number, seed = 1) {
    this.samples = new Float32Array(Math.round(seconds * SAMPLE_RATE));
    this.random = steadyRandom(seed);
  }

  tone({ from, to = from, slide = 0.1, wave = 'sine', ...shape }: Tone): this {
    const shapeOf = WAVES[wave];
    let turn = 0;
    return this.lay(shape, (t) => {
      turn = (turn + (to + (from - to) * Math.exp(-t / slide)) / SAMPLE_RATE) % 1;
      return shapeOf(turn);
    });
  }

  noise({ below, settle = below, above = 0, ...shape }: Noise): this {
    // Two gentle filters in a row, so the edge is soft but the hiss really goes.
    let one = 0;
    let two = 0;
    let rumble = 0;
    const lift = above > 0 ? share(above) : 0;
    return this.lay(shape, (t) => {
      const open = share(settle + (below - settle) * Math.exp(-t / shape.decay));
      one += (this.random() * 2 - 1 - one) * open;
      two += (one - two) * open;
      rumble += (two - rumble) * lift;
      // A narrow band of noise is quiet; this makes up for it.
      return (two - rumble) / Math.sqrt(open);
    });
  }

  /** Something hard being struck: each higher note dies sooner than the one below. */
  ring({ pitch, notes, ...shape }: Ring): this {
    notes.forEach((note, i) => {
      this.tone({ ...shape, from: pitch * note, gain: shape.gain / (1 + i * 0.5), decay: shape.decay / (1 + i * 0.4) });
    });
    return this;
  }

  /** Bits and pieces landing, fewer and quieter as it goes on. */
  debris({ lasts, bits, pitch, at = 0, gain, decay }: Debris): this {
    for (let i = 0; i < bits; i++) {
      const when = lasts * (i / bits) ** 1.4 + this.random() * 0.03;
      const note = pitch * (0.6 + this.random() * 1.6);
      this.ring({ at: at + when, pitch: note, notes: [1, 2.76], gain: gain * (1 - when / lasts / 1.2) * (0.4 + this.random() * 0.6), decay });
    }
    return this;
  }

  /** Pushes it hard, for a rough, overloaded edge. */
  crunch(amount: number): this {
    for (let i = 0; i < this.samples.length; i++) this.samples[i] = Math.tanh(this.samples[i]! * amount);
    return this;
  }

  /** A little of the place it's in: a few echoes, each duller than the last. */
  echo(gain: number, gaps: readonly number[] = [0.043, 0.071, 0.113]): this {
    const { samples } = this;
    for (const gap of gaps) {
      const back = Math.round(gap * SAMPLE_RATE);
      let dull = 0;
      for (let i = back; i < samples.length; i++) {
        dull += (samples[i - back]! - dull) * 0.3;
        samples[i] = samples[i]! + dull * gain;
      }
    }
    return this;
  }

  private lay({ at = 0, gain, attack = 0.001, decay }: Shape, next: (t: number) => number): this {
    const start = Math.round(at * SAMPLE_RATE);
    const end = Math.min(this.samples.length, start + Math.ceil((attack + decay * DECAYS_HEARD) * SAMPLE_RATE));
    for (let i = start; i < end; i++) {
      const t = (i - start) / SAMPLE_RATE;
      const strength = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
      this.samples[i] = this.samples[i]! + next(t) * strength * gain;
    }
    return this;
  }
}

/** How far a simple filter moves each step to let through what's below `hz`. */
function share(hz: number): number {
  return 1 - Math.exp((-TAU * Math.min(hz, SAMPLE_RATE / 2.5)) / SAMPLE_RATE);
}
