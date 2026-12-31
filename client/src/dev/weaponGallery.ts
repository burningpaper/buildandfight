/**
 * A page for looking at the silly weapons: `/?gallery=weapons`.
 *
 * Buttons show all ten on vehicles, aiming ahead, up or behind and firing;
 * what they do to every kind of robot; and the pictures of their pieces.
 * Unlike the robot gallery this runs the real guns, shots and tricks, each
 * vehicle in a small world of its own with one target to shoot at, so what's
 * seen here is what's seen in a level.
 */
import { Container, Graphics, Text, type Application } from 'pixi.js';
import type { World } from 'planck';
import { BODIES, type Body, type Build } from '../../../shared/build.ts';
import { paintColours } from '../../../shared/paint.ts';
import { PARTS } from '../../../shared/parts.ts';
import { PIECE_NAMES, WEAPONS } from '../../../shared/pieces.ts';
import { switchBody } from '../../../shared/rules/build.ts';
import { addGround, createPhysicsWorld, stepWorld } from '../../../shared/sim/physicsWorld.ts';
import { TRICK_IDS, TRICK_SECONDS, type Robot, type TrickId } from '../../../shared/sim/robots/index.ts';
import { stepTrick } from '../../../shared/sim/robots/tricks.ts';
import { SillyGuns } from '../../../shared/sim/silly/guns.ts';
import { SILLY, SILLY_IDS, type SillyId, type SillyShot } from '../../../shared/sim/silly/index.ts';
import { gunMounts, type Target } from '../../../shared/sim/turrets.ts';
import { Vehicle } from '../../../shared/sim/vehicle.ts';
import { defaultTuning } from '../../../shared/tuning.ts';
import { RobotView } from '../render/robotView.ts';
import { SillyView } from '../render/sillyView.ts';
import { partTextures, robotTextures, type TextureSet } from '../render/textures.ts';
import { VehicleView } from '../render/vehicleView.ts';
import { prefersReducedMotion } from '../shell/deviceShell.ts';
import { pieceUrl } from '../ui/pieceArt.ts';
import { LATER_POSES } from './laterPoses.ts';
import { LINE_UPS, standing, type LineUp } from './robotGallery.ts';

const COLOUR = '#ff7a1a';
const TUNING = defaultTuning();
/** Room for one vehicle and its shots, metres. */
const CELL = { width: 10.6, height: 4.7, ground: 4.1, vehicleX: 4.1 } as const;
const COLUMNS = 3;
/** Where the target is, from the vehicle's middle. */
const TARGETS = { Ahead: { x: 5.2, y: 0.3 }, Up: { x: 2.4, y: 3 }, Behind: { x: -3.4, y: 0.6 }, Below: { x: 3.4, y: -1.6 } } as const;
type Way = keyof typeof TARGETS;

const SKY = 0x8fc7ee;
const GRASS = 0x4f8f3a;

const mountOf = (weapon: SillyId) => (weapon === 'punch' || weapon === 'slime' ? 'nose' : weapon === 'quack' ? 'back' : 'cabinRoof');

function buildWith(weapon: SillyId, body: Body): Build {
  const car: Build = { parts: { middle: 'cabin', [mountOf(weapon)]: weapon, rearAxle: 'wheel', frontAxle: 'wheel' }, springs: {} };
  return body === 'car' ? car : switchBody(car, body);
}

function flatWorld(): World {
  const world = createPhysicsWorld(TUNING);
  addGround(world, [[-60, 0], [90, 0]]);
  return world;
}

/** One weapon on one vehicle, shooting at one target. */
class Stand {
  readonly root = new Container();
  private readonly world = flatWorld();
  private readonly vehicle: Vehicle;
  private readonly guns: SillyGuns;
  private readonly view: VehicleView;
  private readonly shots: SillyView;
  private readonly mark = new Graphics();
  private readonly flying: SillyShot[] = [];

