type Bounds = { west: number; east: number; north: number; south: number };
type Lot = { x: number; z: number; name: string };
export const bounds: Bounds;
export const meadow: Bounds;
export const lanes: number[];
export const streets: number[];
export const lots: Lot[];
export function inMeadow(x: number, z: number): boolean;
export function lotAt(x: number, z: number): Lot | undefined;
export function siteError(
  kind: string,
  x: number,
  z: number,
  previous?: { kind: string; x: number; z: number },
): string;
