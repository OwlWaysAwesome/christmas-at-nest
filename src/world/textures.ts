import * as THREE from 'three';
import type { CottageTextures, PbrTextureSet } from './types';

export interface InternalTextureSet extends PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface ExtraExteriorTextures {
  riverStone: InternalTextureSet;
  timberFrame: InternalTextureSet;
  roofShingles: InternalTextureSet;
  evergreen: InternalTextureSet;
  frostedGlass: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
}

const extraTextureRegistry = new WeakMap<CottageTextures, ExtraExteriorTextures>();

// Deterministic seeded PRNG (Mulberry32)
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable 2D value noise
function makeTileableNoise(gridSize: number, seed: number): (u: number, v: number) => number {
  const rand = mulberry32(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  const at = (x: number, y: number): number => {
    const gx = ((x % gridSize) + gridSize) % gridSize;
    const gy = ((y % gridSize) + gridSize) % gridSize;
    return grid[gy * gridSize + gx];
  };

  return (u: number, v: number): number => {
    const x = (((u % 1) + 1) % 1) * gridSize;
    const y = (((v % 1) + 1) % 1) * gridSize;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = at(x0, y0);
    const n10 = at(x0 + 1, y0);
    const n01 = at(x0, y0 + 1);
    const n11 = at(x0 + 1, y0 + 1);
    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };
}

function makeTileableFbm(baseGrid: number, octaves: number, seed: number): (u: number, v: number) => number {
  const layers: Array<(u: number, v: number) => number> = [];
  for (let i = 0; i < octaves; i++) {
    layers.push(makeTileableNoise(baseGrid * (1 << i), seed + i * 97));
  }
  return (u: number, v: number): number => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (let i = 0; i < layers.length; i++) {
      sum += layers[i](u, v) * amp;
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural textures');
  }
  return [canvas, ctx];
}

function finishTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Hand-laid warm river cobblestone masonry for cottage wall backing & mortar joints.
 */
function createCobbleWallTextures(maxAniso: number): InternalTextureSet {
  const size = 512;
  const [cCol, ctxCol] = createCanvas(size);
  const [cBmp, ctxBmp] = createCanvas(size);
  const [cRgh, ctxRgh] = createCanvas(size);

  const rand = mulberry32(1017);
  const grain = makeTileableFbm(16, 4, 2021);

  // Warm medium-dark taupe mortar base (NEVER pure black!)
  ctxCol.fillStyle = '#4c423a';
  ctxCol.fillRect(0, 0, size, size);
  ctxBmp.fillStyle = '#242424';
  ctxBmp.fillRect(0, 0, size, size);
  ctxRgh.fillStyle = '#f0f0f0'; // matte rough mortar (~0.94)
  ctxRgh.fillRect(0, 0, size, size);

  // Tightly packed horizontal courses of pillowy rounded-rectangle river stones
  const rows = 8;
  const rowH = size / rows;
  const palettes: Array<[number, number, number]> = [
    [186, 172, 156], // warm light limestone
    [168, 155, 141], // warm river taupe
    [198, 184, 166], // bright cream cobble
    [152, 141, 130], // weathered grey-brown
    [176, 158, 138], // warm ochre sandstone
    [160, 150, 140], // soft stone grey
  ];

  for (let r = 0; r < rows; r++) {
    const cyBase = (r + 0.5) * rowH;
    const cols = 5 + (r % 2);
    const avgW = size / cols;
    let xCursor = (r % 2 === 0 ? 0 : avgW * 0.48) + (rand() - 0.5) * 6;

    for (let c = 0; c < cols; c++) {
      const w = avgW * (0.9 + rand() * 0.14);
      const h = rowH * (0.86 + rand() * 0.1);
      const cx = (xCursor + avgW * 0.5) % size;
      const cy = cyBase + (rand() - 0.5) * rowH * 0.06;
      xCursor += avgW;

      const pal = palettes[Math.floor(rand() * palettes.length)];
      const shade = 0.88 + rand() * 0.22;
      const sr = clampByte(pal[0] * shade);
      const sg = clampByte(pal[1] * shade);
      const sb = clampByte(pal[2] * shade);
      const rot = (rand() - 0.5) * 0.06;
      const roughVal = clampByte((0.66 + rand() * 0.18) * 255);

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = cx + ox;
          const py = cy + oy;
          if (px + w < -8 || px - w > size + 8 || py + h < -8 || py - h > size + 8) continue;

          const drawRoundedStone = (ctx: CanvasRenderingContext2D) => {
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(rot);
            ctx.beginPath();
            const rx = w * 0.46;
            const ry = h * 0.44;
            const steps = 20;
            // Superellipse (p = 2.8) for plump hand-laid river cobble silhouette (not diamonds!)
            for (let k = 0; k <= steps; k++) {
              const ang = (k / steps) * Math.PI * 2;
              const ca = Math.cos(ang);
              const sa = Math.sin(ang);
              const ex = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72) * rx;
              const ey = Math.sign(sa) * Math.pow(Math.abs(sa), 0.72) * ry;
              if (k === 0) ctx.moveTo(ex, ey);
              else ctx.lineTo(ex, ey);
            }
            ctx.closePath();
            ctx.restore();
          };

          drawRoundedStone(ctxCol);
          const gCol = ctxCol.createRadialGradient(
            px - w * 0.08,
            py - h * 0.1,
            w * 0.08,
            px,
            py,
            Math.max(w, h) * 0.56
          );
          gCol.addColorStop(0, `rgb(${clampByte(sr * 1.12)},${clampByte(sg * 1.11)},${clampByte(sb * 1.1)})`);
          gCol.addColorStop(0.74, `rgb(${sr},${sg},${sb})`);
          gCol.addColorStop(1, `rgb(${clampByte(sr * 0.64)},${clampByte(sg * 0.62)},${clampByte(sb * 0.6)})`);
          ctxCol.fillStyle = gCol;
          ctxCol.fill();

          drawRoundedStone(ctxBmp);
          const gBmp = ctxBmp.createRadialGradient(px, py, w * 0.06, px, py, Math.max(w, h) * 0.56);
          gBmp.addColorStop(0, '#f2f2f2');
          gBmp.addColorStop(0.78, '#c2c2c2');
          gBmp.addColorStop(1, '#444444');
          ctxBmp.fillStyle = gBmp;
          ctxBmp.fill();

          drawRoundedStone(ctxRgh);
          ctxRgh.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
          ctxRgh.fill();
        }
      }
    }
  }

  // Layer fine stone mineral micro-grain & subtle frost specks
  const imgCol = ctxCol.getImageData(0, 0, size, size);
  const imgBmp = ctxBmp.getImageData(0, 0, size, size);
  const imgRgh = ctxRgh.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g = grain(x / size, y / size);
      const delta = (g - 0.5) * 34;
      imgCol.data[idx] = clampByte(imgCol.data[idx] + delta);
      imgCol.data[idx + 1] = clampByte(imgCol.data[idx + 1] + delta * 0.96);
      imgCol.data[idx + 2] = clampByte(imgCol.data[idx + 2] + delta * 0.92);

      const bDelta = (g - 0.5) * 28;
      imgBmp.data[idx] = clampByte(imgBmp.data[idx] + bDelta);
      imgBmp.data[idx + 1] = imgBmp.data[idx];
      imgBmp.data[idx + 2] = imgBmp.data[idx];

      const rDelta = (0.5 - g) * 26;
      imgRgh.data[idx] = clampByte(imgRgh.data[idx] + rDelta);
      imgRgh.data[idx + 1] = imgRgh.data[idx];
      imgRgh.data[idx + 2] = imgRgh.data[idx];
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  ctxRgh.putImageData(imgRgh, 0, 0);

  const map = finishTexture(cCol, true, 2, 1.4, maxAniso);
  const bumpMap = finishTexture(cBmp, false, 2, 1.4, maxAniso);
  const roughnessMap = finishTexture(cRgh, false, 2, 1.4, maxAniso);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Tactile river-stone micro-grain texture for individual 3D instanced cobblestones,
 * arch voussoirs, chimney stones, and flagstone steps.
 */