  constructor(private readonly weapon: SillyId, private readonly body: Body, parts: TextureSet, shots: TextureSet) {
    const build = buildWith(weapon, body);
    this.vehicle = new Vehicle(this.world, build, { x: 0, y: 1 }, TUNING, 'gallery', -1);
    this.guns = new SillyGuns(weapon, gunMounts(build, weapon), body === 'helicopter', 1);
    this.view = new VehicleView(build, parts, prefersReducedMotion());
    this.shots = new SillyView(shots, prefersReducedMotion());
    const name = new Text({ text: PARTS[weapon].name, style: { fontFamily: 'Nunito, sans-serif', fontSize: 44, fontWeight: '800', fill: 0x141a33 }, scale: 0.01, position: { x: -3.9, y: -4 } });
    this.root.addChild(name, this.mark, this.view.root, this.shots.root);
    for (let i = 0; i < 90; i++) stepWorld(this.world, TUNING);
  }

  update(dt: number, way: Way, firing: boolean): void {
    const pose = this.vehicle.pose();
    // A helicopter hangs in the air, so that it can shoot down.
    const lift = this.body === 'helicopter' ? 1.6 : 0;
    this.view.root.y = -lift;
    const target: Target = { id: 'target', x: pose.x + TARGETS[way].x, y: Math.max(0.6, pose.y + TARGETS[way].y), radius: 0.5, shellDamage: 1 };
    this.mark.clear().circle(target.x * 100, -(target.y + lift) * 100, 50).stroke({ color: 0xffffff, width: 7 }).circle(target.x * 100, -(target.y + lift) * 100, 18).fill(0xe23645);
    this.mark.scale.set(0.01);
    this.fire(dt, target, firing);
    this.view.update(pose, dt);
    this.view.aimTurrets(this.guns.aims);
    this.shots.root.y = -lift;
    this.shots.update(this.flying, dt, this.view.tethers());
  }

  private fire(dt: number, target: Target, firing: boolean): void {
    for (const shot of this.guns.update(dt, firing, this.vehicle.chassis, [target])) {
      this.flying.push(shot);
      this.view.gunNear(this.weapon, { x: shot.fromX, y: shot.fromY })?.gun.fire();
    }
    const { x, y } = this.vehicle.pose();
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const shot = this.flying[i]!;
      const { hits, ended } = SILLY[shot.kind].fly(shot, { world: this.world, targets: [target], dt, gravityShare: 1, home: { x, y } });
      for (const hit of hits) this.shots.hit(shot.kind, hit.x, hit.y, shot.power);
      if (!ended) continue;
      this.flying.splice(i, 1);
      this.shots.ended(shot.kind, ended.x, ended.y, shot.power);
    }
  }
}

/** Every weapon at once, in rows. */
class Stands {
  readonly root = new Container();
  private readonly stands: Stand[];

  constructor(body: Body, parts: TextureSet, shots: TextureSet) {
    const ground = new Graphics();
    this.root.addChild(ground);
    this.stands = SILLY_IDS.map((weapon, i) => {
      const stand = new Stand(weapon, body, parts, shots);
      const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
      const y = row * CELL.height + CELL.ground;
      stand.root.position.set(column * CELL.width + CELL.vehicleX, y);
      ground.rect(column * CELL.width, y, CELL.width, CELL.height - CELL.ground).fill(GRASS);
      this.root.addChild(stand.root);
      return stand;
    });
  }

  readonly size = { width: COLUMNS * CELL.width, height: Math.ceil(SILLY_IDS.length / COLUMNS) * CELL.height };

  update(dt: number, way: Way, firing: boolean): void {
    for (const stand of this.stands) stand.update(dt, way, firing);
  }
}

/** A trick, over and over, on a row of robots. */
class Tricked {
  readonly root = new Container();
  readonly size: { width: number; height: number };
  private readonly world = flatWorld();
  private readonly view: RobotView;
  private robots: Robot[] = [];

  constructor(private readonly lineUp: LineUp, private readonly trick: TrickId, textures: TextureSet) {
    this.size = { width: lineUp.width, height: lineUp.height };
    this.view = new RobotView(textures, prefersReducedMotion());
    const ground = new Graphics().rect(-40, 0, 120, 3).fill(GRASS);
    const world = new Container({ y: lineUp.height - 1.2 });
    world.addChild(ground, this.view.root);
    this.root.addChild(world);
    this.start();
  }

