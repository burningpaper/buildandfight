/**
 * A page for looking at the robots: `/?gallery=robots`.
 *
 * Every robot from the Robot guide stands in a row, all in the same state,
 * and buttons switch the state: asleep, awake, warning, weak spot, stunned,
 * attacking, hit and destroyed. It exists so the art can be checked (and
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

export const GALLERY_STATES = ['Asleep', 'Awake', 'Warning', 'Weak spot', 'Stunned', 'Attacking', 'Leaping', 'Hit', 'Destroyed'] as const;
type GalleryState = (typeof GALLERY_STATES)[number];

/** Where each robot stands, in metres, with room for the widest. */
const LINE_UP: [RobotKind, number][] = [
  ['zipbug', 1],
  ['buzzbolt', 3.4],
  ['boingo', 6],
  ['rumbleball', 8.8],
  ['blockhead', 12.4],
  ['snapjaw', 18],
];
const WIDTH_M = 21.5;
const HEIGHT_M = 6;

function standing(kind: RobotKind, x: number): Robot {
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
    gripped: 0,
    leapHeight: 0,
    leapHit: false,
  };
}

export class RobotGallery {
  private readonly world = new Container();
  private readonly ground = new Graphics();
  private readonly robots = LINE_UP.map(([kind, x]) => standing(kind, x));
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
    this.ground.rect(-2, 0, WIDTH_M + 4, 3).fill(0x4f8f3a).rect(-2, 0, WIDTH_M + 4, 0.15).fill(0x7fc24f);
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
    add('Turn round', () => (this.facing = this.facing > 0 ? -1 : 1));
    return bar;
  }

  private show(state: GalleryState): void {
    this.state = state;
    this.beat = 0;
    for (const robot of this.robots) Object.assign(robot, standing(robot.kind, robot.homeX));
  }

  private layout(): void {
    const { width, height } = this.app.screen;
    const scale = Math.min(width / WIDTH_M, (height - 60) / HEIGHT_M);
    this.world.scale.set(scale);
    this.world.position.set((width - WIDTH_M * scale) / 2, height - 1.2 * scale);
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
    switch (this.state) {
      case 'Asleep':
        robot.state = 'asleep';
        break;
      case 'Awake':
        // Back and forth, so wheels can be seen rolling.
        robot.x = robot.homeX + Math.sin(this.time * 1.5) * 0.5;
        break;
      case 'Warning':
        robot.state = 'warning';
        break;
      case 'Weak spot':
        robot.open = 1;
        break;
      case 'Stunned':
        robot.state = 'stunned';
        robot.open = 1;
        if (robot.timer > 2) robot.timer = 0;
        break;
      case 'Attacking':
        this.attack(robot);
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
    if (robot.kind !== 'zipbug' && robot.kind !== 'rumbleball') return;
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
