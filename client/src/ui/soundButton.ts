import type { SoundPlayer } from '../audio/soundPlayer.ts';

const SPEAKER = '<path d="M4 9.5V14.5H7.5L12 18.5V5.5L7.5 9.5Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>';
const WAVES = '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
const CROSS = '<path d="M16 9.5L21 14.5M21 9.5L16 14.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>';

/** Turns the sound off and on. Each device remembers its own choice. */
export function soundButton(sounds: SoundPlayer): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'garage-button sound-button';
  const show = () => {
    button.setAttribute('aria-label', sounds.muted ? 'Turn the sound on' : 'Turn the sound off');
    button.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">${SPEAKER}${sounds.muted ? CROSS : WAVES}</svg>`;
  };
  button.addEventListener('click', () => {
    sounds.setMuted(!sounds.muted);
    show();
  });
  show();
  return button;
}
