/**
 * Frozen Peak (LEVELS.md, level 4), laid out one section at a time.
 * Metres, x right, y up. About 1,300 m.
 *
 * The mountain is snow and ice. Snow grips like ordinary ground; on ice,
 * plain tyres spin and slither, and spiked wheels (the prize) grip as if it
 * were dry. So the climbs are snowy, the flats between them are icy
 * terraces, and the only icy climbs are gentle ones (see `sections/snow.ts`).
 *
 * As in Green Hills, fights hold the road: eight energy fences, each with a
 * pack. They stand on the terraces, the lake and the flats, where a car can
 * back away even on ice. None is on the slide, where the snowball would catch
 * whoever stopped, or in the tunnel, under the icicles.
 *
 * The road, left to right:
 *
 *   snowfield start · first ice sheet (a small fight) · up the mountain in
 *   snowy steps, with fights on two icy terraces and on the shoulder, and
 *   gentle icy ramps between them
 *   · the peak · the long icy slide down
 *   · the pine trees at the bottom, with the spiked-wheel chest behind them
 *   · a fight on the frozen lake · icy ledges, one drop after another
 *   · a fight at the foot of them
 *   · the crevasse (a booster gap, with a lower road under its ice bridge)
 *   · the icicle tunnel · a fight on rolling ice · a last snowy hill
 *   · the last fight · Snapjaw and the gate
 *
 * The sections are in `sections/snow.ts`, and the snowy climbs, descents and
 * the crevasse reuse Green Hills' (`sections/hills.ts`) on snow.
 */
