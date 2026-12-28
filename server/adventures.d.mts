export type Fighter = {
  id: string;
  side: number;
  ready: number;
  safe: number;
  build: number;
  bot?: boolean;
  x?: number;
  z?: number;
};
export type AdventureState = {
  riders: { id: string; train: number; seat: number }[];
  fighters: Fighter[];
  walls: { id: string; x: number; z: number; hp: number; side: number }[];
  shots: {
    x: number;
    z: number;
    tx: number;
    tz: number;
    at: number;
    hit: number;
    side: number;
    by: string;
  }[];
  scores: number[];
  ends: number;
  result: number;
};
export type AdventureEvent = {
  type: 'range';
  state?: AdventureState;
  note?: string;
  timber?: number;
};
export type AdventureCommand = {
  op: 'train' | 'leave' | 'join' | 'throw' | 'wall';
  index?: number;
};
type Player = { id: string; state: { x: number; z: number; lift?: number; inside?: boolean; room?: string } };
export function createAdventures(
  players: Map<string, Player>,
  send: (p: Player, ev: AdventureEvent) => void,
): {
  receive(p: Player, cmd: AdventureCommand, now: number): void;
  state(): AdventureState;
  leave(p: Player): void;
  tick(now: number): void;
};
