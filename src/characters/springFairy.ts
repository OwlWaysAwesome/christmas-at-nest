import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface SpringFairyHandle {
  root: THREE.Group;
  bones: {
    hips: THREE.Group;
    spine: THREE.Group;
    chest: THREE.Group;
    neck: THREE.Group;
    head: THREE.Group;
    wingL: THREE.Group;
    wingR: THREE.Group;
    shoulderL: THREE.Group;
    shoulderR: THREE.Group;
    legL: THREE.Group;
    legR: THREE.Group;
  };
  stats: {
    triangles: number;
    meshes: number;
  };
  update(dt: number, elapsed: number, animateIdle?: boolean): void;
  dispose(): void;
}

interface FairyTextures {
  hairDiff: THREE.Texture;
  hairNor: THREE.Texture;
  leafGreenDiff: THREE.Texture;
  leafGreenNor: THREE.Texture;
  leafYellowDiff: THREE.Texture;
  leafYellowNor: THREE.Texture;
  eyeIris: THREE.Texture;
  wingCard: THREE.Texture;
  wingNor: THREE.Texture;
  faceSkin: THREE.CanvasTexture;
}

const H = 1.6; // Normalized showcase height: 1.60 m (shoe soles y = 0.000, top of bun y = 1.600)

function loadTex(
  loader: THREE.TextureLoader,
  url: string,
  isColor: boolean,
  maxAniso: number,
  wrap: THREE.Wrapping = THREE.ClampToEdgeWrapping,
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = wrap;
        tex.wrapT = wrap;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject,
    );
  });
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function gauss(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

interface LoftRing {
  cx?: number;
  cy: number;
  cz?: number;
  rx: number;
  rz: number;
  tiltX?: number;
  tiltZ?: number;
  shapeFn?: (theta: number) => { sx: number; sz: number; dy?: number };
}

function buildLoftGeometry(
  rings: LoftRing[],
  radialSegs: number,
  options?: { capBottom?: boolean; capTop?: boolean; uRepeat?: number; vRepeat?: number },
): THREE.BufferGeometry {
  const capBottom = options?.capBottom ?? false;
  const capTop = options?.capTop ?? false;
  const uRepeat = options?.uRepeat ?? 1;
  const vRepeat = options?.vRepeat ?? 1;

  const ringCount = rings.length;
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const cx = ring.cx ?? 0;
    const cy = ring.cy;
    const cz = ring.cz ?? 0;
    const tiltX = ring.tiltX ?? 0;
    const tiltZ = ring.tiltZ ?? 0;
    const cosTX = Math.cos(tiltX);
    const sinTX = Math.sin(tiltX);
    const cosTZ = Math.cos(tiltZ);
    const sinTZ = Math.sin(tiltZ);
    const v = (r / Math.max(1, ringCount - 1)) * vRepeat;

    for (let s = 0; s <= radialSegs; s++) {
      const uFrac = s / radialSegs;
      const theta = uFrac * Math.PI * 2;
      const mod = ring.shapeFn ? ring.shapeFn(theta) : { sx: 1, sz: 1, dy: 0 };
      let lx = Math.sin(theta) * ring.rx * mod.sx;
      let ly = mod.dy ?? 0;
      let lz = Math.cos(theta) * ring.rz * mod.sz;

      if (tiltX !== 0) {
        const ny = ly * cosTX - lz * sinTX;
        const nz = ly * sinTX + lz * cosTX;
        ly = ny;
        lz = nz;
      }
      if (tiltZ !== 0) {
        const nx = lx * cosTZ - ly * sinTZ;
        const ny = lx * sinTZ + ly * cosTZ;
        lx = nx;
        ly = ny;
      }

      positions.push(cx + lx, cy + ly, cz + lz);
      uvs.push(uFrac * uRepeat, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * cols + s;
      const b = r * cols + (s + 1);
      const c = (r + 1) * cols + s;
      const d = (r + 1) * cols + (s + 1);
      indices.push(a, b, d, a, d, c);
    }
  }

  if (capBottom && ringCount > 0) {
    const first = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(first.cx ?? 0, first.cy, first.cz ?? 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, s + 1, s);
    }
  }

  if (capTop && ringCount > 0) {
    const last = rings[ringCount - 1];
    const centerIdx = positions.length / 3;
    const base = (ringCount - 1) * cols;
    positions.push(last.cx ?? 0, last.cy, last.cz ?? 0);
    uvs.push(0.5, vRepeat);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, base + s, base + s + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface CurveLoftSample {
  pos: THREE.Vector3;
  rx: number;
  rz: number;
  shapeFn?: (theta: number) => { sx: number; sz: number };
}

function buildCurveLoftGeometry(
  samples: CurveLoftSample[],
  radialSegs: number,
  options?: { capStart?: boolean; capEnd?: boolean; upHint?: THREE.Vector3; uRepeat?: number; vRepeat?: number },
): THREE.BufferGeometry {
  const n = samples.length;
  const cols = radialSegs + 1;
  const uRepeat = options?.uRepeat ?? 1;
  const vRepeat = options?.vRepeat ?? 1;
  const upHint = (options?.upHint ?? new THREE.Vector3(0, 0, 1)).clone().normalize();

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const prev = samples[Math.max(0, i - 1)].pos;
    const next = samples[Math.min(n - 1, i + 1)].pos;
    const t = next.clone().sub(prev);
    if (t.lengthSq() < 1e-10) t.set(0, -1, 0);
    tangents.push(t.normalize());
  }

  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  const t0 = tangents[0];
  let n0 = upHint.clone().sub(t0.clone().multiplyScalar(upHint.dot(t0)));
  if (n0.lengthSq() < 1e-6) {
    n0 = new THREE.Vector3(1, 0, 0).sub(t0.clone().multiplyScalar(t0.x));
  }
  n0.normalize();
  const b0 = new THREE.Vector3().crossVectors(t0, n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  for (let i = 1; i < n; i++) {
    const prevT = tangents[i - 1];
    const curT = tangents[i];
    const axis = new THREE.Vector3().crossVectors(prevT, curT);
    const prevN = normals[i - 1].clone();
    if (axis.lengthSq() > 1e-10) {
      const angle = Math.acos(clamp(prevT.dot(curT), -1, 1));
      prevN.applyAxisAngle(axis.normalize(), angle);
    }
    prevN.sub(curT.clone().multiplyScalar(prevN.dot(curT))).normalize();
    const curB = new THREE.Vector3().crossVectors(curT, prevN).normalize();
    normals.push(prevN);
    binormals.push(curB);
  }

  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const N = normals[i];
    const B = binormals[i];
    const v = (i / Math.max(1, n - 1)) * vRepeat;

    for (let j = 0; j <= radialSegs; j++) {
      const uFrac = j / radialSegs;
      const theta = uFrac * Math.PI * 2;
      const mod = s.shapeFn ? s.shapeFn(theta) : { sx: 1, sz: 1 };
      const c = Math.cos(theta) * s.rz * mod.sz;
      const sn = Math.sin(theta) * s.rx * mod.sx;
      positions.push(
        s.pos.x + N.x * c + B.x * sn,
        s.pos.y + N.y * c + B.y * sn,
        s.pos.z + N.z * c + B.z * sn,
      );
      uvs.push(uFrac * uRepeat, v);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = (i + 1) * cols + j;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  if (options?.capStart) {
    const ci = positions.length / 3;
    positions.push(samples[0].pos.x, samples[0].pos.y, samples[0].pos.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(ci, j, j + 1);
    }
  }
  if (options?.capEnd) {
    const ci = positions.length / 3;
    const base = (n - 1) * cols;
    const last = samples[n - 1].pos;
    positions.push(last.x, last.y, last.z);
    uvs.push(0.5, vRepeat);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(ci, base + j + 1, base + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function smoothSplineLoft(
  ctrl: [number, number, number, number, number][],
  steps: number,
  radialSegs: number,
  upHint: THREE.Vector3 = new THREE.Vector3(0, 0, 1),
  uRepeat = 1,
  vRepeat = 1,
): THREE.BufferGeometry {
  const posCurve = new THREE.CatmullRomCurve3(
    ctrl.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    'centripetal',
    0.5,
  );
  const radCurve = new THREE.CatmullRomCurve3(
    ctrl.map(([, , , rx, rz], idx) => new THREE.Vector3(rx, rz, idx / Math.max(1, ctrl.length - 1))),
    false,
    'centripetal',
    0.5,
  );

  const samples: CurveLoftSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = posCurve.getPoint(t);
    const r = radCurve.getPoint(t);
    samples.push({
      pos: p,
      rx: Math.max(0.001, r.x),
      rz: Math.max(0.001, r.y),
    });
  }
  return buildCurveLoftGeometry(samples, radialSegs, {
    capStart: true,
    capEnd: true,
    upHint,
    uRepeat,
    vRepeat,
  });
}

/**
 * Twist-free sculpted hair lock builder!
 * Aligns every cross-section frame strictly to the outward radial cranium normal so hair bangs
 * wrap around the forehead like silky Pixar clay ribbons with ZERO pinching or twisting!
 */
function createCraniumHairLock(
  ctrl: [number, number, number, number, number][], // [x, y, z, width, thickness]
  steps = 18,
  radialSegs = 12,
): THREE.BufferGeometry {
  const posCurve = new THREE.CatmullRomCurve3(
    ctrl.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    'centripetal',
    0.5,
  );
  const radCurve = new THREE.CatmullRomCurve3(
    ctrl.map(([, , , w, th], idx) => new THREE.Vector3(w, th, idx / Math.max(1, ctrl.length - 1))),
    false,
    'centripetal',
    0.5,
  );

  const craniumCenter = new THREE.Vector3(0, 0.015, -0.008);
  const cols = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = posCurve.getPoint(t);
    const tang = posCurve.getTangent(t).normalize();
    const r = radCurve.getPoint(t);
    const halfW = Math.max(0.0015, r.x);
    const halfT = Math.max(0.0012, r.y);

    // Outward cranium normal orthogonalized against lock tangent -> 100% twist-free!
    const out = p.clone().sub(craniumCenter).normalize();
    out.sub(tang.clone().multiplyScalar(out.dot(tang))).normalize();
    const side = new THREE.Vector3().crossVectors(tang, out).normalize();

    for (let j = 0; j <= radialSegs; j++) {
      const uFrac = j / radialSegs;
      const theta = uFrac * Math.PI * 2;
      // Soft pillowy sculpted hair cross-section (slightly flatter inner side hugging skull, plush rounded outer ridge!)
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const outScale = cosT > 0 ? 1.0 : 0.65;
      const px = p.x + out.x * (cosT * halfT * outScale) + side.x * (sinT * halfW);
      const py = p.y + out.y * (cosT * halfT * outScale) + side.y * (sinT * halfW);
      const pz = p.z + out.z * (cosT * halfT * outScale) + side.z * (sinT * halfW);
      positions.push(px, py, pz);
      // Hair strands run straight along lock length (v = t * 1.1)!
      uvs.push(uFrac * 0.9, t * 1.1);
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  // Smooth rounded start & end caps
  const startIdx = positions.length / 3;
  const p0 = posCurve.getPoint(0);
  positions.push(p0.x, p0.y, p0.z);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) indices.push(startIdx, j, j + 1);

  const endIdx = positions.length / 3;
  const pEnd = posCurve.getPoint(1);
  const base = steps * cols;
  positions.push(pEnd.x, pEnd.y, pEnd.z);
  uvs.push(0.5, 1.1);
  for (let j = 0; j < radialSegs; j++) indices.push(endIdx, base + j + 1, base + j);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates the rich hand-painted 1024x1024 Pixar-style face UV texture mapped directly to our
 * sculpted head UV space.
 */
function createFairyFaceSkinTexture(maxAniso: number): THREE.CanvasTexture {
  const W = 1024;
  const Hpx = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Hpx;
  const ctx = canvas.getContext('2d')!;

  // 1) Warm luminous Pixar honey-peach skin base
  const bg = ctx.createLinearGradient(0, 0, 0, Hpx);
  bg.addColorStop(0.0, '#e8b38f');
  bg.addColorStop(0.32, '#f2c3a0');
  bg.addColorStop(0.68, '#f0be9a');
  bg.addColorStop(1.0, '#dca482');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, Hpx);

  const toXY = (u: number, v: number): [number, number] => [u * W, (1 - v) * Hpx];

  // Subtle forehead & nose bridge radiance
  {
    const [fx, fy] = toXY(0.5, 0.59);
    const fg = ctx.createRadialGradient(fx, fy, 8, fx, fy, 115);
    fg.addColorStop(0.0, 'rgba(255, 236, 216, 0.34)');
    fg.addColorStop(1.0, 'rgba(255, 236, 216, 0.0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 124, 78, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) Warm rosy-peach Pixar cheek blush on both cheeks
  for (const side of [-1, 1]) {
    const [bx, by] = toXY(0.5 + side * 0.092, 0.376);
    const grad = ctx.createRadialGradient(bx, by, 8, bx, by, 84);
    grad.addColorStop(0.0, 'rgba(226, 98, 84, 0.56)');
    grad.addColorStop(0.45, 'rgba(230, 118, 100, 0.30)');
    grad.addColorStop(1.0, 'rgba(230, 118, 100, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 88, 66, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3) Soft rosy-peach nose tip glow + delicate nostrils
  {
    const [nx, ny] = toXY(0.5, 0.394);
    const grad = ctx.createRadialGradient(nx, ny, 2, nx, ny, 25);
    grad.addColorStop(0.0, 'rgba(224, 112, 92, 0.36)');
    grad.addColorStop(1.0, 'rgba(224, 112, 92, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(nx, ny, 25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(154, 82, 64, 0.28)';
    for (const s of [-1, 1]) {
      const [nsx, nsy] = toXY(0.5 + s * 0.011, 0.377);
      ctx.beginPath();
      ctx.ellipse(nsx, nsy, 4.8, 2.5, s * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4) Soft orbital socket depth + delicate upper eyelid fold crease
  for (const side of [-1, 1]) {
    const [ex, ey] = toXY(0.5 + side * 0.072, 0.468);
    const sock = ctx.createRadialGradient(ex, ey, 16, ex, ey, 62);
    sock.addColorStop(0.0, 'rgba(176, 104, 80, 0.32)');
    sock.addColorStop(0.65, 'rgba(190, 120, 94, 0.14)');
    sock.addColorStop(1.0, 'rgba(190, 120, 94, 0.0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 62, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 82, 62, 0.44)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const [c0x, c0y] = toXY(0.5 + side * 0.032, 0.506);
    const [c1x, c1y] = toXY(0.5 + side * 0.072, 0.530);
    const [c2x, c2y] = toXY(0.5 + side * 0.112, 0.502);
    ctx.moveTo(c0x, c0y);
    ctx.quadraticCurveTo(c1x, c1y, c2x, c2y);
    ctx.stroke();
  }

  // 5) Sweet, fuller rose-coral smiling Pixar lips with upturned dimple corners!
  {
    const [mlX, mlY] = toXY(0.451, 0.314);
    const [mrX, mrY] = toXY(0.549, 0.314);
    const [mcX, mcY] = toXY(0.500, 0.294);

    const lipHalo = ctx.createRadialGradient(mcX, mcY, 8, mcX, mcY, 56);
    lipHalo.addColorStop(0.0, 'rgba(208, 102, 86, 0.24)');
    lipHalo.addColorStop(1.0, 'rgba(208, 102, 86, 0.0)');
    ctx.fillStyle = lipHalo;
    ctx.beginPath();
    ctx.ellipse(mcX, mcY, 60, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upper lip Cupid's bow
    ctx.fillStyle = 'rgba(198, 82, 70, 0.96)';
    ctx.beginPath();
    ctx.moveTo(mlX, mlY);
    ctx.quadraticCurveTo(mcX - 22, mcY - 16, mcX - 9, mcY - 14);
    ctx.quadraticCurveTo(mcX, mcY - 8, mcX + 9, mcY - 14);
    ctx.quadraticCurveTo(mcX + 22, mcY - 16, mrX, mrY);
    ctx.quadraticCurveTo(mcX, mcY + 6, mlX, mlY);
    ctx.closePath();
    ctx.fill();

    // Plump rosy-coral lower lip
    ctx.fillStyle = 'rgba(220, 106, 94, 0.92)';
    ctx.beginPath();
    ctx.moveTo(mlX + 4, mlY + 1);
    ctx.quadraticCurveTo(mcX, mcY + 28, mrX - 4, mrY + 1);
    ctx.quadraticCurveTo(mcX, mcY + 5, mlX + 4, mlY + 1);
    ctx.closePath();
    ctx.fill();

    // Soft glossy lip sheen
    const sheen = ctx.createRadialGradient(mcX, mcY + 11, 1, mcX, mcY + 11, 18);
    sheen.addColorStop(0.0, 'rgba(255, 228, 218, 0.66)');
    sheen.addColorStop(1.0, 'rgba(255, 228, 218, 0.0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.ellipse(mcX, mcY + 11, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp warm smile parting crease with gentle happy upturned corners
    ctx.strokeStyle = 'rgba(116, 36, 34, 0.86)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mlX - 3, mlY - 3);
    ctx.quadraticCurveTo(mcX, mcY + 9, mrX + 3, mrY - 3);
    ctx.stroke();

    // Soft chin dimple hollow
    const chinSh = ctx.createRadialGradient(mcX, mcY + 30, 2, mcX, mcY + 30, 22);
    chinSh.addColorStop(0.0, 'rgba(162, 96, 74, 0.24)');
    chinSh.addColorStop(1.0, 'rgba(162, 96, 74, 0.0)');
    ctx.fillStyle = chinSh;
    ctx.beginPath();
    ctx.ellipse(mcX, mcY + 30, 24, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6) Gentle jawline underside AO
  const neckGrad = ctx.createLinearGradient(0, Hpx * 0.78, 0, Hpx);
  neckGrad.addColorStop(0.0, 'rgba(164, 96, 72, 0.0)');
  neckGrad.addColorStop(1.0, 'rgba(154, 88, 66, 0.28)');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(0, Hpx * 0.78, W, Hpx * 0.22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the sleek, sweet heart-oval sculpted Pixar fairy head mesh (smooth C2 sculpt fields).
 */
function createSculptedFairyHeadGeometry(): THREE.BufferGeometry {
  const segU = 48;
  const segV = 34;
  const cols = segU + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const vFrac = iv / segV;
    const phi = Math.PI * (1 - vFrac);
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let iu = 0; iu <= segU; iu++) {
      const uFrac = iu / segU;
      const theta = (uFrac - 0.5) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Sweeter, slightly sleeker Pixar heart-oval proportions (matching fairy-reference.png!)
      let rx = 0.114;
      let ry = 0.132;
      let rz = 0.120;

      // Clean heart-shaped jaw taper below cheekbones
      const lowerMask = smoothstep(0.49, 0.09, vFrac);
      rx *= 1.0 - 0.30 * lowerMask;
      const cheekBand = gauss(vFrac, 0.375, 0.095);
      rx *= 1.0 + 0.062 * cheekBand;

      // Full rounded cranium back
      const backMask = smoothstep(0.05, -0.65, cosT);
      rz *= 1.0 + 0.08 * backMask * smoothstep(0.22, 0.68, vFrac);

      let x = rx * sinP * sinT;
      let y = ry * cosP;
      let z = rz * sinP * cosT;

      const frontWeight = smoothstep(-0.05, 0.45, cosT);

      // 1) Delicate soft chin
      const chinField = gauss(uFrac, 0.5, 0.050) * gauss(vFrac, 0.195, 0.054) * frontWeight;
      z += 0.010 * chinField;
      y -= 0.008 * chinField;

      // 2) Cute full Pixar cheekbones
      const cheekL = gauss(uFrac, 0.5 + 0.092, 0.046) * gauss(vFrac, 0.376, 0.064);
      const cheekR = gauss(uFrac, 0.5 - 0.092, 0.046) * gauss(vFrac, 0.376, 0.064);
      const cheekField = (cheekL + cheekR) * frontWeight;
      z += 0.014 * cheekField;
      x += Math.sign(x) * 0.005 * cheekField;

      // 3) Smoothly recessed almond orbital sockets so eyes & lids sit cleanly flush!
      const eyeL = gauss(uFrac, 0.5 + 0.072, 0.036) * gauss(vFrac, 0.468, 0.044);
      const eyeR = gauss(uFrac, 0.5 - 0.072, 0.036) * gauss(vFrac, 0.468, 0.044);
      z -= 0.026 * (eyeL + eyeR) * frontWeight;

      // 4) Soft brow ridge & rounded forehead
      const browL = gauss(uFrac, 0.5 + 0.072, 0.046) * gauss(vFrac, 0.555, 0.030);
      const browR = gauss(uFrac, 0.5 - 0.072, 0.046) * gauss(vFrac, 0.555, 0.030);
      z += 0.007 * (browL + browR) * frontWeight;
      const forehead = gauss(uFrac, 0.5, 0.14) * gauss(vFrac, 0.65, 0.11) * frontWeight;
      z += 0.007 * forehead;

      // 5) Soft dainty upturned Pixar button nose (gentler tip in profile!)
      const noseBridge = gauss(uFrac, 0.5, 0.018) * gauss(vFrac, 0.448, 0.040) * frontWeight;
      const noseTip = gauss(uFrac, 0.5, 0.020) * gauss(vFrac, 0.394, 0.024) * frontWeight;
      const nostrilL = gauss(uFrac, 0.5 + 0.016, 0.013) * gauss(vFrac, 0.380, 0.016) * frontWeight;
      const nostrilR = gauss(uFrac, 0.5 - 0.016, 0.013) * gauss(vFrac, 0.380, 0.016) * frontWeight;
      z += 0.007 * noseBridge + 0.0175 * noseTip + 0.0055 * (nostrilL + nostrilR);
      y += 0.0035 * noseTip;

      // 6) Full cute smiling Pixar lips
      const upperLip = gauss(uFrac, 0.5, 0.036) * gauss(vFrac, 0.314, 0.015) * frontWeight;
      const lowerLip = gauss(uFrac, 0.5, 0.031) * gauss(vFrac, 0.282, 0.017) * frontWeight;
      const lipCrease = gauss(uFrac, 0.5, 0.042) * gauss(vFrac, 0.298, 0.007) * frontWeight;
      const subLipDip = gauss(uFrac, 0.5, 0.032) * gauss(vFrac, 0.250, 0.016) * frontWeight;
      z += 0.012 * upperLip + 0.013 * lowerLip - 0.005 * lipCrease - 0.007 * subLipDip;

      const cornerL = gauss(uFrac, 0.5 + 0.044, 0.012) * gauss(vFrac, 0.314, 0.012) * frontWeight;
      const cornerR = gauss(uFrac, 0.5 - 0.044, 0.012) * gauss(vFrac, 0.314, 0.012) * frontWeight;
      z -= 0.004 * (cornerL + cornerR);

      // Smooth jaw underside transition
      if (vFrac < 0.16) {
        const t = smoothstep(0.16, 0.0, vFrac);
        y = THREE.MathUtils.lerp(y, -0.106, t * 0.40);
        z *= 1.0 - 0.15 * t * backMask;
      }

      positions.push(x, y, z);
      uvs.push(uFrac, vFrac);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createFairyEarGeometry(side: 1 | -1): THREE.BufferGeometry {
  return smoothSplineLoft(
    [
      [0, -0.002, 0.004, 0.011, 0.019],
      [side * 0.015, 0.007, -0.008, 0.0085, 0.017],
      [side * 0.032, 0.019, -0.019, 0.0055, 0.011],
      [side * 0.045, 0.030, -0.028, 0.002, 0.0038],
    ],
    8,
    10,
    new THREE.Vector3(0, 1, 0),
  );
}

function createLeafPetalGeometry(options: {
  length: number;
  maxWidth: number;
  cupDepth?: number;
  flareCurve?: number;
  midribRidge?: number;
  thickness?: number;
  flipUp?: boolean;
  segU?: number;
  segV?: number;
}): THREE.BufferGeometry {
  const {
    length,
    maxWidth,
    cupDepth = 0.016,
    flareCurve = 0.024,
    midribRidge = 0.007,
    thickness = 0.0045,
    flipUp = false,
    segU = 6,
    segV = 7,
  } = options;

  const cols = segU + 1;
  const rows = segV + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalLeafPoint = (uFrac: number, vFrac: number, isBack: boolean): [number, number, number] => {
    const s = uFrac * 2 - 1;
    const widthProfile =
      Math.sin(Math.pow(vFrac, 0.72) * Math.PI) * (1.0 - 0.08 * vFrac) +
      0.18 * (1 - vFrac) * (1 - vFrac);
    const halfW = maxWidth * 0.5 * clamp(widthProfile, 0.02, 1.0);

    const x = s * halfW;
    const ySign = flipUp ? 1 : -1;
    const y = ySign * vFrac * length;

    const archZ = flareCurve * Math.sin(vFrac * Math.PI * 0.85) + flareCurve * 0.35 * vFrac * vFrac;
    const cupZ = -cupDepth * (s * s) * Math.sin(vFrac * Math.PI);
    const midribZ = midribRidge * Math.exp(-Math.abs(s) * 4.2) * (1 - 0.6 * vFrac);
    const edgePinch = (1 - s * s) * Math.sin(vFrac * Math.PI);
    const zOffset = isBack ? -thickness * (0.25 + 0.75 * edgePinch) : 0;

    return [x, y, archZ + cupZ + midribZ + zOffset];
  };

  for (let iv = 0; iv < rows; iv++) {
    const vFrac = iv / segV;
    for (let iu = 0; iu < cols; iu++) {
      const uFrac = iu / segU;
      const [x, y, z] = evalLeafPoint(uFrac, vFrac, false);
      positions.push(x, y, z);
      uvs.push(uFrac, 1.0 - vFrac);
    }
  }

  const backOff = rows * cols;
  for (let iv = 0; iv < rows; iv++) {
    const vFrac = iv / segV;
    for (let iu = 0; iu < cols; iu++) {
      const uFrac = iu / segU;
      const [x, y, z] = evalLeafPoint(uFrac, vFrac, true);
      positions.push(x, y, z);
      uvs.push(uFrac, 1.0 - vFrac);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      if (!flipUp) {
        indices.push(a, c, d, a, d, b);
        indices.push(backOff + a, backOff + d, backOff + c, backOff + a, backOff + b, backOff + d);
      } else {
        indices.push(a, d, c, a, b, d);
        indices.push(backOff + a, backOff + c, backOff + d, backOff + a, backOff + d, backOff + b);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function appendBlossomGeos(
  petalBucket: THREE.BufferGeometry[],
  centerBucket: THREE.BufferGeometry[],
  pos: [number, number, number],
  rot: [number, number, number],
  scale: number,
): void {
  const basePetal = createLeafPetalGeometry({
    length: 0.030 * scale,
    maxWidth: 0.018 * scale,
    cupDepth: 0.003 * scale,
    flareCurve: 0.005 * scale,
    midribRidge: 0.0012 * scale,
    thickness: 0.0018 * scale,
    flipUp: true,
    segU: 4,
    segV: 4,
  });

  const matParent = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(1, 1, 1),
  );

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const g = basePetal.clone();
    const localM = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.sin(a) * 0.0035 * scale, Math.cos(a) * 0.0035 * scale, 0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, 0, a)),
      new THREE.Vector3(1, 1, 1),
    );
    g.applyMatrix4(matParent.clone().multiply(localM));
    petalBucket.push(g);
  }
  basePetal.dispose();

  const center = new THREE.SphereGeometry(0.008 * scale, 8, 6);
  center.scale(1, 1, 0.65);
  center.translate(0, 0, 0.0035 * scale);
  center.applyMatrix4(matParent);
  centerBucket.push(center);
}

/**
 * True shaped 2-lobe fairy wing silhouette mapped 1:1 to wing_card.webp.
 */
function createFairyWingGeometry(side: 1 | -1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const contourUV: [number, number][] = [
    [0.160, 0.345],
    [0.245, 0.485],
    [0.375, 0.635],
    [0.540, 0.770],
    [0.710, 0.875],
    [0.822, 0.936],
    [0.842, 0.928],
    [0.790, 0.842],
    [0.715, 0.720],
    [0.648, 0.568],
    [0.585, 0.440],
    [0.490, 0.352],
    [0.365, 0.305],
    [0.435, 0.268],
    [0.485, 0.205],
    [0.482, 0.132],
    [0.422, 0.074],
    [0.340, 0.064],
    [0.262, 0.105],
    [0.205, 0.188],
    [0.162, 0.258],
  ];

  shape.moveTo(contourUV[0][0], contourUV[0][1]);
  for (let i = 1; i < contourUV.length; i++) {
    shape.lineTo(contourUV[i][0], contourUV[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);

  const widthM = 0.49;
  const heightM = 0.78;
  const rootU = 0.162;
  const rootV = 0.308;

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i);
    const v = pos.getY(i);
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;

    const span = Math.max(0, (u - rootU) / (0.84 - rootU));
    const lx = side * span * widthM;
    const ly = ((v - rootV) / 0.88) * heightM;
    const sweepBack = -0.072 * Math.pow(span, 1.3);
    const camber = 0.020 * Math.sin(span * Math.PI) * Math.sin(clamp((v - 0.06) / 0.88, 0, 1) * Math.PI);
    const lowerBack = v < rootV ? -0.016 * (rootV - v) : 0;

    pos.setXYZ(i, lx, ly, sweepBack + camber + lowerBack);
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  if (side === -1 && geo.index) {
    const arr = geo.index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    geo.index.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

function createSculptedLegGeometry(side: 1 | -1): THREE.BufferGeometry {
  const cxBase = side * 0.044 * H;

  const legRings: LoftRing[] = [
    { cy: 0.050, cx: cxBase, cz: 0.008, rx: 0.024, rz: 0.028 },
    { cy: 0.092, cx: cxBase, cz: -0.002, rx: 0.023, rz: 0.025 },
    { cy: 0.145, cx: cxBase + side * 0.001, cz: -0.008, rx: 0.027, rz: 0.029 },
    {
      cy: 0.225,
      cx: cxBase + side * 0.002,
      cz: -0.012,
      rx: 0.041,
      rz: 0.045,
      shapeFn: (th) => ({ sx: 1, sz: Math.cos(th) < 0 ? 1.12 : 0.94 }),
    },
    {
      cy: 0.305,
      cx: cxBase + side * 0.002,
      cz: -0.010,
      rx: 0.047,
      rz: 0.050,
      shapeFn: (th) => ({ sx: 1, sz: Math.cos(th) < 0 ? 1.12 : 0.95 }),
    },
    {
      cy: 0.388,
      cx: cxBase + side * 0.001,
      cz: 0.003,
      rx: 0.042,
      rz: 0.044,
      shapeFn: (th) => ({ sx: 1, sz: Math.cos(th) > 0.4 ? 1.06 : 0.98 }),
    },
    { cy: 0.440, cx: cxBase + side * 0.001, cz: 0.006, rx: 0.043, rz: 0.045 },
    { cy: 0.510, cx: cxBase + side * 0.002, cz: 0.004, rx: 0.052, rz: 0.055 },
    { cy: 0.590, cx: cxBase + side * 0.003, cz: -0.001, rx: 0.060, rz: 0.063 },
    { cy: 0.670, cx: cxBase * 0.84, cz: -0.004, rx: 0.065, rz: 0.068 },
  ];

  const footGeo = smoothSplineLoft(
    [
      [cxBase, 0.036, -0.020, 0.022, 0.021],
      [cxBase, 0.036, 0.008, 0.023, 0.022],
      [cxBase + side * 0.003, 0.029, 0.048, 0.022, 0.017],
      [cxBase + side * 0.005, 0.023, 0.084, 0.020, 0.012],
      [cxBase + side * 0.006, 0.019, 0.100, 0.013, 0.008],
    ],
    8,
    12,
    new THREE.Vector3(0, 1, 0),
  );

  const legGeo = buildLoftGeometry(legRings, 18, { capBottom: true, capTop: true });
  return mergeGeometries([legGeo, footGeo], false)!;
}

/**
 * Sleek closed-side ballet fairy slipper (ONLY top-center vamp scooped open -> clean continuous side silhouette!)
 * + fluffy white cotton pom-pom grounded cleanly at y = 0.000!
 */
function createFairySlipperGroup(
  side: 1 | -1,
  slipperMat: THREE.Material,
  pomMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const cxBase = side * 0.044 * H;

  const shoeGeo = smoothSplineLoft(
    [
      [cxBase, 0.024, -0.036, 0.027, 0.024],
      [cxBase, 0.025, -0.010, 0.031, 0.025],
      [cxBase + side * 0.002, 0.023, 0.034, 0.032, 0.023],
      [cxBase + side * 0.005, 0.022, 0.082, 0.032, 0.022],
      [cxBase + side * 0.007, 0.017, 0.114, 0.024, 0.016],
      [cxBase + side * 0.007, 0.013, 0.126, 0.010, 0.010],
    ],
    16,
    16,
    new THREE.Vector3(0, 1, 0),
  );

  const pos = shoeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < 0.003) y = 0.0;
    // Scoop ONLY the top center instep vamp while preserving full sleek green side walls!
    const xCenter = cxBase + side * 0.003 * clamp((z + 0.02) / 0.12, 0, 1);
    const centerMask = smoothstep(0.022, 0.009, Math.abs(x - xCenter));
    if (y > 0.025 && z > -0.012 && z < 0.064) {
      const vamp = smoothstep(-0.012, 0.014, z) * smoothstep(0.064, 0.036, z) * centerMask;
      y -= 0.013 * vamp;
    }
    pos.setXYZ(i, x, y, z);
  }
  shoeGeo.computeVertexNormals();
  const shoeMesh = new THREE.Mesh(shoeGeo, slipperMat);
  shoeMesh.castShadow = true;
  shoeMesh.receiveShadow = true;
  g.add(shoeMesh);

  const pomGeo = new THREE.IcosahedronGeometry(0.024, 2);
  const pPos = pomGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pPos.count; i++) {
    const vx = pPos.getX(i);
    const vy = pPos.getY(i);
    const vz = pPos.getZ(i);
    const bump =
      1.0 +
      0.11 * Math.sin(vx * 240 + vy * 180) * Math.cos(vz * 210) +
      0.07 * Math.sin(vy * 310 - vz * 260);
    pPos.setXYZ(i, vx * bump * 1.05, vy * bump * 0.90, vz * bump * 1.05);
  }
  pomGeo.computeVertexNormals();
  const pom = new THREE.Mesh(pomGeo, pomMat);
  pom.position.set(cxBase + side * 0.006, 0.048, 0.079);
  pom.castShadow = true;
  pom.receiveShadow = true;
  g.add(pom);

  return g;
}

/**
 * Seamless sculpted A-pose arm tucked smoothly under the sloping torso deltoid curve!
 */
function createSculptedArmGeometry(side: 1 | -1): THREE.BufferGeometry {
  const armGeo = smoothSplineLoft(
    [
      [-side * 0.030, 0.012, -0.001, 0.032, 0.034], // smoothly tucked inside sloping torso shoulder!
      [0.0, 0.0, 0.0, 0.034, 0.035],
      [side * 0.030, -0.056, -0.003, 0.032, 0.033],
      [side * 0.066, -0.130, -0.006, 0.029, 0.030],
      [side * 0.092, -0.196, -0.007, 0.027, 0.028],
      [side * 0.125, -0.268, -0.001, 0.025, 0.026],
      [side * 0.156, -0.335, 0.006, 0.021, 0.021],
      [side * 0.172, -0.368, 0.010, 0.019, 0.016],
      [side * 0.188, -0.400, 0.014, 0.027, 0.012],
      [side * 0.201, -0.428, 0.016, 0.026, 0.010],
    ],
    18,
    14,
    new THREE.Vector3(0, 0, 1),
  );

  const geos: THREE.BufferGeometry[] = [armGeo];

  const palmBase = new THREE.Vector3(side * 0.198, -0.422, 0.015);
  const dirDown = new THREE.Vector3(side * 0.44, -0.89, 0.06).normalize();
  const dirFwd = new THREE.Vector3(0, 0.06, 1).normalize();
  const dirOut = new THREE.Vector3(side * 0.89, 0.44, 0).normalize();

  const makeFinger = (
    offset: THREE.Vector3,
    dir: THREE.Vector3,
    len: number,
    baseR: number,
    curl: number,
  ): THREE.BufferGeometry => {
    const p0 = palmBase.clone().add(offset);
    const d1 = dir.clone().normalize();
    const curlDir = dirOut
      .clone()
      .multiplyScalar(-side * 0.25)
      .add(new THREE.Vector3(-side * 0.4, -0.2, 0.35))
      .normalize();
    const p1 = p0.clone().addScaledVector(d1, len * 0.42);
    const p2 = p1.clone().addScaledVector(d1.clone().lerp(curlDir, curl * 0.55).normalize(), len * 0.34);
    const p3 = p2.clone().addScaledVector(d1.clone().lerp(curlDir, curl).normalize(), len * 0.26);
    return smoothSplineLoft(
      [
        [p0.x, p0.y, p0.z, baseR, baseR * 0.92],
        [p1.x, p1.y, p1.z, baseR * 0.86, baseR * 0.80],
        [p2.x, p2.y, p2.z, baseR * 0.72, baseR * 0.68],
        [p3.x, p3.y, p3.z, baseR * 0.46, baseR * 0.44],
      ],
      6,
      7,
      dirFwd,
    );
  };

  geos.push(
    makeFinger(
      new THREE.Vector3(-side * 0.017, 0.021, 0.008),
      dirDown.clone().addScaledVector(dirOut, -0.60).addScaledVector(dirFwd, 0.25),
      0.043,
      0.008,
      0.28,
    ),
  );
  const fingerSpecs = [
    { off: new THREE.Vector3(-side * 0.004, -0.002, 0.009), splay: -0.14, len: 0.055, r: 0.0068, curl: 0.26 },
    { off: new THREE.Vector3(side * 0.004, -0.005, 0.002), splay: 0.02, len: 0.061, r: 0.0068, curl: 0.30 },
    { off: new THREE.Vector3(side * 0.010, -0.004, -0.006), splay: 0.14, len: 0.054, r: 0.0062, curl: 0.34 },
    { off: new THREE.Vector3(side * 0.015, 0.002, -0.013), splay: 0.26, len: 0.044, r: 0.0055, curl: 0.36 },
  ];
  for (const f of fingerSpecs) {
    geos.push(
      makeFinger(
        f.off,
        dirDown.clone().addScaledVector(dirFwd, -f.splay * 0.45).addScaledVector(dirOut, f.splay * 0.18),
        f.len,
        f.r,
        f.curl,
      ),
    );
  }

  return mergeGeometries(geos, false)!;
}

/**
 * Continuous smooth torso + gracefully sloping bare shoulders & collarbone + slender neck!
 * Upper shoulders widen smoothly into the deltoid shelf so arms emerge organically with ZERO seam!
 */
function createSculptedTorsoGeometry(): THREE.BufferGeometry {
  const rings: LoftRing[] = [
    { cy: 0.62, cz: -0.003, rx: 0.094, rz: 0.085 },
    {
      cy: 0.69,
      cz: -0.006,
      rx: 0.118,
      rz: 0.103,
      shapeFn: (th) => ({ sx: 1, sz: Math.cos(th) < 0 ? 1.14 : 0.94 }),
    },
    { cy: 0.76, cz: -0.003, rx: 0.114, rz: 0.094 },
    { cy: 0.84, cz: 0.002, rx: 0.090, rz: 0.075 },
    { cy: 0.89, cz: 0.005, rx: 0.081, rz: 0.067 },
    { cy: 0.95, cz: 0.006, rx: 0.095, rz: 0.080 },
    {
      cy: 1.025,
      cz: 0.007,
      rx: 0.112,
      rz: 0.094,
      shapeFn: (th) => ({ sx: 1, sz: Math.cos(th) > 0 ? 1.12 : 0.92 }),
    },
    { cy: 1.068, cz: 0.004, rx: 0.128, rz: 0.078 },
    // Silky smooth curving bare shoulder/deltoid overhang (eliminates arm-socket seam!)
    { cy: 1.094, cz: 0.001, rx: 0.156, rz: 0.062 },
    { cy: 1.114, cz: 0.000, rx: 0.158, rz: 0.053 },
    { cy: 1.129, cz: -0.001, rx: 0.136, rz: 0.048 },
    { cy: 1.142, cz: -0.002, rx: 0.098, rz: 0.044 },
    { cy: 1.153, cz: -0.002, rx: 0.060, rz: 0.041 },
    { cy: 1.164, cz: -0.002, rx: 0.041, rz: 0.040 },
    { cy: 1.198, cz: -0.001, rx: 0.036, rz: 0.037 },
    { cy: 1.245, cz: 0.000, rx: 0.040, rz: 0.040 },
  ];

  return buildLoftGeometry(rings, 28, { capBottom: true, capTop: true });
}

/**
 * Silky golden-blonde sculpted hair with 100% twist-free cranium-aligned Pixar bangs!
 */
function createFairyHairGroup(
  hairMat: THREE.Material,
  bandMat: THREE.Material,
  blossomPetalMat: THREE.Material,
  blossomCenterMat: THREE.Material,
  leafGreenMat: THREE.Material,
): THREE.Group {
  const hairGroup = new THREE.Group();
  hairGroup.name = 'FairyHair';

  // 1) Silky 48-seg hair dome covering smoothly down to nape
  const domeSegU = 48;
  const domeSegV = 22;
  const cols = domeSegU + 1;
  const dPos: number[] = [];
  const dUvs: number[] = [];
  const dIdx: number[] = [];

  for (let iv = 0; iv <= domeSegV; iv++) {
    const vFrac = iv / domeSegV;
    for (let iu = 0; iu <= domeSegU; iu++) {
      const uFrac = iu / domeSegU;
      const theta = (uFrac - 0.5) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const backness = smoothstep(0.45, -0.50, cosT);
      const sideWrap = gauss(Math.abs(sinT), 0.90, 0.28) * smoothstep(0.55, -0.25, cosT);
      const maxPhi = 0.94 + 1.42 * backness + 0.34 * sideWrap;
      const phi = THREE.MathUtils.lerp(maxPhi, 0.05, vFrac);

      const flute = 1.0 + 0.012 * Math.sin(theta * 14) * Math.sin(vFrac * Math.PI);
      const napeTuck = (1.0 - smoothstep(0.0, 0.28, vFrac)) * backness;
      const rx = (0.123 - 0.022 * napeTuck) * flute;
      const ry = 0.138;
      const rz = (0.129 * (1.0 + 0.08 * backness) - 0.024 * napeTuck) * flute;

      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      dPos.push(rx * sinP * sinT, ry * cosP + 0.008, rz * sinP * cosT - 0.004);
      dUvs.push(uFrac * 3.0, vFrac * 1.2);
    }
  }
  for (let iv = 0; iv < domeSegV; iv++) {
    for (let iu = 0; iu < domeSegU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      dIdx.push(a, b, d, a, d, c);
    }
  }
  const domeGeo = new THREE.BufferGeometry();
  domeGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
  domeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUvs, 2));
  domeGeo.setIndex(dIdx);
  domeGeo.computeVertexNormals();

  // 2) Twist-free plush sculpted swept Pixar bangs (matching fairy-reference.png 1:1!)
  // Control points: [x, y, z, ribbonHalfWidth, ribbonThickness]
  const hairPieces: THREE.BufferGeometry[] = [
    domeGeo,
    // Lock A: Iconic wide plush center-swept Tinkerbell bang hugging forehead cleanly
    createCraniumHairLock([
      [0.044, 0.132, 0.034, 0.042, 0.019],
      [0.014, 0.116, 0.089, 0.047, 0.022],
      [-0.020, 0.088, 0.114, 0.041, 0.020],
      [-0.052, 0.064, 0.113, 0.025, 0.014],
      [-0.066, 0.053, 0.104, 0.009, 0.006],
    ]),
    // Lock B: Plush outer left-side (viewer-left) swept bang framing the left eyebrow & cheek
    createCraniumHairLock([
      [0.008, 0.134, 0.046, 0.036, 0.018],
      [-0.038, 0.115, 0.092, 0.039, 0.020],
      [-0.076, 0.082, 0.097, 0.033, 0.018],
      [-0.102, 0.044, 0.076, 0.021, 0.013],
      [-0.108, 0.016, 0.042, 0.010, 0.008],
    ]),
    // Lock C: Smooth center-right forehead peak lock flowing cleanly beside Lock A (zero overlap ridge!)
    createCraniumHairLock([
      [0.072, 0.118, 0.050, 0.030, 0.015],
      [0.054, 0.096, 0.096, 0.030, 0.017],
      [0.032, 0.070, 0.115, 0.023, 0.014],
      [0.016, 0.054, 0.116, 0.008, 0.006],
    ]),
    // Lock D: Character-left (+X, viewer-right) plush swept temple hair framing right brow & tucking behind pointed ear
    createCraniumHairLock([
      [0.054, 0.126, 0.042, 0.036, 0.019],
      [0.090, 0.096, 0.074, 0.036, 0.021],
      [0.112, 0.054, 0.062, 0.028, 0.018],
      [0.116, 0.016, 0.028, 0.020, 0.014],
      [0.106, -0.018, -0.008, 0.011, 0.010],
    ]),
    // Lock E: Character-right (-X, viewer-left) plush temple hair tucking behind left pointed ear
    createCraniumHairLock([
      [-0.056, 0.126, 0.036, 0.036, 0.019],
      [-0.092, 0.094, 0.066, 0.034, 0.020],
      [-0.114, 0.050, 0.052, 0.027, 0.017],
      [-0.116, 0.012, 0.020, 0.019, 0.014],
      [-0.106, -0.020, -0.012, 0.011, 0.010],
    ]),
  ];

  // 3) High sculpted golden crown bun
  const bunRings: LoftRing[] = [
    { cy: -0.016, rx: 0.064, rz: 0.064 },
    {
      cy: 0.016,
      rx: 0.076,
      rz: 0.074,
      shapeFn: (th) => {
        const rib = 1.0 + 0.034 * Math.sin(th * 9);
        return { sx: rib, sz: rib };
      },
    },
    {
      cy: 0.054,
      rx: 0.082,
      rz: 0.080,
      shapeFn: (th) => {
        const rib = 1.0 + 0.038 * Math.sin(th * 9 + 0.4);
        return { sx: rib, sz: rib };
      },
    },
    {
      cy: 0.090,
      rx: 0.072,
      rz: 0.070,
      shapeFn: (th) => {
        const rib = 1.0 + 0.032 * Math.sin(th * 9 + 0.8);
        return { sx: rib, sz: rib };
      },
    },
    { cy: 0.112, rx: 0.038, rz: 0.038 },
    { cy: 0.120, rx: 0.008, rz: 0.008 },
  ];
  const bunGeo = buildLoftGeometry(bunRings, 28, { capBottom: true, capTop: true, uRepeat: 2.5, vRepeat: 1.0 });
  bunGeo.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.166, -0.020),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.20, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  hairPieces.push(bunGeo);

  const hairMesh = new THREE.Mesh(mergeGeometries(hairPieces, false)!, hairMat);
  hairMesh.name = 'GoldenHair';
  hairMesh.castShadow = true;
  hairMesh.receiveShadow = true;
  hairGroup.add(hairMesh);

  // Sage-green hairband + bun blossom + 2 green leaves
  const bunAcc = new THREE.Group();
  bunAcc.position.set(0, 0.166, -0.020);
  bunAcc.rotation.x = -0.20;

  const bandGeo = new THREE.TorusGeometry(0.068, 0.013, 12, 28);
  bandGeo.rotateX(Math.PI / 2);
  const bandMesh = new THREE.Mesh(bandGeo, bandMat);
  bandMesh.position.y = 0.004;
  bandMesh.castShadow = true;
  bunAcc.add(bandMesh);

  const pBucket: THREE.BufferGeometry[] = [];
  const cBucket: THREE.BufferGeometry[] = [];
  appendBlossomGeos(pBucket, cBucket, [0.062, 0.022, 0.046], [-0.18, 0.55, -0.15], 1.28);
  bunAcc.add(new THREE.Mesh(mergeGeometries(pBucket, false)!, blossomPetalMat));
  bunAcc.add(new THREE.Mesh(mergeGeometries(cBucket, false)!, blossomCenterMat));

  const leafTemplate = createLeafPetalGeometry({
    length: 0.074,
    maxWidth: 0.036,
    cupDepth: 0.006,
    flareCurve: 0.010,
    midribRidge: 0.003,
    thickness: 0.003,
    flipUp: true,
    segU: 5,
    segV: 6,
  });
  const bl1 = leafTemplate.clone();
  bl1.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(0.066, 0.024, 0.024),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, 0.42, -0.78)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  const bl2 = leafTemplate.clone();
  bl2.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(0.068, 0.012, 0.030),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.10, 0.35, -1.25)),
      new THREE.Vector3(0.84, 0.84, 0.84),
    ),
  );
  leafTemplate.dispose();
  const bunLeavesMesh = new THREE.Mesh(mergeGeometries([bl1, bl2], false)!, leafGreenMat);
  bunLeavesMesh.castShadow = true;
  bunAcc.add(bunLeavesMesh);

  hairGroup.add(bunAcc);
  return hairGroup;
}

/**
 * Soulful Pixar 3D eye with crystal-round velvety black pupil, luminous sapphire iris,
 * crisp off-center white catchlights, sleek flush almond eyelids, and graceful lashes & eyebrows!
 */
function createFairyEyeUnit(
  side: 1 | -1,
  irisMat: THREE.Material,
  pupilMat: THREE.Material,
  scleraMat: THREE.Material,
  corneaMat: THREE.Material,
  catchlightMat: THREE.Material,
  lashMat: THREE.Material,
  browMat: THREE.Material,
  lidSkinMat: THREE.Material,
): THREE.Group {
  const unit = new THREE.Group();
  const R = 0.0265;

  // 1) Clean almond-proportioned glossy white sclera
  const scleraGeo = new THREE.SphereGeometry(R, 20, 14);
  scleraGeo.scale(1.06, 0.96, 1.0);
  unit.add(new THREE.Mesh(scleraGeo, scleraMat));

  // 2) Pinch-free spherical sapphire iris dome
  const irisR = R * 0.72;
  const ringSegs = 28;
  const radSteps = 6;
  const iPos: number[] = [0, 0, R * 1.016];
  const iUvs: number[] = [0.5, 0.5];
  const iIdx: number[] = [];

  for (let r = 1; r <= radSteps; r++) {
    const rf = r / radSteps;
    const rad = irisR * rf;
    const zCurved = Math.sqrt(Math.max(0.0001, (R * 1.016) ** 2 - rad * rad));
    for (let s = 0; s < ringSegs; s++) {
      const a = (s / ringSegs) * Math.PI * 2;
      iPos.push(Math.cos(a) * rad, Math.sin(a) * rad, zCurved);
      iUvs.push(0.5 + Math.cos(a) * rf * 0.455, 0.5 + Math.sin(a) * rf * 0.455);
    }
  }
  for (let s = 0; s < ringSegs; s++) {
    const next = (s + 1) % ringSegs;
    iIdx.push(0, 1 + s, 1 + next);
  }
  for (let r = 1; r < radSteps; r++) {
    const base0 = 1 + (r - 1) * ringSegs;
    const base1 = 1 + r * ringSegs;
    for (let s = 0; s < ringSegs; s++) {
      const next = (s + 1) % ringSegs;
      iIdx.push(base0 + s, base1 + s, base1 + next, base0 + s, base1 + next, base0 + next);
    }
  }
  const irisGeo = new THREE.BufferGeometry();
  irisGeo.setAttribute('position', new THREE.Float32BufferAttribute(iPos, 3));
  irisGeo.setAttribute('uv', new THREE.Float32BufferAttribute(iUvs, 2));
  irisGeo.setIndex(iIdx);
  irisGeo.computeVertexNormals();
  const irisMesh = new THREE.Mesh(irisGeo, irisMat);
  irisMesh.position.y = -0.001;
  unit.add(irisMesh);

  // 3) Crisp velvety jet-black pupil dome (100% immune to any specular washout or notch!)
  const pupilGeo = new THREE.CircleGeometry(R * 0.34, 24);
  pupilGeo.translate(0, -0.001, R * 1.022);
  unit.add(new THREE.Mesh(pupilGeo, pupilMat));

  // 4) Ultra-subtle glossy cornea sheen (opacity 0.08 so pupil stays deep black!)
  const corneaGeo = new THREE.SphereGeometry(R * 1.028, 16, 12);
  corneaGeo.scale(1.06, 0.96, 1.0);
  unit.add(new THREE.Mesh(corneaGeo, corneaMat));

  // 5) Crisp Pixar specular catchlights neatly offset toward upper-right iris rim (NEVER biting the pupil center!)
  const glintBig = new THREE.Mesh(new THREE.CircleGeometry(0.0034, 14), catchlightMat);
  glintBig.position.set(0.0066, 0.0056, R * 1.032);
  unit.add(glintBig);

  const glintSmall = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 10), catchlightMat);
  glintSmall.position.set(-0.0062, -0.0054, R * 1.032);
  unit.add(glintSmall);

  // 6) Flush sculpted almond upper eyelid hood (tapers seamlessly into socket!)
  const upperHood = smoothSplineLoft(
    [
      [-side * 0.028, 0.000, 0.009, 0.0040, 0.0050],
      [-side * 0.015, 0.015, 0.0225, 0.0072, 0.0084],
      [0.0, 0.0185, 0.0252, 0.0082, 0.0092],
      [side * 0.016, 0.0145, 0.0218, 0.0072, 0.0084],
      [side * 0.028, 0.001, 0.008, 0.0040, 0.0050],
    ],
    14,
    8,
    new THREE.Vector3(0, 1, 0),
  );
  unit.add(new THREE.Mesh(upperHood, lidSkinMat));

  // 7) Silky dark-espresso upper lash ribbon hugging the upper almond eyelid with feminine wing
  const lashGeo = smoothSplineLoft(
    [
      [-side * 0.024, 0.0015, 0.0175, 0.0016, 0.0022],
      [-side * 0.011, 0.0128, 0.0262, 0.0033, 0.0038],
      [side * 0.005, 0.0142, 0.0272, 0.0038, 0.0042],
      [side * 0.019, 0.0088, 0.0222, 0.0035, 0.0039],
      [side * 0.0285, 0.0098, 0.0150, 0.0014, 0.0018],
    ],
    16,
    8,
    new THREE.Vector3(0, 1, 0),
  );
  unit.add(new THREE.Mesh(lashGeo, lashMat));

  // 8) Sweet full warm arched golden-brown Pixar eyebrow cleanly proud of the brow bone!
  const browGeo = smoothSplineLoft(
    [
      [-side * 0.023, 0.0285, 0.0322, 0.0038, 0.0030],
      [-side * 0.005, 0.0348, 0.0325, 0.0042, 0.0034],
      [side * 0.014, 0.0332, 0.0268, 0.0034, 0.0028],
      [side * 0.029, 0.0252, 0.0165, 0.0014, 0.0014],
    ],
    14,
    8,
    new THREE.Vector3(0, 1, 0),
  );
  unit.add(new THREE.Mesh(browGeo, browMat));

  return unit;
}

/**
 * Strapless layered green-and-yellow veined leaf-petal dress with sweetheart neckline & low V-back.
 */
function createLeafDressGroup(
  leafGreenMat: THREE.Material,
  leafYellowMat: THREE.Material,
  beltMat: THREE.Material,
  blossomPetalMat: THREE.Material,
  blossomCenterMat: THREE.Material,
): THREE.Group {
  const dress = new THREE.Group();
  dress.name = 'LeafPetalDress';

  const linerRings: LoftRing[] = [
    { cy: 0.70, cz: -0.003, rx: 0.118, rz: 0.104 },
    { cy: 0.80, cz: 0.001, rx: 0.102, rz: 0.088 },
    { cy: 0.89, cz: 0.005, rx: 0.085, rz: 0.071 },
    {
      cy: 0.96,
      cz: 0.006,
      rx: 0.100,
      rz: 0.085,
      shapeFn: (th) => {
        const backDip = smoothstep(0.1, -0.7, Math.cos(th));
        return { sx: 1, sz: 1, dy: -0.030 * backDip };
      },
    },
    {
      cy: 1.045,
      cz: 0.007,
      rx: 0.114,
      rz: 0.095,
      shapeFn: (th) => {
        const c = Math.cos(th);
        const s = Math.abs(Math.sin(th));
        const frontHeart = c > 0 ? 0.022 * gauss(s, 0.55, 0.25) - 0.015 * gauss(s, 0.0, 0.18) : 0;
        const backDip = smoothstep(0.15, -0.65, c) * -0.072;
        return { sx: 1, sz: c > 0 ? 1.11 : 0.94, dy: frontHeart + backDip };
      },
    },
  ];
  const linerMat = leafGreenMat.clone() as THREE.MeshStandardMaterial;
  linerMat.color = new THREE.Color('#477525');
  const liner = new THREE.Mesh(buildLoftGeometry(linerRings, 26, { capBottom: true, capTop: true }), linerMat);
  liner.castShadow = true;
  liner.receiveShadow = true;
  dress.add(liner);

  const greenGeos: THREE.BufferGeometry[] = [];
  const yellowGeos: THREE.BufferGeometry[] = [];

  const pushTransformed = (
    bucket: THREE.BufferGeometry[],
    template: THREE.BufferGeometry,
    pos: [number, number, number],
    rotOrder: THREE.EulerOrder,
    rot: [number, number, number],
    scale: [number, number, number],
  ): void => {
    const g = template.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], rotOrder)),
      new THREE.Vector3(...scale),
    );
    g.applyMatrix4(m);
    bucket.push(g);
  };

  const bodiceLeafGeo = createLeafPetalGeometry({
    length: 0.180,
    maxWidth: 0.088,
    cupDepth: 0.018,
    flareCurve: 0.008,
    midribRidge: 0.0055,
    thickness: 0.0045,
    flipUp: true,
    segU: 6,
    segV: 7,
  });

  const lowerBodiceSpecs: { angle: number; yellow: boolean; lenScale: number; tiltOut: number }[] = [
    { angle: -0.44, yellow: true, lenScale: 0.72, tiltOut: 0.14 },
    { angle: 0.44, yellow: true, lenScale: 0.72, tiltOut: 0.14 },
    { angle: Math.PI - 0.45, yellow: true, lenScale: 0.62, tiltOut: 0.12 },
    { angle: Math.PI + 0.45, yellow: true, lenScale: 0.62, tiltOut: 0.12 },
  ];
  for (const b of lowerBodiceSpecs) {
    pushTransformed(
      b.yellow ? yellowGeos : greenGeos,
      bodiceLeafGeo,
      [Math.sin(b.angle) * 0.091, 0.896, Math.cos(b.angle) * 0.080 + 0.005],
      'YXZ',
      [b.tiltOut, b.angle, 0],
      [0.92, b.lenScale, 1.0],
    );
  }

  const mainBodiceSpecs: { angle: number; y: number; yellow: boolean; sx: number; sy: number; tiltX: number; tiltZ: number; rOff: number }[] = [
    { angle: -0.06, y: 0.908, yellow: false, sx: 1.06, sy: 0.90, tiltX: 0.10, tiltZ: 0.10, rOff: 0.011 },
    { angle: 0.35, y: 0.922, yellow: true, sx: 0.98, sy: 0.95, tiltX: 0.10, tiltZ: -0.06, rOff: 0.007 },
    { angle: 0.64, y: 0.912, yellow: false, sx: 0.96, sy: 0.93, tiltX: 0.12, tiltZ: -0.14, rOff: 0.012 },
    { angle: -0.37, y: 0.922, yellow: false, sx: 1.02, sy: 0.96, tiltX: 0.10, tiltZ: 0.08, rOff: 0.009 },
    { angle: -0.68, y: 0.912, yellow: false, sx: 0.96, sy: 0.92, tiltX: 0.12, tiltZ: 0.14, rOff: 0.011 },
    { angle: 1.25, y: 0.906, yellow: false, sx: 0.94, sy: 0.84, tiltX: 0.12, tiltZ: -0.06, rOff: 0.007 },
    { angle: -1.25, y: 0.906, yellow: false, sx: 0.94, sy: 0.84, tiltX: 0.12, tiltZ: 0.06, rOff: 0.007 },
    { angle: 2.08, y: 0.896, yellow: false, sx: 0.92, sy: 0.68, tiltX: 0.10, tiltZ: -0.10, rOff: 0.006 },
    { angle: -2.08, y: 0.896, yellow: false, sx: 0.92, sy: 0.68, tiltX: 0.10, tiltZ: 0.10, rOff: 0.006 },
    { angle: 2.66, y: 0.892, yellow: false, sx: 0.92, sy: 0.58, tiltX: 0.08, tiltZ: -0.16, rOff: 0.008 },
    { angle: -2.66, y: 0.892, yellow: false, sx: 0.92, sy: 0.58, tiltX: 0.08, tiltZ: 0.16, rOff: 0.008 },
  ];
  for (const b of mainBodiceSpecs) {
    const rx = 0.091 + b.rOff;
    const rz = (Math.cos(b.angle) > 0 ? 0.087 : 0.075) + b.rOff;
    pushTransformed(
      b.yellow ? yellowGeos : greenGeos,
      bodiceLeafGeo,
      [Math.sin(b.angle) * rx, b.y, Math.cos(b.angle) * rz + 0.006],
      'YXZ',
      [b.tiltX, b.angle, b.tiltZ],
      [b.sx, b.sy, 1.0],
    );
  }
  bodiceLeafGeo.dispose();

  const skirtLeafGeo = createLeafPetalGeometry({
    length: 0.278,
    maxWidth: 0.142,
    cupDepth: 0.022,
    flareCurve: 0.036,
    midribRidge: 0.008,
    thickness: 0.005,
    flipUp: false,
    segU: 6,
    segV: 7,
  });

  for (let i = 0; i < 10; i++) {
    const angle = ((i + 0.5) / 10) * Math.PI * 2;
    pushTransformed(
      greenGeos,
      skirtLeafGeo,
      [Math.sin(angle) * 0.104, 0.838, Math.cos(angle) * 0.092 + 0.003],
      'YXZ',
      [-0.31, angle, 0],
      [0.88, 1.04, 1.0],
    );
  }

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const isCenter = i === 0 || i === 4;
    pushTransformed(
      yellowGeos,
      skirtLeafGeo,
      [Math.sin(angle) * 0.102, isCenter ? 0.854 : 0.860, Math.cos(angle) * 0.092 + 0.005],
      'YXZ',
      [isCenter ? -0.36 : -0.40, angle, 0],
      [isCenter ? 1.12 : 1.00, isCenter ? 1.12 : 1.02, 1.0],
    );
  }

  for (let i = 0; i < 8; i++) {
    const angle = ((i + 0.5) / 8) * Math.PI * 2;
    const isYellowAccent = i === 7 || i === 3;
    pushTransformed(
      isYellowAccent ? yellowGeos : greenGeos,
      skirtLeafGeo,
      [Math.sin(angle) * 0.105, 0.878, Math.cos(angle) * 0.095 + 0.006],
      'YXZ',
      [-0.45, angle, 0],
      [1.04, 0.86, 1.0],
    );
  }
  skirtLeafGeo.dispose();

  const greenMesh = new THREE.Mesh(mergeGeometries(greenGeos, false)!, leafGreenMat);
  greenMesh.name = 'DressLeavesGreen';
  greenMesh.castShadow = true;
  greenMesh.receiveShadow = true;
  dress.add(greenMesh);

  const yellowMesh = new THREE.Mesh(mergeGeometries(yellowGeos, false)!, leafYellowMat);
  yellowMesh.name = 'DressLeavesYellow';
  yellowMesh.castShadow = true;
  yellowMesh.receiveShadow = true;
  dress.add(yellowMesh);

  const beltRings: LoftRing[] = [
    { cy: 0.871, cz: 0.005, rx: 0.103, rz: 0.090 },
    { cy: 0.877, cz: 0.005, rx: 0.108, rz: 0.095 },
    { cy: 0.899, cz: 0.005, rx: 0.108, rz: 0.095 },
    { cy: 0.905, cz: 0.005, rx: 0.103, rz: 0.090 },
  ];
  const beltMesh = new THREE.Mesh(buildLoftGeometry(beltRings, 32, { capBottom: true, capTop: true }), beltMat);
  beltMesh.name = 'WaistBelt';
  beltMesh.castShadow = true;
  beltMesh.receiveShadow = true;
  dress.add(beltMesh);

  const pBucket: THREE.BufferGeometry[] = [];
  const cBucket: THREE.BufferGeometry[] = [];
  const neckBlossoms: { pos: [number, number, number]; rot: [number, number, number]; scale: number }[] = [
    { pos: [0.0, 1.062, 0.114], rot: [-0.20, 0.0, 0.1], scale: 0.76 },
    { pos: [-0.072, 1.090, 0.098], rot: [-0.18, -0.45, -0.1], scale: 0.66 },
    { pos: [-0.090, 1.080, 0.086], rot: [-0.15, -0.65, 0.2], scale: 0.52 },
    { pos: [0.070, 1.088, 0.098], rot: [-0.18, 0.45, 0.15], scale: 0.66 },
    { pos: [0.090, 1.078, 0.086], rot: [-0.15, 0.65, -0.1], scale: 0.52 },
  ];
  for (const fl of neckBlossoms) {
    appendBlossomGeos(pBucket, cBucket, fl.pos, fl.rot, fl.scale);
  }
  dress.add(new THREE.Mesh(mergeGeometries(pBucket, false)!, blossomPetalMat));
  dress.add(new THREE.Mesh(mergeGeometries(cBucket, false)!, blossomCenterMat));

  return dress;
}

export async function createSpringFairy(renderer: THREE.WebGLRenderer): Promise<SpringFairyHandle> {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const [
    hairDiff,
    hairNor,
    leafGreenDiff,
    leafGreenNor,
    leafYellowDiff,
    leafYellowNor,
    eyeIris,
    wingCard,
    wingNor,
  ] = await Promise.all([
    loadTex(loader, './assets/fairy/hair_diff.webp', true, maxAniso, THREE.RepeatWrapping),
    loadTex(loader, './assets/fairy/hair_nor.webp', false, maxAniso, THREE.RepeatWrapping),
    loadTex(loader, './assets/fairy/leaf_green_diff.webp', true, maxAniso),
    loadTex(loader, './assets/fairy/leaf_green_nor.webp', false, maxAniso),
    loadTex(loader, './assets/fairy/leaf_yellow_diff.webp', true, maxAniso),
    loadTex(loader, './assets/fairy/leaf_yellow_nor.webp', false, maxAniso),
    loadTex(loader, './assets/fairy/eye_iris.webp', true, maxAniso),
    loadTex(loader, './assets/fairy/wing_card.webp', true, maxAniso),
    loadTex(loader, './assets/fairy/wing_nor.webp', false, maxAniso),
  ]);

  const faceSkin = createFairyFaceSkinTexture(maxAniso);

  const textures: FairyTextures = {
    hairDiff,
    hairNor,
    leafGreenDiff,
    leafGreenNor,
    leafYellowDiff,
    leafYellowNor,
    eyeIris,
    wingCard,
    wingNor,
    faceSkin,
  };

  // === Calibrated Rich Pixar PBR Materials ===
  const bodySkinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f0be9a'),
    roughness: 0.54,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color('#ff9d7a'),
  });

  const lidSkinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6ae8a'),
    roughness: 0.56,
    metalness: 0.0,
    sheen: 0.12,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color('#ff9d7a'),
  });

  const faceSkinMat = new THREE.MeshPhysicalMaterial({
    map: faceSkin,
    roughness: 0.52,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color('#ffa07e'),
  });

  // Luminous sunlit Pixar golden-blonde hair
  const hairMat = new THREE.MeshPhysicalMaterial({
    map: hairDiff,
    normalMap: hairNor,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: new THREE.Color('#fff1ad'),
    roughness: 0.34,
    metalness: 0.04,
    sheen: 0.34,
    sheenRoughness: 0.36,
    sheenColor: new THREE.Color('#fff5b8'),
  });

  const leafGreenMat = new THREE.MeshPhysicalMaterial({
    map: leafGreenDiff,
    normalMap: leafGreenNor,
    normalScale: new THREE.Vector2(1.0, 1.0),
    color: new THREE.Color('#d2e8b8'),
    roughness: 0.50,
    metalness: 0.0,
    sheen: 0.16,
    sheenRoughness: 0.60,
    sheenColor: new THREE.Color('#a4d458'),
  });

  const leafYellowMat = new THREE.MeshPhysicalMaterial({
    map: leafYellowDiff,
    normalMap: leafYellowNor,
    normalScale: new THREE.Vector2(1.0, 1.0),
    color: new THREE.Color('#ffef9a'),
    roughness: 0.46,
    metalness: 0.0,
    sheen: 0.18,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color('#ffeb84'),
  });

  const beltMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#efe6cd'),
    roughness: 0.66,
    metalness: 0.0,
  });

  const bandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#669238'),
    roughness: 0.58,
    metalness: 0.0,
  });

  const blossomPetalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fcf9ef'),
    roughness: 0.50,
    metalness: 0.0,
  });

  const blossomCenterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e6b634'),
    roughness: 0.52,
    metalness: 0.0,
  });

  const scleraMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f7f6f1'),
    roughness: 0.14,
    metalness: 0.0,
  });

  const irisMat = new THREE.MeshStandardMaterial({
    map: eyeIris,
    roughness: 0.14,
    metalness: 0.0,
  });

  const pupilMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#090c14'),
  });

  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    transparent: true,
    opacity: 0.08,
    roughness: 0.03,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    depthWrite: false,
  });

  const catchlightMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffffff'),
  });

  const lashMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d120b'),
    roughness: 0.48,
    metalness: 0.0,
  });

  const browMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a4712c'),
    roughness: 0.52,
    metalness: 0.0,
  });

  const wingMat = new THREE.MeshPhysicalMaterial({
    map: wingCard,
    normalMap: wingNor,
    normalScale: new THREE.Vector2(0.65, 0.65),
    color: new THREE.Color('#fff9dc'),
    transparent: true,
    alphaTest: 0.04,
    side: THREE.DoubleSide,
    roughness: 0.26,
    metalness: 0.02,
    sheen: 0.40,
    sheenRoughness: 0.36,
    sheenColor: new THREE.Color('#fff7c2'),
    depthWrite: false,
  });

  const slipperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6a9542'),
    roughness: 0.56,
    metalness: 0.0,
  });

  const pomMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f7f5ed'),
    roughness: 0.90,
    metalness: 0.0,
    sheen: 0.55,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color('#ffffff'),
  });

  // === Animation-Ready Bone Hierarchy ===
  const root = new THREE.Group();
  root.name = 'SpringFairy';

  const hips = new THREE.Group();
  hips.name = 'Hips';
  root.add(hips);

  const spine = new THREE.Group();
  spine.name = 'Spine';
  hips.add(spine);

  const chest = new THREE.Group();
  chest.name = 'Chest';
  spine.add(chest);

  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 1.158, 0);
  chest.add(neck);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.160, 0.002);
  neck.add(head);

  const torsoMesh = new THREE.Mesh(createSculptedTorsoGeometry(), bodySkinMat);
  torsoMesh.name = 'Torso';
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  chest.add(torsoMesh);

  const legL = new THREE.Group();
  legL.name = 'LegL';
  const legLMesh = new THREE.Mesh(createSculptedLegGeometry(1), bodySkinMat);
  legLMesh.castShadow = true;
  legLMesh.receiveShadow = true;
  legL.add(legLMesh);
  legL.add(createFairySlipperGroup(1, slipperMat, pomMat));
  hips.add(legL);

  const legR = new THREE.Group();
  legR.name = 'LegR';
  const legRMesh = new THREE.Mesh(createSculptedLegGeometry(-1), bodySkinMat);
  legRMesh.castShadow = true;
  legRMesh.receiveShadow = true;
  legR.add(legRMesh);
  legR.add(createFairySlipperGroup(-1, slipperMat, pomMat));
  hips.add(legR);

  const shoulderL = new THREE.Group();
  shoulderL.name = 'ShoulderL';
  shoulderL.position.set(0.126, 1.096, -0.001);
  const armLMesh = new THREE.Mesh(createSculptedArmGeometry(1), bodySkinMat);
  armLMesh.castShadow = true;
  armLMesh.receiveShadow = true;
  shoulderL.add(armLMesh);
  chest.add(shoulderL);

  const shoulderR = new THREE.Group();
  shoulderR.name = 'ShoulderR';
  shoulderR.position.set(-0.126, 1.096, -0.001);
  const armRMesh = new THREE.Mesh(createSculptedArmGeometry(-1), bodySkinMat);
  armRMesh.castShadow = true;
  armRMesh.receiveShadow = true;
  shoulderR.add(armRMesh);
  chest.add(shoulderR);

  const headMesh = new THREE.Mesh(createSculptedFairyHeadGeometry(), faceSkinMat);
  headMesh.name = 'HeadMesh';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  const earL = new THREE.Mesh(createFairyEarGeometry(1), bodySkinMat);
  earL.position.set(0.106, -0.008, -0.006);
  earL.castShadow = true;
  head.add(earL);

  const earR = new THREE.Mesh(createFairyEarGeometry(-1), bodySkinMat);
  earR.position.set(-0.106, -0.008, -0.006);
  earR.castShadow = true;
  head.add(earR);

  const eyeL = createFairyEyeUnit(1, irisMat, pupilMat, scleraMat, corneaMat, catchlightMat, lashMat, browMat, lidSkinMat);
  eyeL.position.set(0.047, -0.005, 0.087);
  eyeL.rotation.y = 0.11;
  head.add(eyeL);

  const eyeR = createFairyEyeUnit(-1, irisMat, pupilMat, scleraMat, corneaMat, catchlightMat, lashMat, browMat, lidSkinMat);
  eyeR.position.set(-0.047, -0.005, 0.087);
  eyeR.rotation.y = -0.11;
  head.add(eyeR);

  head.add(createFairyHairGroup(hairMat, bandMat, blossomPetalMat, blossomCenterMat, leafGreenMat));
  chest.add(createLeafDressGroup(leafGreenMat, leafYellowMat, beltMat, blossomPetalMat, blossomCenterMat));

  const wingL = new THREE.Group();
  wingL.name = 'WingL';
  wingL.position.set(0.028, 1.045, -0.070);
  wingL.rotation.y = 0.26;
  const wingLMesh = new THREE.Mesh(createFairyWingGeometry(1), wingMat);
  wingLMesh.name = 'WingLMesh';
  wingLMesh.renderOrder = 4;
  wingL.add(wingLMesh);
  chest.add(wingL);

  const wingR = new THREE.Group();
  wingR.name = 'WingR';
  wingR.position.set(-0.028, 1.045, -0.070);
  wingR.rotation.y = -0.26;
  const wingRMesh = new THREE.Mesh(createFairyWingGeometry(-1), wingMat);
  wingRMesh.name = 'WingRMesh';
  wingRMesh.renderOrder = 4;
  wingR.add(wingRMesh);
  chest.add(wingR);

  let triangles = 0;
  let meshes = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes++;
      const g = obj.geometry;
      triangles += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
    }
  });

  const baseWingRotY = 0.26;
  const update = (_dt: number, elapsed: number, animateIdle = false): void => {
    if (!animateIdle) return;
    const flutter = Math.sin(elapsed * 5.2) * 0.055 + Math.sin(elapsed * 11.4) * 0.015;
    wingL.rotation.y = baseWingRotY + flutter;
    wingR.rotation.y = -(baseWingRotY + flutter);
    hips.position.y = Math.sin(elapsed * 1.8) * 0.012;
    head.rotation.y = Math.sin(elapsed * 0.7) * 0.04;
    head.rotation.z = Math.sin(elapsed * 0.9) * 0.02;
  };

  const dispose = (): void => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    const mats = [
      bodySkinMat,
      lidSkinMat,
      faceSkinMat,
      hairMat,
      leafGreenMat,
      leafYellowMat,
      beltMat,
      bandMat,
      blossomPetalMat,
      blossomCenterMat,
      scleraMat,
      irisMat,
      pupilMat,
      corneaMat,
      catchlightMat,
      lashMat,
      browMat,
      wingMat,
      slipperMat,
      pomMat,
    ];
    for (const m of mats) m.dispose();
    for (const t of Object.values(textures)) t.dispose();
  };

  return {
    root,
    bones: {
      hips,
      spine,
      chest,
      neck,
      head,
      wingL,
      wingR,
      shoulderL,
      shoulderR,
      legL,
      legR,
    },
    stats: {
      triangles: Math.round(triangles),
      meshes,
    },
    update,
    dispose,
  };
}
