import * as T from 'three';
import { playground, swingZ, type RideKind } from '../../server/play.mjs';
import {
  part,
  mesh,
  box,
  puff,
  bake,
  haze,
  lamp,
  festoon,
  starShape,
  type Palette,
} from '../world/timber';
import { ground } from './cast';
import { contact } from './yard';

const sides = [-1, 1];
const { sin, cos, PI } = Math;
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
export const slideHeight = (z: number) => 2.56 - 2.24 * T.MathUtils.smoothstep(z, 0.55, 4.83);
export const laneX = (i: number) => (i - 0.5) * 1.22;
export const clearance = {
  slide: 1.05,
  reindeer: 1.09,
  trampoline: 1.61,
  carousel: 2.54,
  seesaw: 0.87,
};
export const sleighRadius = 1.49;

function tube(g: T.Group, m: T.Material, r: number, path: T.Vector3[]) {
  return mesh(
    g,
    new T.TubeGeometry(new T.CatmullRomCurve3(path), path.length * 2, r, 8),
    m,
    0,
    0,
    0,
  );
}
function disc(g: T.Group, mat: T.Material, r: number, y: number, h: number) {
  return mesh(g, new T.CylinderGeometry(r, r, h, r > 1 ? 48 : 16), mat, 0, y, 0);
}
function ring(g: T.Group, mat: T.Material, radius: number, y: number, thickness: number) {
  mesh(g, new T.TorusGeometry(radius, thickness, 8, 48), mat, 0, y, 0).rotation.x = PI / 2;
}

// Seats use +Z as forward, just like the actors. Keep the grip positions in seat space.
export const gripY = 0.48,
  gripZ = 0.39;
function saddle(g: T.Group, m: Palette, color: T.Material, sleigh = false) {
  const width = sleigh ? 0.72 : 0.43;
  box(g, m.honey, 0, -0.12, -0.07, width + 0.04, 0.12, 0.48);
  box(g, color, 0, -0.045, -0.07, width, 0.1, 0.44, 0.055);
  if (sleigh) {
    tube(g, m.gold, 0.042, [
      V(-0.29, -0.16, 0.25),
      V(-0.29, gripY - 0.06, gripZ),
      V(-0.22, gripY, gripZ),
      V(0.22, gripY, gripZ),
      V(0.29, gripY - 0.06, gripZ),
      V(0.29, -0.16, 0.25),
    ]);
  } else {
    disc(g, m.gold, 0.057, 0.14, 0.7).position.z = gripZ;
    mesh(g, new T.CylinderGeometry(0.05, 0.05, 0.56, 12), m.gold, 0, gripY, gripZ).rotation.z =
      PI / 2;
  }
  for (const s of sides) {
    box(g, m.trim, s * 0.18, gripY, gripZ, 0.15, 0.108, 0.108, 0.04);
    if (!sleigh) puff(g, color, s * 0.28, gripY, gripZ, 0.067);
  }
}

