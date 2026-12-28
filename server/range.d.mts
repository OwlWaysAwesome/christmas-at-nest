export const circuit: number, leg: number, dwell: number;
export const stations: { name: string; x: number; z: number; d: number }[];
export function trainAt(
  id: number,
  now: number,
): { stop: number; next: number; waiting: boolean; ms: number; d: number };
export function railPoint(distance: number): { x: number; z: number; yaw: number };
export function railDistance(x: number, z: number): number;
export function mod(x: number, n: number): number;
export const holes: number[][], routes: number[][][];
export const fort: { x: number; z: number };
export function inFort(x: number, z: number): boolean;
export function keepOpen(x: number, z: number): boolean;
export function runX(z: number): number;
