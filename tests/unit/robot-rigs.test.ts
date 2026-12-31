/**
 * The robots' rigs: every kind builds and moves in every state, their art is
 * where the simulation says they are, and what warns of an attack is there
 * with Reduce Motion on as well.
 */
import { Container, Graphics, Texture } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { LEAP, MOLTWORM, RIVETRON, ROBOTS, SAUCERER, STORMPUFF, type Robot, type RobotKind, type RobotState } from '../../shared/sim/robots/index.ts';
import { leapProgress, pointsBehind } from '../../client/src/render/laterRobots/wormPath.ts';
import { drawMarks } from '../../client/src/render/robotMarks.ts';
import { RobotRig } from '../../client/src/render/robotRig.ts';
import { RobotView } from '../../client/src/render/robotView.ts';
import type { TextureSet } from '../../client/src/render/textures.ts';

class AnyArt extends Map<string, Texture> {
  override get(): Texture {
    return Texture.WHITE;
  }
}
const art: TextureSet = new AnyArt();

const KINDS = Object.keys(ROBOTS) as RobotKind[];
const STATES: RobotState[] = ['asleep', 'awake', 'warning', 'busy', 'stunned'];
const DT = 1 / 60;

function robot(kind: RobotKind, changes: Partial<Robot> = {}): Robot {
  return {
    id: kind, kind, x: 10, y: 2, lift: 0, health: 10, maxHealth: 10, target: null, state: 'awake', facing: -1, homeX: 10, homeY: 2,
    timer: 0, cooldown: 0, recoil: 0, open: 0, touchRearm: 0, fromX: 10, toX: 10, shots: 0, leapHeight: 0, leapHit: false,
    leaping: false, hopping: false, holding: false, wiggles: 0, lastSteer: 0, heldDamage: 0, gripped: 0, trick: null, trickTime: 0, trickWay: 1, trickRest: 0, ...changes,
  };
}

/** Every place and size in a rig has to be a real number, or Pixi draws nothing and says nothing. */
function expectRealNumbers(container: Container): void {
  const { x, y, rotation, alpha, scale } = container;
  for (const n of [x, y, rotation, alpha, scale.x, scale.y]) expect(Number.isFinite(n)).toBe(true);
  for (const child of container.children) expectRealNumbers(child);
}

describe.each(KINDS)('the %s rig', (kind) => {
  it.each(STATES)('builds and moves while %s, both ways round, calm or not', (state) => {
    for (const calm of [true, false]) {
      for (const facing of [1, -1] as const) {
        const it = robot(kind, { state, facing, open: state === 'stunned' ? 0.2 : 0, fromX: 8, toX: 13, leapHeight: 3 });
        const rig = new RobotRig(kind, art, it.x);
        for (let i = 0; i < 90; i++) {
          it.timer += DT;
          it.x += facing * 0.05;
          it.shots = i % 4;
          it.open = i % 30 < 15 ? 0.3 : 0;
          it.holding = state === 'busy' && i > 45;
          rig.update(it, { dt: DT, clock: i * DT, calm });
        }
        expectRealNumbers(rig.root);
      }
    }
  });

  it('has its head above where shots land', () => {
    expect(new RobotRig(kind, art, 0).height).toBeGreaterThan(ROBOTS[kind].centreHeight);
  });
});

describe('Chatterbox', () => {
  it('crouches before it leaps', () => {
    const it = robot('chatterbox', { state: 'warning', leaping: true, timer: LEAP.warning / 2 });
    const rig = new RobotRig('chatterbox', art, it.x);
    for (let i = 0; i < 30; i++) rig.update(it, { dt: DT, clock: 0, calm: true });
    expect(rig.root.children[0]!.children[0]!.scale.y).toBeLessThan(0.75);
  });
});

describe('Rivetron', () => {
  it('flashes at the muzzle for every rivet, the first of its second volley too', () => {
    const it = robot('rivetron', { shots: 3 });
    const rig = new RobotRig('rivetron', art, it.x);
    const widthAfter = (shots: number) => {
      it.shots = shots;
      rig.update(it, { dt: DT, clock: 0, calm: true });
      return rig.root.getLocalBounds().width;
    };
    const still = widthAfter(3);
    expect(widthAfter(1)).toBeGreaterThan(still);
  });
});

