/**
 * Lost Temple's own sections: spike pits, and the passages a giant boulder
 * chases you along. The ground between them is Green Hills' (`hills.ts`), in
 * old stone.
 *
 * A passage is built like any other road: pits, dips, ramps. When it's done,
 * the boulder's way is worked out from it: along the road, and straight
 * across every pit and dip, on rails.
 */
import type { LevelBuilder } from '../builder.ts';
import { ramp, type GroundPoint } from '../features.ts';
import type { LevelChase, LevelSpikePit } from '../types.ts';
import { descend } from './hills.ts';
import { EDGE, edgeOf } from './volcano.ts';

/** How deep a pit is drawn. Its spikes reach most of the way up. */
export const PIT_DEPTH_M = 4.5;
/** Deep enough for the tallest robot to stand up in with the boulder going by overhead. */
const DIP_DEPTH_M = 4.4;
const DIP_DEGREES = 20;
/** You set the boulder off this far before its ledge, and drive in underneath it. */
const TRIGGER_BEFORE_M = 9;
/** The boulder's way is measured this often, metres. */
const MEASURE_M = 0.5;

/** Everything a level of these is made of. */
export class Temple {
  readonly chases: LevelChase[] = [];
  readonly pits: LevelSpikePit[] = [];

  constructor(private readonly b: LevelBuilder) {}

  /** A pit to jump or step over, `gap` wide, with its far rim `step` higher (or lower). */
  pit(gap: number, step = -0.4): this {
    const { b } = this;
    const [rim, y] = b.end;
    b.valley(gap, step - EDGE.height, PIT_DEPTH_M);
    b.road(edgeOf(rim + gap, y + step));
    this.pits.push({ id: `pit-${this.pits.length + 1}`, from: rim, to: rim + gap, y: Math.min(y, y + step) });
    return this;
  }

  /** Flat stone. */
  flat(length: number): this {
    this.b.road([[this.b.x + length, this.b.y]]);
    return this;
  }

  /** A stone ramp up to a lip, to take off from. */
  ramp(rise: number): this {
    this.b.road(ramp(this.b.x, this.b.y, 14, rise).points);
    return this;
  }

  /**
   * A low altar, for a treasure. The chest goes where this says: just past the
   * way up, so a helicopter skimming along comes by low enough to open it.
   */
  altar(rise: number, length: number): number {
    const { b } = this;
    const [x, y] = b.end;
    b.road([[x + 1, y + rise * 0.1], [x + 4, y + rise * 0.9], [x + 5, y + rise], [x + 5 + length, y + rise]]);
    return x + 6;
  }

  /** Down a long slope: the boulder's favourite. */
  slope(drop: number, flat: number): this {
    descend(this.b, { drop, degrees: 12, flat });
    return this;
  }

  /** A dip to hide in: down, along a floor, and up again. It may have a flag at the bottom. */
  dip(floor: number, flag?: string): this {
    const { b } = this;
    const [, rimY] = b.end;
    const down = descend(b, { drop: DIP_DEPTH_M, degrees: DIP_DEGREES, flat: floor });
    if (flag) b.flag(flag, down.foot + 1);
    const out = ramp(b.x, b.y, DIP_DEGREES, DIP_DEPTH_M);
    const [x] = out.lip;
    b.road([...out.points.slice(0, -1), [x - 1.4, rimY - 0.45], [x, rimY - 0.12], [x + 1.5, rimY]]);
    return this;
  }

  /**
   * A passage with a boulder in it. `lay` builds the road from under its
   * ledge to where the boulder stops, and says where the gates and dips are.
   */
  passage(id: string, { end, haste }: Pick<LevelChase, 'end' | 'haste'>, lay: (passage: Passage) => void): LevelChase {
    const { b } = this;
    const from = b.x;
    const pitsBefore = this.pits.length;
    const passage = new Passage(this, b);
    lay(passage);
    const pits = this.pits.slice(pitsBefore);
    // Into the middle of the last pit, or as far as the doorway.
    const to = end === 'pit' ? (pits.at(-1)!.from + pits.at(-1)!.to) / 2 : b.x;
    const rails = [...pits, ...passage.dips];
    const chase = { id, trigger: from - TRIGGER_BEFORE_M, path: wayOf(b, from, to, rails), dips: passage.dips, gates: passage.gates, haste, end };
    this.chases.push(chase);
    return chase;
  }
}

export class Passage {
  readonly dips: { from: number; to: number }[] = [];
  readonly gates: number[] = [];

  constructor(readonly road: Temple, private readonly b: LevelBuilder) {}

  gate(): this {
    this.gates.push(this.b.x);
    return this;
  }

  dip(floor: number, flag?: string): this {
    const from = this.b.x;
    this.road.dip(floor, flag);
    this.dips.push({ from, to: this.b.x });
    return this;
  }
}

/** Along the road, and straight over whatever it has rails across. */
function wayOf(b: LevelBuilder, from: number, to: number, rails: readonly { from: number; to: number }[]): GroundPoint[] {
  const way: GroundPoint[] = [];
  for (let x = from; x < to; x += MEASURE_M) if (!rails.some((rail) => x > rail.from && x < rail.to + EDGE.length)) way.push([x, b.heightAt(x)]);
  way.push([to, way.at(-1)![1]]);
  return way;
}
