import type * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { WorldPbrAssets } from './pbrAssets';

/**
 * Shared coordinate & direction contract for the Miniature Snowy Christmas Cottage world.
 * All modules import from this file so exterior, interior, yard props, snow, and cameras align cleanly.
 */
export const WORLD_LAYOUT = {
  groundY: 0.0,
  cottage: {
    centerX: 0.0,
    centerZ: -2.5,
    width: 7.4,
    depth: 5.6,
    xMin: -3.7,
    xMax: 3.7,
    zMin: -5.3,
    zMax: 0.3,
    wallHeight: 3.2,
    roofRidgeY: 5.5,
    frontWallZ: 0.3,
    door: {
      x: 0.0,
      z: 0.3,
      width: 1.35,
      height: 2.15,
    },
    frontWindows: [
      { x: -2.15, z: 0.3, yMin: 1.1, yMax: 2.35, width: 1.15 },
      { x: 2.15, z: 0.3, yMin: 1.1, yMax: 2.35, width: 1.15 },
    ] as const,
    sideWindows: [
      { x: -3.7, z: -2.5, yMin: 1.1, yMax: 2.35, width: 1.15 },
      { x: 3.7, z: -2.5, yMin: 1.1, yMax: 2.35, width: 1.15 },
    ] as const,
  },
  interior: {
    floorY: 0.38,
    ceilingY: 3.4,
    xMin: -3.0,
    xMax: 3.0,
    zMin: -5.0,
    zMax: 0.0,
    snowClipBox: {
      minX: -3.25,
      maxX: 3.25,
      minY: -0.1,
      maxY: 7.45,
      minZ: -5.25,
      maxZ: 0.25,
    },
  },
  lawn: {
    xMin: -8.5,
    xMax: 8.5,
    zMin: 0.6,
    zMax: 12.0,
  },
  twilight: {
    skyZenith: '#182942',
    skyHorizon: '#314b6e',
    fogColor: '#273b56',
    fogDensity: 0.015,
    moonAzimuthDeg: -35,
    moonElevationDeg: 33,
    moonColor: '#9dc2ed',
    warmGlowColor: '#ffba6b',
  },
} as const;

export type CameraPresetName = 'hero' | 'lawn' | 'door' | 'interior' | 'loft' | 'hearth';

export interface CameraPreset {
  name: CameraPresetName;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Which cottage cutaway view mode this camera activates. */
  viewMode: 'exterior' | 'floor1' | 'loft';
}

export interface WorldBuildContext {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  gltfLoader: GLTFLoader;
  pbr: WorldPbrAssets;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  normalMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

export interface CottageTextures {
  cobblestone: PbrTextureSet;
  oakWood: PbrTextureSet;
  snowRoof: PbrTextureSet;
  bark: PbrTextureSet;
  snowGround: PbrTextureSet;
  dispose(): void;
}

/** Exported by `src/world/env.ts` via `createWinterEnvironment(ctx)`. */
export interface EnvModule {
  bendFir(x:number,angle:number):void;
  powder: ReturnType<typeof import('./powder').powderField>;
  root: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  sunDirection: THREE.Vector3;
  heightAt(x: number, z: number): number;
  setInteriorMode?(inside: boolean): void;
  setAuroraBoost?(boost: number, twilight?: number, fireworks?: number): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export type AudioCueName =
  | 'robin'
  | 'cup'
  | 'snowThrow'
  | 'snowLand'
  | 'axe'
  | 'timber'
  | 'craft'
  | 'bowshot'
  | 'targetHit'
  | 'pinHit'
  | 'roll'
  | 'gift'
  | 'jump'
  | 'step'
  | 'woodStep'
  | 'iceGlide'
  | 'wave'
  | 'win'
  | 'wishStart'
  | 'wishCrown'
  | 'lantern'
  | 'bell'
  | 'chat'
  | 'bonk'
  | 'creak'
  | 'rush'
  | 'doorbell'
  | 'card'
  | 'pet'
  | 'cheer'
  | 'sit'
  | 'owl';

/** Exported by `src/world/audio.ts` via `createWinterAudio()`. */
export interface AudioModule {
  start(): Promise<void> | void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  setInside(inside: boolean): void;
  listen?(p: THREE.Vector3, az: number, indoor: boolean, cafe: boolean, company?: THREE.Vector3): void;
  crunch?(x: number, z: number): void;
  setMusicBox?(enabled: boolean): void;
  setSpatialMix?(bonfireProximity: number, wishProximity: number, bonfireFriends: number): void;
  firework?(pan: number, strength: number, launch: boolean): void;
  cue(name: AudioCueName): void;
  dispose(): void;
}

/** Exported by `src/world/cottageExterior.ts` via `createCottageExterior(ctx, textures)`. */
export interface CottageExteriorModule {
  root: THREE.Group;
  /** Clickable front door object for raycasting to step inside the cottage. */
  doorInteractive: THREE.Object3D;
  /** Opens/closes the front-wall cutaway + swings arched front door open. `instant=true` snaps without easing. */
  setInteriorView(open: boolean, instant?: boolean): void;
  isInteriorView(): boolean;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

/** Exported by `src/world/yardProps.ts` via `createYardProps(ctx, textures, heightAt)`. */
export interface YardPropsModule {
  root: THREE.Group;
  streetlampLight: THREE.PointLight;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export interface FriendAnchor {
  id: string;
  label: string;
  position: [number, number, number];
  rotationY: number;
  pose: 'seated' | 'standing' | 'perched' | 'swimming' | 'lounging';
}

/** Exported by `src/world/cottageInterior.ts` via `createCottageInterior(ctx)`. */
export interface CottageInteriorModule {
  root: THREE.Group;
  friendAnchors: FriendAnchor[];
  fireplaceLight: THREE.PointLight;
  owlInteractive?: THREE.Object3D;
  triggerOwlReaction?(): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export type CreateWinterEnvironmentFn = (ctx: WorldBuildContext) => Promise<EnvModule>;
export type CreateWinterAudioFn = () => AudioModule;
export type CreateCottageTexturesFn = (renderer: THREE.WebGLRenderer) => CottageTextures;
export type CreateCottageExteriorFn = (
  ctx: WorldBuildContext,
  textures: CottageTextures,
) => CottageExteriorModule;
export type CreateYardPropsFn = (
  ctx: WorldBuildContext,
  textures: CottageTextures,
  heightAt: (x: number, z: number) => number,
) => Promise<YardPropsModule>;
export type CreateCottageInteriorFn = (ctx: WorldBuildContext) => Promise<CottageInteriorModule>;
