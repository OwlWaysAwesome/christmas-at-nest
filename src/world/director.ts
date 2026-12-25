import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
// @ts-expect-error Untyped JS world-taste browser check hook
import { installWorldTaste as installWorldTasteRaw } from './world-taste-hook.js';
import type { CameraPreset, CameraPresetName } from './types';
import type { CottageViewMode } from './christmasCottage';

interface WorldTasteInstallOptions {
  camera?: THREE.PerspectiveCamera;
  controls?: OrbitControls;
  cameras: Record<
    string,
    { position: [number, number, number]; target: [number, number, number]; fov?: number }
  >;
  setView?: (
    shot: { position: [number, number, number]; target: [number, number, number]; fov?: number },
    name: string,
  ) => void | Promise<void>;
  setTimeScale?: (scale: number) => void;
  beforeShot?: (name: string) => void;
  ready?: Promise<void>;
}

const installWorldTaste = installWorldTasteRaw as (opts: WorldTasteInstallOptions) => void;

export const CAMERA_PRESETS: Record<CameraPresetName, CameraPreset> = {
  hero: {
    name: 'hero',
    label: 'Exterior',
    position: [0, 7, 13],
    target: [0, 3.85, -8.1],
    fov: 43,
    viewMode: 'exterior',
  },
  lawn: {
    name: 'lawn',
    label: 'Open Lawn',
    position: [9, 5, 5],
    target: [0, 2, -10],
    fov: 42,
    viewMode: 'exterior',
  },
  door: {
    name: 'door',
    label: 'Front Door',
    position: [-1.15, 2.4, -6.4],
    target: [0, 2, -12],
    fov: 38,
    viewMode: 'exterior',
  },
  interior: {
    name: 'interior',
    label: 'Floor 1 Living',
    position: [0, 8, -5],
    target: [0, 2.14, -18.5],
    fov: 44,
    viewMode: 'floor1',
  },
  hearth: {
    name: 'hearth',
    label: 'Hearth & Owl',
    position: [-1, 3, -15],
    target: [-3.6, 2.6, -22],
    fov: 40,
    viewMode: 'floor1',
  },
  loft: {
    name: 'loft',
    label: 'Upstairs Loft',
    position: [4, 6.4, -14],
    target: [5.5, 5, -22],
    fov: 44,
    viewMode: 'loft',
  },
};

export const CAMERA_ORDER: CameraPresetName[] = ['hero', 'lawn', 'door', 'interior', 'hearth', 'loft'];

export interface DirectorOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  ready: Promise<void>;
  onViewModeChange: (mode: CottageViewMode, instant: boolean) => void;
  setTimeScale: (scale: number) => void;
  onPresetChange?: (preset: CameraPreset) => void;
  onBeforeAutomatedShot?: (name: string) => void;
}

export interface SceneDirector {
  controls: OrbitControls;
  goTo(name: CameraPresetName, opts?: { instant?: boolean; duration?: number }): void;
  followMode(mode: CottageViewMode): void;
  setViewMode(mode: CottageViewMode, instant?: boolean): void;
  getActivePreset(): CameraPresetName;
  getViewMode(): CottageViewMode;
  isInterior(): boolean;
  cancelTravel(): void;
  update(dt: number): void;
  dispose(): void;
}

