/**
 * A page for looking at the robots: `/?gallery=robots`.
 *
 * Every robot from the Robot guide stands in a row, all in the same state,
 * and buttons switch the state: asleep, awake, warning, weak spot, stunned,
 * attacking, hit and destroyed. The five from the later levels have a row of
 * their own, as all eleven in one would be too small to see. It exists so the art can be checked (and
 * screenshotted on iPad and iPhone sizes) without driving to each robot and
 * waiting for it to do the thing. Nothing here touches the simulation: it
 * hands the real RobotView robots it made up.
 */
import type { Application } from 'pixi.js';
import { Container, Graphics } from 'pixi.js';
import type { Robot, RobotKind } from '../../../shared/sim/robots/index.ts';
import { LEAP, ROBOTS } from '../../../shared/sim/robots/index.ts';
import { RobotView } from '../render/robotView.ts';
import { robotTextures } from '../render/textures.ts';
import { LATER_POSES } from './laterPoses.ts';

export const GALLERY_STATES = ['Asleep', 'Awake', 'Warning', 'Weak spot', 'Stunned', 'Attacking', 'Leaping', 'Hit', 'Destroyed'] as const;
type GalleryState = (typeof GALLERY_STATES)[number];

export interface LineUp {
  name: string;
  /** Where each robot stands, in metres, with room for the widest. */
  robots: [RobotKind, number][];
  width: number;
  height: number;
}

const FIRST_SIX: LineUp = {
  name: 'First six',
  width: 21.5,
  height: 6,
  robots: [
    ['zipbug', 1],
    ['buzzbolt', 3.4],
    ['boingo', 6],
    ['rumbleball', 8.8],
    ['blockhead', 12.4],
    ['snapjaw', 18],
  ],
};
/** Tall enough for a saucer's hat, and wide enough for a worm's leap. */
const LATER_FIVE: LineUp = {
  name: 'Later five',
  width: 25,
  height: 7.8,
  robots: [
    ['chatterbox', 2.2],
    ['rivetron', 6],
    ['stormpuff', 10],
    ['saucerer', 14.4],
    ['moltworm', 20.6],
  ],
};
export const LINE_UPS: readonly LineUp[] = [FIRST_SIX, LATER_FIVE];
/** The ground reaches past the edges of any screen. */
const GROUND_M = 80;

export function standing(kind: RobotKind, x: number): Robot {
  return {
    id: `gallery-${kind}`,
    kind,
    x,
    y: 0,
    lift: 0,
    health: ROBOTS[kind].health,
    maxHealth: ROBOTS[kind].health,
    target: null,
    state: 'awake',
    facing: -1,
    homeX: x,
    homeY: 0,
    timer: 0,
    cooldown: 0,
    recoil: 0,
    open: 0,
    touchRearm: 0,
    fromX: x,
    toX: x,
    shots: 0,
    hopping: false,
    leaping: false,
    holding: false,
    wiggles: 0,
    lastSteer: 0,
    heldDamage: 0,
    gripped: 0, trick: null, trickTime: 0, trickWay: 1, trickRest: 0,
    leapHeight: 0,
    leapHit: false,
  };
}

const robotsOf = ({ robots }: LineUp): Robot[] => robots.map(([kind, x]) => standing(kind, x));

export class RobotGallery {
  private readonly world = new Container();
  private readonly ground = new Graphics();
  private lineUp = FIRST_SIX;
  private robots = robotsOf(FIRST_SIX);
  private state: GalleryState = 'Awake';
  private facing: 1 | -1 = -1;
  private time = 0;
  private beat = 0;
  private readonly tick = () => this.frame(this.app.ticker.deltaMS / 1000);

  static async create(app: Application, ui: HTMLElement): Promise<RobotGallery> {
    return new RobotGallery(app, ui, new RobotView(await robotTextures(), matchMedia('(prefers-reduced-motion: reduce)').matches));
  }

  private constructor(
    private readonly app: Application,
    ui: HTMLElement,
    private readonly view: RobotView,
  ) {
    this.ground.rect(-GROUND_M / 2, 0, GROUND_M * 2, 3).fill(0x4f8f3a).rect(-GROUND_M / 2, 0, GROUND_M * 2, 0.15).fill(0x7fc24f);
    this.world.addChild(this.ground, view.root);
    app.stage.addChild(this.world);
    app.canvas.hidden = false;
    ui.appendChild(this.buttons());
    window.addEventListener('resize', () => this.layout());
    this.layout();
    app.ticker.add(this.tick);
  }

