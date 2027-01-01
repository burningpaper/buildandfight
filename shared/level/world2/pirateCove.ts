/**
 * Pirate Cove (level 15), laid out one section at a time. Metres, x right,
 * y up. About 1,200 m.
 *
 * Little sandy islands with sea between them, and ships instead of bridges.
 * Every ship's deck tilts slowly to and fro with the waves, so you roll
 * downhill, and have to pick your moment to jump to the next. Black-sailed
 * pirates fire cannons at marked spots: first a glow, then a ball in a high
 * arc.
 *
 * Two kinds of ship (sections/ships.ts). Those tied up between two quays have
 * a gangplank at each end, and fights are held on board: nobody can fall off,
 * but everything rolls about. Those out at sea are for hopping along, with
 * nobody on them to fight. There's at least 20 m from each flag to the edge:
 * a heavy car needs that much to get up speed.
 *
 * The road, left to right:
 *
 *   the harbour, and a small fight · a tied-up sloop, tilting gently, with
 *   nobody on it · a fight on the quay · two sloops to hop · a fight on a
 *   sandy hill, with the first cannon · a galleon with a fight on board
 *   · three ships to hop · treasure island, its fight and the boat hull
 *   · a fight on a second galleon, with barrels and a cannon · a hill and its
 *   fight · four ships to hop in rougher sea · the last island and its fight
 *   · Snapjaw and the gate
 */
import { LevelBuilder } from '../builder.ts';
import { gateRun, hill, meadow } from '../sections/hills.ts';
import { aboard, barrel, mooredShip, palms, sailAcross, shipCannon, type LevelDeck } from '../sections/ships.ts';
import type { LevelData } from '../types.ts';

/** A pirate ship's guns are this far over what it fires at. */
const GUNS_UP = 3.6;