interface ActiveTransition {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  fromFov: number;
  toFov: number;
  elapsed: number;
  duration: number;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function createSceneDirector(options: DirectorOptions): SceneDirector {
  const {
    camera,
    domElement,
    ready,
    onViewModeChange,
    setTimeScale,
    onPresetChange,
    onBeforeAutomatedShot,
  } = options;

  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.17;
  controls.rotateSpeed = 0.46;
  controls.zoomSpeed = 0.8;
  controls.enablePan = false;
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;
  controls.screenSpacePanning = false;
  controls.minDistance = 1.5;
  controls.maxDistance = 42;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.minPolarAngle = 0.18;

  let activePreset: CameraPresetName = 'hero';
  let currentMode: CottageViewMode = 'exterior';
  let transition: ActiveTransition | null = null;

  const applyOrbitBounds = (mode: CottageViewMode): void => {
    controls.maxAzimuthAngle = mode === 'exterior' ? Infinity : 0.31;
    controls.minAzimuthAngle = mode === 'exterior' ? -Infinity : -0.31;
    if (mode !== 'exterior') {
      controls.minDistance = 6.5;
      controls.maxDistance = 18;
      controls.maxPolarAngle = 1.49;
    } else {
      controls.minDistance = 4.4;
      controls.maxDistance = 42;
      controls.maxPolarAngle = Math.PI * 0.52;
    }
  };

  function responsive(p: CameraPreset): CameraPreset {
    if (camera.aspect >= 1.18) return p;
    if (p.name === 'hero') return { ...p, position: [0, 9, 17], target: [0, 3.85, -8], fov: 55 };
    if (p.name === 'interior' || p.name === 'loft') return { ...p, fov: 63 };
    return p;
  }
  const snapToPreset = (input: CameraPreset): void => {
    const preset = responsive(input);
    transition = null;
    activePreset = preset.name;
    currentMode = preset.viewMode;
    applyOrbitBounds(preset.viewMode);

    camera.position.set(...preset.position);
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();

    const prevDamping = controls.enableDamping;
    controls.enableDamping = false;
    controls.target.set(...preset.target);
    controls.update();
    controls.enableDamping = prevDamping;

    onViewModeChange(preset.viewMode, true);
    onPresetChange?.(preset);
  };

  const goTo = (name: CameraPresetName, opts?: { instant?: boolean; duration?: number }): void => {
    const preset = responsive(CAMERA_PRESETS[name]);
    if (!preset) return;

    if (opts?.instant || document.documentElement.hasAttribute('data-reduced')) {
      snapToPreset(preset);
      return;
    }

    activePreset = preset.name;
    currentMode = preset.viewMode;
    applyOrbitBounds(preset.viewMode);

    transition = {
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(...preset.position),
      fromTarget: controls.target.clone(),
      toTarget: new THREE.Vector3(...preset.target),
      fromFov: camera.fov,
      toFov: preset.fov,
      elapsed: 0,
      duration: opts?.duration ?? 1.05,
    };

    onViewModeChange(preset.viewMode, false);
    onPresetChange?.(preset);
  };

  const setViewMode = (mode: CottageViewMode, instant = false): void => {
    if (mode === 'exterior') goTo('hero', { instant });
    else if (mode === 'floor1') goTo('interior', { instant });
    else goTo('loft', { instant });
  };

  const onControlStart = (): void => {
    transition = null;
  };
  controls.addEventListener('start', onControlStart);

  const initParam = new URLSearchParams(window.location.search).get('view');
  const initialPreset =
    initParam === 'loft'
      ? CAMERA_PRESETS.loft
      : initParam === 'floor1' || initParam === 'interior'
        ? CAMERA_PRESETS.interior
        : initParam === 'hearth'
          ? CAMERA_PRESETS.hearth
          : CAMERA_PRESETS.hero;
  snapToPreset(initialPreset);

  const hookCameras: Record<
    string,
    { position: [number, number, number]; target: [number, number, number]; fov: number }
  > = {};
  for (const key of CAMERA_ORDER) {
    const p = CAMERA_PRESETS[key];
    hookCameras[key] = { position: p.position, target: p.target, fov: p.fov };
  }

  hookCameras.motion = { position: [-2.6, 2.04, 8.84], target: [-1.24, 1.05, 4.15], fov: 37 };
  installWorldTaste({
    cameras: hookCameras,
    setView: (_shot, name) => {
      if (name === 'motion') {
        snapToPreset({ ...CAMERA_PRESETS.lawn, ..._shot });
        return;
      }
      const preset = CAMERA_PRESETS[name as CameraPresetName];
      if (preset) {
        snapToPreset(preset);
      }
    },
    setTimeScale,
    beforeShot: (name) => {
      transition = null;
      onBeforeAutomatedShot?.(name);
    },
    ready,
  });

  const update = (dt: number): void => {
    if (transition) {
      transition.elapsed += dt;
      const t = Math.min(1, transition.elapsed / transition.duration);
      const k = easeInOutCubic(t);

      camera.position.lerpVectors(transition.fromPos, transition.toPos, k);
      controls.target.lerpVectors(transition.fromTarget, transition.toTarget, k);

      const nextFov = THREE.MathUtils.lerp(transition.fromFov, transition.toFov, k);
      if (Math.abs(nextFov - camera.fov) > 0.001) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }

      if (t >= 1) {
        transition = null;
      }
    }

    const minY = currentMode === 'loft' ? 3.85 : 0.45;
    if (camera.position.y < minY) {
      camera.position.y = minY;
    }

    controls.update();
  };

  const dispose = (): void => {
    controls.removeEventListener('start', onControlStart);

    controls.dispose();
  };

  return {
    controls,
    goTo,
    followMode(mode) {
      transition = null;
      currentMode = mode;
      applyOrbitBounds(mode);
      onViewModeChange(mode, document.documentElement.hasAttribute('data-reduced'));
    },
    setViewMode,
    getActivePreset: () => activePreset,
    getViewMode: () => currentMode,
    cancelTravel: onControlStart,
    isInterior: () => currentMode !== 'exterior',
    update,
    dispose,
  };
}
