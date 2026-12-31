/**
 * Pages for looking at the bosses: `/?gallery=boss` and `/?gallery=grudge`.
 * Several of one, one for each thing it does, so the art can be checked
 * without surviving the fight.
 */
import type { Application } from 'pixi.js';
import { Container, Graphics } from 'pixi.js';
import { BOSS_SPECS, type BossKind, type BossSpec, type BossState, type Lump } from '../../../shared/sim/boss/index.ts';
import { loadBossLook } from '../render/bossLooks.ts';
import { BossView } from '../render/bossView.ts';
import { prefersReducedMotion } from '../shell/deviceShell.ts';

interface Pose {
  readonly name: string;
  readonly state: Partial<BossState>;
  readonly lumps?: Lump[];
}

interface Page {
  readonly columns: number;
  readonly rows: number;
  /** Room for one of them, metres. */
  readonly cell: { readonly width: number; readonly height: number };
  readonly floor: string;
  readonly poses: readonly Pose[];
}

const CLANKOSAURUS_POSES: readonly Pose[] = [
  { name: 'Resting', state: { shield: 60 } },
  { name: 'Stomp', state: { phase: 'warning', attack: 'stomp', timer: 1 } },
  { name: 'Shockwave', state: { shield: 10, wave: { x: -4, from: -1.4, direction: -1 } } },
  { name: 'Scrap spit', state: { phase: 'warning', attack: 'spit', timer: 0.9, aim: { x: -5, y: 0.7 } }, lumps: [{ x: -4.4, y: 4, vx: -5, vy: -2, age: 0.4 }] },
  { name: 'Tail sweep', state: { phase: 'attacking', attack: 'sweep', timer: 0.4, facing: 1 } },
  { name: 'Charge', state: { phase: 'attacking', attack: 'charge', timer: 0.6, speed: 13 } },
  { name: 'Stunned', state: { phase: 'stunned', shield: 0, openFor: 4 } },
  { name: 'Roar, angry', state: { phase: 'warning', attack: 'roar', timer: 1, health: 300 } },
  { name: 'Pounce', state: { phase: 'attacking', attack: 'pounce', timer: 0.3, y: 1.6, aim: { x: -4, y: 0 } } },
  { name: 'Mending', state: { health: 500, mendTo: 600, covered: 3 } },
];

const GRUDGE_POSES: readonly Pose[] = [
  // Fire goes up off the top, so these come first.
  { name: 'Fire coming', state: { phase: 'warning', attack: 'flame', timer: 0.8 } },
  { name: 'Fire', state: { phase: 'attacking', attack: 'flame', timer: 0.4 } },
  { name: 'Resting', state: {} },
  { name: 'Worn tyre', state: { shield: 20 } },
  { name: 'Flat tyre', state: { shield: 0, openFor: 5 } },
  { name: 'Pumping up', state: { shield: 0, openFor: 0.35 } },
  { name: 'Charge coming', state: { phase: 'warning', attack: 'charge', timer: 1 } },
  { name: 'Charge', state: { phase: 'attacking', attack: 'charge', timer: 0.6, speed: 13 } },
  { name: 'Stunned', state: { phase: 'stunned', shield: 0, openFor: 3 } },
  { name: 'Pounce coming', state: { phase: 'warning', attack: 'pounce', timer: 0.6, aim: { x: -4, y: 0 } } },
  { name: 'Pounce', state: { phase: 'attacking', attack: 'pounce', timer: 0.25, y: 2, aim: { x: -4, y: 0 } } },
  { name: 'Dirt coming', state: { phase: 'warning', attack: 'spit', timer: 0.9, facing: 1, aim: { x: -6, y: 0.7 } }, lumps: [{ x: -4.6, y: 3.6, vx: -5, vy: -2, age: 0.4 }] },
  { name: 'Driving', state: { speed: 5 } },
  { name: 'Snap coming', state: { phase: 'warning', attack: 'snap', timer: 0.7 } },
  { name: 'Snap', state: { phase: 'attacking', attack: 'snap', timer: 0.13 } },
  { name: 'Angry, mending', state: { health: 300, mendTo: 400, covered: 3 } },
];

const PAGES: Readonly<Record<BossKind, Page>> = {
  clankosaurus: { columns: 5, rows: 2, cell: { width: 11, height: 7.6 }, floor: '#e8583a', poses: CLANKOSAURUS_POSES },
  'big-grudge': { columns: 4, rows: 4, cell: { width: 13.6, height: 8.8 }, floor: '#a8683c', poses: GRUDGE_POSES },
};

function posed(spec: BossSpec, over: Partial<BossState>): BossState {
  return {
    phase: 'resting', attack: null, timer: 0, x: 0, y: 0, facing: -1, speed: 0, health: spec.health, maxHealth: spec.health,
    shield: spec.shieldHealth, openFor: 0, lostThisOpening: 0, mendTo: 0, covered: 0, aim: null, wave: null, attacks: 0, roared: false, ...over,
  };
}

export async function showBossGallery(app: Application, ui: HTMLElement, kind: BossKind): Promise<void> {
  const { columns, rows, cell, floor: soil, poses } = PAGES[kind];
  const spec = BOSS_SPECS[kind];
  const looks = await Promise.all(poses.map(() => loadBossLook(kind)));
  app.canvas.hidden = false;
  const world = new Container();
  const floor = new Graphics();
  world.addChild(floor);
  app.stage.addChild(world);
  const cells = poses.map(({ state, lumps = [] }, i) => {
    const holder = new Container();
    holder.position.set((i % columns) * cell.width + cell.width * 0.58, Math.floor(i / columns) * cell.height + cell.height * 0.86);
    floor.rect((i % columns) * cell.width, holder.y, cell.width - 0.2, 0.25).fill(soil);
    const view = new BossView(looks[i]!, prefersReducedMotion());
    holder.addChild(view.root);
    world.addChild(holder);
    const full = posed(spec, state);
    const corePoint = { x: full.facing * spec.core.ahead, y: full.y + spec.core.up - (full.openFor > 0 ? spec.slump : 0) };
    return () => view.update({ spec, state: full, lumps, angry: full.health <= full.maxHealth / 2, corePoint }, app.ticker.deltaMS / 1000);
  });
  const title = document.createElement('h1');
  title.textContent = poses.map((p) => p.name).join(' · ');
  title.style.cssText = 'position:absolute;left:16px;bottom:8px;margin:0;font-size:16px;color:#fff';
  ui.appendChild(title);
  app.ticker.add(() => {
    const { width, height } = app.screen;
    world.scale.set(Math.min(width / (columns * cell.width), height / (rows * cell.height)));
    for (const update of cells) update();
  });
}
