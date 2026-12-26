export type Plan = { tiles: string; edges: string };
export interface Seam {
  i: number;
  vertical: boolean;
  col: number;
  row: number;
  a: number;
  b: number;
  x: number;
  z: number;
}
export const pitch: number, size: number, seams: Seam[], itemRadius: Record<string, number>;
export function blankPlan(): Plan;
export function tileAt(x: number, z: number): number;
export function tileCenter(i: number): { x: number; z: number };
export function hasFloor(plan: Plan, i: number): boolean;
export function floorAt(plan: Plan, x: number, z: number): boolean;
export function borders(i: number): Seam[];
export function outer(plan: Plan, e: Seam): boolean;
export function entrance(plan: Plan): { x: number; z: number; yaw: number; index: number };
export function timber(plan: Plan): number;
export function furnitureFits(plan: Plan, x: number, z: number, r: number): boolean;
export function planError(plan: Plan, room?: { x: number; z: number; kind: string }[]): string;
