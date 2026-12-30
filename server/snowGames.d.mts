export type SnowGameKind = 'piggyback' | 'wrestle' | 'tug';
export const gameKinds: readonly SnowGameKind[];
export const beatMs: number;
export function timing(now: number, start: number): { beat: number; phase: number; power: number };
type Point = { x: number; y: number; z: number };
export type SnowRound = {
  phase: 'round';
  token: number;
  kind: SnowGameKind;
  center: Point;
  yaw: number;
  starts: number;
  beats: number;
  score: number;
  finished: number;
  warning: number;
  members: { id: string; team: number; origin: Point & { yaw: number } }[];
};
