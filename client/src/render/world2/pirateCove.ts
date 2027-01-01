/**
 * Pirate Cove's own things on screen: the sea, the ships with their tilting
 * decks and gangplanks, palm trees, barrels, and the pirates' cannons.
 *
 * A cannon shows what it's about to do: its mouth glows and smokes, and a red
 * cross marks the spot, with a ring that closes on it until the ball lands.
 *
 * With Reduce Motion on, the water lies still and nothing smokes. The decks
 * still tilt, the glow still grows and the ball still flies, because those
 * are what you drive by.
 *
 * World layer coordinates: metres, y down. Drawn in artboard px (67 to the
 * metre), so round things stay round.
 */
import { Container, Graphics } from 'pixi.js';
import { COVE, type LevelBarrel, type LevelDeck, type LevelPirates, type LevelShipCannon } from '../../../../shared/level/sections/ships.ts';
import type { LevelData } from '../../../../shared/level/types.ts';
import type { ExploreEvent, ExploreRun } from '../../../../shared/sim/exploreRun.ts';
import { BARREL, barrelAt } from '../../../../shared/sim/twists/pirate/barrels.ts';
import { CANNON, cannonAt } from '../../../../shared/sim/twists/pirate/cannons.ts';
import { deckHeight, endsOf, plankEnds, tiltAt } from '../../../../shared/sim/twists/pirate/decks.ts';
import { PirateCove } from '../../../../shared/sim/twists/pirateCove.ts';
import type { MakePlaceView, PlaceView } from '../placeViews.ts';
import { PX_PER_M as PX, downwards, inSight, type View } from '../space.ts';
import { barrelArt, palmArt, pirateArt, shipArt } from './pirate/shipArt.ts';

const DEEP_SEA = downwards('#2a93c6', '#15639c', '#0e4f86');
const NEAR_SEA = '#2fa6d4';
/** You can see a hull, and a boat's wheels, through the water in front. */
const NEAR_SEA_ALPHA = 0.62;
/** Drawn to this far under the surface, past the bottom of any screen, metres. */
const SEA_DEPTH = 24;
const FOAM = '#f0fcff';
const CROSS = '#ff3b3b';
const GLOW = '#ff9a3d';
const SMOKE = '#eef0f6';
/** The pirates' ships are further off, so they're drawn smaller. One reaches this far either side of its cannon, metres. */
const PIRATE_SIZE = 0.75;
const PIRATE_REACH = 10;
/** A cannonball's splinters and smoke last this long, seconds. */
const PUFF_S = 0.7;

interface Puff {
  x: number;
  y: number;
  age: number;
  colour: string;
}

class PirateCoveView implements PlaceView {
  /** Behind the earth and the cars. */
  readonly behind = new Container();
  /** In front of them. */
  readonly front = new Container();
  private readonly farSea = new Graphics();
  private readonly nearSea = new Graphics();
  private readonly planks = new Graphics();
  private readonly shots = new Graphics();
  private readonly ships: { deck: LevelDeck; art: Graphics }[];
  private readonly pirateShips: { cannon: LevelShipCannon; art: Graphics }[];
  private readonly barrels: { barrel: LevelBarrel; deck: LevelDeck; art: Graphics }[];
  private readonly still: { x: number; art: Graphics }[];
  private puffs: Puff[] = [];
  private clock = 0;

  constructor(
    private readonly pirates: LevelPirates,
    private readonly calm: boolean,
  ) {
    const deckOf = (id: string) => pirates.decks.find((deck) => deck.id === id)!;
    this.pirateShips = pirates.cannons.map((cannon) => ({ cannon, art: placed(pirateArt(), cannon.from.x, cannon.from.y, PIRATE_SIZE) }));
    // Its cannon points the way it fires.
    for (const { cannon, art } of this.pirateShips) if (cannon.to.x > cannon.from.x) art.scale.x *= -1;
    this.still = pirates.palms.map(({ x, y, scale }) => ({ x, art: placed(palmArt(), x, y, scale) }));
    this.ships = pirates.decks.map((deck) => ({ deck, art: placed(shipArt(deck), deck.x, deck.y) }));
    this.barrels = pirates.barrels.map((barrel) => ({ barrel, deck: deckOf(barrel.deck), art: placed(barrelArt(BARREL.radius), 0, 0) }));
    for (const g of [this.farSea, this.nearSea, this.planks, this.shots]) g.scale.set(1 / PX);
    const arts = (things: { art: Graphics }[]) => things.map(({ art }) => art);
    this.behind.addChild(...arts(this.pirateShips), ...arts(this.still), this.farSea, ...arts(this.ships), this.planks, ...arts(this.barrels));
    this.front.addChild(this.nearSea, this.shots);
  }

  update(run: ExploreRun, dt: number, view: View): void {
    if (!this.calm) this.clock += dt;
    const { time } = run.movers;
    for (const { x, art } of this.still) art.visible = inSight(view, x, x, 4);
    this.drawSea(view);
    this.moveShips(time, view);
    this.moveBarrels(run, time, view);
    this.shots.clear();
    for (const { cannon, art } of this.pirateShips) this.drawCannon(cannon, art, time, view);
    this.drawPuffs(dt);
  }

