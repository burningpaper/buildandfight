/** Keeps Tab inside a dialog: it goes round the dialog's own controls, never out to the page behind. */
export function trapTab(event: KeyboardEvent, dialog: HTMLElement): void {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  // A group of radio buttons is one stop, at the chosen one: the arrow keys move inside it.
  const controls = [...dialog.querySelectorAll<HTMLElement>('button, input:not([type="radio"]), input:checked')];
  const index = controls.indexOf(document.activeElement as HTMLElement);
  const next = (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
  controls[next]!.focus();
}
