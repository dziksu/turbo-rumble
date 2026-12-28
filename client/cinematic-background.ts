const scenes = [
  '/assets/cinematics/desert.webp',
  '/assets/cinematics/forest.webp',
  '/assets/cinematics/volcano.webp',
] as const;
const SCENE_MS = 9000;

/** Cross-fades the menu pictures in a loop; reduced motion keeps the first one still. */
export function mountCinematicBackground(root: HTMLElement) {
  const images = [...root.querySelectorAll<HTMLImageElement>('.cinema-image')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  let current = 0;
  let active = 0;
  let ticket = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    ticket++;
    clearTimeout(timer);
  }
  function schedule() {
    stop();
    if (!motion.matches && !document.hidden && !events.signal.aborted)
      timer = setTimeout(() => void showNext(), SCENE_MS);
  }
  async function showNext() {
    const request = ++ticket;
    current = (current + 1) % scenes.length;
    const image = new Image();
    image.src = scenes[current]!;
    try {
      await image.decode();
      if (request !== ticket) return;
      const next = 1 - active;
      images[next]!.src = image.src;
      images[next]!.classList.add('is-active');
      images[active]!.classList.remove('is-active');
      active = next;
    } catch {
      // Keep the last loaded illustration and try the following one next time.
    }
    if (request === ticket) schedule();
  }
  motion.addEventListener('change', schedule, { signal: events.signal });
  document.addEventListener('visibilitychange', schedule, { signal: events.signal });
  window.addEventListener('pageshow', schedule, { signal: events.signal });
  window.addEventListener('pagehide', stop, { signal: events.signal });
  import.meta.hot?.dispose(() => {
    stop();
    events.abort();
  });
  schedule();
}
