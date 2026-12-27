/**
 * Unpacks `design/Build and Fight design.html` into the `art/` folder the spec
 * expects: one SVG per part, the world pieces, the boss split into movable
 * groups, and `mounts.json`.
 *
 * The design file is a page that unpacks itself in the browser: a gzip+base64
 * "manifest" holds three screens, and each screen is packed the same way again.
 * We undo both layers here so the game never depends on that format.
 *
 *   npm run extract-art
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const DESIGN = path.join(ROOT, 'design', 'Build and Fight design.html');
const ART = path.join(ROOT, 'art');

type Manifest = Record<string, { mime: string; compressed?: boolean; data: string }>;

// ---------------------------------------------------------------- unpacking

function readScript(html: string, type: string): string {
  const match = html.match(new RegExp(`<script type="${type}">([\\s\\S]*?)</script>`));
  if (!match?.[1]) throw new Error(`design file has no ${type} block`);
  return match[1];
}

function unpack(entry: Manifest[string]): Buffer {
  const raw = Buffer.from(entry.data, 'base64');
  return entry.compressed ? gunzipSync(raw) : raw;
}

/** Returns each screen's inner template HTML, keyed by its title. */
function unpackScreens(): Map<string, string> {
  const outer = readFileSync(DESIGN, 'utf8');
  const manifest = JSON.parse(readScript(outer, '__bundler/manifest')) as Manifest;
  const screens = new Map<string, string>();
  for (const entry of Object.values(manifest)) {
    if (entry.mime !== 'text/html') continue;
    const page = unpack(entry).toString('utf8');
    const template = JSON.parse(readScript(page, '__bundler/template')) as string;
    const title = template.match(/<title>(.*?)<\/title>/)?.[1] ?? 'unknown';
    screens.set(title, template);
  }
  return screens;
}

// ---------------------------------------------------------------- svg helpers

/** The template writes viewBox as a placeholder attribute; turn it back. */
function cleanMarkup(markup: string): string {
  return markup.replace(/sc-camel-view-box=/g, 'viewBox=');
}

/** Splits markup into its top-level elements, keeping each one's raw text. */
function topLevelElements(markup: string): string[] {
  const elements: string[] = [];
  const tag = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g;
  let depth = 0;
  let start = 0;
  for (let m = tag.exec(markup); m; m = tag.exec(markup)) {
    const [, closing, , , selfClosing] = m;
    if (closing) {
      depth -= 1;
      if (depth === 0) elements.push(markup.slice(start, m.index + m[0].length).trim());
    } else {
      if (depth === 0) start = m.index;
      if (selfClosing) {
        if (depth === 0) elements.push(m[0]);
      } else depth += 1;
    }
  }
  return elements;
}

function innerOf(element: string): string {
  return element.slice(element.indexOf('>') + 1, element.lastIndexOf('</'));
}

/** Gradient definitions by id, from the hidden <defs> each screen carries. */
function readGradients(template: string): Map<string, string> {
  const defs = template.match(/<defs>([\s\S]*?)<symbol/)?.[1] ?? '';
  const gradients = new Map<string, string>();
  for (const element of topLevelElements(defs)) {
    const id = element.match(/id="([^"]+)"/)?.[1];
    if (id) gradients.set(id, element);
  }
  return gradients;
}

function readSymbols(template: string): Map<string, { viewBox: string; body: string }> {
  const symbols = new Map<string, { viewBox: string; body: string }>();
  const pattern = /<symbol id="p-([a-z]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g;
  for (const m of cleanMarkup(template).matchAll(pattern)) {
    const [, id, viewBox, body] = m;
    if (id && viewBox && body !== undefined && id !== 'none') symbols.set(id, { viewBox, body });
  }
  return symbols;
}

