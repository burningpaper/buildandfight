/** Keeps Tab inside a dialog: it goes round the dialog's own buttons, never out to the page behind. */
export function trapTab(event: KeyboardEvent, dialog: HTMLElement): void {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button')];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next = (index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
  buttons[next]!.focus();
}
