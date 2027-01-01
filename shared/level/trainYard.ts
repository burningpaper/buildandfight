/**
 * Train Yard (LEVELS.md, level 5), laid out one section at a time.
 * Metres, x right, y up. About 1,300 m.
 *
 * The ground is moving. Stations are solid, and that's where the fights are:
 * seven energy fences, each with a pack and its own flag. Between them you
 * ride the trains (sections/trains.ts), and what's on the line is what to
 * watch for: signal arms, and bridges too low for the containers.
 *
 * Every line has something of its own, and the later ones mix them:
 *
 *   the yard · a short slow train · the first fight
 *   · the first signal · a fight
 *   · containers to drive over, and a low bridge · a fight
 *   · up the hill to the mesa · a fight on top
 *   · the high bridge, with the chest, over the goods line · a fight
 *   · two fast trains over the canyon · a fight
 *   · containers, bridges and signals, back down the hill · a fight
 *   · the last train, with everything · Snapjaw and the gate
 */
import { LevelBuilder } from './builder.ts';
import { highBridge, lastPlatform, line, platform, stage } from './sections/trains.ts';
import type { LevelData } from './types.ts';

/** From the first flag of a station to its fence, and on to the edge where the trains are. */
const TO_FENCE = 46;
const TO_EDGE = 20;
/** The flag after a fence is this far past it, out of reach of the robots at the back of the pack. */
const FLAG_AFTER = 7;
/** A blue cache at the end of a station stands this far past the fence: clear of the flag, and back from the edge. */
const BOX_AFTER = 11.6;

/** A station to fight at: a flag, a pack placed by `robots`, a fence, and another flag before the trains. */
function fightAt(b: LevelBuilder, id: string, robots: (x: number) => void, { before = 8, edge = TO_EDGE } = {}) {
  const { start } = platform(b, before + TO_FENCE + edge);
  const flag = start + before;
  const fence = flag + TO_FENCE;
  b.flag(`${id}-in`, flag);
  robots(flag);
  b.fight(`${id}-fence`, flag + 1, fence);
  b.flag(`${id}-out`, fence + FLAG_AFTER);
  return { flag, fence };
}

