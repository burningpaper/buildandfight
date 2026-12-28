/**
 * Frozen Peak (LEVELS.md, level 4), laid out one section at a time.
 * Metres, x right, y up. About 1,100 m.
 *
 * The mountain is snow and ice. Snow grips like ordinary ground; on ice,
 * plain tyres spin and slither, and spiked wheels (the prize) grip as if it
 * were dry. So the climbs are snowy, the flats between them are icy
 * terraces, and the only icy climbs are gentle ones (see `sections/snow.ts`).
 *
 * The road, left to right:
 *
 *   snowfield start · first ice sheet (Zipbugs) · up the mountain in snowy
 *   steps, with icy terraces and gentle icy ramps between them
 *   · the peak · the long icy slide down
 *   · the pine trees at the bottom, with the spiked-wheel chest behind them
 *   · the frozen lake · icy ledges, one drop after another
 *   · the crevasse (a booster gap, with a lower road under its ice bridge)
 *   · rolling ice · a last snowy hill · Snapjaw and the gate
 *
 * The sections are in `sections/snow.ts`, and the snowy climbs, descents and
 * the crevasse reuse Green Hills' (`sections/hills.ts`) on snow.
 */
import { LevelBuilder } from './builder.ts';
import { boosterGap, climb, descend, gateRun, meadow } from './sections/hills.ts';
import { iceSheet, iceSlope, iceTunnel, ledge } from './sections/snow.ts';
import type { LevelData } from './types.ts';

/** Zipbugs in a row, 1.3 m apart. */
function swarm(b: LevelBuilder, x: number, count = 3): void {
  for (let i = 0; i < count; i++) b.robot('zipbug', x + i * 1.3);
}

/** A little stand of pines, `count` of them from `x`, on the road. */
function pines(b: LevelBuilder, x: number, count: number, gap = 2.6): void {
  for (let i = 0; i < count; i++) {
    const px = x + i * gap;
    b.scenery('pine', px, b.heightAt(px), 0.8 + ((i * 37) % 5) / 10);
  }
}