function buildPirateCove() {
  const b = new LevelBuilder('pirate-cove', -12, 0, 'sand');
  /** A pirate ship lying at `x`, firing at `toX`. */
  const guns = (x: number, toX: number, { deck, start }: { deck?: LevelDeck; start?: number } = {}) =>
    shipCannon(b, { x, y: (deck ? deck.y : b.heightAt(toX)) + GUNS_UP }, toX, deck, start);

  // ------------------------------------------------ the harbour, and a ship that hardly tilts
  const harbour = meadow(b, { length: 86, humps: 2, humpWidth: 16, humpHeight: 0.6 });
  b.flag('start', 0);
  b.swarm(harbour.start + 34);
  b.robot('rivetron', harbour.start + 44);
  b.fight('harbour-fence', harbour.start + 20, harbour.start + 54);
  b.ammoBox('harbour-wall', harbour.start + 59);
  b.flag('first-ship', harbour.start + 66);
  const first = mooredShip(b, { id: 'ferry', width: 24, degrees: 3, look: 'sloop' });

  // ------------------------------------------------ the quay, and two sloops to hop
  const quay = meadow(b, { length: 92, humps: 2, humpWidth: 18, humpHeight: 0.6 });
  b.flag('over-the-ferry', quay.start + 6);
  b.swarm(quay.start + 34, 2);
  b.robot('blockhead', quay.start + 44);
  b.fight('quay-fence', quay.start + 7, quay.start + 54);
  b.cacheOnLedge('crows-nest', quay.start + 80);
  b.flag('two-sloops', quay.start + 62);
  const sloops = sailAcross(b, {
    id: 'sloops',
    ships: [{ width: 22, look: 'sloop', degrees: 4 }, { width: 22, look: 'sloop', degrees: 4, behind: 180 }],
  });

  // ------------------------------------------------ a sandy hill, and the first cannon
  const dune = hill(b, { height: 5, top: 42, flat: 14 });
  b.flag('foot-of-the-dune', dune.start + 7);
  b.ammoBox('past-the-two-sloops', dune.start - 3);
  b.robot('buzzbolt', dune.topStart + 6).robot('rivetron', dune.topStart + 16);
  b.swarm(dune.topStart + 20, 2);
  b.robot('rivetron', dune.topStart + 26).robot('rivetron', dune.topStart + 33);
  b.fight('dune-fence', dune.topStart, dune.topStart + 38, dune.top);
  guns(dune.topStart + 44, dune.topStart + 24);

  // ------------------------------------------------ a fight on board
  const dock = meadow(b, { length: 16, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('galleon', dock.start + 9);
  const galleon = mooredShip(b, { id: 'galleon', width: 50, degrees: 4 });
  for (const at of [28, 29.3, 30.6]) aboard(b, galleon.deck, 'zipbug', at);
  aboard(b, galleon.deck, 'blockhead', 38);
  barrel(b, galleon.deck, 12);

  // ------------------------------------------------ three ships to hop
  const pier = meadow(b, { length: 46, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.fight('galleon-fence', galleon.left, pier.start + 6);
  b.ammoBox('galleon-pier', pier.start + 14.5);
  b.flag('three-ships', pier.start + 20);
  const three = sailAcross(b, {
    id: 'three',
    ships: [
      { width: 24, look: 'sloop', degrees: 5 },
      { width: 24, look: 'galleon', degrees: 4.5, behind: 160 },
      { width: 20, look: 'barge', degrees: 5, behind: 150 },
    ],
  });
  guns(three.ships[1]!.right + 12, three.ships[1]!.left + 14, { deck: three.ships[1]!.deck, start: 2 });

  // ------------------------------------------------ treasure island
  const treasure = meadow(b, { length: 118, humps: 3, humpWidth: 18, humpHeight: 0.7 });
  b.flag('treasure-island', treasure.start + 12);
  b.robot('boingo', treasure.start + 30);
  b.swarm(treasure.start + 34, 2);
  b.robot('rivetron', treasure.start + 39).robot('rivetron', treasure.start + 44).robot('rivetron', treasure.start + 50);
  b.fight('treasure-fence', treasure.start + 13, treasure.start + 59);
  b.ammoBox('treasure-beach', treasure.start + 64);
  b.flag('treasure', treasure.start + 71);
  b.chest({ id: 'hull-chest', x: treasure.start + 79, y: b.heightAt(treasure.start + 79), part: 'hull' });
  b.cacheOnLedge('palm-shelf', treasure.start + 106);

  // ------------------------------------------------ the pirates' own galleon
  const flagship = mooredShip(b, { id: 'flagship', width: 56, degrees: 5, phase: 90 });
  b.flag('flagship', treasure.end - 6);
  aboard(b, flagship.deck, 'rivetron', 24);
  aboard(b, flagship.deck, 'rivetron', 30);
  for (const at of [34, 35.3]) aboard(b, flagship.deck, 'zipbug', at);
  aboard(b, flagship.deck, 'rumbleball', 44);
  barrel(b, flagship.deck, 14);
  barrel(b, flagship.deck, 36);
  guns(flagship.middle + 24, flagship.left + 20, { deck: flagship.deck, start: 3 });

  // ------------------------------------------------ another hill, and the rough sea
  const landing = meadow(b, { length: 24, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.fight('flagship-fence', flagship.left, landing.start + 6);
  b.flag('past-the-flagship', landing.start + 14);
  const cliff = hill(b, { height: 6, top: 42, flat: 14 });
  b.robot('stormpuff', cliff.topStart + 8).robot('rivetron', cliff.topStart + 16);
  b.swarm(cliff.topStart + 20, 2);
  b.robot('rivetron', cliff.topStart + 30);
  b.fight('cliff-fence', cliff.topStart, cliff.topStart + 38, cliff.top);
  b.ammoBox('below-the-cliff', cliff.foot + 3);
  guns(cliff.topStart + 46, cliff.topStart + 26, { start: 4 });
  const jetty = meadow(b, { length: 30, humps: 0, humpWidth: 10, humpHeight: 0 });
  b.flag('rough-sea', jetty.start + 8);
  const rough = sailAcross(b, {
    id: 'rough',
    ships: [
      { width: 20, look: 'sloop', degrees: 5.5 },
      { width: 20, look: 'barge', degrees: 5.5, behind: 145 },
      { width: 22, look: 'galleon', degrees: 5.5, behind: 145 },
      { width: 20, look: 'sloop', degrees: 5.5, behind: 140 },
    ],
  });
  guns(rough.ships[1]!.right, rough.ships[0]!.left + 15, { deck: rough.ships[0]!.deck });
  guns(rough.ships[3]!.right, rough.ships[2]!.left + 15, { deck: rough.ships[2]!.deck, start: 3 });

  // ------------------------------------------------ the last island
  const island = meadow(b, { length: 68, humps: 1, humpWidth: 18, humpHeight: 0.7 });
  b.flag('last-island', island.start + 3);
  b.ammoBox('past-the-rough-sea', island.start - 3);
  b.robot('rivetron', island.start + 26);
  b.swarm(island.start + 31, 4);
  b.robot('blockhead', island.start + 47);
  b.fight('last-fence', island.start + 7, island.start + 57);

  // ------------------------------------------------ Snapjaw and the gate
  const last = gateRun(b, { length: 60, flag: 'before-the-gate' });
  b.cacheOnLedge('last-island-shelf', last.start + 20.7);
  b.robot('snapjaw', last.start + 48.5, 0, 'snapjaw-gate');

  palms(
    b, [harbour.start + 20, 1], [harbour.start + 26, 0.7], [harbour.start + 72, 0.9], [quay.start + 12, 0.8], [quay.start + 58, 1.1],
    [dune.start + 10, 1], [dune.topStart + 2, 0.7], [dune.foot + 8, 1], [pier.start + 12, 0.8],
    [treasure.start + 18, 1], [treasure.start + 67, 1.2], [treasure.start + 74, 0.8], [landing.start + 11, 0.9], [cliff.topStart + 3, 0.8],
    [cliff.foot + 8, 1], [island.start + 10, 1.1], [island.start + 61, 0.8], [last.start + 30, 1], [last.start + 36, 0.7],
  );
  return { level: b.build(), places: { first, galleon, flagship, crossings: [sloops, three, rough] } };
}

const built = buildPirateCove();

export const PIRATE_COVE: LevelData | null = built.level;

/** Key places, named so tests can talk about them. */
export const COVE_PLACES = built.places;
