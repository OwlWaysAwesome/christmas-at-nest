import * as THREE from 'three';
import {
  WORLD_LAYOUT,
  type CottageInteriorModule,
  type FriendAnchor,
  type WorldBuildContext,
} from './types';
import { createMiniatureOwl, type MiniatureOwlHandle, type OwlAnimationName } from '../owl';
import { applyWeathering, cloneRepeatTexture, loadGltfAsset } from './pbrAssets';

// Deterministic PRNG so interior craftsmanship is 100% reproducible across renders
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface ProceduralMaps {
  oakFloorColor: THREE.CanvasTexture;
  oakFloorBump: THREE.CanvasTexture;
  oakFloorRough: THREE.CanvasTexture;
  warmTimberColor: THREE.CanvasTexture;
  warmTimberBump: THREE.CanvasTexture;
  plasterColor: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  rugColor: THREE.CanvasTexture;
  rugBump: THREE.CanvasTexture;
  fabricGreenColor: THREE.CanvasTexture;
  fabricGreenBump: THREE.CanvasTexture;
  knitBump: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  plaidPillowColor: THREE.CanvasTexture;
  knitCreamColor: THREE.CanvasTexture;
  steamWispTex: THREE.CanvasTexture;
  giftWraps: THREE.CanvasTexture[];
  all: THREE.Texture[];
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for procedural cottage interior textures');
  return [c, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function buildInteriorTextures(renderer: THREE.WebGLRenderer): ProceduralMaps {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const rng = createRng(12252026);
  const all: THREE.Texture[] = [];

  const register = (t: THREE.CanvasTexture): THREE.CanvasTexture => {
    all.push(t);
    return t;
  };

  // 1. Honey-oak floorboards (albedo + bump + roughness)
  const [floorC, fCtx] = makeCanvas(512, 512);
  const [floorBC, fbCtx] = makeCanvas(512, 512);
  const [floorRC, frCtx] = makeCanvas(512, 512);

  fCtx.fillStyle = '#8b572f';
  fCtx.fillRect(0, 0, 512, 512);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 512, 512);
  frCtx.fillStyle = '#787878';
  frCtx.fillRect(0, 0, 512, 512);

  const plankRows = 8;
  const plankH = 512 / plankRows;
  for (let row = 0; row < plankRows; row++) {
    const y0 = row * plankH;
    const joints = [0, Math.floor(140 + rng() * 120), Math.floor(340 + rng() * 110), 512];
    for (let j = 0; j < joints.length - 1; j++) {
      const x0 = joints[j];
      const w = joints[j + 1] - x0;
      const tone = rng();
      const r = Math.floor(144 + tone * 34);
      const g = Math.floor(89 + tone * 26);
      const b = Math.floor(46 + tone * 16);
      fCtx.fillStyle = `rgb(${r},${g},${b})`;
      fCtx.fillRect(x0 + 1, y0 + 1, w - 2, plankH - 2);

      const roughVal = Math.floor(96 + rng() * 44);
      frCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      frCtx.fillRect(x0 + 1, y0 + 1, w - 2, plankH - 2);

      fbCtx.fillStyle = `rgb(${Math.floor(132 + rng() * 20)},${Math.floor(132 + rng() * 20)},${Math.floor(132 + rng() * 20)})`;
      fbCtx.fillRect(x0 + 1, y0 + 1, w - 2, plankH - 2);

      // Fine horizontal wood grain streaks
      for (let s = 0; s < 24; s++) {
        const sy = y0 + 2 + rng() * (plankH - 4);
        const alpha = 0.07 + rng() * 0.14;
        const dark = rng() > 0.35;
        fCtx.strokeStyle = dark ? `rgba(58,31,12,${alpha})` : `rgba(214,162,102,${alpha * 0.7})`;
        fCtx.lineWidth = 0.8 + rng() * 1.6;
        fCtx.beginPath();
        fCtx.moveTo(x0 + 2, sy);
        fCtx.bezierCurveTo(
          x0 + w * 0.33,
          sy + (rng() - 0.5) * 4,
          x0 + w * 0.66,
          sy + (rng() - 0.5) * 4,
          x0 + w - 2,
          sy + (rng() - 0.5) * 2,
        );
        fCtx.stroke();

        fbCtx.strokeStyle = dark ? 'rgba(80,80,80,0.22)' : 'rgba(175,175,175,0.18)';
        fbCtx.lineWidth = 1;
        fbCtx.beginPath();
        fbCtx.moveTo(x0 + 2, sy);
        fbCtx.lineTo(x0 + w - 2, sy);
        fbCtx.stroke();
      }

      // Occasional warm oak knot
      if (rng() > 0.65) {
        const kx = x0 + 18 + rng() * Math.max(8, w - 36);
        const ky = y0 + 12 + rng() * (plankH - 24);
        const kr = 4 + rng() * 5;
        fCtx.fillStyle = 'rgba(64,34,14,0.45)';
        fCtx.beginPath();
        fCtx.ellipse(kx, ky, kr * 1.8, kr * 0.85, 0, 0, Math.PI * 2);
        fCtx.fill();
      }

      // Plank seams (dark groove in color & bump, higher roughness)
      fCtx.strokeStyle = 'rgba(38,20,9,0.78)';
      fCtx.lineWidth = 2;
      fCtx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, plankH - 1);

      fbCtx.strokeStyle = '#181818';
      fbCtx.lineWidth = 2.5;
      fbCtx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, plankH - 1);

      frCtx.strokeStyle = '#d4d4d4';
      frCtx.lineWidth = 2.5;
      frCtx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, plankH - 1);
    }
  }

  const oakFloorColor = register(configureTex(floorC, true, maxAniso, 3.2, 2.6));
  const oakFloorBump = register(configureTex(floorBC, false, maxAniso, 3.2, 2.6));
  const oakFloorRough = register(configureTex(floorRC, false, maxAniso, 3.2, 2.6));

  // 2. Warm honey-oak timber for wainscoting, beams, and furniture
  const [timC, tCtx] = makeCanvas(256, 256);
  const [timBC, tbCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#8b5732';
  tCtx.fillRect(0, 0, 256, 256);
  tbCtx.fillStyle = '#808080';
  tbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const y = rng() * 256;
    tCtx.strokeStyle = rng() > 0.4 ? 'rgba(54,28,12,0.18)' : 'rgba(190,136,84,0.18)';
    tCtx.lineWidth = 1 + rng() * 2.4;
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.bezierCurveTo(85, y + (rng() - 0.5) * 6, 170, y + (rng() - 0.5) * 6, 256, y);
    tCtx.stroke();

    tbCtx.strokeStyle = rng() > 0.5 ? 'rgba(55,55,55,0.28)' : 'rgba(175,175,175,0.22)';
    tbCtx.lineWidth = 1.2;
    tbCtx.beginPath();
    tbCtx.moveTo(0, y);
    tbCtx.lineTo(256, y);
    tbCtx.stroke();
  }
  const warmTimberColor = register(configureTex(timC, true, maxAniso, 1.5, 1.5));
  const warmTimberBump = register(configureTex(timBC, false, maxAniso, 1.5, 1.5));

  // 3. Hand-troweled warm cottage plaster walls
  const [plC, pCtx] = makeCanvas(256, 256);
  const [plBC, pbCtx] = makeCanvas(256, 256);
  pCtx.fillStyle = '#dec9a9';
  pCtx.fillRect(0, 0, 256, 256);
  pbCtx.fillStyle = '#808080';
  pbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rad = 4 + rng() * 18;
    const warm = rng() > 0.5;
    pCtx.fillStyle = warm ? 'rgba(196,164,126,0.08)' : 'rgba(246,235,214,0.08)';
    pCtx.beginPath();
    pCtx.arc(x, y, rad, 0, Math.PI * 2);
    pCtx.fill();

    pbCtx.fillStyle = warm ? 'rgba(105,105,105,0.12)' : 'rgba(150,150,150,0.12)';
    pbCtx.beginPath();
    pbCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
    pbCtx.fill();
  }
  const plasterColor = register(configureTex(plC, true, maxAniso, 2.2, 1.4));
  const plasterBump = register(configureTex(plBC, false, maxAniso, 2.2, 1.4));

  // 4. Braided circular hearth rug (concentric festive rings)
  const [rugC, rCtx] = makeCanvas(512, 512);
  const [rugBC, rbCtx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;
  rCtx.fillStyle = '#7e2024';
  rCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = '#787878';
  rbCtx.fillRect(0, 0, 512, 512);

  const ringPalette = [
    '#8c2226',
    '#234b32',
    '#e4d3b3',
    '#9e2b2c',
    '#b57f33',
    '#1f432c',
    '#dfd0b2',
    '#7c1e22',
    '#2a5438',
    '#d8c39e',
    '#942628',
    '#214730',
  ];
  const ringCount = 24;
  for (let i = ringCount; i >= 1; i--) {
    const rad = (i / ringCount) * 252;
    const col = ringPalette[i % ringPalette.length];
    rCtx.fillStyle = col;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    rCtx.fill();

    // Braided stitch texture around each ring
    const steps = Math.max(24, Math.floor(rad * 1.45));
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * Math.PI * 2;
      const sx = cx + Math.cos(a) * (rad - 5);
      const sy = cy + Math.sin(a) * (rad - 5);
      rCtx.strokeStyle = s % 2 === 0 ? 'rgba(255,244,224,0.16)' : 'rgba(24,14,10,0.22)';
      rCtx.lineWidth = 2.4;
      rCtx.beginPath();
      rCtx.moveTo(sx - Math.sin(a) * 4, sy + Math.cos(a) * 4);
      rCtx.lineTo(sx + Math.sin(a) * 4, sy - Math.cos(a) * 4);
      rCtx.stroke();

      rbCtx.strokeStyle = s % 2 === 0 ? 'rgba(215,215,215,0.45)' : 'rgba(55,55,55,0.45)';
      rbCtx.lineWidth = 2.2;
      rbCtx.beginPath();
      rbCtx.moveTo(sx - Math.sin(a) * 4, sy + Math.cos(a) * 4);
      rbCtx.lineTo(sx + Math.sin(a) * 4, sy - Math.cos(a) * 4);
      rbCtx.stroke();
    }

    // Groove between braid coils
    rCtx.strokeStyle = 'rgba(28,16,12,0.34)';
    rCtx.lineWidth = 1.6;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    rCtx.stroke();

    rbCtx.strokeStyle = '#282828';
    rbCtx.lineWidth = 2;
    rbCtx.beginPath();
    rbCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    rbCtx.stroke();
  }
  const rugColor = register(configureTex(rugC, true, maxAniso, 1, 1));
  const rugBump = register(configureTex(rugBC, false, maxAniso, 1, 1));

  // 5. Quilted evergreen armchair upholstery (warm rich forest wool, matte, non-crushed)
  const [fabC, fabCtx] = makeCanvas(256, 256);
  const [fabBC, fabBCtx] = makeCanvas(256, 256);
  fabCtx.fillStyle = '#396d4e';
  fabCtx.fillRect(0, 0, 256, 256);
  fabBCtx.fillStyle = '#929292';
  fabBCtx.fillRect(0, 0, 256, 256);

  // Subtle woven wool grain
  for (let i = 0; i < 600; i++) {
    fabCtx.fillStyle = rng() > 0.5 ? 'rgba(235,228,204,0.07)' : 'rgba(18,40,26,0.08)';
    fabCtx.fillRect(rng() * 256, rng() * 256, 3, 2);
  }
  // Diamond quilting lines + cream tuft buttons
  fabCtx.strokeStyle = 'rgba(20,44,30,0.44)';
  fabCtx.lineWidth = 2;
  fabBCtx.strokeStyle = '#383838';
  fabBCtx.lineWidth = 3;
  const step = 32;
  for (let x = -256; x <= 512; x += step) {
    fabCtx.beginPath();
    fabCtx.moveTo(x, 0);
    fabCtx.lineTo(x + 256, 256);
    fabCtx.stroke();
    fabCtx.beginPath();
    fabCtx.moveTo(x, 0);
    fabCtx.lineTo(x - 256, 256);
    fabCtx.stroke();

    fabBCtx.beginPath();
    fabBCtx.moveTo(x, 0);
    fabBCtx.lineTo(x + 256, 256);
    fabBCtx.stroke();
    fabBCtx.beginPath();
    fabBCtx.moveTo(x, 0);
    fabBCtx.lineTo(x - 256, 256);
    fabBCtx.stroke();
  }
  for (let y = 0; y <= 256; y += step) {
    for (let x = 0; x <= 256; x += step) {
      fabCtx.fillStyle = '#d8c5a0';
      fabCtx.beginPath();
      fabCtx.arc(x, y, 2.4, 0, Math.PI * 2);
      fabCtx.fill();
    }
  }
  const fabricGreenColor = register(configureTex(fabC, true, maxAniso, 2.2, 2.2));
  const fabricGreenBump = register(configureTex(fabBC, false, maxAniso, 2.2, 2.2));

  // 6. Chunky knit bump texture for stockings & pillows
  const [knBC, knCtx] = makeCanvas(128, 128);
  knCtx.fillStyle = '#7c7c7c';
  knCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      knCtx.strokeStyle = '#d4d4d4';
      knCtx.lineWidth = 2;
      knCtx.beginPath();
      knCtx.moveTo(x + 1, y + 1);
      knCtx.lineTo(x + 4, y + 6);
      knCtx.lineTo(x + 7, y + 1);
      knCtx.stroke();
    }
  }
  const knitBump = register(configureTex(knBC, false, maxAniso, 3, 3));

  // 7. River stone hearth mortar backing
  const [stC, stCtx] = makeCanvas(256, 256);
  const [stBC, stBCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#6a6258';
  stCtx.fillRect(0, 0, 256, 256);
  stBCtx.fillStyle = '#404040';
  stBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const sx = rng() * 256;
    const sy = rng() * 256;
    const rx = 14 + rng() * 18;
    const ry = 10 + rng() * 14;
    const shade = Math.floor(110 + rng() * 48);
    stCtx.fillStyle = `rgb(${shade + 6},${shade},${shade - 8})`;
    stCtx.beginPath();
    stCtx.ellipse(sx, sy, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    stCtx.fill();
    stCtx.strokeStyle = 'rgba(48,42,36,0.65)';
    stCtx.lineWidth = 2;
    stCtx.stroke();

    stBCtx.fillStyle = '#c8c8c8';
    stBCtx.beginPath();
    stBCtx.ellipse(sx, sy, rx * 0.9, ry * 0.9, rng() * Math.PI, 0, Math.PI * 2);
    stBCtx.fill();
  }
  const stoneColor = register(configureTex(stC, true, maxAniso, 1.5, 2.0));
  const stoneBump = register(configureTex(stBC, false, maxAniso, 1.5, 2.0));

  // 8. Festive gift wrap patterns (4 distinct handcrafted wraps)
  const giftWraps: THREE.CanvasTexture[] = [];
  const wrapSpecs = [
    { bg: '#b22328', accent: '#e7c15a', type: 'stripes' },
    { bg: '#1f5a38', accent: '#f0e2c4', type: 'dots' },
    { bg: '#284a72', accent: '#d9b55c', type: 'plaid' },
    { bg: '#d9c5a2', accent: '#a8262a', type: 'stripes' },
  ] as const;

  for (const spec of wrapSpecs) {
    const [wc, wCtx] = makeCanvas(128, 128);
    wCtx.fillStyle = spec.bg;
    wCtx.fillRect(0, 0, 128, 128);
    wCtx.fillStyle = spec.accent;
    wCtx.strokeStyle = spec.accent;
    if (spec.type === 'stripes') {
      wCtx.lineWidth = 8;
      for (let i = -128; i < 256; i += 24) {
        wCtx.beginPath();
        wCtx.moveTo(i, 0);
        wCtx.lineTo(i + 128, 128);
        wCtx.stroke();
      }
    } else if (spec.type === 'dots') {
      for (let y = 12; y < 128; y += 24) {
        for (let x = 12; x < 128; x += 24) {
          wCtx.beginPath();
          wCtx.arc(x + ((y / 24) % 2) * 10, y, 4.5, 0, Math.PI * 2);
          wCtx.fill();
        }
      }
    } else {
      wCtx.globalAlpha = 0.55;
      for (let i = 0; i < 128; i += 26) {
        wCtx.fillRect(i, 0, 6, 128);
        wCtx.fillRect(0, i, 128, 6);
      }
      wCtx.globalAlpha = 1;
    }
    giftWraps.push(register(configureTex(wc, true, maxAniso, 1.5, 1.5)));
  }

  // 9. Cozy festive tartan plaid pillow fabric
  const [pldC, pldCtx] = makeCanvas(256, 256);
  pldCtx.fillStyle = '#992a2e';
  pldCtx.fillRect(0, 0, 256, 256);
  pldCtx.fillStyle = 'rgba(32,76,48,0.68)';
  for (let i = 0; i < 256; i += 64) {
    pldCtx.fillRect(i, 0, 26, 256);
    pldCtx.fillRect(0, i, 256, 26);
  }
  pldCtx.fillStyle = 'rgba(232,196,112,0.72)';
  for (let i = 10; i < 256; i += 64) {
    pldCtx.fillRect(i, 0, 4, 256);
    pldCtx.fillRect(0, i, 256, 4);
  }
  pldCtx.fillStyle = 'rgba(244,234,212,0.55)';
  for (let i = 42; i < 256; i += 64) {
    pldCtx.fillRect(i, 0, 3, 256);
    pldCtx.fillRect(0, i, 256, 3);
  }
  for (let i = 0; i < 500; i++) {
    pldCtx.fillStyle = rng() > 0.5 ? 'rgba(255,248,236,0.05)' : 'rgba(24,12,10,0.07)';
    pldCtx.fillRect(rng() * 256, rng() * 256, 4, 2);
  }
  const plaidPillowColor = register(configureTex(pldC, true, maxAniso, 1.2, 1.2));

  // 10. Cozy cream cable-knit pillow fabric with subtle Nordic band
  const [kcC, kcCtx] = makeCanvas(256, 256);
  kcCtx.fillStyle = '#e5d4b8';
  kcCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 12) {
    for (let x = 0; x < 256; x += 12) {
      kcCtx.strokeStyle = 'rgba(154,128,96,0.28)';
      kcCtx.lineWidth = 2;
      kcCtx.beginPath();
      kcCtx.moveTo(x + 2, y + 2);
      kcCtx.lineTo(x + 6, y + 9);
      kcCtx.lineTo(x + 10, y + 2);
      kcCtx.stroke();
    }
  }
  kcCtx.fillStyle = 'rgba(156,42,46,0.72)';
  kcCtx.fillRect(0, 114, 256, 10);
  kcCtx.fillRect(0, 134, 256, 10);
  kcCtx.fillStyle = 'rgba(42,88,58,0.68)';
  for (let x = 8; x < 256; x += 24) {
    kcCtx.beginPath();
    kcCtx.moveTo(x, 121);
    kcCtx.lineTo(x + 6, 127);
    kcCtx.lineTo(x, 133);
    kcCtx.lineTo(x - 6, 127);
    kcCtx.closePath();
    kcCtx.fill();
  }
  const knitCreamColor = register(configureTex(kcC, true, maxAniso, 1.0, 1.0));

  // 11. Soft radial wispy steam sprite texture (airy translucent curl, never solid circles!)
  const [stmC, stmCtx] = makeCanvas(128, 128);
  stmCtx.clearRect(0, 0, 128, 128);
  const g1 = stmCtx.createRadialGradient(64, 68, 4, 64, 68, 56);
  g1.addColorStop(0.0, 'rgba(255,244,228,0.52)');
  g1.addColorStop(0.35, 'rgba(255,240,220,0.24)');
  g1.addColorStop(0.7, 'rgba(255,236,214,0.06)');
  g1.addColorStop(1.0, 'rgba(255,236,214,0.0)');
  stmCtx.fillStyle = g1;
  stmCtx.fillRect(0, 0, 128, 128);
  const g2 = stmCtx.createRadialGradient(54, 48, 3, 54, 48, 38);
  g2.addColorStop(0.0, 'rgba(255,246,232,0.34)');
  g2.addColorStop(0.55, 'rgba(255,240,220,0.08)');
  g2.addColorStop(1.0, 'rgba(255,240,220,0.0)');
  stmCtx.fillStyle = g2;
  stmCtx.fillRect(0, 0, 128, 128);
  const steamWispTex = register(configureTex(stmC, true, maxAniso, 1, 1));
  steamWispTex.wrapS = THREE.ClampToEdgeWrapping;
  steamWispTex.wrapT = THREE.ClampToEdgeWrapping;

  return {
    oakFloorColor,
    oakFloorBump,
    oakFloorRough,
    warmTimberColor,
    warmTimberBump,
    plasterColor,
    plasterBump,
    rugColor,
    rugBump,
    fabricGreenColor,
    fabricGreenBump,
    knitBump,
    stoneColor,
    stoneBump,
    plaidPillowColor,
    knitCreamColor,
    steamWispTex,
    giftWraps,
    all,
  };
}