function createRiverStoneTextures(maxAniso: number): InternalTextureSet {
  const size = 256;
  const [cCol, ctxCol] = createCanvas(size);
  const [cBmp, ctxBmp] = createCanvas(size);
  const [cRgh, ctxRgh] = createCanvas(size);

  const fbmCoarse = makeTileableFbm(6, 4, 3101);
  const fbmFine = makeTileableFbm(18, 3, 3209);

  const imgCol = ctxCol.createImageData(size, size);
  const imgBmp = ctxBmp.createImageData(size, size);
  const imgRgh = ctxRgh.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const c = fbmCoarse(u, v);
      const f = fbmFine(u, v);
      const idx = (y * size + x) * 4;

      // Neutral warm-white base so per-instance color tints cleanly
      const base = 188 + (c - 0.5) * 48 + (f - 0.5) * 28;
      // Subtle mineral speckles
      const speck = f > 0.78 ? 16 : f < 0.22 ? -22 : 0;
      imgCol.data[idx] = clampByte(base + speck + 4);
      imgCol.data[idx + 1] = clampByte(base + speck + 1);
      imgCol.data[idx + 2] = clampByte(base + speck - 4);
      imgCol.data[idx + 3] = 255;

      const bmp = clampByte(128 + (c - 0.5) * 95 + (f - 0.5) * 75);
      imgBmp.data[idx] = bmp;
      imgBmp.data[idx + 1] = bmp;
      imgBmp.data[idx + 2] = bmp;
      imgBmp.data[idx + 3] = 255;

      // Varied wet-to-dry weathered river stone roughness (0.55..0.88)
      const rgh = clampByte((0.72 + (0.5 - c) * 0.22 + (0.5 - f) * 0.14) * 255);
      imgRgh.data[idx] = rgh;
      imgRgh.data[idx + 1] = rgh;
      imgRgh.data[idx + 2] = rgh;
      imgRgh.data[idx + 3] = 255;
    }
  }

  ctxCol.putImageData(imgCol, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  ctxRgh.putImageData(imgRgh, 0, 0);

  const map = finishTexture(cCol, true, 1, 1, maxAniso);
  const bumpMap = finishTexture(cBmp, false, 1, 1, maxAniso);
  const roughnessMap = finishTexture(cRgh, false, 1, 1, maxAniso);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Weathered honey-oak vertical planks for the arched storybook front door & woodwork.
 */
function createOakPlankTextures(
  planks = 6,
  warmTint: [number, number, number] = [148, 96, 54],
  maxAniso = 4
): InternalTextureSet {
  const size = 512;
  const [cCol, ctxCol] = createCanvas(size);
  const [cBmp, ctxBmp] = createCanvas(size);
  const [cRgh, ctxRgh] = createCanvas(size);

  const rand = mulberry32(4109 + planks * 31);
  const grainNoise = makeTileableFbm(12, 4, 4219 + planks * 17);
  const fineGrain = makeTileableFbm(32, 3, 4391 + planks * 13);

  const plankShades: number[] = [];
  const plankOffsets: number[] = [];
  for (let i = 0; i < planks; i++) {
    plankShades.push(0.88 + rand() * 0.24);
    plankOffsets.push(rand());
  }

  const imgCol = ctxCol.createImageData(size, size);
  const imgBmp = ctxBmp.createImageData(size, size);
  const imgRgh = ctxRgh.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const pFloat = u * planks;
      const pIdx = Math.min(planks - 1, Math.floor(pFloat));
      const pLocal = pFloat - pIdx; // 0..1 across plank

      const seamDist = Math.min(pLocal, 1 - pLocal);
      const seamMask = Math.min(1, seamDist / 0.045); // dark bevel seam at plank edges
      const bevel = seamMask * seamMask * (3 - 2 * seamMask);

      const uWarp = u * 3.8 + plankOffsets[pIdx];
      const vWarp = v * 0.55 + plankOffsets[pIdx] * 0.7;
      const g1 = grainNoise(uWarp, vWarp);
      const g2 = fineGrain(u * 8.0 + plankOffsets[pIdx], v * 0.85);
      const rings = Math.sin((uWarp * 10.5 + g1 * 4.5) * Math.PI) * 0.5 + 0.5;

      const shade = plankShades[pIdx] * (0.84 + rings * 0.16 + (g2 - 0.5) * 0.14);
      const edgeDark = 0.36 + 0.64 * bevel;

      const idx = (y * size + x) * 4;
      imgCol.data[idx] = clampByte(warmTint[0] * shade * edgeDark);
      imgCol.data[idx + 1] = clampByte(warmTint[1] * shade * edgeDark);
      imgCol.data[idx + 2] = clampByte(warmTint[2] * shade * edgeDark);
      imgCol.data[idx + 3] = 255;

      const bmp = clampByte((bevel * 165 + rings * 42 + g2 * 36));
      imgBmp.data[idx] = bmp;
      imgBmp.data[idx + 1] = bmp;
      imgBmp.data[idx + 2] = bmp;
      imgBmp.data[idx + 3] = 255;

      // Satin weathered oak (0.62..0.82), rougher in seams (0.95)
      const rgh = clampByte((0.64 + (1 - bevel) * 0.3 + (1 - rings) * 0.14 + (0.5 - g2) * 0.1) * 255);
      imgRgh.data[idx] = rgh;
      imgRgh.data[idx + 1] = rgh;
      imgRgh.data[idx + 2] = rgh;
      imgRgh.data[idx + 3] = 255;
    }
  }

  ctxCol.putImageData(imgCol, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  ctxRgh.putImageData(imgRgh, 0, 0);

  const map = finishTexture(cCol, true, 1, 1, maxAniso);
  const bumpMap = finishTexture(cBmp, false, 1, 1, maxAniso);
  const roughnessMap = finishTexture(cRgh, false, 1, 1, maxAniso);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Hand-split dark cedar/slate roof shingles (peeks out at eaves & roof underside).
 */
function createRoofShingleTextures(maxAniso: number): InternalTextureSet {
  const size = 512;
  const [cCol, ctxCol] = createCanvas(size);
  const [cBmp, ctxBmp] = createCanvas(size);
  const [cRgh, ctxRgh] = createCanvas(size);

  const rand = mulberry32(5501);
  const grain = makeTileableFbm(16, 4, 5623);

  ctxCol.fillStyle = '#3a2b22';
  ctxCol.fillRect(0, 0, size, size);
  ctxBmp.fillStyle = '#202020';
  ctxBmp.fillRect(0, 0, size, size);
  ctxRgh.fillStyle = '#d8d8d8';
  ctxRgh.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const xOff = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + xOff;
      const y = r * rowH;
      const tone = 0.78 + rand() * 0.34;
      const rr = clampByte(96 * tone);
      const gg = clampByte(70 * tone);
      const bb = clampByte(54 * tone);

      const grad = ctxCol.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, `rgb(${clampByte(rr * 0.65)},${clampByte(gg * 0.65)},${clampByte(bb * 0.65)})`);
      grad.addColorStop(0.25, `rgb(${rr},${gg},${bb})`);
      grad.addColorStop(0.95, `rgb(${clampByte(rr * 1.15)},${clampByte(gg * 1.12)},${clampByte(bb * 1.08)})`);
      grad.addColorStop(1, '#1e1612');

      ctxCol.fillStyle = grad;
      ctxCol.fillRect(x + 1, y, colW - 2, rowH);

      const bGrad = ctxBmp.createLinearGradient(x, y, x, y + rowH);
      bGrad.addColorStop(0, '#383838');
      bGrad.addColorStop(0.85, '#dcdcdc');
      bGrad.addColorStop(1, '#181818');
      ctxBmp.fillStyle = bGrad;
      ctxBmp.fillRect(x + 1, y, colW - 2, rowH);

      const rVal = clampByte((0.72 + rand() * 0.18) * 255);
      ctxRgh.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      ctxRgh.fillRect(x + 1, y, colW - 2, rowH);
    }
  }

  const imgCol = ctxCol.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const g = (grain(x / size, y / size) - 0.5) * 24;
      imgCol.data[idx] = clampByte(imgCol.data[idx] + g);
      imgCol.data[idx + 1] = clampByte(imgCol.data[idx + 1] + g * 0.9);
      imgCol.data[idx + 2] = clampByte(imgCol.data[idx + 2] + g * 0.85);
    }
  }
  ctxCol.putImageData(imgCol, 0, 0);

  const map = finishTexture(cCol, true, 3, 2, maxAniso);
  const bumpMap = finishTexture(cBmp, false, 3, 2, maxAniso);
  const roughnessMap = finishTexture(cRgh, false, 3, 2, maxAniso);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Rich, deeply furrowed warm brown storybook tree bark (matching ref_13s.jpg).
 */
