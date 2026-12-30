import { railDistance } from '../../server/range.mjs';
import * as T from 'three';
import { lots, meadow, streets } from '../../server/valley.mjs';
import { terrainHeightAt as ground } from '../world/env';
import {
  at,
  bake,
  box,
  festoon,
  haze,
  lamp,
  mesh,
  palette,
  part,
  puff,
  type Palette,
} from '../world/timber';
import type { WorldBuildContext } from '../world/types';
import { plaque } from './trail';
import { landmarks, outerTrails, meadowRoads, fences, nearTrail } from './layout';
import { contact } from './yard';

const sides = [-1, 1];
const up = new T.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
type Block = [number, number, number];
export const parcelNames = ['Berry', 'Honey', 'Mint'];

function arch(g: T.Group, m: Palette, halo: T.Texture) {
  for (const s of sides) {
    const x = s * 3.6;
    box(g, m.stone, x, 0.42, 0, 0.86, 1, 0.9, 0.08);
    box(g, m.red, x, 2.53, 0, 0.41, 4.4, 0.42);
    for (const y of [1, 3.45, 4.4]) box(g, m.gold, x, y, 0, 0.53, 0.13, 0.56);
    box(g, m.trim, x * 0.8, 3.85, 0, 0.22, 2.04, 0.28).rotation.z = s * 0.79;
    box(g, m.red, x * 0.55, 5.21, 0, 4.48, 0.42, 0.86).rotation.z = -s * 0.39;
    box(g, m.snow, x * 0.55, 5.52, 0, 4.68, 0.28, 1, 0.12).rotation.z = -s * 0.39;
    box(g, m.red, x * 0.27, 5.12, 0, 0.18, 2, 0.21).rotation.z = -s * 1.05;
    for (let j = 0; j < 9; j++) {
      const px = s * (0.55 + 0.4 * j),
        py = 5.69 - j * 0.165;
      puff(g, m.pine, px, py, 0.42, 0.29, 0.16, 0.14);
      puff(g, j % 2 ? m.light : m.red, px, py - 0.11, 0.54, 0.066);
    }
    lamp(g, m, x, 3.93, 0.35, 1.48);
    haze(g, halo, x, 3.93, 0.46, 3.1);
    puff(g, m.snow, x, 0.06, 0, 1.26, 0.3, 0.77);
  }
  box(g, m.oak, 0, 4.45, 0, 8.1, 0.33, 0.4);
  box(g, m.gold, 0, 5.64, 0.48, 0.52, 0.52, 0.13).rotation.z = Math.PI / 4;
}
function meadowDetails(root: T.Group, m: Palette, halo: T.Texture, blocks: Block[]) {
  const y = ground(-51, 10);
  const gate = part(root, meadow.east, y, 10, Math.PI / 2);
  arch(gate, m, halo);
  box(gate, m.trim, 0, 4.35, 0, 5.4, 1.28, 0.53);
  for (const side of sides) {
    plaque(gate, side === 1 ? 'Homes' : 'Cottages', 5.2, 0, 4.35, side * 0.29).rotation.y =
      side < 0 ? Math.PI : 0;
    blocks.push([meadow.east, 10 + side * 3.6, 0.61]);
  }
  festoon(gate, m, V(-3.4, 3.93, 0), V(3.4, 3.93, 0), 17);
  bake(gate);

  // One set of survey pins and one shared address texture for every plot.
  const pegs = part(root);
  const labels = document.createElement('canvas');
  labels.width = 768;
  labels.height = 256;
  const c = labels.getContext('2d')!;
  c.fillStyle = '#183c42';
  c.fillRect(0, 0, 768, 256);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '600 48px Fredoka,sans-serif';
  const boards = part(root);
  const map = new T.CanvasTexture(labels);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const address = new T.MeshBasicMaterial({ map });
  for (const [i, lot] of lots.entries()) {
    const col = i % 6,
      row = Math.floor(i / 6);
    c.strokeStyle = '#ffd382';
    c.lineWidth = 5;
    c.strokeRect(128 * col + 4, row * 64 + 4, 120, 56);
    c.fillStyle = '#fff5da';
    c.fillText(lot.name, 128 * col + 64, row * 64 + 33);
    const panel = new T.PlaneGeometry(1.1, 0.55);
    const uv = panel.attributes.uv;
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, (col + uv.getX(j)) / 6, (3 - row + uv.getY(j)) / 4);
    mesh(boards, panel, address, lot.x - 6.1, y + 0.85, lot.z + 6.37);
    for (const u of sides)
      for (const v of sides) {
        const x = lot.x + u * 6.1,
          z = lot.z + v * 6.1;
        const high = u === -1 && v === 1;
        const h = high ? 1.33 : 0.58;
        box(pegs, m.oak, x, y + h * 0.42, z, 0.16, h * 1.21, 0.16, 0.014);
        box(pegs, m.red, x, y + h - 0.09, z, 0.21, 0.24, 0.21, 0.023);
        box(pegs, m.snow, x, y + h + 0.07, z, 0.24, 0.1, 0.24, 0.036);
        if (high) {
          box(pegs, m.trim, x, y + 0.85, z + 0.15, 1.19, 0.63, 0.19);
          puff(pegs, m.snow, x, y + 1.167, z + 0.15, 0.6, 0.08, 0.135);
          box(pegs, m.glass, x, y + 1.34, z, 0.17, 0.12, 0.17);
        }
      }
  }
  bake(pegs);
  bake(boards);
  const edge = part(root);
  function rail(x: number, z: number, a: number, w: number) {
    const row = part(edge, x, y, z, a);
    for (const s of sides) {
      const u = (s * w) / 2;
      box(row, m.trim, u, 0.52, 0, 0.22, 1.23, 0.22);
      puff(row, m.snow, u, 1.16, 0, 0.19, 0.12, 0.19);
    }
    for (const h of [0.35, 0.84]) box(row, m.oak, 0, h, 0, w, 0.146, 0.132);
    box(row, m.snow, 0, 0.97, 0, w, 0.132, 0.162, 0.04);
  }
  for (const { x, z, vertical } of fences)
    for (const s of sides) {
      if (vertical) rail(x, z + s * 2.06, Math.PI / 2, 3.94);
      else rail(x + s * 2.08, z, 0, 3.98);
    }
  bake(edge);
  // Half-timbered frames flank the west footpath, outside the usable plots.
  for (const z of [-7, 23]) {
    const x = -118,
      g = part(root, x, ground(x, z), z, Math.PI / 2);
    for (const v of [-2, 0, 2]) {
      box(g, m.cedar, 0, 2.72, v, 5.3, 0.18, 0.22);
      for (const s of sides) {
        box(g, m.oak, s * 2.45, 1.21, v, 0.24, 3.18, 0.24);
        box(g, m.cedar, s * 1.33, 3.66, v, 3.36, 0.18, 0.2).rotation.z = -s * 0.619;
        box(g, m.snow, s * 1.33, 3.8, v, 3.45, 0.14, 0.25).rotation.z = -s * 0.619;
        blocks.push([x + v, z - s * 2.45, 0.42]);
      }
    }
    for (const u of [-2.45, 2.45]) box(g, m.oak, u, 2.63, 0, 0.24, 0.22, 4.6);
    box(g, m.oak, 0, 4.55, 0, 0.19, 0.24, 4.9);
    lamp(g, m, 0, 2.18, 2);
    bake(g);
  }
  return gate;
}
function marketStalls(g: T.Group, m: Palette, halo: T.Texture, shadow: T.Texture, blocks: Block[]) {
  const { x, z } = landmarks.market;
  const color = ['#ec4251', '#ffab34', '#3ed2af'].map(
    (tint) =>
      new T.MeshStandardMaterial({
        color: tint,
        emissive: tint,
        emissiveIntensity: 0.29,
        roughness: 0.6,
      }),
  );
  const ribbon = new T.MeshStandardMaterial({
    color: '#ffeb9d',
    emissive: '#ffcb73',
    emissiveIntensity: 0.34,
  });
  const parcels: T.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const s = i - 1;
    const stall = part(g, 5 * s, 0, 1.55 * Math.abs(s), -s * 0.37);
    for (const u of [-1.4, 0, 1.4])
      blocks.push([x + 5 * s + u * 0.93, z + stall.position.z + u * s * 0.36, 1.33]);
    at(stall, contact(shadow, 7, 4.3), 0, 0.05, 0);
    const shell = part(stall);
    box(shell, m.oak, 0, 0.53, 0, 4.22, 1.18, 1.85);
    box(shell, m.cedar, 0, 1.15, 0, 4.58, 0.17, 2.14);
    box(shell, m.trim, 0, 2, -0.93, 4.14, 2.21, 0.16);
    box(shell, m.glass, 0, 2.4, -0.83, 3.7, 0.89, 0.08);
    for (let j = -4; j <= 4; j++) {
      box(shell, m.oak, j * 0.43, 2.1, -0.76, 0.056, 1.77, 0.08);
      box(shell, color[i], j * 0.445, 0.57, 0.96, 0.425, 0.92, 0.11);
      const cloth = j % 2 ? m.snow : m.red;
      box(shell, cloth, j * 0.54, 3.44, 0, 0.547, 0.18, 3.22).rotation.x = 0.22;
      box(shell, cloth, j * 0.54, 2.97, 1.52, 0.55, 0.4, 0.159, 0.076);
      puff(shell, m.light, j * 0.54, 2.75, 1.49, 0.066);
    }
    box(shell, m.snow, 0, 3.82, -0.97, 4.96, 0.23, 1.12, 0.109).rotation.x = 0.22;
    for (const u of sides) {
      box(shell, m.trim, u * 2.03, 1.55, 0.84, 0.18, 3.17, 0.18);
      for (let k = 0; k < 4; k++) {
        const a = 1.03 + k * 0.28;
        puff(shell, m.pine, u * a, 1.1, 0.99, 0.21, 0.15, 0.18);
        puff(shell, k % 2 ? m.red : m.light, u * a, 1.07, 1.16, 0.061);
      }
      lamp(shell, m, u * 2.03, 2.28, 1.12, 0.94);
      haze(shell, halo, u * 2.03, 2.32, 1.15, 2.24);
    }
    plaque(shell, parcelNames[i], 2.18, 0, 0.62, 1.03);
    for (const j of [-3, -2, 2, 3]) {
      const u = j * 0.49,
        h = 0.37 + 0.13 * ((i + j + 4) % 3);
      box(shell, color[i], u, 1.22 + h / 2, 0.36, 0.445, h, 0.5);
      box(shell, ribbon, u, 1.22 + h / 2, 0.36, 0.078, h + 0.12, 0.582);
      box(shell, ribbon, u, 1.22 + h * 0.57, 0.36, 0.463, 0.063, 0.55);
      for (const side of sides)
        puff(shell, ribbon, u + side * 0.067, 1.306 + h, 0.36, 0.085, 0.051, 0.074);
      box(shell, color[i], u, 1.22 + h, 0.36, 0.48, 0.084, 0.53);
    }
    bake(shell);
    const parcel = part(stall, 0, 1.74, 0.48);
    box(parcel, color[i], 0, 0, 0, 1, 0.89, 0.81, 0.071);
    box(parcel, color[i], 0, 0.38, 0, 1.08, 0.17, 0.89);
    box(parcel, ribbon, 0, 0, 0, 0.164, 0.95, 0.915);
    box(parcel, ribbon, 0, 0, 0, 1.025, 0.136, 0.842);
    for (const u of sides)
      mesh(parcel, new T.TorusGeometry(0.164, 0.052, 6, 14), ribbon, u * 0.147, 0.57, 0).scale.y =
        0.67;
    bake(parcel);
    parcels.push(parcel);
  }
  const posts = part(g);
  for (const u of [-8, -2.6, 2.6, 8]) {
    box(posts, m.oak, u, 2.7, -1, 0.17, 5.54, 0.17);
    lamp(posts, m, u, 5.65, -1);
    if (u < 8)
      festoon(posts, m, V(u, 5.32, -1), V(u === -8 ? -2.6 : u === 2.6 ? 8 : 2.6, 5.32, -1), 10);
  }
  bake(posts);
  return parcels;
}