  show(event: ExploreEvent): void {
    if (event.type !== 'twist') return;
    const { what, x, y } = event;
    if (what === 'cannonFired') this.puff(x, y, SMOKE);
    else if (what === 'cannonLanded') this.puff(x, y, '#ffb45a');
    else if (what === 'barrelBurst' || what === 'barrelShot') this.puff(x, y, '#b9783f');
  }

  destroy(): void {
    this.behind.destroy({ children: true });
    this.front.destroy({ children: true });
  }

  // ---------------------------------------------------------------- the sea

  private drawSea(view: View): void {
    this.farSea.clear();
    this.nearSea.clear();
    for (const sea of this.pirates.seas) {
      if (!inSight(view, sea.from, sea.to)) continue;
      const left = Math.max(sea.from, view.left - 2);
      const right = Math.min(sea.to, view.left + view.width + 2);
      // The one behind lies a little higher, so there's water between the two to float in.
      this.fillSea(this.farSea, sea, left, right, 0.16, 0);
      this.farSea.fill(DEEP_SEA);
      this.fillSea(this.nearSea, sea, left, right, 0, 1.7);
      this.nearSea.fill({ color: NEAR_SEA, alpha: NEAR_SEA_ALPHA });
      this.traceSurface(this.nearSea, left, right, 0, 1.7);
      this.nearSea.stroke({ color: FOAM, width: 5, alpha: 0.85, cap: 'round', join: 'round' });
      this.drawRipples(left, right);
    }
  }

  /** How high the water stands at `x`, px. Little waves: the ships show the big ones. */
  private surface(x: number, higher: number, phase: number): number {
    const swell = 0.07 * Math.sin(x * 1.1 + this.clock * 1.35 + phase) + 0.03 * Math.sin(x * 2.7 - this.clock * 1.7 + phase);
    return -(this.pirates.seaY + higher + swell) * PX;
  }

  private traceSurface(g: Graphics, left: number, right: number, higher: number, phase: number): void {
    g.moveTo(left * PX, this.surface(left, higher, phase));
    for (let x = left + 0.3; x < right; x += 0.3) g.lineTo(x * PX, this.surface(x, higher, phase));
    g.lineTo(right * PX, this.surface(right, higher, phase));
  }

  /** Everything under the surface, as far as a beach lets it. */
  private fillSea(g: Graphics, { to, shore = to }: LevelPirates['seas'][number], left: number, right: number, higher: number, phase: number): void {
    const deep = -(this.pirates.seaY - SEA_DEPTH) * PX;
    this.traceSurface(g, left, right, higher, phase);
    if (right > shore) {
      const under = COVE.beachUnder * ((to - right) / (to - shore));
      g.lineTo(right * PX, -(this.pirates.seaY - under) * PX).lineTo(Math.max(left, shore) * PX, -(this.pirates.seaY - COVE.beachUnder) * PX);
    }
    g.lineTo(Math.min(right, Math.max(left, shore)) * PX, deep).lineTo(left * PX, deep).closePath();
  }

  private drawRipples(left: number, right: number): void {
    const every = 3.1;
    for (let row = 0; row < 4; row++) {
      const slide = row * 1.3 - this.clock * (0.4 + row * 0.12);
      const y = -(this.pirates.seaY - 0.55 - row * 0.5) * PX;
      for (let i = Math.ceil((left - slide) / every); i * every + slide + 0.9 < right - 5; i++) {
        const x = (i * every + slide) * PX;
        if (x < left * PX) continue;
        this.nearSea.moveTo(x, y).quadraticCurveTo(x + 26, y - 7, x + 54, y);
      }
    }
    this.nearSea.stroke({ color: '#dcf5ff', width: 4, alpha: 0.35, cap: 'round' });
  }

  // ---------------------------------------------------------------- the ships

  private moveShips(time: number, view: View): void {
    this.planks.clear();
    for (const { deck, art } of this.ships) {
      const [left, right] = endsOf(deck);
      art.visible = inSight(view, left, right, COVE.plank);
      if (!art.visible) continue;
      art.rotation = -tiltAt(deck, time);
      for (const { at, angle, length } of plankEnds(deck, time)) this.drawPlank(at[0] * PX, -at[1] * PX, -angle, length * PX);
    }
  }

  /** A gangplank, from its left end, with a rope along it. */
  private drawPlank(x: number, y: number, angle: number, long: number): void {
    const g = this.planks;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const at = (along: number, down: number) => [x + along * cos - down * sin, y + along * sin + down * cos] as const;
    g.poly([...at(0, 0), ...at(long, 0), ...at(long, 16), ...at(0, 16)]).fill('#c98a4e');
    for (let along = 30; along < long; along += 44) g.moveTo(...at(along, 3)).lineTo(...at(along, 16));
    g.stroke({ color: '#7d4a2a', width: 4 });
    g.moveTo(...at(0, 2)).lineTo(...at(long, 2)).stroke({ color: '#f0c48e', width: 4 });
  }

