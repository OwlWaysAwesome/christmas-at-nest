import * as T from 'three';
import { box, puff, part, mesh, lamp, festoon, bake, haze, type Palette } from '../world/timber';
import { shop, seats, drinks } from '../../server/cafe.mjs';
const pi = Math.PI;
const mat = (color: number, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness: 0.46, metalness });
const cream = mat(0xffefd2),
  fir = mat(0x155553),
  berry = mat(0xb52e42),
  copper = mat(0xd78143, 0.42),
  ink = mat(0x1c2830),
  bean = mat(0x542615),
  tea = mat(0xd88d45),
  mint = mat(0x67d4b2);
const glaze = [berry, tea, mint];
function cyl(
  g: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  base = r,
) {
  return mesh(g, new T.CylinderGeometry(r, base, h, 20), m, x, y, z);
}
function ring(g: T.Object3D, m: T.Material, x: number, y: number, z: number, r: number, t: number) {
  return mesh(g, new T.TorusGeometry(r, t, 7, 30), m, x, y, z);
}
function board(
  g: T.Group,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  small = false,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round((1024 * h) / w);
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#113e3d';
  c.fillRect(0, 0, 1024, canvas.height);
  c.strokeStyle = '#efbc68';
  c.lineWidth = 5;
  c.strokeRect(13, 13, 998, canvas.height - 26);
  c.fillStyle = '#ffe9b2';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + Math.round(canvas.height * (small ? 0.49 : 0.64)) + 'px Georgia, serif';
  c.fillText(text, 512, canvas.height * 0.53, 910);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  mesh(g, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }), x, y, z);
}
// Frosted panes have a painted treeline behind real wooden mullions.
function frost() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const c = canvas.getContext('2d')!,
    sky = c.createLinearGradient(0, 0, 0, 312);
  sky.addColorStop(0, '#466487');
  sky.addColorStop(0.74, '#ffce99');
  sky.addColorStop(1, '#dce6ef');
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 320);
  for (let i = 0; i < 22; i++) {
    const x = i * 27 - 20,
      y = 255 + 30 * Math.cos(i),
      height = 95 + 70 * Math.sin(i * 4.1);
    for (let j = 0; j < 4; j++) {
      const width = height * (0.13 + j * 0.04);
      c.beginPath();
      c.moveTo(x, y - height + j * height * 0.21);
      c.lineTo(x + width, y - height * 0.62 + j * height * 0.21);
      c.lineTo(x - width, y - height * 0.62 + j * height * 0.21);
      c.fillStyle = i % 2 ? '#64758b' : '#435671';
      c.fill();
    }
  }
  c.fillStyle = '#d6e1ef';
  c.beginPath();
  c.ellipse(256, 340, 410, 85, 0, 0, 2 * pi);
  c.fill();
  c.fillStyle = '#fff4d8';
  for (let i = 0; i < 112; i++) {
    c.beginPath();
    c.arc((i * 139) % 512, 154 + 147 * Math.sin(i * 17), (i % 3) + 0.6, 0, 2 * pi);
    c.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map });
}

