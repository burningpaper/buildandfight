/**
 * The robots as still pictures for the page, put together from the same pieces
 * the game moves about (render/robotRig.ts and render/laterRobots). Each piece
 * is where the guide drew it, unless a place is given.
 */
import type { RobotKind } from '../../../shared/sim/robots/index.ts';

const SVGS = import.meta.glob('../../../art/robots/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** A piece's file, and how to move it from where it was drawn. */
type Piece = readonly [name: string, transform?: string];

interface Portrait {
  /** x, y, width and height, in the guide's units. */
  box: readonly [number, number, number, number];
  pieces: readonly Piece[];
}

const at = (x: number, y: number, size = 1) => `translate(${x} ${y}) scale(${size})`;
const inRow = (name: string, xs: readonly number[]): Piece[] => xs.map((x) => [name, at(x, 0)]);
/** A strut is drawn 100 long, from its left end. */
const strut = (x0: number, y0: number, x1: number, y1: number): Piece => [
  'rivetron-strut',
  `translate(${x0} ${y0}) rotate(${(Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI}) scale(${Math.hypot(x1 - x0, y1 - y0) / 100} 1)`,
];

const PORTRAITS: Record<RobotKind, Portrait> = {
  zipbug: { box: [-6, 0, 190, 124], pieces: [['zipbug'], ...inRow('zipbug-wheel', [0, 46, 92])] },
  buzzbolt: { box: [0, 6, 222, 184], pieces: [['buzzbolt-rotor'], ['buzzbolt']] },
  boingo: { box: [-14, -8, 198, 286], pieces: [['boingo-spring'], ['boingo-foot'], ['boingo']] },
  rumbleball: { box: [-6, -6, 242, 242], pieces: [['rumbleball-spikes'], ['rumbleball']] },
  blockhead: { box: [-6, 4, 332, 266], pieces: [['blockhead'], ...inRow('blockhead-wheel', [0, 48, 96, 144]), ['blockhead-shield']] },
  snapjaw: { box: [-6, 0, 488, 304], pieces: [['snapjaw-back'], ['snapjaw-claw'], ['snapjaw-tail'], ['snapjaw']] },
  chatterbox: {
    box: [2, -34, 280, 268],
    pieces: [['chatterbox-shoe', at(66, 214)], ['chatterbox-shoe', at(150, 214)], ['chatterbox-key'], ['chatterbox-light'], ['chatterbox-lower'], ['chatterbox']],
  },
  rivetron: {
    box: [-34, 0, 356, 250],
    pieces: [
      strut(124, 142, 86, 104),
      strut(86, 104, 52, 219),
      ['rivetron-foot', at(52, 219)],
      strut(204, 142, 250, 102),
      strut(250, 102, 288, 219),
      ['rivetron-foot', at(288, 219)],
      ['rivetron-drum'],
      ['rivetron-barrel'],
      ['rivetron'],
    ],
  },
  stormpuff: {
    box: [8, -14, 292, 246],
    pieces: [
      ['stormpuff-puff', at(60, 130, 0.96)],
      ['stormpuff-puff', at(248, 128)],
      ['stormpuff-puff', at(108, 86)],
      ['stormpuff-puff', at(204, 82, 1.04)],
      ['stormpuff'],
      ['stormpuff-puff', at(92, 170, 0.87)],
      ['stormpuff-puff', at(150, 186, 0.78)],
      ['stormpuff-puff', at(212, 170, 0.91)],
    ],
  },
  saucerer: { box: [0, -82, 344, 282], pieces: [['saucerer']] },
  moltworm: {
    box: [-164, -156, 400, 280],
    pieces: [['moltworm-segment', at(176, 40, 0.75)], ['moltworm-segment', at(104, 14, 0.9)], ['moltworm-jaw'], ['moltworm']],
  },
};

/** Two pieces may both call something "shade": each one's names are made its own. */
function drawn([name, transform]: Piece, index: number): string {
  const svg = SVGS[`../../../art/robots/${name}.svg`];
  const box = svg?.match(/viewBox="([^"]+)"/)?.[1]?.split(/\s+/);
  if (!svg || !box) throw new Error(`no robot picture ${name}`);
  const [x, y, width, height] = box;
  const inside = svg
    .slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'))
    .replace(/\bid="([^"]+)"/g, `id="p${index}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#p${index}-$1)`)
    .replace(/href="#([^"]+)"/g, `href="#p${index}-$1"`);
  const picture = `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${box.join(' ')}">${inside}</svg>`;
  return transform ? `<g transform="${transform}">${picture}</g>` : picture;
}

const urls = new Map<RobotKind, string>();

export function robotFaceUrl(kind: RobotKind): string {
  let url = urls.get(kind);
  if (!url) {
    const { box, pieces } = PORTRAITS[kind];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}">${pieces.map(drawn).join('')}</svg>`;
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    urls.set(kind, url);
  }
  return url;
}
