/** Easy, Medium or Hard: the three to choose from, and the little bars that stand for each. */
import { DIFFICULTIES, DIFFICULTY_WORDS, isDifficulty, type Difficulty } from '../../../shared/difficulty.ts';

/** One bar lit for Easy, two for Medium, three for Hard, so it isn't told by colour alone. */
export function difficultyBars(difficulty: Difficulty): string {
  const lit = DIFFICULTIES.indexOf(difficulty);
  const bars = DIFFICULTIES.map((_, i) => `<rect x="${2 + i * 7.5}" y="${14 - i * 6}" width="5" height="${8 + i * 6}" rx="2"${i > lit ? ' opacity="0.3"' : ''}/>`);
  return `<svg class="difficulty-bars" data-difficulty="${difficulty}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${bars.join('')}</svg>`;
}

/** The choice as radio buttons, with a line under them about the chosen one. */
export function difficultyPicker(chosen: Difficulty, onPick: (difficulty: Difficulty) => void): HTMLFieldSetElement {
  const picker = document.createElement('fieldset');
  picker.className = 'difficulty';
  picker.innerHTML = `
    <legend>How hard?</legend>
    <div class="difficulty__choices">
      ${DIFFICULTIES.map((d) => `<label class="difficulty__choice"><input type="radio" name="difficulty" value="${d}" ${d === chosen ? 'checked' : ''} />${difficultyBars(d)}${DIFFICULTY_WORDS[d].name}</label>`).join('')}
    </div>
    <p class="difficulty__about" aria-live="polite">${DIFFICULTY_WORDS[chosen].about}</p>`;
  picker.addEventListener('change', (event) => {
    const { value } = event.target as HTMLInputElement;
    if (!isDifficulty(value)) return;
    picker.querySelector('.difficulty__about')!.textContent = DIFFICULTY_WORDS[value].about;
    onPick(value);
  });
  return picker;
}
