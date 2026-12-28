import type { ActivitySport } from '../src/game/net';
export const centres: Record<ActivitySport, number>;
export const bounds: { left: number; right: number; front: number; back: number };
export function lane(sport: ActivitySport, slot: number): number;
export function slotFor(i: number, n: number): number;