/** Exported anchors for all 10 miniature friends so future character GLBs drop right in cleanly. */
export const FRIEND_ANCHORS: FriendAnchor[] = [
  {
    id: 'baby_owl',
    label: 'Baby Owl (Hearth Stool)',
    position: [-0.55, 0.42, -3.85],
    rotationY: 0.48,
    pose: 'perched',
  },
  {
    id: 'grandpa',
    label: 'Grandpa (Wingback Armchair)',
    position: [-2.35, 0.46, -2.48],
    rotationY: 1.72,
    pose: 'seated',
  },
  {
    id: 'coral_fish',
    label: 'Coral Fish (Tabletop Fishbowl)',
    position: [2.55, 1.02, -1.55],
    rotationY: -1.15,
    pose: 'swimming',
  },
  {
    id: 'sofa_left',
    label: 'Settee Friend Left',
    position: [0.08, 0.47, -3.56],
    rotationY: 0.08,
    pose: 'seated',
  },
  {
    id: 'sofa_right',
    label: 'Settee Friend Right',
    position: [0.76, 0.47, -3.56],
    rotationY: -0.18,
    pose: 'seated',
  },
  {
    id: 'hearth_rug_lounger',
    label: 'Hearth Rug Lounger',
    position: [-1.05, 0.11, -2.92],
    rotationY: -2.62,
    pose: 'lounging',
  },
  {
    id: 'cocoa_pouf',
    label: 'Cocoa Table Pouf',
    position: [-0.08, 0.25, -1.52],
    rotationY: 3.1,
    pose: 'seated',
  },
  {
    id: 'tree_admirer',
    label: 'Christmas Tree Spot',
    position: [1.14, 0.08, -2.84],
    rotationY: 0.72,
    pose: 'standing',
  },
  {
    id: 'bookshelf_reader',
    label: 'Bookshelf Nook',
    position: [-2.34, 0.08, -1.14],
    rotationY: -1.35,
    pose: 'standing',
  },
  {
    id: 'window_watcher',
    label: 'Right Window Sill',
    position: [3.14, 1.09, -2.5],
    rotationY: 1.57,
    pose: 'perched',
  },
];

function createPlumpPillowGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 20, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Superellipsoid-like cushion shaping: plump rounded belly + softly pinched corners & seam edge
    const sx = Math.sign(x) * Math.pow(Math.abs(x), 0.72);
    const sy = Math.sign(y) * Math.pow(Math.abs(y), 0.72);
    const edgeFactor = Math.max(0.18, 1.0 - 0.55 * (sx * sx + sy * sy));
    const sz = Math.sign(z) * Math.pow(Math.abs(z), 0.85) * edgeFactor;
    pos.setXYZ(i, sx * w * 0.5, sy * h * 0.5, sz * d * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

function createFlameGeometry(radius: number, height: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(radius * 0.72, height * 0.06),
    new THREE.Vector2(radius * 1.0, height * 0.22),
    new THREE.Vector2(radius * 0.86, height * 0.46),
    new THREE.Vector2(radius * 0.52, height * 0.72),
    new THREE.Vector2(radius * 0.18, height * 0.9),
    new THREE.Vector2(0.0, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return geo;
}

function createStarGeometry(outerR: number, innerR: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.45,
    bevelSize: outerR * 0.08,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createRibbonBow(color: string, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.42,
    metalness: 0.08,
  });
  const loopGeo = new THREE.TorusGeometry(0.055 * scale, 0.017 * scale, 8, 16);
  const left = new THREE.Mesh(loopGeo, mat);
  left.position.set(-0.045 * scale, 0.01 * scale, 0);
  left.rotation.set(0.2, 0.25, 0.35);
  left.scale.set(1.25, 0.85, 0.65);

  const right = new THREE.Mesh(loopGeo, mat);
  right.position.set(0.045 * scale, 0.01 * scale, 0);
  right.rotation.set(0.2, -0.25, -0.35);
  right.scale.set(1.25, 0.85, 0.65);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.022 * scale, 10, 8), mat);
  const tailGeo = new THREE.BoxGeometry(0.024 * scale, 0.095 * scale, 0.008 * scale);
  const tailL = new THREE.Mesh(tailGeo, mat);
  tailL.position.set(-0.026 * scale, -0.052 * scale, 0.006 * scale);
  tailL.rotation.z = -0.26;
  const tailR = new THREE.Mesh(tailGeo, mat);
  tailR.position.set(0.026 * scale, -0.052 * scale, 0.006 * scale);
  tailR.rotation.z = 0.26;

  g.add(left, right, knot, tailL, tailR);
  return g;
}