function buildFrozenPeak() {
  const b = new LevelBuilder('frozen-peak', -12, 0, 'snow');
  b.baseSurface = 'snow';
  const gaps: { rampStart: number; lip: number }[] = [];
  // Robots are placed out of reach of every flag (checked by the tests).

  // ------------------------------------------------ the snowfield and the first ice
  meadow(b, { length: 40, humps: 2, humpWidth: 14, humpHeight: 0.6 });
  b.flag('start', 0);
  pines(b, -8, 2);
  const firstIce = iceSheet(b, { length: 36 });
  swarm(b, firstIce.start + 12);
  b.robot('buzzbolt', firstIce.start + 24);

  // ------------------------------------------------ up the mountain, step by step
  const step1 = climb(b, { height: 3, top: 12 });
  b.flag('first-step', step1.topStart + 4);
  const terrace1 = iceSheet(b, { length: 34, humps: 1, humpWidth: 16 });
  b.robot('boingo', terrace1.start + 18, 0.5);
  swarm(b, terrace1.start + 24);
  b.robot('buzzbolt', terrace1.start + 30);
  climb(b, { height: 4, top: 8 });
  const ramp1 = iceSlope(b, { rise: 3, length: 40 });
  b.robot('buzzbolt', ramp1.start + 18).robot('rumbleball', ramp1.end - 4);
  const snowfield = meadow(b, { length: 30, humps: 1, humpWidth: 16, humpHeight: 0.6 });
  b.flag('snowfield', snowfield.start + 12);
  pines(b, snowfield.start + 2, 3);

  const step3 = climb(b, { height: 5, top: 14 });
  b.robot('rumbleball', step3.topEnd - 2);
  const terrace2 = iceSheet(b, { length: 40, humps: 2, humpWidth: 15 });
  swarm(b, terrace2.start + 8);
  b.robot('buzzbolt', terrace2.start + 16).robot('blockhead', terrace2.start + 26);
  b.robot('buzzbolt', terrace2.start + 34).robot('rumbleball', terrace2.end - 4);
  const step4 = climb(b, { height: 4, top: 10 });
  b.flag('high-ice', step4.topStart + 5);
  const ramp2 = iceSlope(b, { rise: 3, length: 40 });
  // A Blockhead at the top of an icy ramp: plain tyres can't push past it on the ice.
  b.robot('buzzbolt', ramp2.start + 22).robot('blockhead', ramp2.end - 3, 0, 'blockhead-icy-ramp');
  const shoulder = meadow(b, { length: 40, humps: 2, humpWidth: 14, humpHeight: 0.6 });
  b.robot('boingo', shoulder.start + 10, 0.5).robot('buzzbolt', shoulder.start + 20);
  swarm(b, shoulder.start + 28);
  pines(b, shoulder.end - 6, 2);

  // ------------------------------------------------ the peak, and the long icy slide
  const peak = climb(b, { height: 4, top: 20 });
  b.flag('the-peak', peak.topStart + 14);
  const slide = iceSlope(b, { rise: -26, length: 260 });
  // The giant snowball: it waits at the top, and chases whoever rolls past.
  // It bursts at the bottom, before the flag there.
  b.snowball({ id: 'slide-snowball', trigger: slide.start + 12, from: slide.start + 9, to: slide.end - 2 });
  b.robot('buzzbolt', slide.start + 60).robot('buzzbolt', slide.start + 74);
  swarm(b, slide.start + 66);
  b.flag('mid-slide', slide.start + 128);
  b.robot('boingo', slide.start + 168, 0.5).robot('blockhead', slide.start + 186).robot('buzzbolt', slide.start + 178);
  b.robot('rumbleball', slide.start + 206);

  // ------------------------------------------------ the pines at the bottom, and the chest behind them
  const bottom = meadow(b, { length: 50, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  b.flag('bottom-of-the-slide', bottom.start + 4);
  pines(b, bottom.start + 24, 5);
  const chestX = bottom.start + 40;
  b.chest({ id: 'behind-the-pines', x: chestX, y: b.heightAt(chestX), part: 'spikes' });
  pines(b, bottom.end - 3, 2);

  // ------------------------------------------------ the frozen lake
  const lake = iceSheet(b, { length: 60, humps: 2, humpWidth: 16, humpHeight: 0.4 });
  b.robot('rumbleball', lake.start + 12).robot('buzzbolt', lake.start + 20).robot('buzzbolt', lake.start + 36);
  swarm(b, lake.start + 28, 4);
  b.robot('blockhead', lake.start + 42).robot('rumbleball', lake.start + 54);

  // ------------------------------------------------ icy ledges, one drop after another
  ledge(b, { flat: 16, drop: 1.4 });
  const ledgeIce = iceSheet(b, { length: 22 });
  b.flag('ledges', ledgeIce.start + 11);
  ledge(b, { flat: 10, drop: 1.4 });
  const underLedges = iceSheet(b, { length: 24 });
  b.robot('boingo', underLedges.start + 12, 0.5);
  const upAgain = climb(b, { height: 3, top: 10 });
  b.robot('buzzbolt', upAgain.topEnd - 3);

  // ------------------------------------------------ the crevasse
  const crevasse = boosterGap(b, { drop: 2, rampAt: 24, flag: 'ice-bridge' });
  gaps.push({ rampStart: crevasse.rampStart, lip: crevasse.lipX });
  meadow(b, { length: 13, humps: 1, humpWidth: 12, humpHeight: 0.5 });
  // Through the ice tunnel, under the icicles.
  const tunnel = iceTunnel(b, { id: 'icicle', length: 30, height: 4.4, icicles: 6 });
  meadow(b, { length: 10, humps: 0, humpWidth: 10, humpHeight: 0 });

  // ------------------------------------------------ rolling ice, and a last snowy hill
  const rollingIce = iceSheet(b, { length: 56, humps: 3, humpWidth: 16, humpHeight: 0.6 });
  b.robot('boingo', rollingIce.start + 14, 0.5).robot('buzzbolt', rollingIce.start + 22);
  b.robot('buzzbolt', rollingIce.start + 44);
  const lastHill = climb(b, { height: 3, top: 14 });
  b.flag('last-hill', lastHill.topStart + 4);
  descend(b, { drop: 3, flat: 6 });
  const lastIce = iceSheet(b, { length: 44 });
  b.robot('buzzbolt', lastIce.start + 14).robot('rumbleball', lastIce.start + 8).robot('blockhead', lastIce.start + 36);
  b.robot('buzzbolt', lastIce.start + 24).robot('boingo', lastIce.start + 30, 0.5);
  swarm(b, lastIce.start + 20);
  pines(b, lastIce.end - 4, 2);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-boss' });
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  return {
    level: b.build(),
    places: {
      gaps,
      slide: { start: slide.start, end: slide.end, steepest: slide.steepest },
      chest: chestX,
      peak: peak.top,
      tunnel: { start: tunnel.start, end: tunnel.end },
    },
  };
}

const built = buildFrozenPeak();

export const FROZEN_PEAK: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const PEAK = built.places;