  private start(): void {
    this.robots = this.lineUp.robots.map(([kind, x]) => ({ ...standing(kind, x), trick: this.trick, trickTime: TRICK_SECONDS[this.trick], trickWay: -1 }));
    // A worm can only be tricked while it lies there, out of breath.
    for (const robot of this.robots.filter((r) => r.kind === 'moltworm')) {
      robot.timer = 0.5;
      LATER_POSES.moltworm?.weak(robot);
    }
  }

  update(dt: number): void {
    for (const robot of this.robots) stepTrick(robot, { world: this.world, dt, preys: [] });
    if (this.robots.every((robot) => robot.trick === null)) this.start();
    this.view.update({ robots: this.robots, rockets: [], bullets: [], pickups: [] }, dt);
  }
}

/** The pictures the workbench and the "you found" card use. */
function pieceSheet(): HTMLElement {
  const sheet = document.createElement('section');
  sheet.style.cssText = 'position:absolute;inset:100px 8px 8px;display:grid;grid-template-columns:repeat(8,1fr);gap:8px;overflow:auto;pointer-events:auto';
  for (const piece of SILLY_IDS.flatMap((weapon) => WEAPONS[weapon])) {
    const card = document.createElement('figure');
    card.style.cssText = 'margin:0;padding:8px;border-radius:14px;background:#2c3a72;color:#fff;text-align:center;font:800 14px Nunito,sans-serif';
    const picture = document.createElement('img');
    picture.src = pieceUrl(piece);
    picture.alt = '';
    picture.width = 72;
    const name = document.createElement('figcaption');
    name.textContent = PIECE_NAMES[piece];
    card.append(picture, name);
    sheet.append(card);
  }
  return sheet;
}

interface Scene {
  root: Container;
  size: { width: number; height: number };
  update(dt: number): void;
}

export async function showWeaponGallery(app: Application, ui: HTMLElement): Promise<void> {
  const [parts, shots] = await Promise.all([partTextures(paintColours({}, COLOUR)), robotTextures()]);
  app.renderer.background.color = SKY;
  app.canvas.hidden = false;
  let way: Way = 'Ahead';
  let firing = true;
  let lineUp = LINE_UPS[0]!;
  let trick: TrickId = 'creamed';
  let scene: Scene | null = null;
  const pieces = pieceSheet();
  pieces.style.display = 'none';

  const show = (next: Scene | null) => {
    scene?.root.destroy({ children: true });
    scene = next;
    if (next) app.stage.addChild(next.root);
    pieces.style.display = next ? 'none' : 'grid';
  };
  const showBody = (body: Body) => {
    const stands = new Stands(body, parts, shots);
    show({ root: stands.root, size: stands.size, update: (dt) => stands.update(dt, way, firing) });
  };
  const showTrick = () => show(new Tricked(lineUp, trick, shots));

  const bar = document.createElement('nav');
  bar.setAttribute('aria-label', 'What to show');
  bar.style.cssText = 'position:absolute;top:8px;left:8px;right:8px;display:flex;flex-wrap:wrap;gap:6px;pointer-events:auto';
  const add = (label: string, press: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.cssText = 'font:800 14px Nunito,sans-serif;padding:5px 11px;border-radius:999px;border:0;background:#fff;color:#141a33';
    button.addEventListener('click', press);
    bar.append(button);
  };
  for (const body of BODIES) add(`On a ${body}`, () => showBody(body));
  for (const each of Object.keys(TARGETS) as Way[]) add(each, () => (way = each));
  add('Fire or not', () => (firing = !firing));
  add('Pieces', () => show(null));
  for (const each of LINE_UPS) add(each.name, () => { lineUp = each; showTrick(); });
  for (const each of TRICK_IDS) add(each, () => { trick = each; showTrick(); });
  ui.append(bar, pieces);

  showBody('car');
  app.ticker.add(() => {
    if (!scene) return;
    const { width, height } = app.screen;
    const top = bar.getBoundingClientRect().bottom + 4;
    const scale = Math.min(width / scene.size.width, (height - top) / scene.size.height);
    scene.root.scale.set(scale);
    scene.root.position.set((width - scene.size.width * scale) / 2, top);
    scene.update(Math.min(0.05, app.ticker.deltaMS / 1000));
  });
}