function createGnarledBarkTextures(maxAniso: number): InternalTextureSet {
  const size = 512;
  const [cCol, ctxCol] = createCanvas(size);
  const [cBmp, ctxBmp] = createCanvas(size);
  const [cRgh, ctxRgh] = createCanvas(size);

  const ridgeNoise = makeTileableFbm(8, 4, 6101);
  const detailNoise = makeTileableFbm(24, 3, 6221);

  const imgCol = ctxCol.createImageData(size, size);
  const imgBmp = ctxBmp.createImageData(size, size);
  const imgRgh = ctxRgh.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      // Flowing vertical/slightly helical bark furrows
      const warp = ridgeNoise(u * 2.0, v * 1.0) * 0.22;
      const furrow = Math.sin((u * 16.0 + warp * 12.0 + v * 1.0) * Math.PI * 2);
      const ridge = Math.pow(furrow * 0.5 + 0.5, 0.72);
      const det = detailNoise(u * 4.0, v * 2.0);
      const height = Math.max(0, Math.min(1, ridge * 0.78 + det * 0.22));

      // Warm golden chestnut-brown ridges, rich medium-dark umber furrows (matching ref_13s.jpg, NEVER black!)
      const r = 92 + height * 114 + (det - 0.5) * 18;
      const g = 60 + height * 76 + (det - 0.5) * 14;
      const b = 36 + height * 46 + (det - 0.5) * 10;

      const idx = (y * size + x) * 4;
      imgCol.data[idx] = clampByte(r);
      imgCol.data[idx + 1] = clampByte(g);
      imgCol.data[idx + 2] = clampByte(b);
      imgCol.data[idx + 3] = 255;

      const bmp = clampByte(height * 255);
      imgBmp.data[idx] = bmp;
      imgBmp.data[idx + 1] = bmp;
      imgBmp.data[idx + 2] = bmp;
      imgBmp.data[idx + 3] = 255;

      // Furrows matte (0.94), raised warm bark ridges slightly satin (0.72)
      const rgh = clampByte((0.94 - height * 0.22) * 255);
      imgRgh.data[idx] = rgh;
      imgRgh.data[idx + 1] = rgh;
      imgRgh.data[idx + 2] = rgh;
      imgRgh.data[idx + 3] = 255;
    }
  }

  ctxCol.putImageData(imgCol, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  ctxRgh.putImageData(imgRgh, 0, 0);

  const map = finishTexture(cCol, true, 2, 3, maxAniso);
  const bumpMap = finishTexture(cBmp, false, 2, 3, maxAniso);
  const roughnessMap = finishTexture(cRgh, false, 2, 3, maxAniso);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Powdery snow with organic micro-grain, soft cool-blue trough shading, and subtle crystal sparkles.
 */
function createSnowTextures(repeatX: number, repeatY: number, seedOffset: number, maxAniso: number): InternalTextureSet {
  const size = 256;
  const [cCol, ctxCol] = createCanvas(size);
  const [cBmp, ctxBmp] = createCanvas(size);
  const [cRgh, ctxRgh] = createCanvas(size);

  const drift = makeTileableFbm(6, 4, 7103 + seedOffset);
  const micro = makeTileableFbm(28, 3, 7219 + seedOffset);
  const rand = mulberry32(7333 + seedOffset);

  const imgCol = ctxCol.createImageData(size, size);
  const imgBmp = ctxBmp.createImageData(size, size);
  const imgRgh = ctxRgh.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const d = drift(u, v);
      const m = micro(u, v);
      const sparkle = rand() > 0.985;

      // Soft off-white snow (never clipped pure #ffffff; subtle cool tint in hollows)
      const lum = 224 + (d - 0.5) * 18 + (m - 0.5) * 10;
      const idx = (y * size + x) * 4;
      imgCol.data[idx] = clampByte(lum - (1 - d) * 6);
      imgCol.data[idx + 1] = clampByte(lum - (1 - d) * 2);
      imgCol.data[idx + 2] = clampByte(lum + 5);
      imgCol.data[idx + 3] = 255;

      const bmp = clampByte(128 + (d - 0.5) * 90 + (m - 0.5) * 55);
      imgBmp.data[idx] = bmp;
      imgBmp.data[idx + 1] = bmp;
      imgBmp.data[idx + 2] = bmp;
      imgBmp.data[idx + 3] = 255;

      // Powdery matte snow (0.82..0.92) with crisp glinting ice crystal specks (0.28)
      const rgh = sparkle ? 72 : clampByte((0.84 + (0.5 - m) * 0.14) * 255);
      imgRgh.data[idx] = rgh;
      imgRgh.data[idx + 1] = rgh;
      imgRgh.data[idx + 2] = rgh;
      imgRgh.data[idx + 3] = 255;
    }
  }

  ctxCol.putImageData(imgCol, 0, 0);
  ctxBmp.putImageData(imgBmp, 0, 0);
  ctxRgh.putImageData(imgRgh, 0, 0);

  const map = finishTexture(cCol, true, repeatX, repeatY, maxAniso);
  const bumpMap = finishTexture(cBmp, false, repeatX, repeatY, maxAniso);
  const roughnessMap = finishTexture(cRgh, false, repeatX, repeatY, maxAniso);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Multi-tone evergreen pine needle cluster texture for bushes, wreath, and winter tree canopy.
 */
