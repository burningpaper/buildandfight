/**
 * A page for looking at the boss: `/?gallery=boss`. Several of it, one for each
 * thing it does, so the art can be checked without surviving the fight.
 */
import type { Application } from 'pixi.js';
import { Container, Graphics } from 'pixi.js';
import { BOSS, type BossState, type Lump } from '../../../shared/sim/boss/index.ts';
import { bossTextures } from '../render/bossRig.ts';
import { BossView } from '../render/bossView.ts';
import { prefersReducedMotion } from '../shell/deviceShell.ts';

const COLUMNS = 5;
const CELL = { width: 11, height: 7.6 };

const POSES: { name: string; state: Partial<BossState>; lumps?: Lump[] }[] = [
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

function posed(over: Partial<BossState>): BossState {
  return {
    phase: 'resting', attack: null, timer: 0, x: 0, y: 0, facing: -1, speed: 0, health: BOSS.health, maxHealth: BOSS.health,
    shield: BOSS.shieldHealth, openFor: 0, lostThisOpening: 0, mendTo: 0, covered: 0, aim: null, wave: null, attacks: 0, roared: false, ...over,
  };
}

export async function showBossGallery(app: Application, ui: HTMLElement): Promise<void> {
  const textures = await bossTextures();
  app.canvas.hidden = false;
  const world = new Container();
  const floor = new Graphics();
  world.addChild(floor);
  app.stage.addChild(world);
  const cells = POSES.map(({ state, lumps = [] }, i) => {
    const holder = new Container();
    holder.position.set((i % COLUMNS) * CELL.width + CELL.width * 0.58, Math.floor(i / COLUMNS) * CELL.height + CELL.height * 0.86);
    floor.rect((i % COLUMNS) * CELL.width, holder.y, CELL.width - 0.2, 0.25).fill('#e8583a');
    const view = new BossView(textures, prefersReducedMotion());
    holder.addChild(view.root);
    world.addChild(holder);
    const full = posed(state);
    const corePoint = { x: full.facing * BOSS.core.ahead, y: BOSS.core.up };
    return () => view.update({ state: full, lumps, angry: full.health <= full.maxHealth / 2, corePoint }, app.ticker.deltaMS / 1000);
  });
  const title = document.createElement('h1');
  title.textContent = POSES.map((p) => p.name).join(' · ');
  title.style.cssText = 'position:absolute;left:16px;bottom:8px;margin:0;font-size:16px;color:#fff';
  ui.appendChild(title);
  app.ticker.add(() => {
    const { width, height } = app.screen;
    world.scale.set(Math.min(width / (COLUMNS * CELL.width), height / (2 * CELL.height)));
    for (const update of cells) update();
  });
}