export async function createCottageInterior(
  ctx: WorldBuildContext,
): Promise<CottageInteriorModule> {
  const root = new THREE.Group();
  root.name = 'cottage_interior';

  const rng = createRng(20261224);
  const maps = buildInteriorTextures(ctx.renderer);

  const floorY = WORLD_LAYOUT.interior.floorY; // 0.08
  const ceilingY = WORLD_LAYOUT.interior.ceilingY; // 3.12
  const xMin = WORLD_LAYOUT.interior.xMin + 0.02; // -3.33 (zero z-fight with exterior)
  const xMax = WORLD_LAYOUT.interior.xMax - 0.02; // +3.33
  const zMin = WORLD_LAYOUT.interior.zMin + 0.02; // -4.93
  const zMax = WORLD_LAYOUT.interior.zMax - 0.02; // +0.03
  const innerW = xMax - xMin; // 6.66
  const innerD = zMax - zMin; // 4.96
  const centerZ = (zMin + zMax) * 0.5; // -2.45

  // Shared handcrafted materials (Real CC0 Photogrammetry PBR + Stageblock Weathering!)
  const floorOakDiff = cloneRepeatTexture(ctx.pbr.oak.map, 3.4, 2.8);
  const floorOakNorm = cloneRepeatTexture(ctx.pbr.oak.normalMap, 3.4, 2.8);
  const floorOakArm = cloneRepeatTexture(ctx.pbr.oak.armMap, 3.4, 2.8);
  maps.all.push(floorOakDiff, floorOakNorm, floorOakArm);

  const matFloor = new THREE.MeshStandardMaterial({
    map: floorOakDiff,
    color: '#c98f5c',
    normalMap: floorOakNorm,
    normalScale: new THREE.Vector2(0.85, 0.85),
    aoMap: floorOakArm,
    aoMapIntensity: 0.45,
    roughnessMap: floorOakArm,
    roughness: 0.56,
    metalness: 0.02,
    envMapIntensity: 0.3,
  });
  const matTimber = new THREE.MeshStandardMaterial({
    map: maps.warmTimberColor,
    normalMap: ctx.pbr.oak.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });
  const matDarkOak = new THREE.MeshStandardMaterial({
    color: '#7a4d2c',
    map: maps.warmTimberColor,
    normalMap: ctx.pbr.oak.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.64,
    metalness: 0.02,
    envMapIntensity: 0.24,
  });
  const matPlaster = new THREE.MeshStandardMaterial({
    color: '#d2ba98',
    map: maps.plasterColor,
    bumpMap: maps.plasterBump,
    bumpScale: 0.015,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: '#deb45b',
    roughness: 0.26,
    metalness: 0.85,
  });
  const matIron = new THREE.MeshStandardMaterial({
    color: '#2c292c',
    roughness: 0.58,
    metalness: 0.65,
    envMapIntensity: 0.4,
  });
  const matCreamFabric = new THREE.MeshStandardMaterial({
    color: '#dfd0b4',
    map: maps.knitCreamColor,
    bumpMap: maps.knitBump,
    bumpScale: 0.016,
    roughness: 0.93,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  const matPlaidPillow = new THREE.MeshStandardMaterial({
    map: maps.plaidPillowColor,
    bumpMap: maps.knitBump,
    bumpScale: 0.014,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
  const matBurgundyFabric = new THREE.MeshStandardMaterial({
    color: '#963036',
    bumpMap: maps.knitBump,
    bumpScale: 0.014,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const matGreenQuilt = new THREE.MeshStandardMaterial({
    map: maps.fabricGreenColor,
    bumpMap: maps.fabricGreenBump,
    bumpScale: 0.018,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });

  const pineMaterials = ['#265b38', '#316f46', '#1f4d2f', '#3c7e50'].map(
    (col) =>
      new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.25,
      }),
  );

  // Track animated elements cleanly for update(dt, elapsed)
  const flameMeshes: { mesh: THREE.Mesh; baseY: number; baseScale: THREE.Vector3; phase: number }[] = [];
  const emberParticles: {
    mesh: THREE.Mesh;
    originX: number;
    originZ: number;
    speed: number;
    phase: number;
  }[] = [];
  const candleFlames: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  const fairyBulbs: { mat: THREE.MeshStandardMaterial; phase: number; baseIntensity: number }[] = [];
  const steamWisps: {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    originX: number;
    originZ: number;
    baseY: number;
    phase: number;
  }[] = [];
  const fishBubbles: { mesh: THREE.Mesh; originX: number; originZ: number; phase: number }[] = [];

  // =========================================================================
  // 1. WARM SHELL: FLOORBOARDS, WAINSCOTING, WINDOW TRIM, RAFTERS & GARLAND
  // =========================================================================
  const shellGroup = new THREE.Group();
  shellGroup.name = 'interior_shell';
  root.add(shellGroup);

  // Honey-oak floor slab (top surface strictly at y = 0.08)
  const floorThickness = 0.04;
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(innerW, floorThickness, innerD),
    matFloor,
  );
  floorMesh.position.set(0, floorY - floorThickness * 0.5, centerZ);
  floorMesh.receiveShadow = true;
  shellGroup.add(floorMesh);

  // Timber ceiling plank surface (bottom face at y = 3.12, cleanly below exterior roof 3.2)
  const ceilingMesh = new THREE.Mesh(
    new THREE.BoxGeometry(innerW, 0.035, innerD),
    matDarkOak,
  );
  ceilingMesh.position.set(0, ceilingY + 0.018, centerZ);
  shellGroup.add(ceilingMesh);

  // Helper for inner wall panels
  const wainscotH = 0.96; // top at y = 1.04 (cleanly below side windows yMin = 1.1)
  const wallT = 0.045;
  const addWallSegment = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    shellGroup.add(m);
  };

  // Back wall (z = zMin = -4.93): full wainscoting + warm hand-troweled plaster
  addWallSegment(0, floorY + wainscotH * 0.5, zMin + wallT * 0.5, innerW, wainscotH, wallT, matTimber);
  addWallSegment(
    0,
    floorY + wainscotH + (ceilingY - (floorY + wainscotH)) * 0.5,
    zMin + wallT * 0.4,
    innerW,
    ceilingY - (floorY + wainscotH),
    wallT * 0.8,
    matPlaster,
  );
  // Chair rail + baseboard along back wall
  addWallSegment(0, floorY + wainscotH + 0.025, zMin + 0.05, innerW, 0.055, 0.06, matDarkOak);
  addWallSegment(0, floorY + 0.055, zMin + 0.048, innerW, 0.11, 0.05, matDarkOak);

  // Decorative wainscoting stiles on back wall
  for (let x = -3.0; x <= 3.01; x += 0.6) {
    addWallSegment(x, floorY + wainscotH * 0.5, zMin + 0.052, 0.055, wainscotH - 0.12, 0.022, matDarkOak);
  }

  // Left & right inner walls with TRUE cutout around side windows (z = -2.5, w = 1.15, y = 1.1..2.35)
  const winZMin = -2.5 - 0.62; // -3.12
  const winZMax = -2.5 + 0.62; // -1.88
  const winYMin = 1.07;
  const winYMax = 2.38;

  for (const side of [-1, 1] as const) {
    const wx = side < 0 ? xMin + wallT * 0.5 : xMax - wallT * 0.5;
    const inward = -side;

    // Continuous wainscoting & baseboard below window (y = 0.08..1.04)
    addWallSegment(wx, floorY + wainscotH * 0.5, centerZ, wallT, wainscotH, innerD, matTimber);
    addWallSegment(wx + inward * 0.028, floorY + wainscotH + 0.02, centerZ, 0.055, 0.05, innerD, matDarkOak);
    addWallSegment(wx + inward * 0.024, floorY + 0.055, centerZ, 0.045, 0.11, innerD, matDarkOak);

    // Wainscot vertical stiles along side wall
    for (let z = zMin + 0.35; z <= zMax - 0.3; z += 0.62) {
      addWallSegment(wx + inward * 0.026, floorY + wainscotH * 0.5, z, 0.022, wainscotH - 0.12, 0.055, matDarkOak);
    }

    // Upper plaster segmented around window opening so snow outside is 100% visible!
    const backSpan = winZMin - zMin;
    const frontSpan = zMax - winZMax;
    const upperH = ceilingY - (floorY + wainscotH);
    const upperMidY = floorY + wainscotH + upperH * 0.5;

    addWallSegment(wx, upperMidY, zMin + backSpan * 0.5, wallT * 0.8, upperH, backSpan, matPlaster);
    addWallSegment(wx, upperMidY, winZMax + frontSpan * 0.5, wallT * 0.8, upperH, frontSpan, matPlaster);

    // Plaster lintel strip above window (y = winYMax..ceilingY)
    const topH = ceilingY - winYMax;
    addWallSegment(wx, winYMax + topH * 0.5, -2.5, wallT * 0.8, topH, winZMax - winZMin, matPlaster);

    // Deep oak interior window sill, jambs, and header trim framing the snowfall view
    const sillW = 0.16;
    const sillMesh = new THREE.Mesh(new THREE.BoxGeometry(sillW, 0.05, 1.38), matDarkOak);
    sillMesh.position.set(wx + inward * 0.055, winYMin, -2.5);
    sillMesh.castShadow = true;
    sillMesh.receiveShadow = true;
    shellGroup.add(sillMesh);

    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 1.36), matDarkOak);
    headMesh.position.set(wx + inward * 0.025, winYMax + 0.02, -2.5);
    shellGroup.add(headMesh);

    for (const jz of [winZMin - 0.02, winZMax + 0.02]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.085, winYMax - winYMin + 0.06, 0.065), matDarkOak);
      jamb.position.set(wx + inward * 0.022, (winYMin + winYMax) * 0.5, jz);
      shellGroup.add(jamb);
    }

    // Little evergreen holly sprig + red berries tucked at corner of each window sill
    const sillPine = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), pineMaterials[1]);
    sillPine.scale.set(1.0, 0.55, 1.6);
    sillPine.position.set(wx + inward * 0.07, winYMin + 0.045, -2.96);
    shellGroup.add(sillPine);
    for (let b = 0; b < 3; b++) {
      const berry = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 6, 6),
        new THREE.MeshStandardMaterial({ color: '#c82026', roughness: 0.28 }),
      );
      berry.position.set(
        wx + inward * 0.085,
        winYMin + 0.062 + (b === 1 ? 0.01 : 0),
        -2.99 + b * 0.028,
      );
      shellGroup.add(berry);
    }
  }

  // Exposed overhead oak ceiling rafters (5 beams spanning X at y = 3.04) + corbels + draped pine garland
  const beamZs = [-4.55, -3.55, -2.55, -1.55, -0.55];
  for (let bi = 0; bi < beamZs.length; bi++) {
    const bz = beamZs[bi];
    const beam = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.02, 0.14, 0.16), matDarkOak);
    beam.position.set(0, ceilingY - 0.075, bz);
    beam.castShadow = true;
    beam.receiveShadow = true;
    shellGroup.add(beam);

    // Wall corbel brackets at both ends of each beam
    for (const side of [-1, 1] as const) {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.13), matDarkOak);
      corbel.position.set(side * (xMax - 0.13), ceilingY - 0.21, bz);
      corbel.rotation.z = side * 0.38;
      shellGroup.add(corbel);
    }

    // Draped festive pine garland + warm fairy bulbs + red velvet bows on the 3 central beams (instanced for 1 draw call!)
    if (bi >= 1 && bi <= 3) {
      const swagSpans = 3;
      const spanW = (innerW - 0.8) / swagSpans;
      const garlandSprigs: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number; col: THREE.Color }> = [];
      const gColors = [new THREE.Color('#6ba368'), new THREE.Color('#7cb876'), new THREE.Color('#528753')];
      for (let s = 0; s < swagSpans; s++) {
        const startX = -(innerW - 0.8) * 0.5 + s * spanW;
        const endX = startX + spanW;
        const steps = 11;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const gx = THREE.MathUtils.lerp(startX, endX, t);
          const sag = Math.sin(t * Math.PI) * 0.22;
          const gy = ceilingY - 0.16 - sag;
          garlandSprigs.push({
            x: gx,
            y: gy,
            z: bz + 0.085,
            rx: (rng() - 0.5) * 0.6,
            ry: (rng() - 0.5) * 0.8,
            rz: (rng() - 0.5) * 1.4,
            s: 0.22 + rng() * 0.07,
            col: gColors[(k + s + bi) % gColors.length],
          });

          // Tiny glowing warm fairy bulb every 3rd puff
          if (k === 3 || k === 7) {
            const bMat = new THREE.MeshStandardMaterial({
              color: '#fff1cc',
              emissive: '#ffca6e',
              emissiveIntensity: 2.6,
              roughness: 0.2,
            });
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), bMat);
            bulb.position.set(gx, gy - 0.035, bz + 0.12);
            shellGroup.add(bulb);
            fairyBulbs.push({ mat: bMat, phase: rng() * Math.PI * 2, baseIntensity: 2.6 });
          }
        }
        // Red velvet bow at swag tie points
        if (s > 0) {
          const bow = createRibbonBow('#b81e24', 1.15);
          bow.position.set(startX, ceilingY - 0.15, bz + 0.115);
          shellGroup.add(bow);
        }
      }
      const gMat = new THREE.MeshStandardMaterial({
        map: ctx.pbr.pineSprigMap,
        alphaTest: 0.34,
        side: THREE.DoubleSide,
        roughness: 0.86,
        color: '#b8dab0',
        emissive: '#102415',
        emissiveIntensity: 0.22,
      });
      const gInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), gMat, garlandSprigs.length);
      const gd = new THREE.Object3D();
      for (let i = 0; i < garlandSprigs.length; i++) {
        const gs = garlandSprigs[i];
        gd.position.set(gs.x, gs.y, gs.z);
        gd.rotation.set(gs.rx, gs.ry, gs.rz);
        gd.scale.setScalar(gs.s);
        gd.updateMatrix();
        gInst.setMatrixAt(i, gd.matrix);
        gInst.setColorAt(i, gs.col);
      }
      gInst.instanceMatrix.needsUpdate = true;
      if (gInst.instanceColor) gInst.instanceColor.needsUpdate = true;
      shellGroup.add(gInst);
    }
  }

  // Plush circular braided hearth rug centered at (0.0, 0.09, -2.4)
  const rugGroup = new THREE.Group();
  rugGroup.name = 'hearth_rug';
  const rugMat = new THREE.MeshStandardMaterial({
    map: maps.rugColor,
    bumpMap: maps.rugBump,
    bumpScale: 0.02,
    roughness: 0.94,
    metalness: 0.0,
  });
  const rugMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.58, 0.022, 48), rugMat);
  rugMesh.position.set(0.0, floorY + 0.011, -2.4);
  rugMesh.receiveShadow = true;
  rugGroup.add(rugMesh);

  // Braided cream outer trim ring
  const rugTrim = new THREE.Mesh(
    new THREE.TorusGeometry(1.565, 0.014, 8, 56),
    matCreamFabric,
  );
  rugTrim.rotation.x = Math.PI / 2;
  rugTrim.position.set(0.0, floorY + 0.014, -2.4);
  rugTrim.receiveShadow = true;
  rugGroup.add(rugTrim);
  root.add(rugGroup);

  // =========================================================================
  // 2. CRACKLING STONE FIREPLACE (x = -1.65, z = -4.55, facing +Z)
  // =========================================================================
  const fireplaceGroup = new THREE.Group();
  fireplaceGroup.name = 'stone_fireplace';
  fireplaceGroup.position.set(-1.65, floorY, -4.55);
  root.add(fireplaceGroup);

  const stoneBaseMat = new THREE.MeshStandardMaterial({
    map: ctx.pbr.cobble.map,
    color: '#c2b6a6',
    normalMap: ctx.pbr.cobble.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    aoMap: ctx.pbr.cobble.armMap,
    aoMapIntensity: 0.55,
    roughnessMap: ctx.pbr.cobble.armMap,
    roughness: 0.88,
    metalness: 0.02,
  });
  applyWeathering(stoneBaseMat, {
    groundContactAo: { groundY: floorY, height: 0.36, strength: 0.36 },
  });
  const stoneShades = ['#8e8478', '#a39787', '#7b746c', '#afa28f'].map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        normalMap: ctx.pbr.cobble.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: ctx.pbr.cobble.armMap,
        roughness: 0.84 + rng() * 0.1,
        metalness: 0.02,
      }),
  );

  // Raised stone hearth apron (grounded cleanly at local y = 0; masonry does not cast harsh near-light shadows)
  const hearthApron = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.12, 0.92), stoneBaseMat);
  hearthApron.position.set(0, 0.06, 0.16);
  hearthApron.castShadow = false;
  hearthApron.receiveShadow = true;
  fireplaceGroup.add(hearthApron);

  // Dark recessed firebox back & sides
  const sootMat = new THREE.MeshStandardMaterial({ color: '#1b1716', roughness: 0.96, metalness: 0.05 });
  const fireboxBack = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.95, 0.08), sootMat);
  fireboxBack.position.set(0, 0.58, -0.3);
  fireplaceGroup.add(fireboxBack);

  const fireboxFloor = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.56), sootMat);
  fireboxFloor.position.set(0, 0.13, -0.02);
  fireplaceGroup.add(fireboxFloor);

  // Left & right stone piers + lintel + tapered chimney breast up to ceiling
  const leftPier = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.32, 0.66), stoneBaseMat);
  leftPier.position.set(-0.62, 0.66, 0.0);
  leftPier.castShadow = false;
  leftPier.receiveShadow = true;
  fireplaceGroup.add(leftPier);

  const rightPier = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.32, 0.66), stoneBaseMat);
  rightPier.position.set(0.62, 0.66, 0.0);
  rightPier.castShadow = false;
  rightPier.receiveShadow = true;
  fireplaceGroup.add(rightPier);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.36, 0.66), stoneBaseMat);
  lintel.position.set(0, 1.18, 0.0);
  lintel.castShadow = false;
  lintel.receiveShadow = true;
  fireplaceGroup.add(lintel);

  // Tapered upper chimney breast rising to ceiling (local y = 1.36 .. 3.04)
  const breastH = ceilingY - floorY - 1.36;
  const chimneyBreast = new THREE.Mesh(new THREE.BoxGeometry(1.36, breastH, 0.56), stoneBaseMat);
  chimneyBreast.position.set(0, 1.36 + breastH * 0.5, -0.05);
  chimneyBreast.castShadow = false;
  chimneyBreast.receiveShadow = true;
  fireplaceGroup.add(chimneyBreast);

  // Protruding 3D sculpted rounded river stones around piers, arch, hearth edge & chimney breast
  const riverStoneGeo = new THREE.DodecahedronGeometry(1, 1);
  const placeStone = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const s = new THREE.Mesh(riverStoneGeo, stoneShades[Math.floor(rng() * stoneShades.length)]);
    s.position.set(x, y, z);
    s.scale.set(sx, sy, sz);
    s.rotation.set((rng() - 0.5) * 0.4, (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.35);
    s.castShadow = false; // prevents jagged scalloped shadow edge on adjacent left wall!
    s.receiveShadow = true;
    fireplaceGroup.add(s);
  };

  // Pier corner & face stones
  for (let row = 0; row < 7; row++) {
    const sy = 0.2 + row * 0.17;
    for (const side of [-1, 1]) {
      placeStone(side * 0.62 + (rng() - 0.5) * 0.06, sy, 0.32, 0.14 + rng() * 0.05, 0.085, 0.075);
      placeStone(side * 0.81, sy + 0.03, 0.05 + (rng() - 0.5) * 0.22, 0.07, 0.08, 0.14 + rng() * 0.05);
    }
  }
  // Voussoir arch stones across firebox opening
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const ax = THREE.MathUtils.lerp(-0.46, 0.46, t);
    const ay = 1.0 + Math.sin(t * Math.PI) * 0.12;
    placeStone(ax, ay, 0.33, 0.095, 0.078, 0.07);
  }
  // Chimney breast scattered relief river stones
  for (let row = 0; row < 8; row++) {
    const sy = 1.62 + row * 0.18;
    const cols = 4;
    for (let c = 0; c < cols; c++) {
      const sx = THREE.MathUtils.lerp(-0.54, 0.54, (c + 0.25 + rng() * 0.5) / cols);
      placeStone(sx, sy + (rng() - 0.5) * 0.04, 0.23, 0.15 + rng() * 0.06, 0.085, 0.058);
    }
  }
  // Hearth front edge cobbles
  for (let i = 0; i < 8; i++) {
    const hx = THREE.MathUtils.lerp(-0.78, 0.78, i / 7);
    placeStone(hx, 0.065, 0.61, 0.11, 0.058, 0.065);
  }

  // Thick oak mantelpiece & carved corbels (local y = 1.40)
  const mantelY = 1.4;
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.11, 0.4), matDarkOak);
  mantel.position.set(0, mantelY, 0.18);
  mantel.castShadow = false;
  mantel.receiveShadow = true;
  fireplaceGroup.add(mantel);

  for (const cx of [-0.62, 0.62]) {
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.26), matDarkOak);
    corbel.position.set(cx, mantelY - 0.13, 0.22);
    fireplaceGroup.add(corbel);
  }

  // Draped pine mantel garland
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const gx = THREE.MathUtils.lerp(-0.84, 0.84, t);
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.052 + rng() * 0.015, 0),
      pineMaterials[i % pineMaterials.length],
    );
    puff.position.set(gx, mantelY + 0.065, 0.33 + Math.sin(t * Math.PI * 3) * 0.02);
    puff.scale.set(1.3, 0.72, 0.9);
    fireplaceGroup.add(puff);
  }

  // 4 Colorful miniature knit Christmas stockings hanging neatly along mantel front!
  const stockingSpecs = [
    { x: -0.58, body: '#b52227', heel: '#e7d8ba', cuff: '#f4ece0' },
    { x: -0.2, body: '#235637', heel: '#d9a944', cuff: '#f4ece0' },
    { x: 0.2, body: '#8f1f30', heel: '#265338', cuff: '#f4ece0' },
    { x: 0.58, body: '#2b476e', heel: '#c43235', cuff: '#f4ece0' },
  ];
  for (let i = 0; i < stockingSpecs.length; i++) {
    const st = stockingSpecs[i];
    const sGroup = new THREE.Group();
    sGroup.position.set(st.x, mantelY - 0.04, 0.39);
    sGroup.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: st.body,
      bumpMap: maps.knitBump,
      bumpScale: 0.016,
      roughness: 0.9,
    });
    const heelMat = new THREE.MeshStandardMaterial({
      color: st.heel,
      bumpMap: maps.knitBump,
      bumpScale: 0.012,
      roughness: 0.92,
    });
    const cuffMat = new THREE.MeshStandardMaterial({ color: st.cuff, roughness: 0.95 });

    // Brass hook
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 12), matBrass);
    hook.position.set(0, 0.04, -0.01);
    sGroup.add(hook);

    // Fluffy fleece cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.075, 12), cuffMat);
    cuff.position.set(0, -0.03, 0);
    cuff.scale.set(1.0, 1.0, 0.65);
    sGroup.add(cuff);

    // Leg
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.2, 12), bodyMat);
    leg.position.set(0, -0.16, 0);
    leg.scale.set(1.0, 1.0, 0.62);
    sGroup.add(leg);

    // Heel
    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), heelMat);
    heel.position.set(-0.008, -0.26, 0);
    heel.scale.set(1.0, 0.95, 0.66);
    sGroup.add(heel);

    // Foot + toe
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.085, 6, 10), bodyMat);
    foot.rotation.z = Math.PI / 2 - 0.14;
    foot.position.set(0.055, -0.275, 0);
    foot.scale.set(1.0, 1.0, 0.68);
    sGroup.add(foot);

    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), heelMat);
    toe.position.set(0.11, -0.282, 0);
    toe.scale.set(1.05, 0.95, 0.68);
    sGroup.add(toe);

    fireplaceGroup.add(sGroup);
  }

  // Warm brass candlesticks on mantel (2 pairs at varied heights) + animated candle flames
  const candlePositions = [
    { x: -0.74, z: 0.24, h: 0.16 },
    { x: -0.58, z: 0.2, h: 0.22 },
    { x: 0.58, z: 0.2, h: 0.22 },
    { x: 0.74, z: 0.24, h: 0.16 },
  ];
  const waxMat = new THREE.MeshStandardMaterial({ color: '#f3ead6', roughness: 0.45 });
  const cFlameMat = new THREE.MeshStandardMaterial({
    color: '#fff6c8',
    emissive: '#ffaa38',
    emissiveIntensity: 3.0,
    roughness: 0.2,
  });
  for (const cp of candlePositions) {
    const holderBase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.046, 0.035, 12), matBrass);
    holderBase.position.set(cp.x, mantelY + 0.072, cp.z);
    fireplaceGroup.add(holderBase);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.07, 10), matBrass);
    stem.position.set(cp.x, mantelY + 0.12, cp.z);
    fireplaceGroup.add(stem);

    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.024, 12), matBrass);
    cup.position.set(cp.x, mantelY + 0.16, cp.z);
    fireplaceGroup.add(cup);

    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, cp.h, 10), waxMat);
    candle.position.set(cp.x, mantelY + 0.17 + cp.h * 0.5, cp.z);
    fireplaceGroup.add(candle);

    const flameY = mantelY + 0.17 + cp.h + 0.028;
    const cFlame = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.044, 8), cFlameMat);
    cFlame.position.set(cp.x, flameY, cp.z);
    fireplaceGroup.add(cFlame);
    candleFlames.push({ mesh: cFlame, baseY: flameY, phase: rng() * Math.PI * 2 });
  }

  // Festive feathery pine-needle wreath medallion centered on chimney breast above mantel!
  const mantelWreath = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.052, 10, 22), pineMaterials[2]);
  mantelWreath.position.set(0, mantelY + 0.68, 0.26);
  fireplaceGroup.add(mantelWreath);

  {
    const mwSprigMat = new THREE.MeshStandardMaterial({
      map: ctx.pbr.pineSprigMap,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.84,
      color: '#b8ddb0',
      emissive: '#0e2414',
      emissiveIntensity: 0.22,
    });
    const mwInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.21, 0.21), mwSprigMat, 48);
    const md = new THREE.Object3D();
    const mwPalette = [new THREE.Color('#78b472'), new THREE.Color('#8ec785'), new THREE.Color('#5f9a5d')];
    for (let i = 0; i < 48; i++) {
      const wa = (i / 48) * Math.PI * 2;
      const r = 0.23 + (rng() - 0.5) * 0.055;
      md.position.set(Math.cos(wa) * r, mantelY + 0.68 + Math.sin(wa) * r, 0.295 + (rng() - 0.5) * 0.035);
      md.rotation.set((rng() - 0.5) * 0.5, (rng() - 0.5) * 0.5, wa + Math.PI * 0.5 + (rng() - 0.5) * 0.5);
      md.scale.setScalar(0.85 + rng() * 0.35);
      md.updateMatrix();
      mwInst.setMatrixAt(i, md.matrix);
      mwInst.setColorAt(i, mwPalette[i % mwPalette.length]);
    }
    mwInst.instanceMatrix.needsUpdate = true;
    if (mwInst.instanceColor) mwInst.instanceColor.needsUpdate = true;
    fireplaceGroup.add(mwInst);
  }
  const wreathBerryMat = new THREE.MeshStandardMaterial({ color: '#d4262c', roughness: 0.3 });
  for (let i = 0; i < 8; i++) {
    const wa = (i / 8) * Math.PI * 2 + 0.2;
    const wx = Math.cos(wa) * 0.24;
    const wy = mantelY + 0.68 + Math.sin(wa) * 0.24;
    const wb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), wreathBerryMat);
    wb.position.set(wx, wy, 0.315);
    fireplaceGroup.add(wb);
    if (i % 2 === 0) {
      const wBulbMat = new THREE.MeshStandardMaterial({
        color: '#fff4d4',
        emissive: '#ffc966',
        emissiveIntensity: 2.4,
        roughness: 0.2,
      });
      const wBulb = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), wBulbMat);
      wBulb.position.set(Math.cos(wa + 0.38) * 0.23, mantelY + 0.68 + Math.sin(wa + 0.38) * 0.23, 0.32);
      fireplaceGroup.add(wBulb);
      fairyBulbs.push({ mat: wBulbMat, phase: i * 1.1, baseIntensity: 2.4 });
    }
  }
  const wreathBow = createRibbonBow('#c8242a', 1.25);
  wreathBow.position.set(0, mantelY + 0.44, 0.315);
  fireplaceGroup.add(wreathBow);

  // Cast-iron grate & andirons inside firebox
  for (const ax of [-0.28, 0.28]) {
    const andironBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.38), matIron);
    andironBar.position.set(ax, 0.18, 0.02);
    fireplaceGroup.add(andironBar);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.22, 10), matIron);
    post.position.set(ax, 0.26, 0.2);
    fireplaceGroup.add(post);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), matBrass);
    finial.position.set(ax, 0.38, 0.2);
    fireplaceGroup.add(finial);
  }

  // Glowing ember bed + stacked firewood logs
  const emberBedMat = new THREE.MeshStandardMaterial({
    color: '#3a1106',
    emissive: '#ff4808',
    emissiveIntensity: 2.3,
    roughness: 0.85,
  });
  const emberBed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.075, 14), emberBedMat);
  emberBed.position.set(0, 0.19, 0.0);
  emberBed.scale.set(1.15, 1.0, 0.72);
  fireplaceGroup.add(emberBed);

  const charredLogMat = new THREE.MeshStandardMaterial({
    color: '#3e2518',
    emissive: '#6e1d04',
    emissiveIntensity: 0.45,
    bumpMap: maps.warmTimberBump,
    bumpScale: 0.02,
    roughness: 0.9,
  });
  const logSpecs = [
    { pos: [-0.04, 0.25, 0.02], rot: [0.1, 0.22, Math.PI / 2 + 0.08], r: 0.065, l: 0.56 },
    { pos: [0.05, 0.26, -0.06], rot: [-0.08, -0.35, Math.PI / 2 - 0.1], r: 0.06, l: 0.52 },
    { pos: [0.0, 0.34, -0.01], rot: [0.22, 0.42, Math.PI / 2 + 0.16], r: 0.055, l: 0.48 },
  ];
  for (const ls of logSpecs) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(ls.r, ls.r * 1.08, ls.l, 10), charredLogMat);
    log.position.set(ls.pos[0], ls.pos[1], ls.pos[2]);
    log.rotation.set(ls.rot[0], ls.rot[1], ls.rot[2]);
    fireplaceGroup.add(log);
  }

  // Layered organic sculpted teardrop flame meshes (inner gold-yellow, mid orange, outer ember-orange)
  const flamePalette = [
    { col: '#ff5c10', em: '#ff520a', inten: 2.4, r: 0.13, h: 0.41, x: 0.0, z: 0.0 },
    { col: '#ff851e', em: '#ff7a14', inten: 2.7, r: 0.1, h: 0.34, x: -0.12, z: 0.03 },
    { col: '#ff9226', em: '#ff861c', inten: 2.7, r: 0.095, h: 0.32, x: 0.12, z: 0.02 },
    { col: '#ffd662', em: '#ffc240', inten: 3.0, r: 0.078, h: 0.26, x: 0.01, z: 0.04 },
    { col: '#fff3b2', em: '#ffe682', inten: 3.1, r: 0.052, h: 0.19, x: -0.04, z: 0.05 },
  ];
  for (const fp of flamePalette) {
    const fGeo = createFlameGeometry(fp.r, fp.h);
    const fMat = new THREE.MeshStandardMaterial({
      color: fp.col,
      emissive: fp.em,
      emissiveIntensity: fp.inten,
      roughness: 0.35,
      transparent: true,
      opacity: 0.9,
    });
    const fm = new THREE.Mesh(fGeo, fMat);
    const baseY = 0.25;
    fm.position.set(fp.x, baseY, fp.z);
    fireplaceGroup.add(fm);
    flameMeshes.push({
      mesh: fm,
      baseY,
      baseScale: new THREE.Vector3(1, 1, 1),
      phase: rng() * Math.PI * 2,
    });
  }

  // Rising tiny glowing ember sparks inside firebox
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffbb4a' });
  const sparkGeo = new THREE.SphereGeometry(0.011, 6, 4);
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Mesh(sparkGeo, sparkMat);
    const ox = (rng() - 0.5) * 0.36;
    const oz = (rng() - 0.5) * 0.18;
    sp.position.set(ox, 0.3, oz);
    fireplaceGroup.add(sp);
    emberParticles.push({
      mesh: sp,
      originX: ox,
      originZ: oz,
      speed: 0.45 + rng() * 0.55,
      phase: rng() * 10,
    });
  }

  // Small stack of spare firewood logs tucked beside the left of the hearth
  for (let i = 0; i < 5; i++) {
    const lx = -1.04 + (i % 3) * 0.085 + (i >= 3 ? 0.04 : 0);
    const ly = 0.055 + (i >= 3 ? 0.075 : 0);
    const spareLog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.048, 0.38, 9),
      matDarkOak,
    );
    spareLog.rotation.x = Math.PI / 2;
    spareLog.position.set(lx, ly, 0.06);
    spareLog.castShadow = true;
    fireplaceGroup.add(spareLog);
  }

  // Real CC0 Poly Haven antique brass hurricane lantern glowing softly on right corner of stone hearth apron!
  const hearthLanternModel = await loadGltfAsset(ctx.gltfLoader, './assets/lantern_01.glb');
  if (hearthLanternModel) {
    hearthLanternModel.name = 'hearth_hurricane_lantern';
    hearthLanternModel.position.set(0.68, 0.12, 0.38);
    hearthLanternModel.rotation.y = -0.45;
    hearthLanternModel.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.receiveShadow = true;
      }
    });
    const hFlame = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 8, 8),
      new THREE.MeshStandardMaterial({
        color: '#fff6d4',
        emissive: '#ffbe55',
        emissiveIntensity: 3.0,
      }),
    );
    hFlame.position.set(0, 0.14, 0);
    hearthLanternModel.add(hFlame);
    const hHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: ctx.pbr.warmHaloMap,
        color: '#ffd07a',
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    hHalo.position.set(0, 0.15, 0);
    hHalo.scale.set(0.36, 0.36, 1);
    hearthLanternModel.add(hHalo);
    fireplaceGroup.add(hearthLanternModel);
  }

  // Primary flickering warm fireplace PointLight (shadow-free for 60 FPS; dedicated 1-pass SpotLight below handles crisp interior hearth shadows!)
  const fireplaceLight = new THREE.PointLight('#ffa24e', 6.4, 14.0, 1.4);
  fireplaceLight.name = 'fireplace_point_light';
  fireplaceLight.position.set(-1.65, floorY + 0.58, -4.02);
  fireplaceLight.castShadow = false;
  root.add(fireplaceLight);

  // Single-face shadow-casting warm hearth SpotLight (6x faster than cubemap PointLight shadow!)
  const hearthShadowSpot = new THREE.SpotLight('#ff9d45', 3.4, 11.0, Math.PI * 0.44, 0.65, 1.5);
  hearthShadowSpot.position.set(-1.65, floorY + 0.72, -4.15);
  hearthShadowSpot.target.position.set(-0.2, floorY + 0.2, -1.8);
  hearthShadowSpot.castShadow = true;
  hearthShadowSpot.shadow.mapSize.set(1024, 1024);
  hearthShadowSpot.shadow.bias = -0.0008;
  hearthShadowSpot.shadow.normalBias = 0.025;
  root.add(hearthShadowSpot, hearthShadowSpot.target);

  // Balanced warm incandescent upper-room bounce light so interior luminance sits cozily around L~0.28 without harsh saturation
  const roomWarmFill = new THREE.PointLight('#ffe6c4', 4.4, 13.0, 1.35);
  roomWarmFill.name = 'interior_warm_fill';
  roomWarmFill.position.set(0.45, 2.55, -2.35);
  roomWarmFill.castShadow = false;
  root.add(roomWarmFill);

  // Soft hearth-side bounce light illuminating armchair, owl, stockings, wreath & wainscoting warmly
  const hearthBounceFill = new THREE.PointLight('#ffdbb0', 2.6, 9.5, 1.45);
  hearthBounceFill.name = 'interior_hearth_bounce';
  hearthBounceFill.position.set(-1.55, 1.55, -2.05);
  hearthBounceFill.castShadow = false;
  root.add(hearthBounceFill);

  // =========================================================================
  // 3. DECORATED MINIATURE CHRISTMAS TREE (x = +2.05, z = -3.75)
  // =========================================================================
  const treeGroup = new THREE.Group();
  treeGroup.name = 'christmas_tree';
  treeGroup.position.set(2.05, floorY, -3.75);
  root.add(treeGroup);

  // Plush crimson velvet tree skirt with gold border trim
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.9, 0.018, 32),
    matBurgundyFabric,
  );
  skirt.position.y = 0.009;
  skirt.receiveShadow = true;
  treeGroup.add(skirt);

  const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.014, 8, 40), matBrass);
  skirtTrim.rotation.x = Math.PI / 2;
  skirtTrim.position.y = 0.014;
  treeGroup.add(skirtTrim);

  // Trunk base
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 0.42, 12), matDarkOak);
  trunk.position.y = 0.21;
  trunk.castShadow = true;
  treeGroup.add(trunk);

  // Multi-tiered lush evergreen boughs built from sculpted overlapping radial bough clusters
  // (4 varied pine greens, never flat single-color cones!)
  const tierSpecs = [
    { y: 0.48, radius: 0.76, clusters: 11, boughLen: 0.46, boughRad: 0.22 },
    { y: 0.84, radius: 0.65, clusters: 10, boughLen: 0.42, boughRad: 0.2 },
    { y: 1.18, radius: 0.54, clusters: 9, boughLen: 0.37, boughRad: 0.18 },
    { y: 1.5, radius: 0.43, clusters: 8, boughLen: 0.32, boughRad: 0.16 },
    { y: 1.8, radius: 0.32, clusters: 7, boughLen: 0.26, boughRad: 0.14 },
    { y: 2.08, radius: 0.21, clusters: 6, boughLen: 0.2, boughRad: 0.11 },
    { y: 2.32, radius: 0.11, clusters: 5, boughLen: 0.15, boughRad: 0.085 },
  ];

  // Inner dark pine core so no hollow gaps peek through
  const coreGeo = new THREE.ConeGeometry(0.56, 2.05, 10);
  const coreMesh = new THREE.Mesh(coreGeo, pineMaterials[2]);
  coreMesh.position.y = 1.38;
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  treeGroup.add(coreMesh);

  const ornamentColors = [
    { color: '#cc2229', metal: 0.86, rough: 0.16 },
    { color: '#ebc049', metal: 0.9, rough: 0.14 },
    { color: '#1b824d', metal: 0.84, rough: 0.18 },
    { color: '#ece7dc', metal: 0.65, rough: 0.22 },
  ];
  const ornamentMats = ornamentColors.map(
    (o) =>
      new THREE.MeshStandardMaterial({
        color: o.color,
        metalness: o.metal,
        roughness: o.rough,
      }),
  );
  const ornamentGeo = new THREE.SphereGeometry(0.052, 12, 10);

  // Lush feathery instanced pine-needle sprig alpha cards layered across all 7 bough tiers!
  const treeSprigMat = new THREE.MeshStandardMaterial({
    map: ctx.pbr.pineSprigMap,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.0,
    color: '#c2dfb8',
    emissive: '#102415',
    emissiveIntensity: 0.24,
  });
  const treeSprigCards: Array<{ pos: THREE.Vector3; rot: THREE.Euler; scale: number; col: THREE.Color }> = [];
  const treeCardColors = [
    new THREE.Color('#6ba368'),
    new THREE.Color('#7cb876'),
    new THREE.Color('#528753'),
    new THREE.Color('#8ec485'),
  ];

  for (let ti = 0; ti < tierSpecs.length; ti++) {
    const tier = tierSpecs[ti];
    for (let ci = 0; ci < tier.clusters; ci++) {
      const a = (ci / tier.clusters) * Math.PI * 2 + ti * 0.42 + (rng() - 0.5) * 0.16;
      const boughMat = pineMaterials[(ci + ti) % pineMaterials.length];
      const boughGeo = new THREE.ConeGeometry(tier.boughRad * 0.86, tier.boughLen * 0.88, 7);
      const bough = new THREE.Mesh(boughGeo, boughMat);

      const dist = tier.radius * (0.58 + rng() * 0.12);
      bough.position.set(Math.cos(a) * dist, tier.y + (rng() - 0.5) * 0.05, Math.sin(a) * dist);
      // Tilt bough outward and slightly downward like natural spruce branches
      bough.rotation.order = 'YXZ';
      bough.rotation.y = -a + Math.PI / 2;
      bough.rotation.x = 1.18 + (rng() - 0.5) * 0.14;
      bough.scale.set(1.15, 1.0, 0.72);
      bough.castShadow = true;
      bough.receiveShadow = true;
      treeGroup.add(bough);

      // 4 feathery pine-needle sprig cards fanning outward at each bough cluster!
      for (let s = 0; s < 4; s++) {
        const sDist = tier.radius * (0.68 + rng() * 0.34);
        const sa = a + (rng() - 0.5) * 0.45;
        treeSprigCards.push({
          pos: new THREE.Vector3(
            Math.cos(sa) * sDist,
            tier.y + (rng() - 0.5) * 0.14,
            Math.sin(sa) * sDist,
          ),
          rot: new THREE.Euler(
            0.35 + (rng() - 0.5) * 0.9,
            -sa + Math.PI * 0.5 + (rng() - 0.5) * 0.8,
            (rng() - 0.5) * 1.1,
          ),
          scale: Math.max(0.24, tier.boughLen * (0.88 + rng() * 0.42)),
          col: treeCardColors[Math.floor(rng() * treeCardColors.length)],
        });
      }

      // Shiny metallic ornaments hanging cleanly at outer bough tips
      if ((ci + ti) % 2 === 0 && ti < 6) {
        const orn = new THREE.Mesh(ornamentGeo, ornamentMats[(ci + ti * 2) % ornamentMats.length]);
        const oDist = tier.radius * 0.98;
        orn.position.set(Math.cos(a) * oDist, tier.y - 0.04, Math.sin(a) * oDist);
        orn.scale.setScalar(0.85 + rng() * 0.35);
        treeGroup.add(orn);
      }
    }
  }

  if (treeSprigCards.length > 0) {
    const sprigPlane = new THREE.PlaneGeometry(1, 1);
    const sprigInst = new THREE.InstancedMesh(sprigPlane, treeSprigMat, treeSprigCards.length);
    const dummyS = new THREE.Object3D();
    for (let i = 0; i < treeSprigCards.length; i++) {
      const sc = treeSprigCards[i];
      dummyS.position.copy(sc.pos);
      dummyS.rotation.copy(sc.rot);
      dummyS.scale.setScalar(sc.scale);
      dummyS.updateMatrix();
      sprigInst.setMatrixAt(i, dummyS.matrix);
      sprigInst.setColorAt(i, sc.col);
    }
    sprigInst.instanceMatrix.needsUpdate = true;
    if (sprigInst.instanceColor) sprigInst.instanceColor.needsUpdate = true;
    sprigInst.castShadow = false;
    sprigInst.receiveShadow = true;
    treeGroup.add(sprigInst);
  }

  // Soft crown tuft
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 8), pineMaterials[1]);
  crown.position.y = 2.48;
  treeGroup.add(crown);

  // Spiraling warm glowing fairy-light bulbs (emissiveIntensity: 3.0) + delicate golden tinsel ribbon
  const fairyCount = 38;
  const bulbGeo = new THREE.SphereGeometry(0.023, 8, 6);
  const tinselPoints: THREE.Vector3[] = [];
  for (let i = 0; i < fairyCount; i++) {
    const t = i / (fairyCount - 1);
    const turns = 4.6;
    const angle = t * Math.PI * 2 * turns;
    const y = THREE.MathUtils.lerp(0.42, 2.38, t);
    const r = THREE.MathUtils.lerp(0.82, 0.12, t) + 0.02;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    tinselPoints.push(new THREE.Vector3(x, y, z));

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff6da',
      emissive: i % 5 === 0 ? '#ffb554' : '#ffd27d',
      emissiveIntensity: 3.0,
      roughness: 0.18,
    });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(x, y, z);
    treeGroup.add(bulb);
    fairyBulbs.push({ mat: bulbMat, phase: i * 0.72, baseIntensity: 3.0 });

    if (i % 2 === 0) {
      const tHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: ctx.pbr.warmHaloMap,
          color: '#ffd27d',
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      tHalo.position.set(x, y, z);
      tHalo.scale.set(0.24, 0.24, 1);
      treeGroup.add(tHalo);
    }
  }

  const tinselCurve = new THREE.CatmullRomCurve3(tinselPoints);
  const tinselTube = new THREE.Mesh(
    new THREE.TubeGeometry(tinselCurve, 80, 0.0085, 5, false),
    matBrass,
  );
  treeGroup.add(tinselTube);

  // Glowing golden 3D star topper
  const starGeo = createStarGeometry(0.17, 0.072, 0.045);
  const starMat = new THREE.MeshStandardMaterial({
    color: '#ffe280',
    emissive: '#ffbf3b',
    emissiveIntensity: 2.5,
    metalness: 0.65,
    roughness: 0.2,
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.position.set(0, 2.66, 0);
  starMesh.rotation.y = -0.35;
  treeGroup.add(starMesh);

  // 8 Colorful ribbon-wrapped presents neatly grounded around the tree skirt!
  const presentSpecs = [
    { x: -0.68, z: 0.42, w: 0.28, h: 0.22, d: 0.24, ry: 0.35, wrap: 0, rib: '#ebc049' },
    { x: -0.32, z: 0.68, w: 0.32, h: 0.18, d: 0.26, ry: -0.22, wrap: 1, rib: '#c82228' },
    { x: 0.14, z: 0.74, w: 0.24, h: 0.28, d: 0.22, ry: 0.48, wrap: 2, rib: '#e9c35c' },
    { x: 0.56, z: 0.56, w: 0.3, h: 0.2, d: 0.24, ry: -0.55, wrap: 3, rib: '#205b39' },
    { x: -0.8, z: -0.08, w: 0.26, h: 0.24, d: 0.24, ry: 0.72, wrap: 2, rib: '#d6282c' },
    { x: 0.76, z: 0.14, w: 0.25, h: 0.17, d: 0.28, ry: 0.18, wrap: 0, rib: '#f0e2c6' },
    { x: -0.04, z: 0.46, w: 0.22, h: 0.15, d: 0.2, ry: -0.38, wrap: 3, rib: '#c6242a' },
    { x: 0.42, z: -0.58, w: 0.28, h: 0.22, d: 0.24, ry: 0.25, wrap: 1, rib: '#e7bc4c' },
  ];
  for (const pr of presentSpecs) {
    const pGroup = new THREE.Group();
    const baseY = 0.018; // cleanly grounded atop tree skirt
    pGroup.position.set(pr.x, baseY, pr.z);
    pGroup.rotation.y = pr.ry;

    const wrapMat = new THREE.MeshStandardMaterial({
      map: maps.giftWraps[pr.wrap % maps.giftWraps.length],
      roughness: 0.55,
      metalness: 0.05,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(pr.w, pr.h, pr.d), wrapMat);
    box.position.y = pr.h * 0.5;
    box.castShadow = true;
    box.receiveShadow = true;
    pGroup.add(box);

    const ribMat = new THREE.MeshStandardMaterial({
      color: pr.rib,
      roughness: 0.34,
      metalness: 0.24,
    });
    const ribA = new THREE.Mesh(new THREE.BoxGeometry(pr.w + 0.008, pr.h + 0.008, 0.032), ribMat);
    ribA.position.y = pr.h * 0.5;
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.032, pr.h + 0.008, pr.d + 0.008), ribMat);
    ribB.position.y = pr.h * 0.5;
    pGroup.add(ribA, ribB);

    const bow = createRibbonBow(pr.rib, 0.78);
    bow.position.set(0, pr.h + 0.025, 0);
    bow.rotation.x = -Math.PI / 2;
    pGroup.add(bow);

    treeGroup.add(pGroup);
  }

  // =========================================================================
  // 4. LIVED-IN COZY FURNITURE & DETAILS
  // =========================================================================

  // 4A. Sculpted Vintage Victorian Armchair (Real CC0 Poly Haven armchair_01.glb, Grandpa's hearth spot!)
  const chairGroup = new THREE.Group();
  chairGroup.name = 'wingback_armchair';
  chairGroup.position.set(-2.32, floorY, -2.48);
  chairGroup.rotation.y = 1.72; // angled warmly toward fireplace & room center
  root.add(chairGroup);

  const plumpPillowGeo = createPlumpPillowGeometry(0.3, 0.27, 0.13);
  const armchairModel = await loadGltfAsset(ctx.gltfLoader, './assets/armchair_01.glb');
  if (armchairModel) {
    armchairModel.scale.setScalar(0.98);
    armchairModel.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material instanceof THREE.MeshStandardMaterial) {
          child.material.envMapIntensity = 0.28;
        }
      }
    });
    chairGroup.add(armchairModel);
  } else {
    const fallbackSeat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.72), matGreenQuilt);
    fallbackSeat.position.set(0, 0.21, 0);
    chairGroup.add(fallbackSeat);
  }

  // Plump sculpted knitted throw pillow nestled naturally against the sculpted armchair backrest
  const chairPillow = new THREE.Mesh(plumpPillowGeo, matPlaidPillow);
  chairPillow.position.set(-0.08, 0.52, -0.04);
  chairPillow.rotation.set(-0.22, 0.32, 0.1);
  chairPillow.scale.setScalar(0.88);
  chairPillow.castShadow = true;
  chairPillow.receiveShadow = true;
  chairGroup.add(chairPillow);

  // 4B. Sculpted Vintage Cottage Settee Sofa (Real CC0 Poly Haven sofa_01.glb, clear of owl stool & tree!)
  const sofaGroup = new THREE.Group();
  sofaGroup.name = 'cozy_settee';
  sofaGroup.position.set(0.42, floorY, -3.68);
  root.add(sofaGroup);

  const sofaModel = await loadGltfAsset(ctx.gltfLoader, './assets/sofa_01.glb');
  if (sofaModel) {
    // Normalized sofa_01 width is 1.89m -> scale X to 0.80 (~1.51m wide) so owl stool & Christmas tree have generous breathing room!
    sofaModel.scale.set(0.8, 0.94, 0.88);
    sofaModel.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material instanceof THREE.MeshStandardMaterial) {
          child.material.envMapIntensity = 0.28;
        }
      }
    });
    sofaGroup.add(sofaModel);
  } else {
    const fallbackSofa = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.44, 0.72), matBurgundyFabric);
    fallbackSofa.position.set(0, 0.22, 0);
    sofaGroup.add(fallbackSofa);
  }

  const sofaPillows = [
    { x: -0.46, y: 0.48, z: -0.11, ry: 0.38, rz: 0.12, mat: matCreamFabric, scale: 0.84 },
    { x: 0.46, y: 0.48, z: -0.11, ry: -0.38, rz: -0.12, mat: matGreenQuilt, scale: 0.84 },
    { x: 0.02, y: 0.47, z: -0.13, ry: 0.06, rz: -0.04, mat: matPlaidPillow, scale: 0.8 },
  ];
  for (const sp of sofaPillows) {
    const pil = new THREE.Mesh(plumpPillowGeo, sp.mat);
    pil.position.set(sp.x, sp.y, sp.z);
    pil.rotation.set(-0.22, sp.ry, sp.rz);
    pil.scale.setScalar(sp.scale);
    pil.castShadow = true;
    pil.receiveShadow = true;
    sofaGroup.add(pil);
  }

  // 4C. Round Low Cocoa Coffee Table (x = -0.10, z = -2.25) + 3 Steaming Cocoa Mugs + Gingerbread Cookies!
  const coffeeGroup = new THREE.Group();
  coffeeGroup.name = 'cocoa_coffee_table';
  coffeeGroup.position.set(-0.1, floorY, -2.25);
  root.add(coffeeGroup);

  const tableTopY = 0.39;
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.54, 0.048, 32), matTimber);
  tableTop.position.y = tableTopY - 0.024;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  coffeeGroup.add(tableTop);

  const lowerShelf = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.026, 24), matDarkOak);
  lowerShelf.position.y = 0.14;
  lowerShelf.receiveShadow = true;
  coffeeGroup.add(lowerShelf);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.37, 10), matDarkOak);
    tLeg.position.set(Math.cos(a) * 0.38, 0.185, Math.sin(a) * 0.38);
    tLeg.rotation.z = Math.cos(a) * 0.08;
    tLeg.rotation.x = -Math.sin(a) * 0.08;
    tLeg.castShadow = true;
    coffeeGroup.add(tLeg);
  }

  // Wooden serving tray
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.018, 24), matDarkOak);
  tray.position.set(-0.14, tableTopY + 0.009, -0.02);
  tray.receiveShadow = true;
  coffeeGroup.add(tray);

  // 3 Steaming miniature cocoa mugs with tiny marshmallow puffs!
  const mugSpecs = [
    { x: -0.24, z: -0.08, col: '#b82529', ry: 0.4 },
    { x: -0.04, z: -0.1, col: '#22593a', ry: 2.2 },
    { x: -0.15, z: 0.11, col: '#efe2cb', ry: -1.1 },
  ];
  const cocoaMat = new THREE.MeshStandardMaterial({ color: '#3b1e10', roughness: 0.18, metalness: 0.05 });
  const mallowMat = new THREE.MeshStandardMaterial({ color: '#fff9ef', roughness: 0.85 });

  for (const ms of mugSpecs) {
    const mugG = new THREE.Group();
    mugG.position.set(ms.x, tableTopY + 0.018, ms.z);
    mugG.rotation.y = ms.ry;

    const mugMat = new THREE.MeshStandardMaterial({ color: ms.col, roughness: 0.28, metalness: 0.06 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.046, 0.095, 14), mugMat);
    body.position.y = 0.048;
    body.castShadow = true;
    mugG.add(body);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 6, 12, Math.PI), mugMat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.048, 0.048, 0);
    mugG.add(handle);

    const cocoa = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.008, 12), cocoaMat);
    cocoa.position.y = 0.088;
    mugG.add(cocoa);

    // 3 tiny pillowy marshmallows floating in each mug
    for (let m = 0; m < 3; m++) {
      const ma = (m / 3) * Math.PI * 2 + 0.5;
      const mallow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 8), mallowMat);
      mallow.position.set(Math.cos(ma) * 0.018, 0.095, Math.sin(ma) * 0.018);
      mallow.rotation.set(0.25, m, 0.2);
      mugG.add(mallow);
    }

    coffeeGroup.add(mugG);

    // 2 whisper-soft radial-alpha translucent rising steam wisps per mug (never opaque spheres!)
    for (let s = 0; s < 2; s++) {
      const wMat = new THREE.SpriteMaterial({
        map: maps.steamWispTex,
        color: '#ffe9d2',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      });
      const wisp = new THREE.Sprite(wMat);
      const baseY = tableTopY + 0.125;
      wisp.position.set(ms.x, baseY, ms.z);
      wisp.scale.set(0.075, 0.13, 1);
      coffeeGroup.add(wisp);
      steamWisps.push({
        sprite: wisp,
        mat: wMat,
        originX: ms.x,
        originZ: ms.z,
        baseY,
        phase: rng() * Math.PI * 2 + s * 3.1,
      });
    }
  }

  // Glazed cream plate of gingerbread cookies!
  const plateMat = new THREE.MeshStandardMaterial({ color: '#f2e8d8', roughness: 0.24 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.016, 20), plateMat);
  plate.position.set(0.24, tableTopY + 0.008, 0.12);
  plate.receiveShadow = true;
  coffeeGroup.add(plate);

  const gingerMat = new THREE.MeshStandardMaterial({ color: '#9c5626', roughness: 0.82 });
  const icingMat = new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.5 });
  const cookieOffsets = [
    [-0.05, 0.016, -0.03, 0.2],
    [0.05, 0.016, -0.02, -0.4],
    [-0.02, 0.016, 0.05, 0.8],
    [0.06, 0.022, 0.04, 1.3],
    [0.0, 0.03, 0.0, -0.1],
  ];
  for (const [cx, cy, cz, ry] of cookieOffsets) {
    const ck = new THREE.Group();
    ck.position.set(0.24 + cx, tableTopY + cy, 0.12 + cz);
    ck.rotation.y = ry;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 0.046), gingerMat);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 10), gingerMat);
    head.position.z = -0.032;
    const arms = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.011, 0.015), gingerMat);
    arms.position.z = -0.006;
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), icingMat);
    btn.position.set(0, 0.007, 0.0);
    ck.add(torso, head, arms, btn);
    coffeeGroup.add(ck);
  }

  // Cozy round woven floor pouf cushion in front of coffee table (cocoa_pouf friend anchor!)
  const pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.17, 20), matCreamFabric);
  pouf.position.set(-0.08, floorY + 0.085, -1.52);
  pouf.castShadow = true;
  pouf.receiveShadow = true;
  root.add(pouf);

  // 4D. Wooden Console Side Table & Glowing Glass Tabletop Fishbowl (x = +2.55, z = -1.55)
  const consoleGroup = new THREE.Group();
  consoleGroup.name = 'console_fishbowl_table';
  consoleGroup.position.set(2.55, floorY, -1.55);
  consoleGroup.rotation.y = -0.22; // angled gently toward center, staying clear of +X window at z=-2.5
  root.add(consoleGroup);

  const consoleH = 0.7;
  const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.46), matTimber);
  consoleTop.position.y = consoleH - 0.022;
  consoleTop.castShadow = true;
  consoleTop.receiveShadow = true;
  consoleGroup.add(consoleTop);

  const drawerBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.4), matDarkOak);
  drawerBox.position.y = consoleH - 0.1;
  drawerBox.castShadow = true;
  consoleGroup.add(drawerBox);

  const drawerPull = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), matBrass);
  drawerPull.position.set(0, consoleH - 0.1, 0.215);
  consoleGroup.add(drawerPull);

  const consoleShelf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.38), matDarkOak);
  consoleShelf.position.y = 0.18;
  consoleGroup.add(consoleShelf);

  for (const [lx, lz] of [
    [-0.36, 0.18],
    [0.36, 0.18],
    [-0.36, -0.18],
    [0.36, -0.18],
  ]) {
    const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, consoleH - 0.04, 10), matDarkOak);
    cLeg.position.set(lx, (consoleH - 0.04) * 0.5, lz);
    cLeg.castShadow = true;
    consoleGroup.add(cLeg);
  }

  // Stacked vintage books on lower console shelf
  const cBook1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.045, 0.18),
    new THREE.MeshStandardMaterial({ color: '#7d2428', roughness: 0.72 }),
  );
  cBook1.position.set(-0.14, 0.218, 0.0);
  cBook1.rotation.y = 0.12;
  const cBook2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.21, 0.038, 0.16),
    new THREE.MeshStandardMaterial({ color: '#244b36', roughness: 0.74 }),
  );
  cBook2.position.set(-0.13, 0.26, 0.01);
  cBook2.rotation.y = -0.18;
  consoleGroup.add(cBook1, cBook2);

  // Glowing Glass Tabletop Fishbowl (ready for the Coral Fish friend!)
  const bowlGroup = new THREE.Group();
  bowlGroup.name = 'tabletop_fishbowl';
  bowlGroup.position.set(0, consoleH, 0);
  consoleGroup.add(bowlGroup);

  // Carved walnut stand ring
  const bowlStand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.038, 20), matDarkOak);
  bowlStand.position.y = 0.019;
  bowlGroup.add(bowlStand);

  const bowlCenterY = 0.24;
  // Transmissive glass sphere
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#e5f8ff',
    transmission: 0.9,
    opacity: 1,
    transparent: true,
    roughness: 0.06,
    metalness: 0.0,
    ior: 1.46,
    thickness: 0.08,
    envMapIntensity: 1.1,
    depthWrite: false,
  });
  const glassSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.225, 28, 20, 0, Math.PI * 2, 0.34, Math.PI - 0.42),
    glassMat,
  );
  glassSphere.position.y = bowlCenterY;
  glassSphere.renderOrder = 3;
  bowlGroup.add(glassSphere);

  // Flared glass rim lip at top opening
  const glassRim = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.01, 10, 24), glassMat);
  glassRim.rotation.x = Math.PI / 2;
  glassRim.position.y = bowlCenterY + 0.21;
  bowlGroup.add(glassRim);

  // Inner aqua water volume + subtle glowing top meniscus
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#32c7d1',
    emissive: '#106270',
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const waterBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.205, 22, 16, 0, Math.PI * 2, 0.72, Math.PI - 0.8),
    waterMat,
  );
  waterBody.position.y = bowlCenterY;
  waterBody.renderOrder = 2;
  bowlGroup.add(waterBody);

  const waterSurface = new THREE.Mesh(
    new THREE.CircleGeometry(0.155, 22),
    new THREE.MeshStandardMaterial({
      color: '#6cebf0',
      emissive: '#28a8b5',
      emissiveIntensity: 0.5,
      roughness: 0.14,
      transparent: true,
      opacity: 0.55,
    }),
  );
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.y = bowlCenterY + 0.13;
  bowlGroup.add(waterSurface);

  // Tiny pebble bed at bottom of fishbowl
  const pebbleCols = ['#d9c7a8', '#7fa6a4', '#b89f84', '#5c7f85'];
  for (let i = 0; i < 14; i++) {
    const pa = (i / 14) * Math.PI * 2 + rng() * 0.4;
    const pr = rng() * 0.11;
    const peb = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.018 + rng() * 0.012, 0),
      new THREE.MeshStandardMaterial({ color: pebbleCols[i % pebbleCols.length], roughness: 0.75 }),
    );
    peb.scale.set(1.2, 0.65, 1.0);
    peb.position.set(Math.cos(pa) * pr, 0.06 + (0.11 - pr) * 0.06, Math.sin(pa) * pr);
    bowlGroup.add(peb);
  }

  // Tiny glowing aquatic coral/kelp plant inside the fishbowl
  const coralGlowMat = new THREE.MeshStandardMaterial({
    color: '#5cf7dc',
    emissive: '#38e8cb',
    emissiveIntensity: 1.75,
    roughness: 0.35,
  });
  const coralPinkMat = new THREE.MeshStandardMaterial({
    color: '#ff8a7a',
    emissive: '#ff5d47',
    emissiveIntensity: 1.15,
    roughness: 0.42,
  });
  for (let i = 0; i < 5; i++) {
    const ca = (i / 5) * Math.PI * 2;
    const stem = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.011, 0.085 + rng() * 0.05, 5, 8),
      i % 2 === 0 ? coralGlowMat : coralPinkMat,
    );
    stem.position.set(Math.cos(ca) * 0.045 - 0.02, 0.13 + rng() * 0.02, Math.sin(ca) * 0.045);
    stem.rotation.set((rng() - 0.5) * 0.45, ca, (rng() - 0.5) * 0.45);
    bowlGroup.add(stem);
  }

  // Tiny rising bubbles inside fishbowl
  const bubbleMat = new THREE.MeshBasicMaterial({
    color: '#d8ffff',
    transparent: true,
    opacity: 0.72,
  });
  const bubbleGeo = new THREE.SphereGeometry(0.008, 6, 6);
  for (let i = 0; i < 6; i++) {
    const bub = new THREE.Mesh(bubbleGeo, bubbleMat);
    const ox = (rng() - 0.5) * 0.12;
    const oz = (rng() - 0.5) * 0.12;
    bub.position.set(ox, 0.12, oz);
    bowlGroup.add(bub);
    fishBubbles.push({ mesh: bub, originX: ox, originZ: oz, phase: rng() * Math.PI * 2 });
  }

  // Gentle glowing aqua PointLight inside fishbowl
  const fishbowlLight = new THREE.PointLight('#4de3df', 0.52, 2.3, 2.0);
  fishbowlLight.position.set(2.55, floorY + consoleH + bowlCenterY, -1.55);
  fishbowlLight.castShadow = false;
  root.add(fishbowlLight);

  // 4E. Cozy Bookshelf (x = -3.02, z = -1.12, facing +X, cleanly forward of -X window!)
  const shelfGroup = new THREE.Group();
  shelfGroup.name = 'bookshelf_nook';
  shelfGroup.position.set(-3.02, floorY, -1.12);
  shelfGroup.rotation.y = Math.PI / 2;
  root.add(shelfGroup);

  const bsW = 0.96;
  const bsH = 1.78;
  const bsD = 0.34;
  // Backboard, sides, crown & 4 shelves
  const bsBack = new THREE.Mesh(new THREE.BoxGeometry(bsW, bsH, 0.03), matDarkOak);
  bsBack.position.set(0, bsH * 0.5, -bsD * 0.5 + 0.015);
  shelfGroup.add(bsBack);

  for (const side of [-1, 1]) {
    const bsSide = new THREE.Mesh(new THREE.BoxGeometry(0.045, bsH, bsD), matTimber);
    bsSide.position.set(side * (bsW * 0.5 - 0.022), bsH * 0.5, 0);
    bsSide.castShadow = true;
    shelfGroup.add(bsSide);
  }
  const bsCrown = new THREE.Mesh(new THREE.BoxGeometry(bsW + 0.07, 0.06, bsD + 0.05), matDarkOak);
  bsCrown.position.set(0, bsH + 0.02, 0.015);
  shelfGroup.add(bsCrown);

  const shelfLevels = [0.08, 0.5, 0.92, 1.34];
  const bookPalette = ['#9c2529', '#255238', '#2a476b', '#b88332', '#6b2f45', '#875732', '#d4c3a1'];
  for (let si = 0; si < shelfLevels.length; si++) {
    const sy = shelfLevels[si];
    const plank = new THREE.Mesh(new THREE.BoxGeometry(bsW - 0.04, 0.036, bsD - 0.02), matTimber);
    plank.position.set(0, sy, 0);
    plank.receiveShadow = true;
    shelfGroup.add(plank);

    // Pack colorful varied-height miniature books on each shelf
    let bx = -bsW * 0.5 + 0.07;
    while (bx < bsW * 0.5 - 0.14) {
      if (si === 2 && bx > 0.05 && bx < 0.28) {
        // Little glass snowglobe on shelf 3!
        const sgBase = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.035, 12), matDarkOak);
        sgBase.position.set(bx + 0.08, sy + 0.035, 0.02);
        const sgDome = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), glassMat);
        sgDome.position.set(bx + 0.08, sy + 0.085, 0.02);
        shelfGroup.add(sgBase, sgDome);
        bx += 0.22;
        continue;
      }
      const bw = 0.032 + rng() * 0.028;
      const bh = 0.18 + rng() * 0.12;
      const bd = 0.17 + rng() * 0.05;
      const bMat = new THREE.MeshStandardMaterial({
        color: bookPalette[Math.floor(rng() * bookPalette.length)],
        roughness: 0.72,
      });
      const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      const tilt = rng() > 0.85 ? (rng() - 0.5) * 0.18 : 0;
      book.position.set(bx + bw * 0.5, sy + 0.018 + bh * 0.5, 0.01);
      book.rotation.z = tilt;
      book.castShadow = true;
      shelfGroup.add(book);
      bx += bw + 0.008;
    }
  }

  // Back wall floating oak shelf above the settee (x = +0.42, y = 2.02, z = -4.78)
  const wallShelf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.048, 0.22), matDarkOak);
  wallShelf.position.set(0.42, 2.02, -4.78);
  wallShelf.castShadow = true;
  root.add(wallShelf);

  // Vintage miniature brass clock + leaning colorful books on back wall shelf
  const clockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.07, 16), matDarkOak);
  clockBody.rotation.x = Math.PI / 2;
  clockBody.position.set(0.42, 2.13, -4.76);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.064, 16),
    new THREE.MeshStandardMaterial({ color: '#f4ead6', roughness: 0.4 }),
  );
  clockFace.position.set(0.42, 2.13, -4.722);
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.01, 8, 20), matBrass);
  clockRim.position.set(0.42, 2.13, -4.724);
  root.add(clockBody, clockFace, clockRim);

  for (let i = 0; i < 6; i++) {
    const bh = 0.16 + (i % 3) * 0.04;
    const wb = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, bh, 0.15),
      new THREE.MeshStandardMaterial({ color: bookPalette[i % bookPalette.length], roughness: 0.74 }),
    );
    wb.position.set(-0.02 + i * 0.048, 2.044 + bh * 0.5, -4.78);
    root.add(wb);
  }

  // Cozy framed miniature winter artwork on back wall below & flanking the oak shelf
  const makeWinterPainting = (variant: 'peaks' | 'pines'): THREE.CanvasTexture => {
    const [pc, pctx] = makeCanvas(256, 192);
    const skyG = pctx.createLinearGradient(0, 0, 0, 120);
    skyG.addColorStop(0, '#1d3252');
    skyG.addColorStop(1, '#5d7ea6');
    pctx.fillStyle = skyG;
    pctx.fillRect(0, 0, 256, 192);

    // Warm moon or dusk glow
    pctx.fillStyle = variant === 'peaks' ? '#ffe8b8' : '#ffd294';
    pctx.beginPath();
    pctx.arc(variant === 'peaks' ? 186 : 72, 46, 16, 0, Math.PI * 2);
    pctx.fill();

    // Snow hills / peaks
    pctx.fillStyle = '#c8d9ee';
    pctx.beginPath();
    pctx.moveTo(0, 138);
    pctx.lineTo(74, variant === 'peaks' ? 68 : 96);
    pctx.lineTo(154, 118);
    pctx.lineTo(212, variant === 'peaks' ? 76 : 92);
    pctx.lineTo(256, 132);
    pctx.lineTo(256, 192);
    pctx.lineTo(0, 192);
    pctx.closePath();
    pctx.fill();

    // Foreground twilight pine silhouettes
    pctx.fillStyle = '#1f4232';
    for (let i = 0; i < 6; i++) {
      const tx = 24 + i * 42;
      const th = 42 + (i % 3) * 14;
      pctx.beginPath();
      pctx.moveTo(tx, 168 - th);
      pctx.lineTo(tx - 18, 168);
      pctx.lineTo(tx + 18, 168);
      pctx.closePath();
      pctx.fill();
    }
    const tex = new THREE.CanvasTexture(pc);
    tex.colorSpace = THREE.SRGBColorSpace;
    maps.all.push(tex);
    return tex;
  };

  const frameSpecs = [
    { x: 0.08, y: 1.56, w: 0.44, h: 0.34, variant: 'peaks' as const },
    { x: 0.76, y: 1.56, w: 0.44, h: 0.34, variant: 'pines' as const },
  ];
  for (const fs of frameSpecs) {
    const fg = new THREE.Group();
    fg.position.set(fs.x, fs.y, -4.87);
    const outer = new THREE.Mesh(new THREE.BoxGeometry(fs.w + 0.06, fs.h + 0.06, 0.03), matDarkOak);
    const canvasPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(fs.w, fs.h),
      new THREE.MeshStandardMaterial({ map: makeWinterPainting(fs.variant), roughness: 0.65 }),
    );
    canvasPlane.position.z = 0.017;
    fg.add(outer, canvasPlane);
    root.add(fg);
  }

  // 4F. Warm Glowing Amber Wall Sconces (back wall & side walls, clear of windows)
  const sconceSpecs = [
    { pos: [-0.52, 2.16, -4.85], ry: 0 },
    { pos: [1.34, 2.16, -4.85], ry: 0 },
    { pos: [-3.25, 2.08, -3.92], ry: Math.PI / 2 },
    { pos: [3.25, 2.08, -1.05], ry: -Math.PI / 2 },
  ];
  const sconceGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffe8b5',
    emissive: '#ffbb5c',
    emissiveIntensity: 2.5,
    roughness: 0.2,
    transparent: true,
    opacity: 0.92,
  });
  for (const sc of sconceSpecs) {
    const sg = new THREE.Group();
    sg.position.set(sc.pos[0], sc.pos[1], sc.pos[2]);
    sg.rotation.y = sc.ry;

    const backplate = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.024, 12), matIron);
    backplate.rotation.x = Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.11), matIron);
    arm.position.set(0, -0.02, 0.06);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.028, 0.032, 12), matBrass);
    cup.position.set(0, 0.0, 0.11);
    const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.11, 12), sconceGlassMat);
    globe.position.set(0, 0.072, 0.11);
    sg.add(backplate, arm, cup, globe);
    root.add(sg);
  }

  // =========================================================================
  // 5. HEARTH STOOL & RESIDENT #1: BABY OWL (x = -0.55, y = 0.42, z = -3.85)
  // =========================================================================
  const stoolGroup = new THREE.Group();
  stoolGroup.name = 'owl_hearth_stool';
  stoolGroup.position.set(-0.55, floorY, -3.85);
  root.add(stoolGroup);

  const stoolHeight = 0.34; // floorY (0.08) + 0.34 = 0.42 exact perch height!
  const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.042, 22), matTimber);
  stoolTop.position.y = stoolHeight - 0.021;
  stoolTop.castShadow = true;
  stoolTop.receiveShadow = true;
  stoolGroup.add(stoolTop);

  const stoolRing = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.012, 8, 20), matDarkOak);
  stoolRing.rotation.x = Math.PI / 2;
  stoolRing.position.y = 0.11;
  stoolGroup.add(stoolRing);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35;
    const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, stoolHeight - 0.02, 10), matDarkOak);
    sLeg.position.set(Math.cos(a) * 0.13, (stoolHeight - 0.02) * 0.5, Math.sin(a) * 0.13);
    sLeg.rotation.z = Math.cos(a) * 0.13;
    sLeg.rotation.x = -Math.sin(a) * 0.13;
    sLeg.castShadow = true;
    stoolGroup.add(sLeg);
  }

  // Load Resident #1 Baby Owl perched adorably on the hearth stool!
  let owlHandle: MiniatureOwlHandle | null = null;
  let owlReactionTimeout: number | null = null;
  try {
    owlHandle = await createMiniatureOwl({
      gltfLoader: ctx.gltfLoader,
      renderer: ctx.renderer,
      scale: 0.34,
      initialAnimation: 'idle',
    });
    owlHandle.root.position.set(-0.55, floorY + stoolHeight, -3.85);
    owlHandle.root.rotation.y = 0.48;
    root.add(owlHandle.root);
  } catch (err) {
    console.warn('[cottageInterior] Failed to load miniature owl:', err);
  }

  const triggerOwlReaction = (): void => {
    if (!owlHandle) return;
    const nextAnim: OwlAnimationName = owlHandle.getCurrentAnimation() === 'hop' ? 'happyFlap' : 'hop';
    owlHandle.play(nextAnim, 0.2);
    if (owlReactionTimeout !== null) {
      window.clearTimeout(owlReactionTimeout);
    }
    owlReactionTimeout = window.setTimeout(() => {
      owlHandle?.play('idle', 0.35);
      owlReactionTimeout = null;
    }, 1500);
  };

  // =========================================================================
  // 6. PER-FRAME ANIMATION & CLEAN DISPOSAL
  // =========================================================================
  const fireBaseX = -1.65;
  const fireBaseY = floorY + 0.58;
  const fireBaseZ = -4.02;

  const update = (dt: number, elapsed: number): void => {
    // Warm organic fireplace crackle flicker
    const flicker =
      Math.sin(elapsed * 7.3) * 0.12 +
      Math.sin(elapsed * 13.7 + 1.4) * 0.07 +
      Math.sin(elapsed * 23.1 + 0.6) * 0.035;
    fireplaceLight.intensity = 6.0 + flicker * 1.9;
    fireplaceLight.position.set(
      fireBaseX + Math.sin(elapsed * 9.5) * 0.024,
      fireBaseY + Math.cos(elapsed * 11.2) * 0.018,
      fireBaseZ + Math.sin(elapsed * 8.1) * 0.016,
    );
    emberBedMat.emissiveIntensity = 2.25 + flicker * 0.85;

    // Dancing hearth flames
    for (const f of flameMeshes) {
      const wave = Math.sin(elapsed * 8.5 + f.phase);
      const wave2 = Math.cos(elapsed * 14.2 + f.phase * 1.7);
      f.mesh.scale.set(
        f.baseScale.x * (0.9 + 0.16 * wave2),
        f.baseScale.y * (0.86 + 0.24 * wave),
        f.baseScale.z * (0.92 + 0.12 * wave2),
      );
      f.mesh.rotation.z = wave * 0.16;
      f.mesh.rotation.x = wave2 * 0.1;
    }

    // Rising tiny glowing ember sparks
    for (const em of emberParticles) {
      const cycle = ((elapsed * em.speed + em.phase) % 1.0 + 1.0) % 1.0;
      em.mesh.position.set(
        em.originX + Math.sin(elapsed * 3.8 + em.phase) * 0.06,
        0.28 + cycle * 0.62,
        em.originZ + Math.cos(elapsed * 3.1 + em.phase) * 0.04,
      );
      const s = Math.sin(cycle * Math.PI);
      em.mesh.scale.setScalar(0.25 + s * 0.9);
    }

    // Gentle candle flame sway
    for (const cf of candleFlames) {
      const sway = Math.sin(elapsed * 6.2 + cf.phase);
      cf.mesh.scale.set(0.92 + sway * 0.08, 0.95 + Math.cos(elapsed * 9.1 + cf.phase) * 0.1, 0.92);
      cf.mesh.rotation.z = sway * 0.09;
    }

    // Subtle fairy light twinkle on Christmas tree & ceiling rafters
    for (const fb of fairyBulbs) {
      fb.mat.emissiveIntensity = fb.baseIntensity * (0.82 + 0.24 * Math.sin(elapsed * 2.6 + fb.phase));
    }

    // Gentle rotating star shimmer
    starMesh.rotation.y = -0.35 + Math.sin(elapsed * 1.2) * 0.12;

    // Rising whisper-soft cocoa mug steam wisps
    for (const sw of steamWisps) {
      const cycle = ((elapsed * 0.28 + sw.phase) % 1.0 + 1.0) % 1.0;
      sw.sprite.position.set(
        sw.originX + Math.sin(elapsed * 1.6 + sw.phase) * 0.016,
        sw.baseY + cycle * 0.2,
        sw.originZ + Math.cos(elapsed * 1.3 + sw.phase) * 0.014,
      );
      const fade = Math.sin(cycle * Math.PI);
      sw.mat.opacity = fade * 0.16;
      const wScale = 0.06 + cycle * 0.055;
      const hScale = 0.1 + cycle * 0.095;
      sw.sprite.scale.set(wScale, hScale, 1);
      sw.sprite.visible = fade > 0.03;
    }

    // Rising fishbowl bubbles
    for (const fb of fishBubbles) {
      const cycle = ((elapsed * 0.42 + fb.phase) % 1.0 + 1.0) % 1.0;
      fb.mesh.position.set(
        fb.originX + Math.sin(elapsed * 3.0 + fb.phase) * 0.012,
        0.1 + cycle * 0.25,
        fb.originZ + Math.cos(elapsed * 2.6 + fb.phase) * 0.012,
      );
      fb.mesh.scale.setScalar(0.6 + Math.sin(cycle * Math.PI) * 0.6);
    }

    // Update Resident #1 Baby Owl
    owlHandle?.update(dt, elapsed);
  };

  const dispose = (): void => {
    if (owlReactionTimeout !== null) {
      window.clearTimeout(owlReactionTimeout);
      owlReactionTimeout = null;
    }
    owlHandle?.dispose();
    for (const t of maps.all) {
      t.dispose();
    }
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Sprite).isSprite) {
        const renderable = obj as THREE.Mesh | THREE.Sprite;
        if (renderable.geometry && !disposedGeos.has(renderable.geometry)) {
          disposedGeos.add(renderable.geometry);
          renderable.geometry.dispose();
        }
        const mats = Array.isArray(renderable.material)
          ? renderable.material
          : [renderable.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  return {
    root,
    friendAnchors: FRIEND_ANCHORS.map((a) => ({
      ...a,
      position: [...a.position] as [number, number, number],
    })),
    fireplaceLight,
    owlInteractive: owlHandle?.skinnedMesh,
    triggerOwlReaction: owlHandle ? triggerOwlReaction : undefined,
    update,
    dispose,
  };
}