function createEvergreenTextures(maxAniso: number): InternalTextureSet {
  const size = 256;
  const [cCol, ctxCol] = createCanvas(size);
  const [cBmp, ctxBmp] = createCanvas(size);
  const [cRgh, ctxRgh] = createCanvas(size);

  const rand = mulberry32(8111);

  // Rich mid-dark pine green base (avoid crushing to black under twilight!)
  ctxCol.fillStyle = '#2d5736';
  ctxCol.fillRect(0, 0, size, size);
  ctxBmp.fillStyle = '#383838';
  ctxBmp.fillRect(0, 0, size, size);
  ctxRgh.fillStyle = '#dcdcdc';
  ctxRgh.fillRect(0, 0, size, size);

  const greens = ['#35663e', '#407847', '#4d8a52', '#5b995e', '#2f5c37', '#6da368'];

  // Paint dense overlapping pine needles with soft frost-kissed tips
  for (let i = 0; i < 2000; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 7 + rand() * 14;
    const w = 1.4 + rand() * 1.8;
    const col = greens[Math.floor(rand() * greens.length)];
    const bright = 75 + Math.floor(rand() * 155);

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -20 || px > size + 20 || py < -20 || py > size + 20) continue;

        ctxCol.strokeStyle = col;
        ctxCol.lineWidth = w;
        ctxCol.lineCap = 'round';
        ctxCol.beginPath();
        ctxCol.moveTo(px, py);
        ctxCol.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
        ctxCol.stroke();

        ctxBmp.strokeStyle = `rgb(${bright},${bright},${bright})`;
        ctxBmp.lineWidth = w;
        ctxBmp.beginPath();
        ctxBmp.moveTo(px, py);
        ctxBmp.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
        ctxBmp.stroke();

        const rv = 155 + Math.floor(rand() * 75);
        ctxRgh.strokeStyle = `rgb(${rv},${rv},${rv})`;
        ctxRgh.lineWidth = w;
        ctxRgh.beginPath();
        ctxRgh.moveTo(px, py);
        ctxRgh.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
        ctxRgh.stroke();
      }
    }
  }

  // Subtle frost dusting on select needle tips
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctxCol.fillStyle = 'rgba(218, 232, 245, 0.28)';
    ctxCol.beginPath();
    ctxCol.arc(x, y, 1.2 + rand() * 2.0, 0, Math.PI * 2);
    ctxCol.fill();
  }

  const map = finishTexture(cCol, true, 2, 2, maxAniso);
  const bumpMap = finishTexture(cBmp, false, 2, 2, maxAniso);
  const roughnessMap = finishTexture(cRgh, false, 2, 2, maxAniso);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Warm frosted glowing window pane texture with delicate icy frost framing the edges.
 */
function createFrostedGlassTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const fbm = makeTileableFbm(10, 4, 9103);

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.52, size * 0.08, size * 0.5, size * 0.5, size * 0.68);
  grad.addColorStop(0, '#fff4cf');
  grad.addColorStop(0.55, '#ffd78c');
  grad.addColorStop(1, '#d6974f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; // 0 center .. 1 edge
      const frost = Math.max(0, edge - 0.62) / 0.38;
      const n = fbm(u * 2.5, v * 2.5);
      const crystal = Math.max(0, Math.min(1, frost * (0.55 + n * 0.8)));

      const idx = (y * size + x) * 4;
      img.data[idx] = clampByte(img.data[idx] * (1 - crystal * 0.12) + 235 * crystal * 0.12);
      img.data[idx + 1] = clampByte(img.data[idx + 1] * (1 - crystal * 0.1) + 242 * crystal * 0.1);
      img.data[idx + 2] = clampByte(img.data[idx + 2] * (1 - crystal * 0.18) + 252 * crystal * 0.18);
    }
  }
  ctx.putImageData(img, 0, 0);

  return finishTexture(canvas, true, 1, 1);
}

/**
 * Soft radial feather sprite for rising chimney smoke wisps.
 */
function createSmokePuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = createCanvas(size);
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.04, size * 0.5, size * 0.5, size * 0.48);
  grad.addColorStop(0, 'rgba(220, 232, 248, 0.72)');
  grad.addColorStop(0.45, 'rgba(195, 212, 234, 0.36)');
  grad.addColorStop(1, 'rgba(175, 196, 224, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getExtraTextures(textures: CottageTextures): ExtraExteriorTextures {
  const existing = extraTextureRegistry.get(textures);
  if (existing) return existing;
  const created: ExtraExteriorTextures = {
    riverStone: createRiverStoneTextures(4),
    timberFrame: createOakPlankTextures(3, [120, 74, 42], 4),
    roofShingles: createRoofShingleTextures(4),
    evergreen: createEvergreenTextures(4),
    frostedGlass: createFrostedGlassTexture(),
    smokePuff: createSmokePuffTexture(),
  };
  extraTextureRegistry.set(textures, created);
  return created;
}