export function buildPlayground(parent: T.Group, m: Palette, halo: T.Texture, shadow: T.Texture) {
  const root = part(parent),
    fixed = part(root);
  root.name = 'Bonfire playground';
  const blocks: [number, number, number][] = [];
  const star = new T.ExtrudeGeometry(starShape(5, 0.33, 0.16), {
    depth: 0.08,
    bevelSize: 0.025,
    bevelThickness: 0.022,
    bevelSegments: 1,
  });
  const mint = new T.MeshStandardMaterial({ color: '#38cec9', roughness: 0.34 });
  const berry = new T.MeshStandardMaterial({ color: '#f43442', roughness: 0.35 });
  const canvas = new T.MeshStandardMaterial({ color: '#ffe4a4', roughness: 0.64 });
  function site(kind: RideKind, shadeWidth: number, shadeDepth: number) {
    const { x, z, yaw } = playground[kind];
    const g = part(fixed, x, ground(x, z), z, yaw);
    const shade = contact(shadow, shadeWidth, shadeDepth, 0.7);
    shade.position.y = 0.065;
    g.add(shade);
    return g;
  }
  function block(g: T.Group, x: number, z: number, radius: number) {
    const p = g.localToWorld(V(x, 0, z));
    blocks.push([p.x, p.z, radius]);
  }

  // The chute surface, rolled edges and rider all use the same slope.
  const slide = site('slide', 5, 5);
  function chute(x: number, dy: number, w: number, h: number, mat: T.Material) {
    const geo = new T.BoxGeometry(w, h, 4.82, 1, 1, 36).translate(x, dy, 2.86);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + slideHeight(pos.getZ(i)));
    geo.computeVertexNormals();
    mesh(slide, geo, mat, 0, 0, 0);
  }
  for (const s of sides) {
    const x = s * laneX(1);
    chute(x, -0.08, 1.1, 0.16, s < 0 ? berry : mint);
    for (const z of [-0.68, 0.5, 1.7, 2.9, 4.1, 4.92]) block(slide, x, z, clearance.slide);
    for (const t of sides) {
      box(slide, m.oak, s * 1.22, 2.16, t * 0.68, 0.21, 4.62, 0.21);
      puff(slide, m.snow, s * 1.22, 0.03, t * 0.68, 0.41, 0.21, 0.39);
    }
    box(slide, m.cedar, s * 1.22, 2.9, 0, 0.15, 0.64, 1.32);
    box(slide, m.red, s * 1.22, 3.26, 0, 0.22, 0.12, 1.4);
    box(slide, m.oak, s * 1.05, 0.8, 2.15, 0.14, 1.78, 0.14);
    puff(slide, m.snow, s * 1.05, 0.045, 2.15, 0.32, 0.2, 0.36);
    puff(slide, m.snow, s * 1.24, 0.06, 5.03, 0.34, 0.22, 0.45);
    box(slide, m.cedar, s * 1.07, 1.23, -1.1, 0.16, 2.96, 0.16).rotation.x = 0.35;
    const roof = part(slide, s * 0.78, 4.86);
    roof.rotation.z = -s * 0.54;
    box(roof, m.red, 0, 0, 0, 1.98, 0.23, 2.22);
    box(roof, m.snow, 0, 0.17, 0, 2.05, 0.22, 2.29, 0.09);
    for (let i = 0; i < 7; i++) puff(roof, m.light, i * 0.265 - 0.8, -0.112, 1.105, 0.053);
    lamp(slide, m, s * 1.43, 3.97, 0.79, 0.91);
    haze(slide, halo, s * 1.43, 3.97, 0.89, 1.65);
  }
  for (const x of [-1.22, 0, 1.22]) {
    chute(x, 0.04, 0.12, 0.4, m.pine);
    chute(x, 0.265, 0.16, 0.07, canvas);
    puff(slide, canvas, x, 0.56, 5.26, 0.085);
  }
  for (let j = 1; j <= 7; j++)
    box(slide, m.honey, 0, j * 0.32, -1.565 + j * 0.117, 2.16, 0.1, 0.23);
  box(slide, m.oak, 0, 2.45, -0.19, 2.65, 0.22, 1.28);
  box(slide, m.pine, 0, 4.35, 0, 2.58, 0.21, 1.63);
  mesh(slide, star, m.glass, 0, 4.68, 1.11);

  // A stationary striped canopy shelters four turning miniature sleighs.
  const tent = site('carousel', 6.6, 6.6);
  // Run the swing lights out to the two roofs, above the paths into camp.
  festoon(fixed, m, V(21.15, 3.94, swingZ), slide.localToWorld(V(1.22, 4.35, -0.68)), 9);
  festoon(fixed, m, V(29.85, 3.94, swingZ), tent.localToWorld(V(-1.14, 3.09, -2.02)), 11);
  block(tent, 0, 0, clearance.carousel);
  disc(tent, m.trim, 1.96, 0.07, 0.38);
  disc(tent, m.pine, 0.33, 1.77, 3.1);
  for (const h of [0.79, 1, 2.43, 2.7]) ring(tent, m.gold, 0.33, h, 0.055);
  disc(tent, m.red, 2.29, 2.99, 0.23);
  ring(tent, m.gold, 2.35, 3.09, 0.065);
  const profile = [
    [2.37, 3.12],
    [2.22, 3.21],
    [1.5, 3.39],
    [0.78, 3.72],
    [0.19, 4.19],
  ];
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8,
      panel = part(tent, 0, 0, 0, a),
      cloth = i % 2 ? berry : canvas;
    mesh(
      panel,
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        4,
        -PI / 16,
        PI / 8,
      ),
      cloth,
      0,
      0,
      0,
    );
    puff(panel, cloth, 0, 2.904, 2.245, 0.455, 0.208, 0.109);
    puff(panel, m.light, 0, 2.86, 2.35, 0.066);
    if (i % 4 === 0) haze(panel, halo, 0, 2.86, 2.41, 1.32);
  }
  disc(tent, m.gold, 0.21, 4.17, 0.14);
  puff(tent, m.red, 0, 4.32, 0, 0.17);
  mesh(tent, star, m.glass, 0, 4.76, 0).rotation.y = -0.24;
  haze(tent, halo, 0, 4.76, 0, 2.8);
  const wheel = part(tent);
  disc(wheel, m.red, 2.19, 0.315, 0.19);
  disc(wheel, m.cedar, 2.1, 0.44, 0.08);
  for (const r of [0.77, 2.06]) ring(wheel, m.gold, r, 0.48, 0.033);
  for (let i = 0; i < 28; i++) {
    const a = (i * PI) / 14;
    puff(wheel, m.light, 2.19 * sin(a), 0.32, 2.19 * cos(a), 0.048);
  }
  const sleighs = Array.from({ length: playground.carousel.seats }, (_, i) => {
    const spoke = part(wheel, 0, 0, 0, (i * PI) / 2);
    const seat = part(spoke, 0, 1.01, sleighRadius, PI / 2);
    const paint = i % 2 ? m.pine : m.red;
    saddle(seat, m, paint, true);
    box(seat, paint, 0, 0.13, -0.33, 0.79, 0.61, 0.13, 0.06).rotation.x = -0.18;
    box(seat, m.honey, 0, 0.42, -0.38, 0.86, 0.075, 0.17);
    for (const s of sides) {
      box(seat, paint, s * 0.363, -0.14, 0, 0.115, 0.37, 0.84, 0.055);
      tube(seat, m.gold, 0.042, [
        V(s * 0.32, -0.47, -0.53),
        V(s * 0.32, -0.47, 0.42),
        V(s * 0.32, -0.37, 0.62),
        V(s * 0.32, -0.28, 0.57),
      ]);
      box(seat, m.oak, s * 0.32, -0.35, 0, 0.09, 0.21, 0.48);
    }
    disc(seat, m.gold, 0.052, 0.67, 2.42).position.z = -0.56;
    return seat;
  });

  const seesaw = site('seesaw', 6, 2);
  for (let i = -2; i <= 2; i++) block(seesaw, i * 0.96, 0, clearance.seesaw);
  for (const s of sides) {
    for (const t of sides)
      box(seesaw, m.oak, t * 0.22, 0.38, s * 0.32, 0.2, 1.08, 0.16).rotation.z = t * 0.49;
    puff(seesaw, m.gold, 0, 0.82, s * 0.41, 0.143);
    puff(seesaw, m.snow, s * 1.88, 0.04, 0, 0.57, 0.15, 0.48);
  }
  const beam = part(seesaw, 0, 0.82);
  box(beam, m.red, 0, 0, 0, 4.55, 0.21, 0.325, 0.06);
  box(beam, m.honey, 0, 0.115, 0, 4.45, 0.042, 0.313);
  const ends = sides.map((s) => {
    const seat = part(beam, 1.84 * s, 0.31, 0, (-s * PI) / 2);
    saddle(seat, m, s > 0 ? m.pine : m.red);
    return seat;
  });

  const toy = site('reindeer', 2.75, 2.25);
  block(toy, 0, 0, clearance.reindeer);
  disc(toy, m.pine, 0.49, 0.07, 0.24);
  const coil = Array.from({ length: 53 }, (_, i) =>
    V(0.145 * sin((i * PI) / 6), 0.17 + i * 0.01, 0.145 * cos((i * PI) / 6)),
  );
  tube(toy, m.gold, 0.038, coil);
  const deer = part(toy, 0, 0.68);
  deer.rotation.reorder('YXZ');
  const rider = part(deer, 0, 0.32, -0.13);
  saddle(rider, m, m.red);
  puff(deer, m.cedar, 0, 0.025, 0, 0.198, 0.224, 0.625);
  puff(deer, m.honey, 0, 0.16, -0.58, 0.12, 0.18, 0.16);
  puff(deer, m.cedar, 0, 0.38, 0.49, 0.202, 0.46, 0.22).rotation.x = 0.35;
  puff(deer, m.pine, 0, 0.53, 0.54, 0.256, 0.102, 0.27);
  puff(deer, m.gold, 0, 0.455, 0.79, 0.086);
  puff(deer, m.cedar, 0, 0.86, 0.65, 0.32, 0.36, 0.335);
  puff(deer, m.honey, 0, 0.78, 0.91, 0.255, 0.16, 0.176);
  puff(deer, berry, 0, 0.855, 1.057, 0.106);
  for (const s of sides) {
    puff(deer, m.trim, 0.151 * s, 0.956, 0.912, 0.048);
    puff(deer, m.cedar, 0.285 * s, 1.062, 0.626, 0.098, 0.167, 0.064).rotation.z = -s * 0.9;
    tube(deer, m.oak, 0.037, [
      V(s * 0.12, 1.12, 0.6),
      V(s * 0.21, 1.36, 0.56),
      V(s * 0.38, 1.47, 0.56),
    ]);
    puff(deer, m.oak, s * 0.21, 1.404, 0.56, 0.037, 0.11, 0.038);
    for (const t of sides)
      puff(deer, m.trim, s * 0.17, -0.13, t * 0.37, 0.087, 0.16, 0.109).rotation.x = -t * 0.73;
  }

  const trampoline = site('trampoline', 4.2, 4.2);
  block(trampoline, 0, 0, clearance.trampoline);
  for (let i = 0; i < 8; i++) {
    const leg = part(trampoline, 0, 0, 0, (i * PI) / 4);
    box(leg, m.gold, 0, 0.18, 1.13, 0.12, 0.56, 0.14);
    puff(leg, m.snow, 0, 0.04, 1.13, 0.24, 0.135, 0.24);
  }
  ring(trampoline, m.red, 1.18, 0.46, 0.15);
  ring(trampoline, canvas, 1.14, 0.59, 0.03);
  const mat = part(trampoline, 0, 0.45);
  disc(mat, m.pine, 1.12, -0.04, 0.08);
  ring(mat, mint, 0.88, 0.006, 0.027);
  for (let i = 0; i < 6; i++) {
    const spoke = part(mat, 0, 0, 0, (i * PI) / 3);
    box(spoke, canvas, 0, 0.009, 0.36, 0.055, 0.013, 0.72);
    for (const s of sides)
      box(spoke, canvas, s * 0.083, 0.009, 0.493, 0.045, 0.012, 0.25).rotation.y = s * 0.79;
  }

  // Leave the seat transforms in place when batching their visible geometry.
  for (const moving of [wheel, beam, deer, mat]) {
    bake(moving);
    root.attach(moving);
  }
  bake(fixed);
  return { root, fixed, blocks, slide, wheel, sleighs, beam, ends, deer, rider, mat };
}
