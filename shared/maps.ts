export type MapId = 'desert' | 'forest' | 'volcano';
interface MapDefinition {
  name: string;
  subtitle: string;
  roadWidth: number;
  points: [number, number][];
  gaps: { u: number; length: number; kind: 'river' | 'lava' | 'canyon' }[];
}
export const MAPS: Record<MapId, MapDefinition> = {
  desert: {
    name: 'Sundown Junction',
    subtitle: 'Kanion · serpentyny i skok nad wąwozem',
    roadWidth: 7,
    points: [
      [0, 165],
      [90, 165],
      [150, 164],
      [176, 143],
      [172, 105],
      [154, 65],
      [155, 10],
      [155, -55],
      [150, -115],
      [127, -151],
      [92, -151],
      [76, -125],
      [88, -88],
      [91, -58],
      [67, -40],
      [33, -61],
      [8, -85],
      [-28, -87],
      [-60, -68],
      [-91, -72],
      [-107, -94],
      [-85, -117],
      [-55, -128],
      [-55, -150],
      [-91, -165],
      [-132, -156],
      [-149, -131],
      [-128, -104],
      [-142, -77],
      [-170, -51],
      [-176, -17],
      [-146, 10],
      [-147, 38],
      [-177, 65],
      [-169, 106],
      [-177, 142],
      [-149, 165],
      [-75, 165],
    ],
    gaps: [{ u: 0.192, length: 8, kind: 'canyon' }],
  },
  forest: {
    name: 'Timber Run',
    subtitle: 'Las · kłody i skoki nad rzeką',
    roadWidth: 9,
    points: [
      [-97, -147],
      [-64, -154],
      [-20, -152],
      [20, -148],
      [60, -146],
      [104, -146],
      [148, -136],
      [168, -104],
      [153, -73],
      [127, -52],
      [123, -19],
      [142, 6],
      [168, 28],
      [176, 61],
      [154, 90],
      [115, 90],
      [86, 105],
      [75, 136],
      [44, 152],
      [4, 150],
      [-36, 148],
      [-80, 146],
      [-104, 118],
      [-99, 93],
      [-88, 72],
      [-93, 47],
      [-117, 35],
      [-142, 38],
      [-167, 25],
      [-176, -8],
      [-156, -36],
      [-123, -41],
      [-106, -60],
      [-108, -83],
      [-119, -95],
      [-128, -105],
      [-130, -126],
      [-115, -143],
    ],
    gaps: [
      { u: 0.115, length: 8, kind: 'river' },
      { u: 0.585, length: 8, kind: 'river' },
    ],
  },
  volcano: {
    name: 'Aloha Inferno',
    subtitle: 'Hawaje · wulkan i rzeki lawy',
    roadWidth: 8.5,
    points: [
      [-80, -184],
      [-35, -194],
      [15, -194],
      [54, -174],
      [70, -138],
      [92, -112],
      [124, -112],
      [154, -129],
      [182, -118],
      [194, -86],
      [195, -50],
      [195, -10],
      [174, 11],
      [143, 21],
      [130, 50],
      [143, 78],
      [157, 106],
      [141, 137],
      [104, 150],
      [59, 149],
      [26, 126],
      [-4, 116],
      [-32, 132],
      [-47, 163],
      [-78, 182],
      [-114, 170],
      [-130, 136],
      [-126, 102],
      [-148, 76],
      [-180, 62],
      [-195, 34],
      [-196, -2],
      [-195, -38],
      [-168, -60],
      [-137, -64],
      [-120, -87],
      [-127, -113],
      [-146, -134],
      [-144, -165],
      [-115, -180],
    ],
    gaps: [
      { u: 0.267, length: 10, kind: 'lava' },
      { u: 0.796, length: 10, kind: 'lava' },
    ],
  },
};
export type GameMode = 'race' | 'arena';
export const GAME_MODES: readonly GameMode[] = ['race', 'arena'];
/** The arena has no road, so it is not a track and never appears in MAPS. */
export const ARENA = { name: 'Crusher Coliseum', subtitle: 'Arena · walka do ostatniego auta' };
export const DEFAULT_ARENA_ROUNDS = 5;
export interface RaceSettings {
  /** Missing means a race; settings of the other mode are kept for switching back. */
  mode?: GameMode;
  mapId: MapId;
  lapLimit: number;
  winningScore: number;
  /** Arena match length. */
  rounds?: number;
}
export const isArena = (settings?: Pick<RaceSettings, 'mode'>) => settings?.mode === 'arena';
export const arenaRounds = (settings?: Pick<RaceSettings, 'rounds'>) =>
  settings?.rounds ?? DEFAULT_ARENA_ROUNDS;
export const DEFAULT_SETTINGS: RaceSettings = { mapId: 'desert', lapLimit: 3, winningScore: 10 };
