export function cleanLine(text: string, max?: number): string;
export function swingX(i: number): number;
export const swingZ: number;
export type RideKind = 'slide' | 'carousel' | 'seesaw' | 'reindeer' | 'trampoline';
export type Ride = { kind: RideKind; seat: number; phase: number; pump: boolean };
export const playground: Record<RideKind, { x: number; z: number; yaw: number; seats: number }>;
type Heat = { mischief: number; cloud: number; crown: number; timeout: number };
export function strike(p: { state: object }, free: boolean, now?: number): Heat;
export function heat(p: { state: object }, now?: number): Heat;
