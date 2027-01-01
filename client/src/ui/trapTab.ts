/** Keeps Tab inside a dialog: it goes round the dialog's own controls, never out to the page behind. */
export function trapTab(event: KeyboardEvent, dialog: HTMLElement): void {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  // A group of radio buttons, or of tabs, is one stop, at the chosen one: the arrow keys move inside it.
  const controls = [...dialog.querySelectorAll<HTMLElement>('button:not([tabindex="-1"]), input:not([type="radio"]), input:checked')].filter((control) => !control.closest('[hidden]'));
  const index = controls.indexOf(document.activeElement as HTMLElement);
  const next = (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
  controls[next]!.focus();
}
