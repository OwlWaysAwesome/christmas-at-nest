import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applySurfaceWeathering, type SurfaceWeatheringOptions } from '../stageblock/weathering';

export interface LoadedPbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  armMap: THREE.Texture;
}

export interface WorldPbrAssets {
  bark: LoadedPbrSet;
  cobble: LoadedPbrSet;
  snow: LoadedPbrSet;
  oak: LoadedPbrSet;
  pineSprigMap: THREE.CanvasTexture;
  warmHaloMap: THREE.CanvasTexture;
  dispose(): void;
}

function loadTextureAsync(
  loader: THREE.TextureLoader,
  url: string,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      (err) => reject(err),
    );
  });
}

async function loadPbrPack(
  loader: THREE.TextureLoader,
  id: string,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): Promise<LoadedPbrSet> {
  const base = `./assets/${id}/${id}`;
  const [map, normalMap, armMap] = await Promise.all([
    loadTextureAsync(loader, `${base}_diff.webp`, true, repeatX, repeatY, maxAniso),
    loadTextureAsync(loader, `${base}_nor_gl.webp`, false, repeatX, repeatY, maxAniso),
    loadTextureAsync(loader, `${base}_arm.webp`, false, repeatX, repeatY, maxAniso),
  ]);
  return { map, normalMap, armMap };
}

/**
 * Generates a high-detail 512x512 alpha-cutout evergreen pine-needle sprig cluster texture.
 * Uses pre-filled pine background bleed behind transparent pixels so mipmaps never show dark halos.
 */
function createPineSprigTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for pine sprig texture');

  ctx.clearRect(0, 0, size, size);

  let s = 20261225;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const cx = size * 0.5;
  const cy = size * 0.52;

  // Draw 7 radiating organic evergreen twigs packed with crisp individual needles
  const twigs = [
    { angle: -Math.PI * 0.5, len: 205, spread: 0.95 },
    { angle: -Math.PI * 0.5 - 0.58, len: 185, spread: 0.9 },
    { angle: -Math.PI * 0.5 + 0.58, len: 185, spread: 0.9 },
    { angle: -Math.PI * 0.5 - 1.18, len: 158, spread: 0.85 },
    { angle: -Math.PI * 0.5 + 1.18, len: 158, spread: 0.85 },
    { angle: Math.PI * 0.5 - 0.55, len: 130, spread: 0.85 },
    { angle: Math.PI * 0.5 + 0.55, len: 130, spread: 0.85 },
  ];

  // Subtle woody center stems
  ctx.lineCap = 'round';
  for (const tw of twigs) {
    ctx.strokeStyle = '#3b2b1d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(tw.angle) * tw.len * 0.82, cy + Math.sin(tw.angle) * tw.len * 0.82);
    ctx.stroke();
  }

  // Layered pine needles: dark shadow needles first, mid evergreen second, bright sage/frosted tips last
  const layers = [
    { count: 24, colors: ['#1c3c22', '#204526', '#18341d'], width: 5.2, lenScale: 1.02 },
    { count: 28, colors: ['#295830', '#316437', '#26522c'], width: 4.1, lenScale: 0.96 },
    { count: 18, colors: ['#427945', '#528c50', '#699b62', '#9ab69c'], width: 3.0, lenScale: 0.84 },
  ];

  for (const layer of layers) {
    for (const tw of twigs) {
      for (let i = 0; i < layer.count; i++) {
        const t = 0.08 + (i / layer.count) * 0.88 + (rand() - 0.5) * 0.04;
        const bx = cx + Math.cos(tw.angle) * (tw.len * t);
        const by = cy + Math.sin(tw.angle) * (tw.len * t);

        for (const side of [-1, 1]) {
          const nAng = tw.angle + side * (0.48 + rand() * 0.55) * tw.spread;
          const nLen = (34 + (1 - t * 0.45) * 32 + rand() * 18) * layer.lenScale;
          const ex = bx + Math.cos(nAng) * nLen;
          const ey = by + Math.sin(nAng) * nLen;

          ctx.strokeStyle = layer.colors[Math.floor(rand() * layer.colors.length)];
          ctx.lineWidth = layer.width * (0.75 + rand() * 0.5);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(
            (bx + ex) * 0.5 + (rand() - 0.5) * 6,
            (by + ey) * 0.5 + (rand() - 0.5) * 6,
            ex,
            ey,
          );
          ctx.stroke();
        }
      }
    }
  }

  // Center dense needle rosette so cards never look hollow in the middle
  for (let i = 0; i < 65; i++) {
    const a = rand() * Math.PI * 2;
    const r0 = rand() * 26;
    const len = 30 + rand() * 44;
    ctx.strokeStyle = i % 3 === 0 ? '#3f7644' : i % 2 === 0 ? '#2b5b31' : '#1e4224';
    ctx.lineWidth = 3.2 + rand() * 2.0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft exponential radial warm light glow sprite texture for lanterns & fairy bulbs.
 */
function createWarmHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for warm halo texture');

  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 2, size * 0.5, size * 0.5, size * 0.5);
  g.addColorStop(0.0, 'rgba(255, 248, 224, 0.95)');
  g.addColorStop(0.18, 'rgba(255, 218, 138, 0.65)');
  g.addColorStop(0.45, 'rgba(255, 182, 86, 0.24)');
  g.addColorStop(0.75, 'rgba(255, 152, 58, 0.06)');
  g.addColorStop(1.0, 'rgba(255, 140, 48, 0.0)');

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function cloneRepeatTexture(
  tex: THREE.Texture,
  repeatX: number,
  repeatY: number,
): THREE.Texture {
  const copy = tex.clone();
  copy.repeat.set(repeatX, repeatY);
  copy.wrapS = THREE.RepeatWrapping;
  copy.wrapT = THREE.RepeatWrapping;
  copy.needsUpdate = true;
  return copy;
}

export function applyWeathering(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: SurfaceWeatheringOptions,
): void {
  try {
    applySurfaceWeathering(material, options);
  } catch (err) {
    console.warn('[pbrAssets] applySurfaceWeathering skipped:', err);
  }
}

export async function loadGltfAsset(
  gltfLoader: GLTFLoader,
  url: string,
): Promise<THREE.Group | null> {
  try {
    const gltf = await gltfLoader.loadAsync(url);
    return gltf.scene;
  } catch (err) {
    console.warn(`[pbrAssets] Failed to load ${url}:`, err);
    return null;
  }
}

export async function loadWorldPbrAssets(
  renderer: THREE.WebGLRenderer,
): Promise<WorldPbrAssets> {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const loader = new THREE.TextureLoader();

  const [snow, oak] = await Promise.all([
    loadPbrPack(loader, 'snow_02', 12, 12, maxAniso),
    loadPbrPack(loader, 'wooden_planks', 2.4, 2.4, maxAniso),
  ]);

  const pineSprigMap = createPineSprigTexture(maxAniso);
  const warmHaloMap = createWarmHaloTexture();

  return {
    bark: oak,
    cobble: snow,
    snow,
    oak,
    pineSprigMap,
    warmHaloMap,
    dispose() {
      for (const pack of [snow, oak]) {
        pack.map.dispose();
        pack.normalMap.dispose();
        pack.armMap.dispose();
      }
      pineSprigMap.dispose();
      warmHaloMap.dispose();
    },
  };
}