/** Wraps a body into a standalone SVG, bringing along only the gradients it uses. */
function standaloneSvg(viewBox: string, body: string, gradients: Map<string, string>): string {
  const used = [...new Set([...body.matchAll(/url\(#([a-z]+)\)/g)].map((m) => m[1] ?? ''))];
  const defs = used.map((id) => {
    const gradient = gradients.get(id);
    if (!gradient) throw new Error(`gradient #${id} is used but not defined`);
    return gradient;
  });
  const [, , w, h] = viewBox.split(/\s+/);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}">`,
    defs.length ? `<defs>${defs.join('')}</defs>` : '',
    body.trim(),
    '</svg>',
    '',
  ].join('\n');
}

function write(relativePath: string, contents: string): void {
  const target = path.join(ART, relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, contents);
  console.log(`  wrote art/${relativePath}`);
}

// ---------------------------------------------------------------- the pieces

function sceneElements(template: string): string[] {
  const scene = cleanMarkup(template).match(/<svg width="1194" height="834"[^>]*>([\s\S]*?)<\/svg>/);
  if (!scene?.[1]) throw new Error('screen has no 1194x834 scene');
  return topLevelElements(scene[1]);
}

function pick(elements: string[], index: number): string {
  const element = elements[index];
  if (!element) throw new Error(`scene element ${index} is missing`);
  return element;
}

/** The chassis's bottom edge (its sill), where the wheel arches end. */
const CHASSIS_SILL_Y = 262;

/**
 * The design draws each wheel well as a full dark circle (r 72) behind the
 * body. Its lower half hangs below the sill, which shows as a big black disc
 * behind a smaller wheel in the game. Cut each well off at the sill, leaving
 * only the arch, as the reference picture shows it.
 */
export function trimWheelWells(body: string): string {
  return body.replace(/<circle cx="([\d.]+)" cy="([\d.]+)" r="72" fill="#171b27"><\/circle>/g, (_all, cx: string, cy: string) => {
    const x = Number(cx);
    const halfChord = Math.sqrt(72 ** 2 - (CHASSIS_SILL_Y - Number(cy)) ** 2);
    const left = (x - halfChord).toFixed(1);
    const right = (x + halfChord).toFixed(1);
    return `<path d="M${left} ${CHASSIS_SILL_Y}A72 72 0 1 1 ${right} ${CHASSIS_SILL_Y}Z" fill="#171b27"></path>`;
  });
}

function extractParts(symbols: Map<string, { viewBox: string; body: string }>, gradients: Map<string, string>): void {
  for (const [id, { viewBox, body }] of symbols) {
    const cleaned = id === 'chassis' ? trimWheelWells(body) : body;
    write(`parts/${id}.svg`, standaloneSvg(viewBox, cleaned, gradients));
  }
}

function extractWorld(explore: string, gradients: Map<string, string>): void {
  const scene = sceneElements(explore);
  const save = (name: string, viewBox: string, indexes: number[]) =>
    write(`world/${name}.svg`, standaloneSvg(viewBox, indexes.map((i) => pick(scene, i)).join('\n'), gradients));
  save('sun', '508 98 104 104', [2]);
  save('cloud', '60 162 150 64', [3]);
  save('hills-far', '0 330 1194 504', [5]);
  save('hills-near', '0 420 1194 414', [6]);
  save('tree', '6 470 88 136', [7, 8, 9]);
  save('chest-light', '800 250 330 150', [21]);
  save('chest-open', '882 352 136 142', [22]);
}

/**
 * The boss is drawn as loose shapes. We wrap runs of them in named groups so
 * the game can move the head, jaw, arm and legs separately. Indexes refer to
 * the children of the boss group, in the design's drawing order.
 */
const BOSS_GROUPS: [name: string, from: number, to: number][] = [
  ['tail', 0, 1],
  ['spikes', 2, 2],
  ['legBack', 3, 4],
  ['body', 5, 9],
  ['legFront', 10, 14],
  ['jaw', 15, 17],
  ['head', 18, 21],
  ['eye', 22, 25],
  ['arm', 26, 26],
  ['core', 27, 31],
  ['rivets', 32, 32],
];

function extractBoss(bossScreen: string, gradients: Map<string, string>): void {
  const scene = sceneElements(bossScreen);
  const children = topLevelElements(innerOf(pick(scene, 7)));
  if (children.length !== 33) {
    throw new Error(`boss art changed shape: expected 33 pieces, found ${children.length}`);
  }
  const groups = BOSS_GROUPS.map(
    ([name, from, to]) => `<g id="${name}">\n${children.slice(from, to + 1).join('\n')}\n</g>`,
  );
  write('world/boss.svg', standaloneSvg('0 0 600 490', groups.join('\n'), gradients));
  // The volcano sunset behind the arena.
  write('world/arena-sky.svg', standaloneSvg('0 160 1194 480', [1, 2, 3].map((i) => pick(scene, i)).join('\n'), gradients));
}

function readPrototypeConstant(template: string, name: string): unknown {
  const match = template.match(new RegExp(`const ${name} = (\\{[^;]*\\});`));
  if (!match?.[1]) throw new Error(`garage prototype has no ${name}`);
  return JSON.parse(match[1].replace(/([{,]\s*)([a-z]+):/g, '$1"$2":'));
}

/**
 * Mount positions are in chassis art units (the chassis is 640 x 340, and
 * 160 units = 1 metre). The design pins the cabin roof to the middle cabin;
 * the spec lets the cabin move, so the roof is stored relative to the cabin.
 */
function extractMounts(garage: string): void {
  const sockets = readPrototypeConstant(garage, 'SOCKETS') as Record<string, [number, number, string]>;
  const sizes = readPrototypeConstant(garage, 'SIZE') as Record<string, [number, number]>;
  const anchors = readPrototypeConstant(garage, 'ANCHOR') as Record<string, number>;

  const ids: Record<string, string> = {
    deck: 'rearDeck', mid: 'middle', hood: 'bonnet', nose: 'nose', rear: 'back', rw: 'rearAxle', fw: 'frontAxle',
  };
  const mounts: Record<string, { x: number; y: number; kind: string }> = {};
  for (const [key, [x, y, kind]] of Object.entries(sockets)) {
    if (key !== 'roof') mounts[ids[key] ?? key] = { x, y, kind };
  }
  const [cabinW, cabinH] = sizes.cabin ?? [0, 0];
  const [midX, midY] = sockets.mid ?? [0, 0];
  const [roofX, roofY] = sockets.roof ?? [0, 0];
  const cabinLeft = midX - cabinW / 2;
  const cabinTop = midY - cabinH;

  const parts: Record<string, { w: number; h: number; anchorX?: number }> = {};
  for (const [id, [w, h]] of Object.entries(sizes)) {
    if (id === 'none') continue;
    parts[id] = anchors[id] === undefined ? { w, h } : { w, h, anchorX: anchors[id] };
  }

  const mountsJson = {
    $comment:
      'Extracted from the design by tools/extract-design.ts. Positions are chassis art units; 160 units = 1 metre. ' +
      'Placement: top parts sit on the mount with x centred (or at anchorX); nose parts hang right of it; ' +
      'back parts hang left; axle parts are centred. Nose and back parts are centred vertically.',
    unitsPerMetre: 160,
    chassis: { w: 640, h: 340 },
    mounts: {
      ...mounts,
      cabinRoof: { kind: 'top', parent: 'cabin', offsetX: roofX - cabinLeft, offsetY: roofY - cabinTop },
    },
    parts,
    spring: { offsetY: -58 },
    drawOrder: ['cabinRoof', 'middle', 'rearDeck', 'bonnet', 'back', 'nose', 'chassis', 'springs', 'rearAxle', 'frontAxle'],
  };
  write('mounts.json', `${JSON.stringify(mountsJson, null, 2)}\n`);
}

function main(): void {
  console.log('Unpacking the design…');
  const screens = unpackScreens();
  const garage = screens.get('Garage');
  const explore = [...screens.entries()].find(([t]) => t.startsWith('Explor'))?.[1];
  const boss = [...screens.entries()].find(([t]) => t.startsWith('Boss'))?.[1];
  if (!garage || !explore || !boss) throw new Error(`unexpected screens: ${[...screens.keys()].join(', ')}`);

  const gradients = readGradients(cleanMarkup(garage));
  extractParts(readSymbols(garage), gradients);
  extractWorld(explore, gradients);
  extractBoss(boss, gradients);
  extractMounts(garage);
  console.log('Done.');
}

main();