export function createCottageTextures(renderer: THREE.WebGLRenderer): CottageTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const cobblestone = createCobbleWallTextures(maxAniso);
  const oakWood = createOakPlankTextures(6, [186, 128, 76], maxAniso);
  const snowRoof = createSnowTextures(3, 2, 0, maxAniso);
  const bark = createGnarledBarkTextures(maxAniso);
  const snowGround = createSnowTextures(8, 8, 517, maxAniso);

  const extra: ExtraExteriorTextures = {
    riverStone: createRiverStoneTextures(maxAniso),
    timberFrame: createOakPlankTextures(3, [148, 94, 54], maxAniso),
    roofShingles: createRoofShingleTextures(maxAniso),
    evergreen: createEvergreenTextures(maxAniso),
    frostedGlass: createFrostedGlassTexture(),
    smokePuff: createSmokePuffTexture(),
  };

  const bundle: CottageTextures = {
    cobblestone,
    oakWood,
    snowRoof,
    bark,
    snowGround,
    dispose: () => {
      cobblestone.dispose();
      oakWood.dispose();
      snowRoof.dispose();
      bark.dispose();
      snowGround.dispose();
      extra.riverStone.dispose();
      extra.timberFrame.dispose();
      extra.roofShingles.dispose();
      extra.evergreen.dispose();
      extra.frostedGlass.dispose();
      extra.smokePuff.dispose();
    },
  };

  extraTextureRegistry.set(bundle, extra);
  return bundle;
}
