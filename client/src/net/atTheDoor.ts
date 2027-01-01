/**
 * The game on the internet has a door (server/door.ts). If the passcode is
 * changed while a page is open, its connection is refused from then on, with
 * no reason given. Asking for the page again finds out, and shows the door.
 */
export async function backToTheDoor(reload: () => void = () => location.reload()): Promise<void> {
  try {
    const answer = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
    if (answer.status === 401) reload();
  } catch {
    // No internet, then. The connection keeps trying by itself.
  }
}
