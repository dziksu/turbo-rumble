import { Arena } from './arena.ts';
import { isArena, type RaceSettings } from './maps.ts';
import type { Match } from './match.ts';
import { Race } from './simulation.ts';

export const createMatch = (seed: number, settings?: RaceSettings): Match =>
  isArena(settings) ? new Arena(seed, settings) : new Race(seed, settings);