import { LevelBuilder } from './builder.ts';
import { boosterGap, climb, descend, gateRun, meadow } from './sections/hills.ts';
import { iceSheet, iceSlope, iceTunnel, ledge } from './sections/snow.ts';
import type { LevelData } from './types.ts';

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
  const firstIce = iceSheet(b, { length: 38 });
  b.swarm(firstIce.start + 12);
  b.robot('buzzbolt', firstIce.start + 24);
  b.fight('first-fence', firstIce.start, firstIce.start + 34);

  // ------------------------------------------------ up the mountain, step by step
  const step1 = climb(b, { height: 3, top: 12 });
  b.flag('first-step', step1.topStart + 4);
  const terrace1 = iceSheet(b, { length: 46, humps: 1, humpWidth: 16 });
  b.robot('boingo', terrace1.start + 20, 0.5);
  b.swarm(terrace1.start + 26);
  b.robot('buzzbolt', terrace1.start + 32);
  b.fight('step-fence', terrace1.start, terrace1.start + 42);
  climb(b, { height: 4, top: 8 });
  b.ammoBox('past-the-first-terrace', terrace1.end + 1.5);
  const ramp1 = iceSlope(b, { rise: 3, length: 40 });
  b.robot('buzzbolt', ramp1.start + 18);
  const snowfield = meadow(b, { length: 30, humps: 1, humpWidth: 16, humpHeight: 0.6 });
  b.flag('snowfield', snowfield.start + 12);
  b.cacheOnLedge('snowfield-lookout', snowfield.start + 7.1);
  pines(b, snowfield.start + 2, 3);
  b.swarm(snowfield.end - 3);

  const step3 = climb(b, { height: 5, top: 14 });
  b.flag('icy-terrace', step3.topStart + 4);
  const terrace2 = iceSheet(b, { length: 46, humps: 2, humpWidth: 15 });
  b.robot('buzzbolt', terrace2.start + 12);
  b.swarm(terrace2.start + 18, 2);
  b.robot('rumbleball', terrace2.start + 26).robot('buzzbolt', terrace2.start + 32);
  b.fight('terrace-fence', terrace2.start, terrace2.start + 42);
  const step4 = climb(b, { height: 4, top: 10 });
  b.ammoBox('past-the-icy-terrace', terrace2.end + 2);
  b.flag('high-ice', step4.topStart + 5);
  const ramp2 = iceSlope(b, { rise: 3, length: 40 });
  b.robot('buzzbolt', ramp2.start + 22);
  // The shoulder's fight is on snow: a rest from the ice.
  const shoulder = meadow(b, { length: 58, humps: 2, humpWidth: 14, humpHeight: 0.6 });
  b.flag('shoulder', shoulder.start + 4);
  b.robot('buzzbolt', shoulder.start + 22);
  b.swarm(shoulder.start + 28);
  b.robot('blockhead', shoulder.start + 40);
  b.fight('shoulder-fence', shoulder.start + 5, shoulder.start + 50);
  pines(b, shoulder.end - 6, 2);

  // ------------------------------------------------ the peak, and the long icy slide
  const peak = climb(b, { height: 4, top: 20 });
  b.flag('the-peak', peak.topStart + 14);
  // Before the slide and not on it: nobody should turn back with the snowball coming.
  b.ammoBox('top-of-the-slide', peak.topEnd - 0.5);
  const slide = iceSlope(b, { rise: -26, length: 260 });
  // The giant snowball: it waits at the top, and chases whoever rolls past.
  // It bursts at the bottom, before the flag there.
  b.snowball({ id: 'slide-snowball', trigger: slide.start + 12, from: slide.start + 9, to: slide.end - 2 });
  // Only robots to run over up here: nobody should have to stop with the snowball coming.
  b.swarm(slide.start + 66, 4);
  b.flag('mid-slide', slide.start + 128);
  b.robot('boingo', slide.start + 168, 0.5).robot('buzzbolt', slide.start + 178);

  // ------------------------------------------------ the pines at the bottom, and the chest behind them
  const bottom = meadow(b, { length: 50, humps: 1, humpWidth: 18, humpHeight: 0.5 });
  b.flag('bottom-of-the-slide', bottom.start + 4);
  pines(b, bottom.start + 24, 5);
  const chestX = bottom.start + 40;
  b.chest({ id: 'behind-the-pines', x: chestX, y: b.heightAt(chestX), part: 'spikes' });
  b.cacheOnLedge('over-the-pines', chestX - 7);
  pines(b, bottom.end - 3, 2);
  b.flag('frozen-lake', bottom.end - 3);

  // ------------------------------------------------ the frozen lake
  const lake = iceSheet(b, { length: 60, humps: 2, humpWidth: 16, humpHeight: 0.4 });
  b.ammoBox('edge-of-the-frozen-lake', lake.start + 2);
  b.robot('buzzbolt', lake.start + 18).robot('rumbleball', lake.start + 24);
  b.swarm(lake.start + 30);
  b.robot('boingo', lake.start + 40, 0.5);
  b.fight('lake-fence', lake.start, lake.start + 52);

  // ------------------------------------------------ icy ledges, one drop after another
  ledge(b, { flat: 16, drop: 1.4 });
  const ledgeIce = iceSheet(b, { length: 22 });
  b.flag('ledges', ledgeIce.start + 11);
  ledge(b, { flat: 10, drop: 1.4 });
  // The fight is below the last ledge, and so is its flag, so no robot can be left up where cars can't go.
  const underLedges = iceSheet(b, { length: 52 });
  b.flag('under-the-ledges', underLedges.start + 4);
  b.robot('buzzbolt', underLedges.start + 22);
  b.swarm(underLedges.start + 27, 2);
  b.robot('boingo', underLedges.start + 32, 0.5).robot('buzzbolt', underLedges.start + 38);
  b.fight('ledge-fence', underLedges.start + 5, underLedges.start + 48);
  // Nobody up here: it's the run-up to the leap.
  const upAgain = climb(b, { height: 3, top: 10 });
  b.ammoBox('past-the-ledges', underLedges.end + 2);
  b.flag('before-the-crevasse', upAgain.topStart + 5);

  // ------------------------------------------------ the crevasse
  const crevasse = boosterGap(b, { drop: 2, rampAt: 24, flag: 'ice-bridge' });
  gaps.push({ rampStart: crevasse.rampStart, lip: crevasse.lipX });
  meadow(b, { length: 13, humps: 1, humpWidth: 12, humpHeight: 0.5 });
  // Through the ice tunnel, under the icicles.
  const tunnel = iceTunnel(b, { id: 'icicle', length: 30, height: 4.4, icicles: 6 });
  // Any nearer, and a car rolling off the tunnel's roof landed nose first on the ledge with its tail still caught above.
  const mouth = meadow(b, { length: 23, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('out-of-the-tunnel', mouth.start + 12);
  b.cacheOnLedge('over-the-tunnel', mouth.start + 22);

  // ------------------------------------------------ rolling ice, and a last snowy hill
  const rollingIce = iceSheet(b, { length: 56, humps: 3, humpWidth: 16, humpHeight: 0.6 });
  b.robot('boingo', rollingIce.start + 16, 0.5).robot('buzzbolt', rollingIce.start + 22);
  b.swarm(rollingIce.start + 28);
  b.robot('buzzbolt', rollingIce.start + 38);
  b.fight('rolling-fence', rollingIce.start, rollingIce.start + 49);
  const lastHill = climb(b, { height: 3, top: 14 });
  b.ammoBox('past-the-rolling-ice', rollingIce.end + 1);
  b.flag('last-hill', lastHill.topStart + 4);
  descend(b, { drop: 3, flat: 6 });
  const lastIce = iceSheet(b, { length: 50 });
  b.robot('buzzbolt', lastIce.start + 8);
  b.swarm(lastIce.start + 16);
  b.robot('blockhead', lastIce.start + 34);
  b.fight('last-fence', lastIce.start, lastIce.start + 45);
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
