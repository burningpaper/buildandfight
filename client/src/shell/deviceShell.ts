/**
 * Everything that makes a web page behave like an app on an iPad: no zoom,
 * no bounce, no accidental text selection, and a heads-up when Safari hides us.
 */

type VisibilityListener = (visible: boolean) => void;
const visibilityListeners = new Set<VisibilityListener>();

export function installDeviceShell(): void {
  blockBrowserGestures();
  document.addEventListener('visibilitychange', () => {
    const visible = document.visibilityState === 'visible';
    for (const listener of visibilityListeners) listener(visible);
  });
}

/** Called with `false` when Safari goes to the background and `true` on return. */
export function onVisibilityChange(listener: VisibilityListener): () => void {
  visibilityListeners.add(listener);
  return () => visibilityListeners.delete(listener);
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function blockBrowserGestures(): void {
  const stop = (event: Event) => event.preventDefault();
  // Safari's own pinch events; user-scalable=no alone is ignored since iOS 10.
  for (const name of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(name, stop, { passive: false });
  }
  document.addEventListener('dblclick', stop, { passive: false });
  // Two fingers moving is a pinch; one finger dragging the page is a bounce.
  // Scrollable areas (like the iPhone parts tray) opt back in with data-scroll.
  document.addEventListener(
    'touchmove',
    (event) => {
      const target = event.target as Element | null;
      if (event.touches.length > 1 || !target?.closest('[data-scroll]')) event.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener('contextmenu', stop);
}
