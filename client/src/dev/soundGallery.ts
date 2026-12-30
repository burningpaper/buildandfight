/**
 * The listening page: `/?gallery=sounds`. A button for every sound, so the
 * family can say which ones are good, and a pretend fight to hear them mixed.
 */
import '../styles/sound-gallery.css';
import type { Cue } from '../audio/cues.ts';
import { RECIPES, SOUND_NAMES, type SoundName } from '../audio/recipes.ts';
import { RECORDINGS } from '../audio/recordings.ts';
import type { SoundPlayer } from '../audio/soundPlayer.ts';
import { escapeHtml } from '../ui/html.ts';
import { soundButton } from '../ui/soundButton.ts';

const EAR = { x: 0, y: 0, reach: 10 };

/** Seconds in, and what's heard. */
const FIGHT: [number, Cue][] = [
  [0, { sound: 'fenceUp' }],
  [0.9, { sound: 'warning', at: { x: 7, y: 0 } }],
  ...[1.3, 1.42, 1.54, 1.66].map((t): [number, Cue] => [t, { sound: 'blaster', at: { x: 6, y: 2 } }]),
  ...[1.5, 1.9, 2.3, 2.7, 3.1, 3.5, 3.9, 4.3].flatMap((t): [number, Cue][] => [
    [t, { sound: 'cannon' }],
    [t + 0.28, { sound: 'clang', at: { x: 6, y: 0 } }],
  ]),
  [1.8, { sound: 'hurt', gain: 0.7 }],
  [2.62, { sound: 'robotPop', at: { x: 6, y: 0 } }],
  [2.9, { sound: 'rocket', at: { x: 8, y: 0 } }],
  [3.7, { sound: 'blast', at: { x: 1, y: 0 } }],
  [3.72, { sound: 'hurt' }],
  [4.62, { sound: 'robotBoom', at: { x: 7, y: 0 } }],
  [5.6, { sound: 'fenceDown' }],
  [7, { sound: 'health' }],
];

export function showSoundGallery(ui: HTMLElement, sounds: SoundPlayer): void {
  const root = document.createElement('section');
  root.className = 'sound-gallery';
  root.dataset.scroll = '';
  root.innerHTML = `
    <header class="sound-gallery__top">
      <h1>Sounds</h1>
      <button type="button" class="big-button" data-fight>Play a fight</button>
    </header>
    ${RECORDINGS.strays.length > 0 ? `<p class="sound-gallery__stray" role="status">Not used. Check the names: ${escapeHtml(RECORDINGS.strays.join(', '))}</p>` : ''}
    <ul class="sound-gallery__list">${SOUND_NAMES.map(card).join('')}</ul>`;
  root.querySelector('header')!.appendChild(soundButton(sounds));
  ui.appendChild(root);

  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-sound]')) {
    button.addEventListener('click', () => {
      // The very first tap also starts the sound up, so wait for it.
      const sound = button.dataset.sound as SoundName;
      void whenReady(sounds).then(() => {
        sounds.play([{ sound }], EAR);
        if (sounds.unreadable.has(sound)) button.querySelector('[data-file]')!.textContent = `Can't read ${RECORDINGS.urls[sound]!.file}, so this is the made sound`;
      });
    });
  }
  const fight = root.querySelector<HTMLButtonElement>('[data-fight]')!;
  fight.addEventListener('click', () => {
    fight.disabled = true;
    void whenReady(sounds).then(() => {
      for (const [seconds, cue] of FIGHT) setTimeout(() => sounds.play([cue], EAR), seconds * 1000);
      setTimeout(() => (fight.disabled = false), 8000);
    });
  });
}

function whenReady(sounds: SoundPlayer): Promise<void> {
  sounds.wake();
  return sounds.ready();
}

function card(name: SoundName): string {
  const { label, when } = RECIPES[name];
  const recording = RECORDINGS.urls[name];
  return `
    <li><button type="button" class="sound-card" data-sound="${name}">
      <span class="sound-card__play" aria-hidden="true">▶</span>
      <span class="sound-card__words">
        <strong>${label}</strong>
        <span>${when}</span>
        <small data-file>${recording ? `Your recording: ${escapeHtml(recording.file)}` : `File name to replace it: ${name}`}</small>
      </span>
    </button></li>`;
}
