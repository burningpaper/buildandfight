/**
 * `?debug=1`: sliders bound live to the shared tuning numbers, plus an fps
 * readout. For tuning the feel on a real iPad.
 */
import { TUNING_RANGES, defaultTuning, type Tuning } from '../../../shared/tuning.ts';

export function debugEnabled(): boolean {
  return new URLSearchParams(location.search).get('debug') === '1';
}

export class DebugPanel {
  readonly element = document.createElement('aside');
  private readonly fps: HTMLElement;
  private frames = 0;
  private elapsed = 0;

  constructor(tuning: Tuning, onChange: () => void = () => {}) {
    this.element.className = 'debug-panel';
    this.element.setAttribute('aria-label', 'Driving tuning');
    this.element.innerHTML = `<div class="debug-panel__head"><strong>Tuning</strong><span class="debug-panel__fps">– fps</span><button type="button" class="debug-panel__reset">Reset</button></div>`;
    this.fps = this.element.querySelector('.debug-panel__fps')!;
    const defaults = defaultTuning();
    const list = document.createElement('div');
    list.className = 'debug-panel__list';
    list.dataset.scroll = '';
    for (const [key, range] of Object.entries(TUNING_RANGES) as [keyof Tuning, [number, number, number]][]) {
      const [min, max, step] = range;
      const row = document.createElement('label');
      row.className = 'debug-panel__row';
      row.innerHTML = `<span>${key}</span><output>${tuning[key]}</output><input type="range" min="${min}" max="${max}" step="${step}" value="${tuning[key]}" />`;
      const input = row.querySelector('input')!;
      const output = row.querySelector('output')!;
      input.addEventListener('input', () => {
        tuning[key] = Number(input.value);
        output.textContent = input.value;
        onChange();
      });
      list.appendChild(row);
    }
    this.element.appendChild(list);
    this.element.querySelector('.debug-panel__reset')!.addEventListener('click', () => {
      Object.assign(tuning, defaults);
      for (const row of list.querySelectorAll('label')) {
        const key = row.querySelector('span')!.textContent as keyof Tuning;
        row.querySelector('input')!.value = String(tuning[key]);
        row.querySelector('output')!.textContent = String(tuning[key]);
      }
      onChange();
    });
  }

  tick(dt: number): void {
    this.frames += 1;
    this.elapsed += dt;
    if (this.elapsed >= 0.5) {
      this.fps.textContent = `${Math.round(this.frames / this.elapsed)} fps`;
      this.frames = 0;
      this.elapsed = 0;
    }
  }
}
