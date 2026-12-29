import type { Weapon } from '../shared/types.ts';

const PATHS = {
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  muted: 'M4 9v6h4l5 4V5L8 9H4zM16 9l5 6M21 9l-5 6',
  mix: 'M5 4v16M12 4v16M19 4v16M3 9h4M10 15h4M17 8h4',
  screenSleep: 'M3 4h18v13H3zM8 21h8M12 17v4M10 8h4l-4 5h4',
  screenOn: 'M3 4h18v13H3zM8 21h8M12 17v4M8.5 10.5l2.5 2.5 4.5-5',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  arrow: 'M4 12h15M13 6l6 6-6 6',
  left: 'M20 12H5M11 6l-6 6 6 6',
  right: 'M4 12h15M13 6l6 6-6 6',
  check: 'M5 13l5 5L20 7',
  close: 'M5 5l14 14M19 5 5 19',
  flag: 'M5 21V4h13l-3 4 3 4H5',
  barrel: 'M7 3h10v18H7zM5 8h14M5 16h14',
  saw: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 7l3-5M17 12l5 3M12 17l-3 5M7 12 2 9M15.5 8.5l5.5-1.5M8.5 15.5 3 17',
  stamp: 'M10 2v7M14 2v7M4 9h16v6H4zM3 21h18',
  fall: 'M12 2v13M6 10l6 6 6-6M3 21h18',
  boost: 'M13 2 4 14h7l-1 8 10-13h-7z',
  rocket: 'M12 2c4 3 5 7 5 11l3 4h-5l-3 5-3-5H4l3-4c0-4 1-8 5-11zM12 8v3',
  mine: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  frost: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 3 3-3M9 20l3-3 3 3',
  pulse:
    'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z',
} as const satisfies Record<Weapon, string> & Record<string, string>;
export type IconName = keyof typeof PATHS;

/** Static, decorative markup. The surrounding control carries the accessible name. */
export const icon = (name: IconName) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