function buildTrainYard() {
  const b = new LevelBuilder('train-yard', -12, 0, 'rock');

  // ------------------------------------------------ the yard, and a short slow train
  platform(b, 40);
  b.flag('start', 0);
  b.swarm(20);
  stage(b, 6);
  b.robot('buzzbolt', 34);
  platform(b, 14);
  b.ammoBox('edge-of-the-yard', b.x - 9);
  const first = line(b, { id: 'first', width: 34, speed: 5, train: ['engine', 'wagon', 'wagon', 'wagon', 'wagon'], gap: 5 });

  // ------------------------------------------------ the first fight, and the first signal
  const one = fightAt(b, 'platform-one', (x) => {
    b.swarm(x + 22);
    b.robot('buzzbolt', x + 28).robot('boingo', x + 33, 0.5);
  });
  // Just past the fence, with room to turn round before the trains.
  b.cacheOnLedge('platform-roof', one.fence + 16);
  const signalled = line(b, { id: 'signalled', width: 60, speed: 6, train: ['engine', 'wagon', 'wagon', 'wagon', 'engine', 'wagon', 'wagon', 'wagon'], signals: [{ at: 36 }] });

  // ------------------------------------------------ a fight, then containers and a low bridge
  const two = fightAt(b, 'platform-two', (x) => {
    b.swarm(x + 22);
    b.robot('buzzbolt', x + 27).robot('rumbleball', x + 31).robot('boingo', x + 35, 0.5).robot('buzzbolt', x + 38);
  });
  b.ammoBox('platform-two-end', two.fence + BOX_AFTER);
  const containers = line(b, {
    id: 'containers', width: 70, speed: 6, train: ['engine', 'wagon', 'rampDown', 'goodsWagon', 'goodsWagon', 'rampUp', 'wagon'], lowBridges: [40],
  });

  // ------------------------------------------------ a fight, and up the hill to the mesa
  const goods = fightAt(b, 'goods-yard', (x) => {
    b.swarm(x + 22, 2);
    b.robot('buzzbolt', x + 25).robot('buzzbolt', x + 29).robot('boingo', x + 33, 0.5).robot('rumbleball', x + 37).robot('buzzbolt', x + 39.5);
  });
  b.ammoBox('goods-yard-end', goods.fence + BOX_AFTER);
  const climb = line(b, { id: 'climb', width: 54, speed: 7, rise: 5, train: ['engine', 'wagon', 'wagon', 'wagon', 'wagon'] });

  // ------------------------------------------------ on top, the high bridge and the chest
  const mesa = fightAt(b, 'mesa', (x) => {
    b.swarm(x + 22);
    b.robot('buzzbolt', x + 28).robot('rumbleball', x + 33).robot('boingo', x + 37, 0.5);
  }, { edge: 34 });
  b.cacheOnLedge('mesa-roof', mesa.fence + 19);
  const bridge = highBridge(b, {
    id: 'high-bridge', width: 44, speed: 7, train: ['engine', 'wagon', 'wagon', 'wagon', 'wagon', 'wagon'], gap: 5, chest: { id: 'goods-wagon', part: 'magnet' },
  });

  // ------------------------------------------------ a fight, and fast trains over the canyon
  const bridgeEnd = fightAt(b, 'bridge-end', (x) => {
    b.robot('buzzbolt', x + 20);
    b.swarm(x + 24, 2);
    b.robot('blockhead', x + 32);
    b.swarm(x + 35.5, 2);
    b.robot('buzzbolt', x + 39.5);
  }, { before: 32 });
  b.ammoBox('foot-of-the-high-bridge', bridgeEnd.flag - 17);
  const canyon = line(b, { id: 'canyon', width: 50, speed: 9, bed: 'canyon', train: ['greenEngine', 'wagon', 'wagon', 'wagon', 'wagon'], gap: 6 });
  platform(b, 24);
  b.flag('signal-box', canyon.to + 8);
  b.cacheOnLedge('signal-box-roof', canyon.to + 20);
  const express = line(b, {
    id: 'express', width: 60, speed: 9, bed: 'canyon', train: ['greenEngine', 'rampDown', 'goodsWagon', 'rampUp', 'wagon', 'wagon'], gap: 6, signals: [{ at: 38, start: 3 }],
  });

  // ------------------------------------------------ a fight, and back down the hill
  const canyonSide = fightAt(b, 'canyon-side', (x) => {
    b.swarm(x + 22, 2);
    b.robot('buzzbolt', x + 25).robot('buzzbolt', x + 29).robot('boingo', x + 33, 0.5).robot('rumbleball', x + 37).robot('buzzbolt', x + 39.5);
  });
  b.ammoBox('canyon-rim', canyonSide.fence + BOX_AFTER);
  const downhill = line(b, {
    id: 'downhill', width: 74, speed: 7, rise: -5, train: ['engine', 'wagon', 'wagon', 'wagon', 'wagon'], signals: [{ at: 24 }, { at: 52, start: 3.5 }],
  });

  // ------------------------------------------------ the last fight, and the last train
  const lastStop = fightAt(b, 'last-platform', (x) => {
    b.robot('buzzbolt', x + 20).robot('blockhead', x + 32);
    b.swarm(x + 35.5);
    b.robot('buzzbolt', x + 39.5);
  });
  b.ammoBox('last-platform-end', lastStop.fence + BOX_AFTER);
  const last = line(b, {
    id: 'last', width: 76, speed: 7, train: ['engine', 'wagon', 'rampDown', 'goodsWagon', 'rampUp', 'wagon', 'wagon'], signals: [{ at: 23 }], lowBridges: [48],
  });

  // ------------------------------------------------ Snapjaw and the gate
  const gate = lastPlatform(b, { length: 64, flag: 'before-the-boss' });
  b.robot('snapjaw', gate.start + 52, 0, 'snapjaw-gate');

  return {
    level: b.build(),
    places: { lines: { first, signalled, containers, climb, bridge, canyon, express, downhill, last }, end: gate.end },
  };
}

const built = buildTrainYard();

export const TRAIN_YARD: LevelData = built.level;

/** Key places, named so tests can talk about them. */
export const YARD = built.places;
