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
export function pieceExtent(kind: string, yaw?: number): { x: number; z: number };
export function pieceFits(
  plan: Plan,
  item: { kind: string; x: number; z: number; yaw?: number },
): boolean;
export function planError(plan: Plan, room?: { x: number; z: number; kind: string }[]): string;
export const timberPerFir: number, halfSpan: number, roomLimit: number;
export function migratePlan(plan: Plan): Plan;
export function migrateBuild<T extends { layout?: Plan }>(build: T): T;

type Piece = { kind: string; x: number; z: number; yaw: number };
export type DecorSpot = {
  x: number;
  z: number;
  yaw: number;
  y: number;
  parent?: number;
  face?: number;
};
export function mount(kind: string): 'trim' | 'wall' | 'surface' | undefined;
export function sameSpot(a: Pick<Piece, 'x' | 'z'>, b: Pick<Piece, 'x' | 'z'>): boolean;
export function itemHeight(plan: Plan | undefined, room: Piece[], item: Piece): number;
export function decorSpots(
  plan: Plan | undefined,
  room: Piece[],
  kind: string,
  skip?: number,
): DecorSpot[];
export function decorError(plan: Plan | undefined, room?: Piece[]): string;
export function editPiece(room: Piece[], index: number | undefined, next: Piece): Piece[];
export function editPiece(room: Piece[], index: number): Piece[];
export function coversWall(furniture: Piece, spot: Piece, kind: string): boolean;

export type Exterior = {
  lights: boolean;
  garlands: boolean;
  wreath: boolean;
  style: 'classic' | 'gold' | 'frost';
};
export function exteriorTargets(plan?: Plan): {
  lights: boolean;
  garlands: number;
  wreath: boolean;
};
export function validExterior(value: unknown): value is Exterior;
export function exteriorOf(build: { layout?: Plan; exterior?: Exterior }): Exterior;
