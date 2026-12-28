import * as T from 'three';
import { part, box, mesh, bake, lamp, puff, type Palette } from '../world/timber';
import { createBonfireFlameMesh } from '../world/flame';
import { plaque } from './trail';
import { roofLights, windowGarland, doorWreath } from './exteriorDecor';
import type { Exterior } from '../../server/plan.mjs';
import type { BuildRecord } from './net';

export const halfWidth = 3.2,
  halfDepth = 2.8,
  deck = 0.26;
export function localPoint(r: BuildRecord, x: number, z: number) {
  const c = Math.cos(r.yaw),
    s = Math.sin(r.yaw);
  return { x: (x - r.x) * c - (z - r.z) * s, z: (x - r.x) * s + (z - r.z) * c };
}
export function home(
  m: Palette,
  kind: string,
  accent: string,
  preview: boolean,
  exterior?: Exterior,
) {
  const root = new T.Group(),
    foot = part(root),
    roof = part(root),
    front = part(root),
    rear = part(root),
    room = part(root, 0, deck, 0);
  const left = part(root),
    right = part(root);
  const alpine = kind === 'house_aframe',
    honey = kind === 'house_cottage';
  const paint = new T.MeshStandardMaterial({ color: accent, roughness: 0.72 });
  const wall = honey ? m.honey : alpine ? m.trim : m.cedar;
  const W = halfWidth,
    D = halfDepth,
    H = alpine ? 2.57 : 3.04,
    rise = alpine ? 3.78 : honey ? 2.34 : 2.04;
  box(foot, m.stone, 0, -0.32, 0, 6.58, 0.99, 5.76, 0.082);
  for (let i = 0; i < 16; i++)
    box(foot, i % 4 === 2 ? m.cedar : m.oak, 0, 0.198, (i - 7.5) * 0.35, 6.39, 0.121, 0.349);
  for (let i = 0; i < 3; i++)
    box(foot, m.oak, 0, 0.152 - 0.075 * i, D + 0.184 + 0.35 * i, 2.5 + 0.15 * i, 0.21, 0.38, 0.034);
  for (const s of [-1, 1]) {
    const side = s < 0 ? left : right;
    box(side, wall, s * W, H / 2, 0, 0.19, H, D * 2);
    box(front, wall, s * 1.963, H / 2, D, 2.49, H, 0.2);
    box(front, m.trim, s * 0.758, 1.416, D, 0.15, 2.31, 0.32);
    for (const b of [-1, 1]) box(side, m.trim, s * W, H / 2, b * D, 0.28, H + 0.12, 0.29, 0.035);
    for (let i = 0; i < 9; i++) {
      const y = 0.4 + i * 0.29;
      if (y > H) continue;
      box(front, m.oak, s * 1.985, y, D + 0.113, 2.27, 0.046, 0.047);
      box(side, m.oak, s * (W + 0.109), y, 0, 0.055, 0.055, D * 2);
    }
    for (const [g, x, z, a] of [
      [front, s * 1.97, D, 0],
      [side, s * W, 0, (s * Math.PI) / 2],
      [rear, s * 1.96, -D, Math.PI],
    ] as const) {
      const w = part(g, x, 1.58, z, a);
      if (exterior?.garlands) windowGarland(w, m, exterior.style, true);
      box(w, m.trim, 0, 0, 0.151, 1.46, 1.56, 0.14, 0.044);
      box(w, m.glass, 0, 0, 0.235, 1.24, 1.27, 0.03);
      box(w, m.trim, 0, 0, 0.26, 1.3, 0.066, 0.054);
      box(w, m.trim, 0, 0, 0.26, 0.062, 1.38, 0.054);
      box(w, paint, 0, -0.83, 0.25, 1.68, 0.19, 0.54, 0.035);
      box(w, m.snow, 0, -0.697, 0.35, 1.67, 0.114, 0.32, 0.05);
      box(w, m.trim, 0, 0, -0.118, 1.38, 1.45, 0.074);
      box(w, m.glass, 0, 0, -0.16, 1.17, 1.23, 0.021);
      for (const q of [-1, 1]) box(w, paint, q * 0.53, 0, -0.19, 0.24, 1.36, 0.07);
      box(w, m.trim, 0, 0, -0.19, 0.07, 1.24, 0.043);
    }
  }
  box(rear, wall, 0, H / 2, -D, 2 * W, H, 0.2);
  box(front, m.trim, 0, H / 2 + 1.245, D, 1.55, H - 2.49, 0.26);
  const door = part(root, -0.69, deck, D + 0.134);
  box(door, paint, 0.69, 1.115, 0, 1.38, 2.23, 0.126, 0.036);
  for (let i = 0; i < 5; i++) box(door, m.trim, 0.23 * (i + 1), 1.113, 0.068, 0.018, 2.17, 0.018);
  box(door, m.gold, 1.17, 1, 0.079, 0.094, 0.26, 0.046);
  puff(door, m.gold, 1.17, 1, 0.14, 0.071);
  if (exterior?.wreath ?? true)
    doorWreath(part(door, 0.69, 1.53, 0.139), m, exterior?.style ?? 'classic');
  for (const side of [-1, 1]) lamp(front, m, side * 0.936, 2.1, D + 0.294, 0.72);
  // Separate gables and trim let the camera see the furnished room from any angle.
  for (let j = -9; j <= 9; j++)
    box(roof, m.cedar, 0, H - 0.03, (j * D * 2) / 19, W * 2, 0.08, (D * 2) / 19 - 0.006);
  for (let j = -2; j <= 2; j++) box(roof, m.trim, j * 1.36, H - 0.125, 0, 0.145, 0.16, 2 * D);
  const run = honey ? D : W,
    span = honey ? W : D;
  const pitch = Math.atan2(rise, run);
  const g = part(roof, 0, H, 0, honey ? Math.PI / 2 : 0);
  if (exterior?.lights) roofLights(g, exterior.style, run, span, rise, true);
  const triangle = new T.Shape();
  triangle.moveTo(-run, 0);
  triangle.lineTo(run, 0);
  triangle.lineTo(0, rise);
  triangle.closePath();
  mesh(
    g,
    new T.ExtrudeGeometry(triangle, { depth: span * 2, bevelEnabled: false }),
    wall,
    0,
    0,
    -span,
  );
  for (const s of [-1, 1]) {
    const slope = part(g, s * run * 0.5, rise * 0.5, 0);
    slope.rotation.z = -s * pitch;
    const len = Math.hypot(run, rise) + 1.09;
    box(slope, paint, 0, 0, 0, len, 0.28, span * 2 + 1.38, 0.061);
    box(slope, m.snow, 0, 0.265, 0, len + 0.098, 0.34, span * 2 + 1.51, 0.13);
    for (let i = 0; i < 12; i++) {
      const x = ((i + 0.5) * len) / 12 - len / 2;
      puff(slope, m.snow, x, 0.21, span + 0.71, 0.23, 0.146 + 0.04 * Math.cos(i * 3), 0.114);
    }
  }
  for (const s of [-1, 1])
    box(g, m.trim, s * run * 0.47, rise * 0.25, span + 0.046, 0.16, rise * 0.5, 0.15);
  mesh(g, new T.TorusGeometry(0.445, 0.071, 8, 34), paint, 0, rise * 0.456, span + 0.085);
  mesh(g, new T.CircleGeometry(0.432, 32), m.glass, 0, rise * 0.456, span + 0.08);
  for (const a of [0, Math.PI / 2])
    box(g, m.trim, 0, rise * 0.456, span + 0.133, 0.055, 0.85, 0.07).rotation.z = a;
  const top = H + rise + 0.36;
  box(roof, m.stone, 0.89, top - 1, -1.72, 0.68, 2.55, 0.74, 0.042);
  for (const y of [top - 0.04, top + 0.25]) box(roof, m.trim, 0.89, y, -1.72, 0.82, 0.115, 0.93);
  box(roof, m.snow, 0.89, top + 0.385, -1.72, 0.88, 0.162, 0.99, 0.074);
  const canopy = part(roof, 0, 2.77, D + 0.45);
  box(canopy, paint, 0, 0, 0, 3.37, 0.19, 1.27, 0.054);
  box(canopy, m.snow, 0, 0.126, 0, 3.46, 0.16, 1.36, 0.064);
  for (let i = -5; i <= 5; i++) puff(canopy, m.light, i * 0.296, -0.154, 0.586, 0.045);
  box(canopy, m.trim, 0, 0.537, 0.517, 2.82, 0.911, 0.152, 0.044);
  // Inlaid wool runner, tiled hearth and brass fireguard.
  box(room, paint, 0, 0.009, 0, 2.72, 0.016, 3.26);
  for (const s of [-1, 1]) {
    box(room, m.honey, s * 1.198, 0.022, 0, 0.054, 0.012, 3.02);
    box(room, m.honey, 0, 0.022, s * 1.482, 2.44, 0.012, 0.055);
    for (let j = -3; j <= 3; j++)
      box(room, m.honey, s * 0.968, 0.022, j * 0.384, 0.132, 0.012, 0.132).rotation.y = 0.785;
    box(room, m.stone, s * 0.818, 0.621, -2.47, 0.34, 1.252, 0.59, 0.062);
  }
  box(room, m.trim, 0, 0.612, -2.624, 1.53, 1.195, 0.21);
  box(room, m.stone, 0, 0.1, -2.254, 2.08, 0.194, 0.995, 0.055);
  box(room, m.oak, 0, 1.26, -2.46, 2.18, 0.19, 0.74, 0.032);
  box(room, m.gold, 0, 0.369, -2, 1.56, 0.047, 0.058);
  for (let i = -2; i <= 2; i++) box(room, m.gold, i * 0.261, 0.28, -2, 0.025, 0.29, 0.04);
  for (const grp of [foot, door, front, rear, left, right, roof, room]) bake(grp);
  const hearth = preview ? undefined : createBonfireFlameMesh();
  if (hearth) {
    hearth.mesh.scale.setScalar(0.34);
    room.add(hearth.mesh);
    hearth.mesh.position.set(0, 0.17, -2.258);
  }
  function name(r: BuildRecord) {
    plaque(canopy, r.label || 'Home', 2.758, 0, 0.532, 0.602, 'Built by ' + r.builderName);
  }
  function cutaway(open: boolean, camera: T.Vector3, face?: number) {
    if (face !== undefined) camera.set(10 * Math.sin(face), 0, 10 * Math.cos(face));
    roof.visible = !open;
    front.visible = !open || camera.z < 1.6;
    door.visible = front.visible;
    rear.visible = !open || camera.z > -1.6;
    right.visible = !open || camera.x < 2.5;
    left.visible = !open || camera.x > -2.5;
  }
  return {
    root,
    hinges: [{ leaf: door, x: 0, z: D, vertical: false }],
    room,
    roof,
    paint,
    cutaway,
    name,
    top,
    hearth,
  };
}
