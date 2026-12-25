import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createStage } from '../stageblock/stage';
import { attachDirectorLens } from '../stageblock/lens';
import { createSpringFairy } from './springFairy';

function createStudioBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // Crisp character-turntable studio spotlight backdrop: luminous center behind the fairy
  // fading gracefully to rich slate-charcoal studio corners (high visual contrast & clean dynamic range!)
  const grad = ctx.createRadialGradient(256, 215, 36, 256, 255, 360);
  grad.addColorStop(0.0, '#eef1f5');
  grad.addColorStop(0.42, '#cfd5de');
  grad.addColorStop(0.76, '#7a8394');
  grad.addColorStop(1.0, '#363c48');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export async function runFairyShowcase(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const angle = params.get('angle') ?? 'front';

  const stage = createStage({
    container: document.body,
    fov: 32,
    near: 0.05,
    far: 80,
    exposure: 1.03,
    quality: 'balanced',
    maxDpr: 1.5,
    adaptiveQuality: false,
    msaaSamples: 4,
    gtao: false,
    bloom: false,
    optical: {
      grain: 0,
      vignette: 0.08,
      chroma: 0,
      saturation: 1.08,
      vibrance: 0.12,
      contrast: 1.08,
      warmth: 0.02,
    },
    ktx2TranscoderPath: './basis/',
    shadows: true,
  });

  const { scene, renderer, camera } = stage;

  scene.background = createStudioBackdropTexture();

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight('#f6f8fc', '#94908a', 0.36);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#fff2dd', 2.65);
  keyLight.position.set(2.2, 3.5, 3.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.6;
  keyLight.shadow.camera.far = 10;
  keyLight.shadow.camera.left = -1.1;
  keyLight.shadow.camera.right = 1.1;
  keyLight.shadow.camera.top = 1.85;
  keyLight.shadow.camera.bottom = -0.2;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.015;
  keyLight.shadow.radius = 2.5;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#cfe0ff', 0.40);
  fillLight.position.set(-2.8, 1.8, 1.8);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#fff6df', 1.15);
  rimLight.position.set(-0.7, 2.5, -3.0);
  scene.add(rimLight);

  // Subtle grounded shadow-catching studio floor at y = 0.000
  const floorGeo = new THREE.CircleGeometry(6, 48);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.ShadowMaterial({ color: '#242832', opacity: 0.25 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.name = 'StudioFloor';
  floor.position.y = 0.0;
  floor.receiveShadow = true;
  floor.userData.stageblock = { role: 'terrain', allowOverlap: true, allowFloat: true };
  scene.add(floor);

  const fairy = await createSpringFairy(renderer);
  fairy.root.userData.stageblock = { role: 'hero', allowOverlap: true, allowFloat: false };
  scene.add(fairy.root);

  (window as unknown as Record<string, unknown>).__fairyStats = fairy.stats;
  (window as unknown as Record<string, unknown>).__exportFairyGlbBase64 = async (): Promise<string> => {
    const exporter = new GLTFExporter();
    const buf = await exporter.parseAsync(fairy.root, { binary: true });
    const bytes = new Uint8Array(buf as ArrayBuffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  };

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.45;
  controls.maxDistance = 6.5;

  if (angle === 'back') {
    camera.position.set(0.0, 0.86, -3.20);
    controls.target.set(0.0, 0.82, 0.0);
  } else if (angle === 'side') {
    camera.position.set(3.45, 0.86, 0.0);
    controls.target.set(0.0, 0.82, 0.0);
  } else if (angle === 'face') {
    camera.position.set(0.0, 1.32, 0.82);
    controls.target.set(0.0, 1.32, 0.0);
  } else if (angle === 'dress') {
    camera.position.set(0.28, 0.86, 1.15);
    controls.target.set(0.0, 0.82, 0.0);
  } else {
    camera.position.set(0.0, 0.84, 3.15);
    controls.target.set(0.0, 0.81, 0.0);
  }
  controls.update();

  attachDirectorLens(stage, {
    heroRoot: fairy.root,
    framingMode: 'object',
    referenceImageUrl: './.stageblock/fairy-reference.png',
  });

  if (window.__stageblock?.setView) {
    const origSetView = window.__stageblock.setView;
    window.__stageblock.setView = (pos, target, opts) => {
      controls.target.set(target[0], target[1], target[2]);
      origSetView(pos, target, opts);
      controls.update();
    };
  }

  stage.onTick(() => {
    controls.update();
  });

  stage.renderHero();
  stage.start();
}