function bellArch(g: T.Group, m: Palette, halo: T.Texture, shadow: T.Texture, blocks: Block[]) {
  const { x, z } = landmarks.bells;
  const frame = part(g);
  arch(frame, m, halo);
  plaque(frame, 'Bells', 3.2, 0, 4.56, 0.42);
  for (const s of sides) blocks.push([x + s * 3.6, z, 0.64]);
  for (let i = -7; i <= 7; i++)
    puff(frame, i % 3 ? m.pine : m.red, i * 0.48, 4.24, 0, 0.32, 0.24, 0.29);
  bake(frame);
  at(g, contact(shadow, 11, 3.5), 0, 0.06, 0);
  const shape = new T.LatheGeometry(
    [
      [0.05, 0.05],
      [0.3, -0.05],
      [0.46, -0.18],
      [0.51, -0.51],
      [0.61, -0.84],
      [0.8, -1],
      [0.8, -1.12],
      [0.73, -1.16],
      [0.63, -1.06],
      [0.44, -0.28],
    ].map(([a, b]) => new T.Vector2(a, b)),
    24,
  );
  return [-1, 0, 1].map((s, i) => {
    const pivot = part(g, s * 2.18, 4, 0);
    const brass = new T.MeshStandardMaterial({
      color: '#ffc54b',
      metalness: 0.49,
      roughness: 0.25,
      emissive: '#ff9d24',
      emissiveIntensity: 0.26,
      side: T.DoubleSide,
    });
    const size = [0.88, 1.18, 1][i];
    const h = part(pivot, 0, -0.58, 0);
    h.scale.setScalar(size);
    mesh(h, shape, brass, 0, 0, 0);
    mesh(
      h,
      new T.TorusGeometry(0.64, 0.04, 6, 30),
      [m.red, m.pine, m.cedar][i],
      0,
      -0.84,
      0,
    ).rotation.x = Math.PI / 2;
    puff(h, m.gold, 0, -1.19, 0, 0.17);
    box(pivot, m.trim, 0, -0.27, 0, 0.14, 0.82, 0.14);
    const glow = haze(h, halo, 0, -0.7, 1, 3.5, 3.5, 0);
    return { pivot, brass, glow };
  });
}
function iceLane(g: T.Group, m: Palette, blocks: Block[]) {
  const { x, z } = landmarks.curling;
  const blue = new T.MeshStandardMaterial({ color: '#326daf', roughness: 0.42 });
  const red = new T.MeshStandardMaterial({ color: '#db394c', roughness: 0.46 });
  const ice = new T.MeshStandardMaterial({ color: '#91dafa', roughness: 0.39, metalness: 0.13 });
  const rink = part(g);
  box(rink, ice, 0, 0.014, 0, 7.25, 0.115, 18.38, 0.055);
  box(rink, m.snow, 0, 0.078, 0, 0.05, 0.01, 18.15);
  for (const s of sides) {
    for (const v of [-8, -4, 0, 4, 8]) {
      box(rink, m.trim, s * 3.74, 0.25, v, 0.18, 0.69, 0.18);
      puff(rink, m.snow, s * 3.74, 0.61, v, 0.15, 0.098, 0.15);
      if (v !== 0) {
        box(rink, m.oak, s * 3.74, 1.52, v, 0.084, 3.24, 0.084);
        puff(rink, m.glass, s * 3.74, 3.19, v, 0.122);
        const flag = new T.Shape();
        flag.moveTo(0, 0);
        flag.lineTo(-0.95, -0.29);
        flag.lineTo(0, -0.49);
        flag.closePath();
        const pennant = mesh(
          rink,
          new T.ShapeGeometry(flag),
          v * s > 0 ? red : blue,
          s * 3.74,
          3.05,
          v,
        );
        if (s === 1) pennant.rotation.z = 0.04;
      }
      blocks.push([x + s * 3.74, z + v, 0.38]);
    }
    box(rink, m.oak, s * 3.74, 0.19, 0, 0.16, 0.37, 18.44);
    box(rink, m.snow, s * 3.74, 0.41, 0, 0.23, 0.12, 18.48);
    box(rink, red, 0, 0.082, s * 4, 7.22, 0.012, 0.08);
    for (const end of sides) {
      lamp(rink, m, s * 3.74, 1.02, end * 8.91, 1.22);
      box(rink, m.trim, s * 3.74, 0.45, end * 8.91, 0.22, 0.94, 0.22);
      puff(rink, m.snow, s * 3.92, 0.12, end * 8.96, 0.74, 0.31, 0.57);
    }
  }
  plaque(rink, 'Curling', 3.8, 0, 1.25, -9.24);
  for (const s of sides) box(rink, m.trim, s * 1.55, 0.62, -9.35, 0.15, 1.38, 0.15);
  const rings = [2.35, 1.69, 1.07, 0.46];
  for (const [i, rad] of rings.entries()) {
    mesh(
      rink,
      new T.RingGeometry(rings[i + 1] ?? 0, rad, 64).rotateX(-Math.PI / 2),
      [blue, m.snow, red, m.snow][i],
      0,
      0.105,
      -5.7,
    );
  }
  bake(rink);
  const stone = part(g, 0, 0.08, 6);
  mesh(stone, new T.CylinderGeometry(0.3, 0.35, 0.28, 24), m.stone, 0, 0.15, 0);
  mesh(stone, new T.CylinderGeometry(0.3, 0.33, 0.095, 24), red, 0, 0.315, 0);
  box(stone, red, -0.14, 0.42, 0, 0.08, 0.16, 0.1);
  box(stone, red, 0, 0.49, 0, 0.36, 0.076, 0.1);
  const guide = part(g);
  for (let j = 0; j < 10; j++) puff(guide, m.glass, 0, 0.15, -0.55 - j * 0.49, 0.067, 0.037, 0.11);
  bake(guide);
  guide.position.z = 6;
  guide.visible = false;
  return { stone, guide };
}

