import type { Matches } from './matches';
import * as T from 'three';
import type { Actor } from '../cast';
import type { AudioModule, WorldBuildContext } from '../../world/types';
import type { ActivitySport, LeaderboardEntry, LeaderboardsMap } from '../net';

export type Sport = ActivitySport;

export interface VenueInput {
  axes: T.Vector2;
  sprint: boolean;
  pointer: T.Vector2 | null;
  pointerDown: boolean;
}

export interface VenueContext {
  matches: Matches;
  world: WorldBuildContext;
  shadowMap: T.Texture;
  camera: T.PerspectiveCamera;
  audio: AudioModule;
  player: Actor;
  view(eye: T.Vector3, focus: T.Vector3, fov: number): void;
  hud(opts: {
    badge?: string;
    primary?: string;
    secondary?: string;
    hint?: string;
    power?: number;
    wind?: { speed: number; dir: number } | null;
    prompt?: string | null;
    showJump?: boolean;
    boost?: number;
    rushing?: boolean;
  }): void;
  note(label: string, accent?: 'gold' | 'mint' | 'rose'): void;
  burst(position: T.Vector3, color: number, count?: number): void;
  finish(score: number, headline: string, detail: string): void;
  requestExit(): void;
  getLeaderboards(): LeaderboardsMap;
  getPlayerName(): string;
}

export interface ExitDoorHandle {
  group: T.Group;
  interactive: T.Object3D;
  hinge: T.Group;
  position: T.Vector3;
  update(dt: number, playerPos: T.Vector3, instant?: boolean): { near: boolean; crossed: boolean };
}

export interface Venue {
  readonly sport: Sport;
  readonly title: string;
  readonly root: T.Group;
  readonly indoors: boolean;
  readonly exitDoor: ExitDoorHandle;
  enter(player: Actor): void;
  leave(): void;
  isPlaying(): boolean;
  stepBack(): void;
  startActivity(): void;
  press(pointer?: T.Vector2 | null): void;
  release(): void;
  jump(): void;
  key?(code: string): void;
  onClickWorld(ray: T.Raycaster): 'exit' | 'start' | null;
  update(dt: number, elapsed: number, input: VenueInput): void;
  getStatus(): Record<string, unknown>;
}

export interface ScoreboardCallbacks {
  getLeaderboards(): LeaderboardsMap;
  getPlayerName(): string;
  onRename(name: string): void;
}

export function formatScore(sport: Sport, score: number): string {
  if (sport === 'Skiing') return `${Math.round(score).toLocaleString()} pts`;
  return `${Math.round(score)} pts`;
}

export function scoreUnitLabel(sport: Sport): string {
  if (sport === 'Skiing') return 'Distance + gates, stars and tricks';
  if (sport === 'Archery') return '9 arrows · combos up to ×4';
  return '5 rounds · two golden pins';
}

export type LeaderboardList = LeaderboardEntry[];
