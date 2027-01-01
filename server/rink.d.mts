export const W: number,
  H: number,
  STEP: number,
  R: number,
  PUCK: number,
  GOAL: number,
  CROSSBAR: number,
  COOLDOWN: number;
export type Game = 'hockey' | 'rush';
export type Control = { x: number; y: number; dash: boolean };
type Point = { x: number; y: number };
type Body = Point & { vx: number; vy: number };
export type Skater = Body & {
  cool: number;
  dash: number;
  stun: number;
  chain: number;
  window: number;
  best: number;
  hits: number;
  points: number;
};
export type Effect = Point & { id: number; kind: string; i: number; n: number };
export type Rink = {
  game: Game;
  players: Skater[];
  puck: Body & { height: number; lift: number };
  ready: number;
  tick: number;
  left: number;
  over: boolean;
  events: Effect[];
  drops: (Point & { kind: string; ttl: number })[];
  rally: number;
};
type Snapshot = Omit<Rink, 'puck' | 'players' | 'drops'> & {
  puck: number[];
  players: number[][];
  drops: [number, number, string, number][];
};
export function vault(cool: number): number;
export function unpackRink(s: Snapshot): Rink;
export type Packet =
  | { phase: 'waiting' | 'vote' }
  | { phase: 'closed'; reason: string }
  | { phase: 'start'; seat: number; names: string[]; state: Rink }
  | { phase: 'frame'; state: Snapshot };
export type Command =
  | { phase: 'join'; game: Game; code?: string }
  | { phase: 'input'; control: Control }
  | { phase: 'leave' | 'again' };
export function createRink(game: Game, seed?: number): Rink;
export function stepRink(s: Rink, inputs: Control[]): void;
export function rival(s: Rink, level: number): Control;
