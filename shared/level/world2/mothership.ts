/**
 * The Mothership (level 21), laid out one section at a time.
 * Metres, x right, y up. About 1,150 m. The last level of World 2.
 *
 * The robots' own spaceship. In its halls are gravity pads: drive on to a lit
 * one and the ceiling is the road, upside down, until another brings you
 * back. Robots live on both sides. Some pads blink, so friends can split up:
 * over while it's lit, or straight on under while it's dark.
 *
 * Every hall ends with a pad on the ceiling that never goes out, before the
 * fence, so nobody is ever left up there. Two shafts in the floor can only
 * be crossed on the ceiling (or in the air).
 *
 *   the dock: a first go on the ceiling, with nobody about · a fight in the
 *   hangar · the robots' dormitory: a fight on the ceiling · the lift shaft ·
 *   a fight on the bridge · the crossroads: blinking pads, and a fight on
 *   both sides · the broken roof: gaps to jump upside down, and a fight · the
 *   treasure room, and the prize · a fight on the top deck · the reactor: a
 *   fight on both sides, another shaft, and a whole fleet of Saucerers ·
 *   Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { upsideDownHall, type HallOptions } from '../sections/ceilings.ts';
import { climb, descend, gateRun, hill, meadow } from '../sections/hills.ts';
import type { LevelData } from '../types.ts';

function buildMothership() {
  const b = new LevelBuilder('mothership', -12, 0, 'rock');
  const flat = (length: number, humps = 0) => meadow(b, { length, humps, humpWidth: 16, humpHeight: 0.6 });
  /** A hall, and where things in it are, by metres along it. */
  const hall = (options: HallOptions) => {
    const zone = upsideDownHall(b, options);
    return { ...zone, at: (along: number) => zone.from + along };
  };

  // ------------------------------------------------ the dock: up, along and down, with nobody about
  flat(34);
  b.flag('start', 0);
  const dock = hall({ id: 'dock', length: 64, floorPads: [10], ceilingPads: [42] });

  // ------------------------------------------------ the hangar: a fight on the floor
  const hangar = flat(66, 1);
  b.flag('hangar', hangar.start + 4);
  b.swarm(hangar.start + 22, 2);
  b.robot('saucerer', hangar.start + 28).robot('stormpuff', hangar.start + 34).robot('rivetron', hangar.start + 41);
  b.fight('hangar-fence', hangar.start + 8, hangar.start + 54);
  b.ammoBox('hangar-door', hangar.start + 58.5);

  // ------------------------------------------------ the dormitory: they sleep on the ceiling
  b.flag('dormitory', hangar.end - 3);
  const dormitory = hall({ id: 'dormitory', length: 100, floorPads: [10], ceilingPads: [70] });
  b.ceilingRobot('zipbug', dormitory.at(40)).ceilingRobot('zipbug', dormitory.at(42)).ceilingRobot('rivetron', dormitory.at(52));
  b.robot('saucerer', dormitory.at(46)).robot('boingo', dormitory.at(56));
  b.fight('dormitory-fence', dormitory.at(0), dormitory.at(86));

  // ------------------------------------------------ the lift shaft: no floor
  const landing = flat(28);
  b.flag('lift-shaft', landing.start + 2);
  b.cacheOnLedge('locker', landing.start + 9);
  b.ammoBox('lift-lobby', landing.start + 16.5);
  const lift = hall({ id: 'lift', length: 90, floorPads: [10], ceilingPads: [66], shafts: [[30, 54]] });
  b.robot('buzzbolt', lift.at(60)).robot('buzzbolt', lift.at(64));

  // ------------------------------------------------ the bridge: a fight on a hill, in the open
  const bridge = hill(b, { height: 3, top: 46, flat: 8 });
  b.flag('bridge', bridge.start + 3);
  b.robot('stormpuff', bridge.topStart + 14).robot('zipbug', bridge.topStart + 18).robot('buzzbolt', bridge.topStart + 20).robot('saucerer', bridge.topStart + 25).robot('rivetron', bridge.topStart + 32);
  b.fight('bridge-fence', bridge.topStart, bridge.topStart + 42, bridge.top);
  b.ammoBox('below-the-bridge', bridge.end - 7);

  // ------------------------------------------------ the crossroads: blinking pads, and a fight on both sides
  b.flag('crossroads', bridge.end - 1);
  const crossroads = hall({ id: 'crossroads', length: 110, floorPads: [{ at: 12, start: 0 }, { at: 46, start: 2.5 }], ceilingPads: [{ at: 46, start: 0 }, 82] });
  b.robot('zipbug', crossroads.at(44)).robot('moltworm', crossroads.at(58)).robot('saucerer', crossroads.at(66)).robot('stormpuff', crossroads.at(70));
  b.ceilingRobot('buzzbolt', crossroads.at(46)).ceilingRobot('chatterbox', crossroads.at(60)).ceilingRobot('rivetron', crossroads.at(74));
  b.fight('crossroads-fence', crossroads.at(20), crossroads.at(97));

  // ------------------------------------------------ the broken roof: gaps to jump, upside down
  const store = flat(26, 1);
  b.ammoBox('past-the-crossroads', store.start + 8);
  b.flag('broken-roof', store.end - 3);
  const roof = hall({
    id: 'roof',
    length: 110,
    ceilings: [[[0, 0], [32, 0], [38, 1]], [[42, 0.4], [58, 0], [64, 1]], [[68, 0.4], [76, 0], [110, 0]]],
    floorPads: [8, { at: 46, start: 1 }],
    ceilingPads: [81],
  });
  b.ceilingRobot('buzzbolt', roof.at(52)).ceilingRobot('chatterbox', roof.at(74));
  b.robot('rivetron', roof.at(60)).robot('saucerer', roof.at(66)).robot('stormpuff', roof.at(76));
  b.fight('roof-fence', roof.at(20), roof.at(96));

  // ------------------------------------------------ the treasure room
  const treasure = flat(42);
  b.flag('treasure-room', treasure.start + 4);
  b.chest({ id: 'flip-chest', x: treasure.start + 14, y: b.y, part: 'flip' });
  b.cacheOnLedge('strongbox', treasure.start + 22);

  // ------------------------------------------------ the top deck: a fight in the open
  const deck = climb(b, { height: 4, top: 66, flat: 6 });
  b.flag('top-deck', deck.start + 2);
  b.swarm(deck.topStart + 18, 2);
  b.robot('chatterbox', deck.topStart + 24).robot('rivetron', deck.topStart + 38).robot('saucerer', deck.topStart + 28);
  b.fight('deck-fence', deck.topStart, deck.topStart + 46, deck.top);
  b.ammoBox('end-of-the-top-deck', deck.topStart + 61.5);
  b.cacheOnLedge('lookout-post', deck.topStart + 55);
  descend(b, { drop: 4, flat: 6 });

  // ------------------------------------------------ the reactor: both sides, a shaft, and the fleet
  b.flag('reactor', b.x - 2);
  const reactor = hall({
    id: 'reactor',
    length: 222,
    height: 9,
    floorPads: [{ at: 12, start: 0 }, 84, { at: 166, start: 1.2 }],
    ceilingPads: [{ at: 50, start: 2.5 }, 70, 146, 196],
    shafts: [[106, 130]],
  });
  b.ceilingRobot('zipbug', reactor.at(38)).ceilingRobot('rivetron', reactor.at(56));
  b.robot('buzzbolt', reactor.at(40)).robot('stormpuff', reactor.at(46)).robot('saucerer', reactor.at(54));
  b.fight('reactor-fence', reactor.at(20), reactor.at(80));
  b.flag('reactor-shaft', reactor.at(83));
  b.flag('fleet', reactor.at(132));
  b.robot('saucerer', reactor.at(158)).robot('saucerer', reactor.at(172)).robot('saucerer', reactor.at(184)).robot('stormpuff', reactor.at(165)).robot('boingo', reactor.at(178));
  b.ceilingRobot('rivetron', reactor.at(176)).ceilingRobot('buzzbolt', reactor.at(164));
  b.fight('fleet-fence', reactor.at(134), reactor.at(212));

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 58, flag: 'before-the-boss' });
  b.ammoBox('past-the-fleet', last.start + 3.5);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  return { level: b.build(), halls: { dock, dormitory, lift, crossroads, roof, reactor } };
}

const built = buildMothership();

export const MOTHERSHIP: LevelData | null = built.level;

/** The halls, named so tests can talk about them. */
export const SHIP = built.halls;
