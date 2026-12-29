/** Escapes text for safe use inside HTML. Names come from players, so always escape them. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A sentence with its full stop, unless it already ends in one, or a "!" or "?". */
export function sentence(text: string): string {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}
