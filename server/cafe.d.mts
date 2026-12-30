export const shop: { x: number; z: number; floor: number; halfWidth: number; halfDepth: number };
export const seats: { x: number; z: number; yaw: number }[];
export const drinks: string[], toppings: string[], pourMs: number;
export function inCafe(x: number, z: number): boolean;
export type CafeCommand = {
  op:
    | 'leave'
    | 'sit'
    | 'stand'
    | 'sip'
    | 'staff'
    | 'stop'
    | 'order'
    | 'pour'
    | 'top'
    | 'clear'
    | 'serve';
  n?: number;
  ticket?: number;
};
type Order = { id: number; guest: string | null; drink: number; top: number };
export type CafeState = {
  type: 'cafe';
  staff: string | null;
  chairs: (string | null)[];
  cups: [string, number][];
  sips: [string, number][];
  queue: string[];
  served: number;
  stars: number;
  streak: number;
  ticket: (Order & { start: number; base: number; finish: number; poured: number }) | null;
  last: (Order & { time: number; points: number }) | null;
};
export function cafeService(
  publish: (state: CafeState) => void,
  random?: () => number,
): {
  receive(id: string, msg: CafeCommand, now: number): void;
  leave(id: string, now: number): void;
  tick(now: number): void;
  snapshot(): CafeState;
};
