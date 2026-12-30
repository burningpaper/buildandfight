/**
 * A button that has to be held down, for something a stray tap must never do.
 * It fills up while it's held, and empties if it's let go too soon.
 */
export const HOLD_MS = 3000;

export function holdButton(label: string, onHeld: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'big-button hold-button';
  button.style.setProperty('--hold', `${HOLD_MS}ms`);
  button.innerHTML = '<span class="hold-button__fill" aria-hidden="true"></span><span class="hold-button__label"></span>';
  button.querySelector('.hold-button__label')!.textContent = label;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const letGo = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    button.classList.remove('is-held');
  };
  const hold = () => {
    if (timer || button.disabled) return;
    button.classList.add('is-held');
    timer = setTimeout(() => {
      letGo();
      // The dialog may have been closed with the finger still down.
      if (button.isConnected) onHeld();
    }, HOLD_MS);
  };

  button.addEventListener('pointerdown', hold);
  for (const end of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) button.addEventListener(end, letGo);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') hold();
  });
  button.addEventListener('keyup', letGo);
  return button;
}