describe("Moltworm's body", () => {
  const leaping = robot('moltworm', { state: 'busy', fromX: 10, toX: 15, leapHeight: 4 });
  const at = (t: number) => ({ ...leaping, x: 10 + 5 * t, lift: 16 * t * (1 - t) });

  it('follows its head along the arc, in order, the tail last', () => {
    const [neck, middle, tail] = pointsBehind(at(1), 1, [1, 3, 5]);
    expect(neck!.x).toBeLessThan(15);
    expect(middle!.x).toBeLessThan(neck!.x);
    expect(tail!.x).toBeLessThan(middle!.x);
    expect(middle!.y).toBeGreaterThan(0);
  });

  it('is still down the hole as the head comes out', () => {
    const [first, last] = pointsBehind(at(0.02), 0.02, [0.8, 6]);
    expect(first!.x).toBeCloseTo(10);
    expect(first!.y).toBeLessThan(0);
    expect(last!.y).toBeLessThan(first!.y);
  });

  it('knows how far it has got, whatever the gravity, even going straight up', () => {
    expect(leapProgress(at(0.7), 0)).toBeCloseTo(0.7);
    const straight = { ...leaping, toX: 10, lift: 16 * 0.2 * 0.8 };
    expect(leapProgress(straight, 0)).toBeCloseTo(0.2);
    expect(leapProgress(straight, 4)).toBeCloseTo(0.8);
  });
});

describe('what warns on the ground', () => {
  const width = (it: Robot, calm: boolean) => {
    const g = new Graphics();
    drawMarks(g, it, { dt: DT, clock: 0, calm });
    return g.getLocalBounds().width;
  };

  it.each([true, false])('lights all the ground a Stormpuff can hurt you on, and a Moltworm (calm: %s)', (calm) => {
    const storm = robot('stormpuff', { state: 'warning', timer: STORMPUFF.warning / 2 });
    expect(width(storm, calm)).toBeGreaterThanOrEqual(2 * STORMPUFF.halfWidth + 3.1);
    expect(width(robot('moltworm', { state: 'warning', timer: MOLTWORM.warning / 2 }), calm)).toBeGreaterThan(3);
  });

  it('is nothing at all until they warn', () => {
    for (const kind of KINDS) expect(width(robot(kind), false)).toBe(0);
  });

  it('comes down from the eye to the ground when lightning strikes, however high it flies', () => {
    const g = new Graphics();
    drawMarks(g, robot('stormpuff', { state: 'busy', lift: 5 }), { dt: DT, clock: 0, calm: false });
    const { minY, maxY } = g.getLocalBounds();
    expect(minY).toBeLessThan(-(2 + 5 + 3));
    expect(maxY).toBeGreaterThan(-2.1);
  });
});

describe('health bars', () => {
  const bars = (it: Robot) => {
    const drawBar = vi.spyOn(Graphics.prototype, 'roundRect');
    new RobotView(art, true).update({ robots: [it], rockets: [], bullets: [], pickups: [] }, DT);
    const count = drawBar.mock.calls.length;
    drawBar.mockRestore();
    return count;
  };

  it("don't give away a Moltworm underground, and show when it's out", () => {
    expect(bars(robot('moltworm', { health: 5 }))).toBe(0);
    expect(bars(robot('moltworm', { health: 5, state: 'stunned', open: 2 }))).toBeGreaterThan(0);
  });

  it.each(['chatterbox', 'rivetron', 'stormpuff', 'saucerer'] as const)('show over a hurt %s', (kind) => {
    expect(bars(robot(kind, { health: 5 }))).toBeGreaterThan(0);
  });
});

describe('the numbers the art is drawn to', () => {
  // The art files' own edges, from their viewBoxes: change one of these and the drawing has to follow.
  it("are the simulation's", () => {
    expect(RIVETRON.muzzle).toEqual({ ahead: 1.5, up: 1.25 });
    expect(SAUCERER.beamHalfWidth).toBe(1.7);
    expect(ROBOTS.saucerer.centreHeight).toBe(4.2);
  });
});