function trailLights(root: T.Group, m: Palette, blocks: Block[], halo: T.Texture) {
  const sites: T.Vector3[] = [];
  for (const path of outerTrails) {
    if (meadowRoads.includes(path)) continue;
    const curve = new T.CatmullRomCurve3(path.map(([x, z]) => V(x, 0, z)));
    const count = Math.round(curve.getLength() / 10.5);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.55) / count,
        p = curve.getPointAt(t),
        d = curve.getTangentAt(t);
      p.addScaledVector(d.cross(up), i % 2 ? 1.95 : -1.95);
      if (
        (p.x > 92 &&
          (railDistance(p.x, p.z) < 2.15 ||
            Math.hypot(p.x - 205, p.z + 42) < 7 ||
            Math.hypot(p.x - 282, p.z + 69) < 10)) ||
        Math.hypot(p.x, p.z) < 42 ||
        (p.x < -26 && p.x > -63 && p.z < -15 && p.z > -42) ||
        (p.x < -39 && p.x > -117 && p.z > -20 && p.z < 39) ||
        [landmarks.market, landmarks.bells, landmarks.curling, landmarks.toss].some(
          (q) => Math.hypot(p.x - q.x, p.z - q.z) < (q === landmarks.curling ? 14 : 10),
        ) ||
        nearTrail(p.x, p.z, 1.36) ||
        sites.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 6)
      )
        continue;
      p.y = ground(p.x, p.z);
      sites.push(p);
    }
  }
  for (const z of streets)
    for (const { x } of lots.filter((l) => l.z === z - 9)) {
      sites.push(V(x - 5.9, 0.14, z - 1.3));
    }
  for (const p of sites) blocks.push([p.x, p.z, 0.36]);
  const pool = new T.InstancedMesh(
    new T.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xffaa59,
      map: halo,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    sites.length,
  );
  const pose = new T.Object3D();
  sites.forEach((p, i) => {
    pose.position.copy(p);
    pose.position.y += 0.064;
    pose.rotation.set(
      -(ground(p.x, p.z + 0.5) - ground(p.x, p.z - 0.5)),
      0,
      ground(p.x + 0.5, p.z) - ground(p.x - 0.5, p.z),
    );
    pose.updateMatrix();
    pool.setMatrixAt(i, pose.matrix);
  });
  root.add(pool);
  for (const [mat, w, h, y] of [
    [m.trim, 0.17, 1.64, 0.61],
    [m.gold, 0.38, 0.09, 1.43],
    [m.glass, 0.28, 0.39, 1.65],
    [m.red, 0.43, 0.13, 1.9],
    [m.snow, 0.46, 0.11, 2],
  ] as const) {
    const batch = new T.InstancedMesh(new T.BoxGeometry(w, h, w), mat, sites.length);
    sites.forEach((p, i) =>
      batch.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.y + y, p.z)),
    );
    root.add(batch);
  }
}
export function districts(ctx: WorldBuildContext, shadow: T.Texture) {
  const m = palette(ctx),
    halo = ctx.pbr.warmHaloMap;
  const blocks: Block[] = [];
  const root = part(ctx.scene);
  root.name = 'Valley trails';
  const housing = part(root);
  const gate = meadowDetails(housing, m, halo, blocks);
  trailLights(root, m, blocks, halo);
  for (const [x, z, angle, name] of [
    [-27.5, 13.4, 0.48, '← Homes'],
    [-22, -29, -0.52, 'Market →'],
    [9.1, -29, -0.4, 'Market'],
    [40, -45, -1.19, 'Curling →'],
    [49, 19, -1.78, '← Curling'],
    [37, 37.8, -1.98, 'Bells →'],
    [-39, 49, 0.5, 'Lookout →'],
    [61, 45.2, 2.85, 'Bells ←'],
    [-41, 32, Math.PI, 'Homes'],
    [82, 62, -1.48, 'East Valley →'],
    [89, -2.5, -1.45, 'East Valley →'],
    [122, 65, -1.52, 'Train Station'],
    [137, 61, Math.PI, 'Fishing Lake ↑'],
    [239, 63, -0.14, 'Snow Fort ↑'],
    [149, -88, Math.PI, 'Fishing Lake ↑'],
    [286, -90, Math.PI, 'Sled Hill ↑'],
  ] as const) {
    const post = part(root, x, ground(x, z), z, angle);
    box(post, m.oak, 0, 0.84, 0, 0.16, 2.24, 0.16);
    box(post, m.trim, 0, 1.8, 0, 3.2, 0.78, 0.18);
    box(post, m.snow, 0, 2.24, 0, 3.33, 0.14, 0.26, 0.067);
    plaque(post, name, 3.12, 0, 1.8, 0.106);
    blocks.push([x, z, 0.39]);
  }
  const stage = ({ x, z }: { x: number; z: number }) => part(root, x, ground(x, z), z);
  const market = stage(landmarks.market),
    grove = stage(landmarks.bells),
    rink = stage(landmarks.curling);
  const parcels = marketStalls(market, m, halo, shadow, blocks);
  const bells = bellArch(grove, m, halo, shadow, blocks);
  const ice = iceLane(rink, m, blocks);
  return {
    gate,
    blocks,
    parcels,
    bells,
    ice,
    update(p: T.Vector3) {
      housing.visible = Math.abs(p.x + 78) < 102 && Math.abs(p.z - 10) < 88;
      for (const area of [market, grove, rink])
        area.visible = area.position.distanceToSquared(p) < 56 ** 2;
    },
  };
}