  private buttons(): HTMLElement {
    const bar = document.createElement('nav');
    bar.setAttribute('aria-label', 'Robot states');
    bar.style.cssText = 'position:absolute;top:8px;left:8px;right:8px;display:flex;flex-wrap:wrap;gap:6px;pointer-events:auto';
    const add = (label: string, press: () => void) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.style.cssText = 'font:800 15px Nunito,sans-serif;padding:6px 12px;border-radius:999px;border:0;background:#fff;color:#141a33';
      button.addEventListener('click', press);
      bar.appendChild(button);
    };
    for (const state of GALLERY_STATES) add(state, () => this.show(state));
    for (const lineUp of LINE_UPS) add(lineUp.name, () => this.lineThemUp(lineUp));
    add('Turn round', () => (this.facing = this.facing > 0 ? -1 : 1));
    return bar;
  }

  /** Swaps the row of robots for another. Marking the old ones destroyed is how the view lets go of them. */
  private lineThemUp(lineUp: LineUp): void {
    for (const robot of this.robots) robot.state = 'destroyed';
    this.view.update({ robots: this.robots, rockets: [], bullets: [], pickups: [] }, 0);
    this.lineUp = lineUp;
    this.robots = robotsOf(lineUp);
    this.layout();
    this.show(this.state);
  }

  private show(state: GalleryState): void {
    this.state = state;
    this.beat = 0;
    for (const robot of this.robots) Object.assign(robot, standing(robot.kind, robot.homeX));
  }

  private layout(): void {
    const { width, height } = this.app.screen;
    const scale = Math.min(width / this.lineUp.width, (height - 60) / this.lineUp.height);
    this.world.scale.set(scale);
    this.world.position.set((width - this.lineUp.width * scale) / 2, height - 1.2 * scale);
  }

  private frame(dt: number): void {
    this.time += dt;
    this.beat += dt;
    for (const robot of this.robots) this.pose(robot, dt);
    this.view.update({ robots: this.robots, rockets: [], bullets: [], pickups: [] }, dt);
  }

  /** Puts one robot into the chosen state, the way the squad would. */
  private pose(robot: Robot, dt: number): void {
    robot.facing = this.facing;
    robot.timer += dt;
    const { kind } = robot;
    const later = LATER_POSES[kind];
    switch (this.state) {
      case 'Asleep':
        robot.state = 'asleep';
        break;
      case 'Awake':
        // Back and forth, so wheels can be seen rolling.
        robot.x = robot.homeX + Math.sin(this.time * 1.5) * 0.5;
        break;
      case 'Warning':
        if (later) later.warning(robot);
        else robot.state = 'warning';
        break;
      case 'Weak spot':
        if (later) later.weak(robot);
        else robot.open = 1;
        break;
      case 'Stunned':
        // Only some of the later ones are ever dizzy; those look it in their weak spot pose.
        if (later) {
          later.weak(robot);
          break;
        }
        robot.state = 'stunned';
        robot.open = 1;
        if (robot.timer > 2) robot.timer = 0;
        break;
      case 'Attacking':
        if (later) later.attack(robot);
        else this.attack(robot);
        break;
      case 'Leaping':
        this.leap(robot);
        break;
      case 'Hit':
        robot.health = ROBOTS[kind].health * 0.6;
        if (this.beat > 0.6) {
          this.beat = 0;
          for (const each of this.robots) this.view.hurt(each.id);
        }
        break;
      case 'Destroyed':
        if (robot.state !== 'destroyed' && this.beat > 0.9) {
          robot.state = 'destroyed';
          this.view.pop(robot.x, robot.y + ROBOTS[kind].centreHeight, kind);
        }
        if (this.beat > 1.8) this.show('Destroyed');
        break;
    }
  }

  /** Crouch, then up and down again, as at a helicopter. Only those that leap do. */
  private leap(robot: Robot): void {
    if (robot.kind !== 'zipbug' && robot.kind !== 'rumbleball' && robot.kind !== 'chatterbox') return;
    const loop = robot.timer % 2.4;
    robot.leaping = loop < 1.8;
    robot.state = loop < LEAP.warning ? 'warning' : robot.leaping ? 'busy' : 'awake';
    const t = robot.state === 'busy' ? loop - LEAP.warning : 0;
    robot.lift = 4 * 2.5 * t * (1 - t);
  }

  private attack(robot: Robot): void {
    const loop = robot.timer % 1.4;
    switch (robot.kind) {
      case 'boingo':
        robot.state = 'busy';
        robot.lift = 4 * 1.2 * (loop / 1.4) * (1 - loop / 1.4);
        break;
      case 'rumbleball':
        robot.state = 'busy';
        robot.x = robot.homeX + Math.sin(robot.timer * 2) * 1.2;
        break;
      case 'snapjaw':
        robot.holding = true;
        robot.fromX = robot.homeX + robot.facing * 5;
        break;
      default:
        robot.state = 'busy';
    }
  }
}