export function cup(n: number, top = n) {
  const g = new T.Group();
  cyl(g, glaze[n], 0, 0.12, 0, 0.119, 0.22, 0.087);
  ring(g, cream, 0, 0.23, 0, 0.112, 0.011).rotation.x = pi / 2;
  ring(g, glaze[n], -0.118, 0.13, 0, 0.061, 0.018);
  cyl(g, n === 1 ? tea : bean, 0, 0.221, 0, 0.11, 0.014);
  for (let j = 0; j < 3; j++) {
    if (top < 0) break;
    if (top === 1)
      box(
        g,
        cream,
        0.056 * Math.sin(j * 2.1),
        0.25,
        0.05 * Math.cos(j * 2.1),
        0.06,
        0.06,
        0.06,
        0.014,
      );
    else puff(g, cream, 0, 0.234 + 0.036 * j, 0, 0.093 - j * 0.025, 0.037, 0.086 - j * 0.02);
  }
  if (top === 2) cyl(g, tea, 0.062, 0.29, 0, 0.015, 0.21).rotation.z = -0.27;
  bake(g);
  return g;
}
export function buildCafe(parent: T.Group, m: Palette, halo: T.Texture) {
  const root = part(parent, shop.x, shop.floor, shop.z);
  root.name = 'nestcafe';
  const room = part(root),
    shell = part(root),
    sign = part(shell),
    back = part(room),
    sides = [part(room), part(room)],
    bar = part(room);
  const front = part(shell),
    roof = part(shell);
  // Continuous floor, stepped stone stoop and paired window bays.
  const base = part(root);
  box(base, m.stone, 0, -0.25, 0, 11.25, 0.41, 8.25);
  for (let i = 0; i < 23; i++)
    box(
      base,
      i % 3 === 1 ? m.honey : m.cedar,
      0,
      -0.04,
      -3.85 + i * 0.35,
      10.98,
      0.08,
      0.344,
      0.012,
    );
  for (let i = 0; i < 3; i++)
    box(base, m.oak, 0, -0.08 - i * 0.07, 4.14 + i * 0.32, 3.35 + i * 0.31, 0.14, 0.39);
  bake(base);
  const pane = frost();
  const door = part(shell, -0.99, 0, 4.07);
  box(door, fir, 0.99, 1.39, 0, 1.96, 2.78, 0.145);
  for (const s of [-1, 1]) {
    box(door, m.glass, 0.99 + s * 0.398, 1.83, 0.083, 0.69, 1.28, 0.045);
    box(door, m.oak, 0.99 + s * 0.398, 0.61, 0.09, 0.66, 0.74, 0.05);
    box(front, m.trim, s * 1.12, 1.6, 4.03, 0.22, 3.25, 0.38);
  }
  puff(door, m.gold, 1.74, 1, 0.15, 0.086);
  ring(door, m.pine, 1, 1.83, 0.14, 0.42, 0.105);
  puff(door, berry, 1, 1.46, 0.22, 0.18, 0.1, 0.08);
  bake(door);
  function window(g: T.Group, x: number, y: number, w: number, inside = false) {
    box(g, m.trim, x, y, 0, w + 0.27, 1.97, 0.18);
    box(g, inside ? pane : m.glass, x, y, 0.1, w, 1.73, 0.03);
    for (let j = -1; j <= 1; j++) box(g, m.oak, x + (j * w) / 4, y, 0.14, 0.07, 1.76, 0.07);
    box(g, m.oak, x, y, 0.14, w, 0.07, 0.07);
    box(g, m.honey, x, y - 0.98, 0.11, w + 0.4, 0.12, 0.42);
    if (!inside) box(g, m.snow, x, y - 0.88, 0.22, w + 0.42, 0.12, 0.36);
  }
  // The interior is hidden from the lane. Give the shell its own rear
  // and gable walls so it stays closed from every outdoor approach.
  const rear = part(front, 0, 0, -4, pi);
  box(rear, fir, 0, 1.99, 0, 11, 3.98, 0.18);
  box(rear, m.trim, 0, 0.32, 0.11, 11, 0.64, 0.12);
  for (const x of [-3.5, 0, 3.5]) window(part(rear, 0, 0, 0.13), x, 1.98, 2.16);
  box(front, fir, 0, 3.34, 4, 2.25, 1.16, 0.2);
  for (const s of [-1, 1]) {
    const exterior = part(front, s * 5.48, 0, 0, (s * pi) / 2);
    box(exterior, fir, 0, 1.96, 0, 8, 3.92, 0.15);
    box(exterior, m.trim, 0, 0.32, 0.11, 8, 0.64, 0.12);
    for (let j = 0; j < 9; j++)
      box(exterior, m.cedar, 0, 3.96 + j * 0.165, 0, 8 - 0.86 * j, 0.18, 0.16);
    for (const u of [-2, 2]) window(part(exterior, 0, 0, 0.12), u, 1.98, 2.65);
    for (const u of [-3.98, 3.98]) box(exterior, m.trim, u, 1.99, 0.05, 0.24, 3.98, 0.28);
    box(exterior, m.trim, 0, 3.8, 0.12, 8.24, 0.22, 0.21);
    box(front, m.trim, 0, 3.89, s * 4, 11.2, 0.28, 0.36);
    const x = s * 3.36;
    box(front, fir, x, 1.88, 4, 4.3, 3.76, 0.22);
    box(front, m.trim, x, 0.36, 4.13, 4.3, 0.66, 0.1);
    window(part(front, 0, 0, 4.16), x, 1.77, 3.33);
    box(front, m.cedar, x, 0.75, 4.25, 3.76, 0.18, 0.5);
    for (let j = -5; j <= 5; j++) {
      const aw = part(front, x + j * 0.35, 3.05, 4.42);
      const cloth = j % 2 ? berry : cream;
      box(aw, cloth, 0, 0, 0, 0.35, 0.079, 1.03).rotation.x = 0.38;
      puff(aw, cloth, 0, -0.2, 0.47, 0.176, 0.14, 0.062);
    }
    lamp(front, m, s * 1.34, 2.33, 4.55, 0.85);
    haze(front, halo, s * 1.34, 2.33, 4.56, 1.8);
    const wall = sides[s < 0 ? 0 : 1];
    const side = part(wall, s * 5.45, 0, 0, (-s * pi) / 2);
    box(side, m.cedar, 0, 1.95, 0, 8, 3.92, 0.19);
    for (const u of [-2, 2]) window(side, u, 2.11, 3, true);
    for (const u of [-3.9, 0, 3.9]) box(side, m.trim, u, 2, 0.12, 0.19, 4, 0.24);
    box(side, fir, 0, 0.47, 0.15, 8, 0.95, 0.08);
    box(side, m.gold, 0, 0.96, 0.22, 8, 0.066, 0.08);
    bake(wall);
    const slope = part(roof, 0, 4.62, s * 2.27);
    slope.rotation.x = s * 0.36;
    box(slope, m.trim, 0, 0, 0, 11.96, 0.32, 5.02);
    box(slope, m.snow, 0, 0.23, 0, 12.06, 0.25, 5.11, 0.1);
    for (let j = -12; j <= 12; j++)
      puff(slope, m.snow, j * 0.47, 0.14, s * 2.5, 0.36, 0.12 + 0.08 * Math.sin(j * 2), 0.19);
    festoon(front, m, new T.Vector3(0, 3.82, 4.56), new T.Vector3(s * 5.5, 3.82, 4.56), 13);
  }
  box(roof, m.stone, -4.17, 5.4, -1.62, 0.82, 2, 0.84);
  box(roof, m.snow, -4.17, 6.46, -1.62, 0.98, 0.17, 0.99);
  box(sign, m.gold, 0, 3.41, 4.59, 4.35, 0.99, 0.14);
  board(sign, 'nestcafe', 0, 3.41, 4.67, 4.29, 0.94);
  bake(roof);
  bake(front);
  box(back, m.oak, 0, 1.94, -4, 11, 3.88, 0.24);
  for (let j = -16; j <= 16; j++)
    box(back, j % 3 === 1 ? m.cedar : m.oak, j * 0.33, 1.95, -3.83, 0.32, 3.91, 0.09, 0.015);
  box(back, fir, 0, 2.46, -3.72, 4.54, 2.06, 0.15);
  board(back, 'nestcafe', 0, 2.83, -3.625, 4.29, 0.95);
  board(back, 'COCOA   ✦   CHAI   ✦   MINT MOCHA', 0, 2.02, -3.624, 4.29, 0.47, true);
  box(back, m.trim, 0, 3.92, -3.69, 11, 0.26, 0.33);
  const shade = new T.MeshBasicMaterial({
    map: halo,
    transparent: true,
    depthWrite: false,
    color: 0x311c23,
    opacity: 0.66,
  });
  function shadow(x: number, y: number, z: number, w: number, d: number) {
    mesh(bar, new T.PlaneGeometry(w, d), shade, x, y, z).rotation.x = -pi / 2;
  }
  shadow(0, 0.018, -1.15, 9, 3.36);
  for (const side of [-1, 1]) {
    const x = side * 3.8;
    for (let j = 0; j < 3; j++) {
      box(back, m.trim, x, 1.34 + j * 0.68, -3.54, 2.43, 0.1, 0.5);
      for (let k = -2; k <= 2; k++) {
        const u = x + k * 0.42,
          h = 1.4 + j * 0.68;
        cyl(back, [cream, tea, fir, berry, copper][(k + 2 + j) % 5], u, h + 0.18, -3.5, 0.14, 0.35);
        cyl(back, m.gold, u, h + 0.38, -3.5, 0.146, 0.057);
        box(back, cream, u, h + 0.17, -3.35, 0.15, 0.095, 0.01, 0.004);
      }
    }
    box(back, fir, x, 0.51, -3.49, 2.68, 1.02, 0.78);
    box(back, m.honey, x, 1.045, -3.49, 2.78, 0.12, 0.84);
    // Round pedestal, woven rug, pastry plate, and velvet chairs.
    const tx = side * 3.36;
    shadow(tx, 0.04, 1.88, 3.5, 2.65);
    for (let j = 0; j < 36; j++) {
      const a = (pi * j) / 18;
      box(
        bar,
        j % 3 ? cream : m.gold,
        tx + 1.393 * Math.cos(a),
        0.032,
        1.88 + 1.393 * Math.sin(a),
        0.071,
        0.009,
        0.071,
        0.003,
      ).rotation.y = 0.785 - a;
    }
    cyl(bar, berry, tx, 0.015, 1.88, 1.66, 0.024);
    ring(bar, m.gold, tx, 0.034, 1.88, 1.48, 0.015).rotation.x = pi / 2;
    cyl(bar, ink, tx, 0.11, 1.88, 0.35, 0.13, 0.4);
    cyl(bar, m.gold, tx, 0.48, 1.88, 0.12, 0.69);
    cyl(bar, m.trim, tx, 0.8, 1.88, 0.73, 0.14);
    cyl(bar, m.honey, tx, 0.875, 1.88, 0.72, 0.055);
    cyl(bar, cream, tx, 0.925, 1.91, 0.22, 0.037);
    for (let j = -1; j <= 1; j++)
      puff(bar, tea, tx + j * 0.09, 0.988, 1.91 + 0.05 * j * j, 0.091, 0.073, 0.109);
    cyl(bar, fir, tx, 1.04, 1.49, 0.077, 0.26, 0.129);
    for (let j = -2; j <= 2; j++)
      puff(
        bar,
        j % 2 ? berry : m.pine,
        tx + j * 0.042,
        1.28 - 0.018 * j * j,
        1.49,
        0.045,
        0.167,
        0.064,
      ).rotation.z = -j * 0.36;
  }
  for (const { x, z, yaw } of seats) {
    shadow(x, 0.043, z, 1.61, 1.51);
    const chair = part(bar, x, 0, z, yaw);
    for (const s of [-1, 1])
      for (const t of [-1, 1]) cyl(chair, m.trim, s * 0.234, 0.24, t * 0.235, 0.045, 0.46);
    box(chair, fir, 0, 0.436, 0, 0.707, 0.183, 0.69, 0.076);
    box(chair, fir, 0, 0.795, -0.35, 0.715, 0.86, 0.166, 0.078).rotation.x = -0.099;
    for (const s of [-1, 0, 1]) puff(chair, m.gold, s * 0.18, 0.938, -0.262, 0.024);
  }
  box(bar, fir, 0, 0.482, -1.14, 5.94, 0.964, 1);
  box(bar, m.trim, 0, 0.96, -1.14, 6.18, 0.18, 1.2, 0.06);
  box(bar, m.honey, 0, 1.064, -1.14, 6.18, 0.04, 1.22);
  for (let i = -15; i <= 15; i++)
    box(bar, m.pine, i * 0.19, 0.46, -0.62, 0.067, 0.79, 0.062, 0.013);
  for (const y of [0.12, 0.84]) box(bar, m.gold, 0, y, -0.573, 5.98, 0.045, 0.061, 0.011);
  // Brass urns with stripe-coded ceramic handles and working spouts.
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.8;
    const g = part(bar, x - 0.345, 1.08, -1.14);
    shadow(x - 0.255, 1.091, -1.14, 1.28, 0.96);
    cyl(g, ink, 0, 0.042, 0, 0.294, 0.08);
    cyl(g, copper, 0, 0.299, 0, 0.192, 0.45, 0.225);
    cyl(g, glaze[i], 0, 0.43, 0, 0.211, 0.111);
    puff(g, m.gold, 0, 0.55, 0, 0.226, 0.101, 0.226);
    puff(g, ink, 0, 0.67, 0, 0.05);
    cyl(g, m.gold, 0.318, 0.465, 0, 0.037, 0.382).rotation.z = pi / 2;
    cyl(g, m.gold, 0.49, 0.412, 0, 0.04, 0.11);
    cyl(g, ink, 0.376, 0.55, 0, 0.021, 0.18);
    puff(g, glaze[i], 0.376, 0.66, 0, 0.063);
    cyl(g, m.gold, 0.49, 0.023, 0, 0.169, 0.036);
    board(g, drinks[i], 0, 0.224, 0.225, 0.48, 0.16, true);
  }
  // Trays of buns with piped icing and berries.
  for (const side of [-1, 1]) {
    const x = side * 0.84;
    box(bar, m.trim, x, 1.13, -1.14, 0.81, 0.074, 0.78, 0.027);
    for (let j = 0; j < 4; j++) {
      const bx = x + ((j % 2) - 0.5) * 0.359,
        bz = -1.14 + (j < 2 ? -0.174 : 0.174);
      cyl(bar, side < 0 ? tea : bean, bx, 1.233, bz, 0.135, 0.121, 0.101);
      puff(bar, cream, bx, 1.3, bz, 0.133, 0.066, 0.132);
      puff(bar, berry, bx, 1.376, bz, 0.044);
    }
  }
  for (const x of [-2.76, 2.62]) {
    cyl(bar, m.gold, x, 1.13, -1.08, 0.228, 0.063);
    for (let j = 0; j < 3; j++) {
      cyl(bar, cream, x, 1.21 + j * 0.123, -1.08, 0.133, 0.113, 0.115);
      ring(bar, cream, x + 0.134, 1.225 + j * 0.123, -1.08, 0.047, 0.014);
    }
  }
  const lamps = part(room);
  for (const x of [-3.36, 3.36]) {
    const z = x ? 1.88 : -1.22;
    cyl(lamps, ink, x, 3.69, z, 0.018, 1.08);
    cyl(lamps, copper, x, 3.13, z, 0.124, 0.34, 0.405);
    cyl(lamps, m.light, x, 2.958, z, 0.375, 0.022);
    puff(lamps, m.light, x, 2.941, z, 0.132);
    haze(lamps, halo, x, 2.91, z, 1.48, 1.48, 0.45);
  }
  festoon(back, m, new T.Vector3(-5.2, 3.96, -3.05), new T.Vector3(5.2, 3.96, -3.05), 26);
  bake(bar);
  bake(back);
  bake(lamps);
  const light = new T.PointLight(0xffbf74, 13, 9, 1.8);
  light.position.set(0, 3.2, -0.12);
  root.add(light);
  const stream = cyl(room, tea, 0, 0, 0, 0.017, 1);
  const cups = glaze.map((_, i) => {
    const mug = cup(i, -1);
    room.add(mug);
    return mug;
  });
  const steam = part(room);
  const vapour = new T.MeshBasicMaterial({
    color: 0xfff9e6,
    transparent: true,
    opacity: 0.33,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) puff(steam, vapour, 0, 0, 0, 0.032);
  return { root, room, shell, door, sides, back, lamps, light, stream, cups, steam };
}
