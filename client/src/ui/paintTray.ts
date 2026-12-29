/**
 * The paint tray: choose the body or the parts, then a colour. It takes the
 * parts tray's place in the garage while Paint is on.
 *
 * The choices are real radio buttons under the paint, so arrow keys and
 * screen readers work as they do anywhere else.
 */
import { COATS, PAINTS, PAINT_IDS, type Coat, type PaintColours, type PaintId } from '../../../shared/paint.ts';

const COAT_LABELS: Record<Coat, string> = { body: 'Body', parts: 'Parts' };
const SPLASH_DROPS = 12;

const coatHtml = (coat: Coat) => `
  <label class="paint-coat">
    <input type="radio" name="paint-coat" value="${coat}">
    <span class="paint-coat__face"><i class="paint-coat__dot"></i>${COAT_LABELS[coat]}</span>
  </label>`;

const swatchHtml = (id: PaintId) => `
  <label class="paint-swatch" style="--paint:${PAINTS[id].hex}">
    <input type="radio" name="paint-colour" value="${id}">
    <span class="paint-swatch__face"><i class="paint-swatch__blob"></i>${PAINTS[id].name}</span>
  </label>`;

export class PaintTray {
  readonly element = document.createElement('div');
  private coat: Coat = 'body';
  private colours: PaintColours | null = null;

  constructor(onPaint: (coat: Coat, paint: PaintId) => void) {
    this.element.className = 'paint-tray';
    this.element.innerHTML = `
      <div class="paint-tray__coats" role="radiogroup" aria-label="What to paint">${COATS.map(coatHtml).join('')}</div>
      <div class="paint-tray__swatches" role="radiogroup" aria-label="Colour" data-scroll>${PAINT_IDS.map(swatchHtml).join('')}</div>`;
    this.element.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      if (input.name === 'paint-coat') {
        this.coat = input.value as Coat;
        this.tick();
      } else {
        onPaint(this.coat, input.value as PaintId);
      }
    });
  }

  /** Shows the colours the vehicle has now. */
  show(colours: PaintColours): void {
    this.colours = colours;
    this.tick();
  }

  private tick(): void {
    const { colours } = this;
    if (!colours) return;
    for (const input of this.element.querySelectorAll<HTMLInputElement>('input')) {
      if (input.name === 'paint-coat') {
        input.checked = input.value === this.coat;
        input.parentElement!.style.setProperty('--paint', colours[input.value as Coat]);
      } else {
        input.checked = PAINTS[input.value as PaintId].hex === colours[this.coat];
      }
    }
  }
}

/** Drops of paint flying off the vehicle. Only for show: it takes itself away. */
export function paintSplash(paint: PaintId): HTMLElement {
  const splash = document.createElement('div');
  splash.className = 'paint-splash';
  splash.setAttribute('aria-hidden', 'true');
  splash.style.setProperty('--paint', PAINTS[paint].hex);
  splash.innerHTML = Array.from({ length: SPLASH_DROPS }, (_, i) => `<i style="--turn:${(360 / SPLASH_DROPS) * i}deg;--far:${i % 2 ? 1 : 0.7}"></i>`).join('');
  splash.lastElementChild!.addEventListener('animationend', () => splash.remove());
  return splash;
}
