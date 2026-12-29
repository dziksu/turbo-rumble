import type { GameMode } from '../shared/maps.ts';

const SCENES: Record<GameMode, readonly string[]> = {
  race: [
    '/assets/cinematics/desert.webp',
    '/assets/cinematics/forest.webp',
    '/assets/cinematics/volcano.webp',
  ],
  arena: ['/assets/cinematics/arena.webp'],
};
const SCENE_MS = 9000;

/** Cross-fades the menu pictures in a loop; reduced motion keeps the first one still. */
export function mountCinematicBackground(root: HTMLElement) {
  const images = [...root.querySelectorAll<HTMLImageElement>('.cinema-image')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  let scenes = SCENES.race;
  let current = 0;
  let active = 0;
  let ticket = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Only the clock stops. A picture that is already loading belongs to the chosen mode and may finish. */
  function stop() {
    clearTimeout(timer);
  }
  function schedule() {
    stop();
    if (scenes.length > 1 && !motion.matches && !document.hidden && !events.signal.aborted)
      timer = setTimeout(() => void showNext(), SCENE_MS);
  }
  async function showNext(step = 1) {
    const request = ++ticket;
    current = (current + step) % scenes.length;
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
    ticket++;
    stop();
    events.abort();
  });
  schedule();
  return {
    /** Pictures follow the chosen game mode at once, also with reduced motion. */
    show(mode: GameMode) {
      if (scenes === SCENES[mode]) return;
      stop();
      scenes = SCENES[mode];
      current = 0;
      void showNext(0);
    },
  };
}
