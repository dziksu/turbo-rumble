import * as T from 'three';
import { ARENA_RADIUS, SLAG_Y, plateAt } from '../shared/arena-layout.ts';
import type { MapId } from '../shared/maps.ts';

/** Every place the 3D view can show: the three race maps and the arena. */
export type StageId = MapId | 'arena';
/** What lighting, debris and the overview camera need to know about a place. A Track fits too. */
export interface Stage {
  readonly id: StageId;
  readonly OVERVIEW_CENTER: T.Vector3;
  readonly OVERVIEW_RADIUS: number;
  surfaceHeight(position: { x: number; z: number }): number;
}
export const ARENA_STAGE: Stage = Object.freeze({
  id: 'arena',
  OVERVIEW_CENTER: new T.Vector3(0, 0, 0),
  OVERVIEW_RADIUS: ARENA_RADIUS + 14,
  surfaceHeight: (position: { x: number; z: number }) => (plateAt(position) ? 0 : SLAG_Y),
});