  private moveBarrels(run: ExploreRun, time: number, view: View): void {
    const burst = run.twist instanceof PirateCove ? run.twist.barrels : null;
    for (const { barrel, deck, art } of this.barrels) {
      const { x, y, turned } = barrelAt(barrel, deck, time);
      art.visible = inSight(view, x) && !burst?.isGone(barrel.id);
      art.position.set(x, -y);
      art.rotation = -turned;
    }
  }

  // ---------------------------------------------------------------- the cannons

  private drawCannon(cannon: LevelShipCannon, art: Graphics, time: number, view: View): void {
    const { from, to } = cannon;
    art.visible = inSight(view, from.x, from.x, PIRATE_REACH);
    if (!inSight(view, Math.min(from.x, to.x), Math.max(from.x, to.x))) return;
    const deck = this.pirates.decks.find(({ id }) => id === to.deck);
    const heightAt = (_: string, x: number, when: number) => deckHeight(deck!, x, when) ?? deck!.y;
    const now = cannonAt(cannon, time, heightAt);
    if (now.doing === 'resting') return;
    const all = CANNON.warning + CANNON.flight;
    const closing = (now.doing === 'glowing' ? now.done * CANNON.warning : CANNON.warning + now.done * CANNON.flight) / all;
    this.drawCross(to.x, deck ? heightAt('', to.x, time) : to.y, closing);
    if (now.doing === 'flying') this.drawBall(now.x, now.y);
    else this.drawGlow(from.x, from.y, now.done);
  }

  /** Red light in the cannon's mouth, and a little smoke. */
  private drawGlow(x: number, y: number, done: number): void {
    const g = this.shots;
    for (const [size, alpha] of [[62, 0.25], [38, 0.45], [18, 0.95]] as const) g.circle(x * PX, -y * PX, size * (0.35 + 0.65 * done)).fill({ color: GLOW, alpha: alpha * (0.4 + 0.6 * done) });
    if (this.calm) return;
    for (let i = 0; i < 4; i++) {
      const u = (this.clock * 1.2 + i / 4) % 1;
      g.circle(x * PX - 10 + i * 6, -y * PX - 14 - u * 62, 6 + u * 14).fill({ color: SMOKE, alpha: 0.55 * (1 - u) * done });
    }
  }

  private drawBall(x: number, y: number): void {
    const r = CANNON.ball * PX;
    this.shots.circle(x * PX, -y * PX, r).fill('#1b1d2a').stroke({ color: '#ffb45a', width: 4, alpha: 0.8 });
    this.shots.circle(x * PX - r * 0.35, -y * PX - r * 0.35, r * 0.26).fill({ color: '#ffffff', alpha: 0.7 });
  }

  /** Where the ball will land: a cross, with a ring closing on it. `closing` goes from 0 to 1. */
  private drawCross(x: number, y: number, closing: number): void {
    const g = this.shots;
    const [cx, cy] = [x * PX, -y * PX - 6];
    const arm = CANNON.blast * PX * 0.55;
    g.moveTo(cx - arm, cy - 14).lineTo(cx + arm, cy + 14).moveTo(cx + arm, cy - 14).lineTo(cx - arm, cy + 14);
    g.stroke({ color: '#ffffff', width: 20, cap: 'round' });
    g.moveTo(cx - arm, cy - 14).lineTo(cx + arm, cy + 14).moveTo(cx + arm, cy - 14).lineTo(cx - arm, cy + 14);
    g.stroke({ color: CROSS, width: 12, cap: 'round' });
    const ring = CANNON.blast * PX * (2 - closing);
    g.ellipse(cx, cy, ring, ring * 0.24).stroke({ color: CROSS, width: 7, alpha: 0.45 + 0.55 * closing });
  }

  private puff(x: number, y: number, colour: string): void {
    this.puffs.push({ x, y, age: 0, colour });
  }

  private drawPuffs(dt: number): void {
    this.puffs = this.puffs.filter((puff) => (puff.age += dt) < PUFF_S);
    for (const { x, y, age, colour } of this.puffs) {
      const u = age / PUFF_S;
      this.shots.circle(x * PX, -y * PX - 16, 34 * (1 - u * 0.5)).fill({ color: colour, alpha: 0.8 * (1 - u) });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 2 * Math.PI;
        const out = this.calm ? 30 : 20 + 70 * u;
        this.shots.circle(x * PX + Math.cos(a) * out, -y * PX - 16 + Math.sin(a) * out * 0.7, 24 * (1 - u * 0.6)).fill({ color: colour, alpha: 0.75 * (1 - u) });
      }
    }
  }
}

/** Artboard px at a spot in the level. */
function placed(art: Graphics, x: number, y: number, scale = 1): Graphics {
  art.scale.set(scale / PX);
  art.position.set(x, -y);
  return art;
}

export const pirateCoveView: MakePlaceView | null = (level: LevelData, calm) => {
  if (!level.pirates) throw new Error(`${level.id} has no pirates to draw`);
  return new PirateCoveView(level.pirates, calm);
};
