import * as T from 'three';
import { at, bake, box, part, puff, mesh, haze, type Palette } from './timber';
import { contact } from '../game/yard';
import type { cottages } from '../game/layout';
import { makeRabbit } from './rabbit';
import { envelope } from './shopfront';

export interface ShopState {
  dough: 'empty' | 'mixed' | 'baking' | 'ready' | 'burnt';
  mail: 'empty' | 'sorted' | 'stamped';
  wrapped: boolean;
  carrots: boolean;
  pet: number;
  feed: number;
  pulse: number;
}

const paint = (color: string) =>
  new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.13, roughness: 0.86 });

function paintedPanel(
  parent: T.Group,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  draw(canvas.getContext('2d')!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return mesh(
    parent,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true }),
    0,
    0,
    0,
  );
}

function rug(parent: T.Group, color: string, size: number, garden: boolean) {
  const weave = paintedPanel(parent, size, 2.22, (c) => {
    c.fillStyle = color;
    c.beginPath();
    if (garden) {
      c.ellipse(256, 192, 256, 192, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#e3c486';
      c.lineWidth = 6;
      c.beginPath();
      c.ellipse(256, 192, 238, 175, 0, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 14; i++) {
        const t = (i * Math.PI) / 7;
        c.save();
        c.translate(256 + 191 * Math.cos(t), 192 + 128 * Math.sin(t));
        for (let j = 0; j < 6; j++) {
          c.fillStyle = '#fff6ce';
          c.rotate(Math.PI / 3);
          c.beginPath();
          c.ellipse(0, 12, 5, 10, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#eaa042';
        c.beginPath();
        c.arc(0, 0, 8, 0, 7);
        c.fill();
        c.restore();
      }
      return;
    }
    c.roundRect(0, 0, 512, 384, 35);
    c.fill();
    c.strokeStyle = '#ffdc9c';
    for (const i of [9, 17, 43]) {
      c.lineWidth = i === 17 ? 6 : 2;
      c.beginPath();
      c.roundRect(i, i, 512 - i * 2, 384 - i * 2, 23);
      c.stroke();
    }
    c.fillStyle = '#f7ce8a';
    for (let i = 0; i < 15; i++)
      for (const y of [32, 352]) {
        c.save();
        c.translate(46 + i * 30, y);
        c.rotate(Math.PI / 4);
        c.fillRect(-5, -5, 10, 10);
        c.restore();
      }
    for (const x of [100, 256, 412]) {
      c.save();
      c.translate(x, 192);
      if (x !== 256) c.scale(0.48, 0.48);
      for (let i = 0; i < 8; i++) {
        c.rotate(Math.PI / 4);
        c.beginPath();
        c.moveTo(0, 12);
        c.lineTo(-17, 57);
        c.lineTo(0, 115);
        c.lineTo(17, 57);
        c.closePath();
        c.fill();
        c.fillRect(26, 65, 7, 7);
      }
      c.restore();
    }
  });
  weave.rotation.x = -Math.PI / 2;
  weave.position.set(0, 0.023, 0.26);
}

function nightWindow(g: T.Group, m: Palette, curtain: T.Material) {
  box(g, m.trim, 0, 0, 0, 1.36, 1.75, 0.12);
  const panel = paintedPanel(g, 1.2, 1.58, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 384);
    sky.addColorStop(0, '#173066');
    sky.addColorStop(1, '#9be5ff');
    c.fillStyle = sky;
    c.fillRect(0, 0, 512, 384);
    c.fillStyle = '#fff5cb';
    c.beginPath();
    c.ellipse(332, 92, 42, 26, 0, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 80; i++) c.fillRect((i * 97) % 512, (i * i * 19) % 300, 4, 3);
    c.fillStyle = '#c1e4fc';
    c.fillRect(0, 310, 512, 74);
    for (const x of [32, 129, 430, 475]) {
      for (let i = 0; i < 4; i++) {
        const y = 98 + (x % 66) + i * 44;
        c.fillStyle = '#214664';
        c.beginPath();
        c.moveTo(x, y - 51);
        c.lineTo(x - 42 - i * 17, y + 31);
        c.lineTo(x + 42 + i * 17, y + 31);
        c.fill();
        c.fillStyle = '#d5ebff';
        c.beginPath();
        c.moveTo(x, y - 46);
        c.lineTo(x - 34 - i * 9, y + 6);
        c.lineTo(x + 34 + i * 9, y + 9);
        c.fill();
      }
    }
  });
  panel.position.z = 0.065;
  for (const x of [-0.62, 0, 0.62]) box(g, m.honey, x, 0, 0.09, 0.05, 1.64, 0.06);
  box(g, m.honey, 0, 0, 0.1, 1.26, 0.058, 0.055);
  box(g, m.oak, 0, -0.86, 0.13, 1.59, 0.11, 0.39);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      puff(g, curtain, s * (0.49 + i * 0.09), 0.28, 0.14, 0.094, 0.65, 0.084).rotation.z =
        -s * 0.17;
      puff(g, curtain, s * (0.5 + i * 0.08), -0.55, 0.14, 0.083, 0.32, 0.067).rotation.z = s * 0.21;
    }
    puff(g, m.gold, 0.612 * s, -0.29, 0.147, 0.16, 0.054, 0.105);
  }
}

export function makeShopRoom(
  h: (typeof cottages)[number],
  shell: T.Group,
  m: Palette,
  shadow: T.Texture,
  halo: T.Texture,
) {
  const room = part(shell.parent!, h.x, shell.position.y + 0.21, h.z, h.angle);
  const walls = part(room),
    furniture = part(room);
  room.name = h.activity + ' interior';
  const w = h.w / 2,
    d = h.d / 2,
    bakery = h.activity === 'Bakery',
    post = h.activity === 'Post Office';
  const accent = paint(bakery ? '#bf3c38' : post ? '#227576' : '#679049');
  const cream = paint('#ffdfaa'),
    dark = paint('#4a241e'),
    red = paint('#bd3535'),
    green = paint('#276340');
  const wall = paint(bakery ? '#f1b775' : post ? '#9bbab1' : '#ffd299');
  const fur = paint('#d9915b');
  const pad = (x: number, z: number, width: number, length: number) =>
    at(room, contact(shadow, width, length, 0.83), x, 0.036, z);
  box(walls, m.trim, 0, -0.16, 0, w * 2 + 0.13, 0.29, d * 2 + 0.14);
  for (let i = 0; i < 16; i++) {
    const z = -d + ((i + 0.5) * d) / 8;
    box(walls, i % 3 ? m.cedar : m.honey, 0, -0.046, z, w * 2, 0.092, d / 8 - 0.009, 0.013);
  }
  box(walls, wall, 0, 1.62, -d, w * 2, 3.24, 0.16);
  for (let i = -10; i <= 10; i++)
    box(walls, accent, (i * w) / 10, 0.55, -d + 0.093, w / 10 - 0.012, 1.1, 0.09, 0.013);
  for (const y of [0.1, 1.09, 3.18]) box(walls, m.trim, 0, y, -d + 0.102, w * 2 + 0.14, 0.15, 0.22);
  for (const s of [-1, 1]) {
    const wing = part(walls, s * w, 0, 0, (-s * Math.PI) / 2);
    box(wing, wall, 0, 1.54, 0, d * 2, 3.08, 0.15);
    box(wing, accent, 0, 0.55, 0.08, d * 2, 1.1, 0.09);
    for (const y of [0.1, 1.09, 3.1]) box(wing, m.trim, 0, y, 0.1, d * 2, 0.15, 0.23);
    for (const x of [-d, d]) box(wing, m.oak, x, 1.61, 0.06, 0.21, 3.28, 0.24);
    nightWindow(part(wing, 0.37 * s, 2.03, 0.115), m, accent);
    box(walls, m.oak, s * (w - 0.1), 1.65, -d + 0.12, 0.27, 3.31, 0.28);
    for (const z of [-1.52, 1.78]) pad(s * (w - 0.51), z, 1.7, 2);
  }
  // A continuous braid with warm bulbs, and a pair of brass reading lamps.
  const cable = Array.from(
    { length: 43 },
    (_, i) =>
      new T.Vector3(
        (i / 21 - 1) * (w - 0.15),
        3.14 - 0.32 * Math.abs(Math.sin((i * Math.PI) / 21)),
        -d + 0.44,
      ),
  );
  mesh(walls, new T.TubeGeometry(new T.CatmullRomCurve3(cable), 48, 0.052, 6), green, 0, 0, 0);
  cable.forEach(({ x, y, z }, i) => {
    puff(
      walls,
      i % 6 === 0 ? red : i % 2 ? green : m.light,
      x,
      y - 0.048,
      z + 0.037,
      i % 2 ? 0.096 : 0.06,
    );
  });
  for (const s of [-1, 1]) {
    const x = s * (w - 1.03),
      z = -d + 0.74;
    box(walls, dark, x, 2.96, z, 0.034, 0.57, 0.034);
    mesh(walls, new T.CylinderGeometry(0.125, 0.318, 0.23, 16), accent, x, 2.68, z);
    puff(walls, m.light, x, 2.545, z, 0.19, 0.071, 0.19);
    haze(room, halo, x, 2.48, z, 1.53, 1.5, 0.53);
  }
  const light = at(room, new T.PointLight(0xffc27b, 11, 7, 1.6), 0, 2.91, 0.4);
  rug(room, bakery ? '#942e32' : post ? '#245864' : '#496733', 2 * w - 2.68, !bakery && !post);
  box(walls, m.trim, 1.31 * h.doorSide, 0.019, d - 0.27, 1.32, 0.034, 0.52);
  for (let i = -3; i <= 3; i++)
    box(walls, cream, 1.31 * h.doorSide + i * 0.16, 0.038, d - 0.27, 0.06, 0.015, 0.46, 0.004);
  pad(0, -d + 0.53, 3, 2.39);
  function counter(x: number, z: number, width: number, depth: number) {
    const g = part(furniture, x, 0, z);
    if (!bakery && !post) {
      box(g, m.cedar, 0, 0.23, 0, width, 0.46, depth);
      for (let j = 0; j < 6; j++)
        box(g, j % 2 ? m.oak : m.honey, 0, 0.05 + 0.083 * j, 0, width + 0.07, 0.074, depth + 0.09);
      for (let j = -4; j <= 4; j++)
        box(g, m.cedar, -Math.sign(x) * 0.48, 0.245, j * 0.283, 0.071, 0.47, 0.05);
      box(g, accent, 0, 0.51, 0, width + 0.1, 0.087, depth + 0.14);
      return part(g, 0, 0.55, 0);
    }
    box(g, accent, 0, 0.46, 0, width, 0.9, depth);
    for (const y of [0.09, 0.85]) box(g, dark, 0, y, 0, width + 0.04, 0.1, depth + 0.04);
    box(g, m.honey, 0, 0.96, 0, width + 0.12, 0.14, depth + 0.12);
    for (const s of [-1, 1]) {
      box(g, m.oak, s * (width / 2 - 0.08), 0.5, 0, 0.095, 0.85, depth + 0.05);
      puff(g, m.gold, s * (width / 2 + 0.04), 0.71, 0, 0.05);
    }
    return part(g, 0, 1.03, 0);
  }
  const left = counter(-w + 0.59, 0.05, 0.86, 2.57);
  const right = counter(w - 0.59, 0.05, 0.86, 2.57);
  for (const s of [-1, 1]) {
    const shelf = part(furniture, s * (w - 1.01), 0, -d + 0.36);
    if (!bakery && !post) {
      // Hay bales, pickets and climbing vines around the warren.
      for (let j = -3; j <= 3; j++) {
        box(shelf, m.honey, 0.21 * j, 0.47, 0.586, 0.16, 0.93, 0.065);
        puff(shelf, cream, 0.21 * j, 0.954, 0.586, 0.082, 0.09, 0.048);
      }
      for (const y of [0.23, 0.76]) box(shelf, m.oak, 0, y, 0.54, 1.54, 0.094, 0.09);
      for (let j = 0; j < 3; j++) {
        const bale = part(shelf, 0.36 * (j - 1), 0.72 + 0.2 * (j % 2), 0.122);
        box(bale, m.honey, 0, 0, 0, 0.33, 1.24, 0.53);
        box(bale, m.oak, 0, 0.41, 0, 0.35, 0.083, 0.55);
      }
      const vine = part(shelf, 0, 0, 0.061);
      for (let i = 0; i < 16; i++) {
        const x = Math.sin(i * 0.45) * 0.19 + 0.31 * s,
          y = 2.99 - i * 0.14;
        puff(vine, green, x, y, 0.06, 0.126);
        puff(vine, accent, x + (i % 2 ? 1 : -1) * 0.15, y, 0.131, 0.213, 0.094, 0.063).rotation.z =
          i % 2 ? 0.46 : -0.46;
        if (i % 4 === 1) {
          for (let j = 0; j < 5; j++)
            puff(
              vine,
              cream,
              x + Math.sin(j * 1.257) * 0.116,
              y + Math.cos(j * 1.257) * 0.116,
              0.221,
              0.082,
            );
          puff(vine, m.gold, x, y, 0.281, 0.087);
        }
      }
      continue;
    }
    for (const y of [0.43, 1.08, 1.77, 2.43]) {
      box(shelf, m.oak, 0, y, 0, 1.45, 0.1, 0.53);
      for (const a of [-1, 1]) box(shelf, m.trim, 0.53 * a, y - 0.11, -0.06, 0.07, 0.23, 0.27);
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.43;
        if (post) parcel(part(shelf, x, y + 0.054, 0), i === 0 ? accent : m.cedar, 0.83);
        else if (y === 1.77 && s === -1) {
          box(shelf, m.gold, x, y + 0.462, 0.04, 0.048, 0.303, 0.05);
          puff(shelf, m.oak, x, y + 0.251, 0.077, 0.202, 0.197, 0.078);
          puff(shelf, m.gold, x, y + 0.251, 0.151, 0.147, 0.144, 0.021);
        } else {
          const jar = part(shelf, x, y + 0.05, 0);
          const size = 0.26 + 0.056 * (1 + Math.cos(y * 14 + i * 3));
          mesh(
            jar,
            new T.CylinderGeometry(0.13, 0.15, size, 12),
            [red, cream, accent, m.cedar][Math.floor(y * 4 + i + 1) % 4],
            0,
            size / 2,
            0,
          );
          box(jar, cream, 0, size * 0.5, 0.143, 0.16, 0.1, 0.02, 0.009);
          puff(jar, m.gold, 0, size, 0, 0.143, 0.04, 0.143);
        }
      }
    }
  }
  function parcel(g: T.Group, mat: T.Material, scale = 1) {
    g.scale.setScalar(scale);
    box(g, mat, 0, 0.17, 0, 0.46, 0.34, 0.4);
    box(g, cream, 0, 0.17, 0, 0.48, 0.36, 0.063);
    box(g, cream, 0, 0.17, 0, 0.06, 0.36, 0.416);
    for (const s of [-1, 1])
      puff(g, red, 0.068 * s, 0.385, 0, 0.09, 0.049, 0.048).rotation.z = s * 0.43;
  }
  const animators: ((state: ShopState, time: number) => void)[] = [];
  if (bakery) {
    // Brick bread oven with a deep arched mouth, a baking stone and stacked fuel.
    const oven = part(furniture, 0, 0, -d + 0.58);
    box(oven, dark, 0, 1.41, 0, 1.95, 2.82, 0.82);
    box(oven, m.oak, 0, 2.81, 0.058, 2.31, 0.139, 1.02);
    const brick = paint('#ba5738');
    for (let j = 0; j < 10; j++) {
      for (let k = -2; k <= 2; k++) {
        const x = k * 0.429 + (j % 2 ? 0.096 : -0.096),
          y = 0.149 + j * 0.279;
        box(oven, (j + k) % 3 === 0 ? m.oak : brick, x, y, 0.41, 0.415, 0.263, 0.17, 0.025);
      }
    }
    box(oven, dark, 0, 1.115, 0.52, 1.34, 0.45, 0.13);
    puff(oven, dark, 0, 1.31, 0.54, 0.672, 0.674, 0.062);
    for (let i = 0; i <= 12; i++) {
      const angle = (i * Math.PI) / 12;
      box(
        oven,
        m.honey,
        Math.cos(angle) * 0.757,
        1.32 + Math.sin(angle) * 0.757,
        0.55,
        0.24,
        0.177,
        0.24,
      ).rotation.z = angle;
    }
    for (const s of [-1, 1]) box(oven, m.honey, s * 0.75, 1.1, 0.55, 0.229, 0.29, 0.22);
    box(oven, dark, 0, 0.45, 0.536, 1.54, 0.52, 0.128);
    for (let i = -3; i <= 3; i++)
      for (let j = 0; j < 2; j++) {
        const log = part(oven, i * 0.185, 0.33 + j * 0.185, 0.568);
        mesh(log, new T.CylinderGeometry(0.09, 0.091, 0.26, 9), m.oak, 0, 0, 0).rotation.x =
          Math.PI / 2;
        puff(log, m.cedar, 0, 0, 0.133, 0.069, 0.069, 0.013);
      }
    box(oven, m.stone, 0, 0.868, 0.51, 2.18, 0.16, 0.56);
    const heat = part(room, 0, 1.07, -d + 1.22);
    const flame = new T.MeshBasicMaterial({ color: new T.Color(2.35, 0.41, 0.032) });
    for (let i = -2; i <= 2; i++) {
      const len = 0.53 - 0.069 * Math.abs(i);
      const tongue = part(heat, i * 0.18, 0.051, 0);
      tongue.rotation.z = i * 0.088;
      mesh(tongue, new T.ConeGeometry(0.153, len, 9), flame, 0, len * 0.6, 0);
      puff(tongue, flame, 0, 0.079, 0, 0.161, 0.155, 0.078);
      puff(tongue, m.light, 0, 0.073, 0.077, 0.093, len * 0.318, 0.059);
    }
    bake(heat);
    haze(heat, halo, 0, 0.29, 0.16, 2.2, 1.63, 0.72);
    const tray = part(room, 0, 1, -d + 1.31);
    box(tray, dark, 0, 0, 0, 1.08, 0.081, 0.43);
    const batch = paint('#e3a161');
    function biscuit(g: T.Group, x: number, y: number, z: number) {
      puff(g, g === tray ? batch : m.cedar, x, y, z, 0.134, 0.055, 0.134);
      for (let j = 0; j < 4; j++)
        puff(
          g,
          dark,
          x + 0.075 * Math.sin(j * 1.57),
          y + 0.046,
          z + 0.075 * Math.cos(j * 1.57),
          0.02,
        );
    }
    for (let i = -1; i <= 1; i++) biscuit(tray, i * 0.319, 0.082, 0);
    bake(tray);
    const dough = part(room, -w + 0.59, 1.056, 0.42);
    puff(dough, cream, 0, 0.058, 0, 0.349, 0.084, 0.273);
    const pin = part(room, -w + 0.595, 1.22, 0.49);
    for (const [r, len, mat] of [
      [0.031, 0.93, m.oak],
      [0.081, 0.605, m.cedar],
    ] as const)
      mesh(pin, new T.CylinderGeometry(r, r, len, 16), mat, 0, 0, 0).rotation.z = Math.PI / 2;
    mesh(left, new T.CylinderGeometry(0.307, 0.173, 0.245, 19), red, 0, 0.13, -0.54);
    puff(left, cream, 0, 0.249, -0.54, 0.29, 0.06, 0.29);
    box(left, m.oak, 0.13, 0.367, -0.54, 0.048, 0.48, 0.041).rotation.z = -0.51;
    for (let n = -1; n <= 1; n++) {
      const z = n * 0.69;
      puff(right, cream, 0, 0.043, z, 0.389, 0.046, 0.343);
      for (let i = 0; i < 4; i++)
        biscuit(right, 0.158 * Math.cos(i * 1.57), 0.121, z + 0.153 * Math.sin(i * 1.57));
      biscuit(right, 0, 0.195, z);
    }
    animators.push((s, t) => {
      heat.scale.y = s.dough === 'baking' ? 1.4 + 0.12 * Math.sin(t * 8) : 0.77;
      dough.visible = s.dough === 'mixed';
      pin.position.z = 0.44 + (s.dough === 'mixed' ? 0.24 * Math.sin(s.pulse * 12) * s.pulse : 0);
      pin.position.y = dough.visible ? 1.27 : 1.12;
      tray.position.z = -d + (s.dough === 'ready' ? 1.46 : 1.26);
      tray.visible = ['baking', 'ready', 'burnt'].includes(s.dough);
      batch.color.setHex(
        s.dough === 'burnt' ? 0x2e1912 : s.dough === 'ready' ? 0xbc692c : 0xe3a161,
      );
      batch.emissive.copy(batch.color);
      light.color.setHex(s.dough === 'baking' ? 0xff984b : 0xffc27b);
    });
  } else if (post) {
    const pigeon = part(furniture, 0, 0, -d + 0.4);
    box(pigeon, dark, 0, 1.79, 0, 2.12, 1.96, 0.51);
    for (let i = -2; i <= 2; i++) box(pigeon, m.cedar, i * 0.51, 1.84, 0.283, 0.055, 1.88, 0.41);
    for (let j = 0; j <= 4; j++) {
      box(pigeon, m.oak, 0, 0.944 + j * 0.46, 0.31, 2.16, 0.072, 0.438);
      if (j === 4) break;
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.51;
        box(pigeon, m.gold, x, 0.96 + j * 0.46, 0.54, 0.169, 0.061, 0.023);
        if ((j * 2 + i) % 3 === 1) continue;
        const letter = envelope(pigeon, m);
        letter.position.set(x, 1.141 + j * 0.46, 0.462);
        letter.scale.setScalar(0.788);
        letter.rotation.z = Math.sin(i + j) * 0.19;
      }
    }
    const desk = counter(0, -d + 0.835, 2.19, 0.645);
    for (let x = -1; x <= 1; x++)
      for (let j = 0; j < 2; j++) {
        box(desk, m.oak, x * 0.637, -0.324 - 0.319 * j, 0.35, 0.593, 0.294, 0.076);
        box(desk, m.gold, x * 0.637, -0.324 - 0.319 * j, 0.406, 0.26, 0.105, 0.039);
        box(desk, cream, x * 0.637, -0.324 - 0.319 * j, 0.428, 0.198, 0.062, 0.018);
      }
    const scale = part(desk, 0.681, 0, 0);
    box(scale, red, 0, 0.06, 0, 0.53, 0.103, 0.4);
    puff(scale, red, 0, 0.26, 0, 0.212, 0.216, 0.158);
    puff(scale, cream, 0, 0.265, 0.104, 0.177, 0.179, 0.071);
    box(scale, dark, 0.041, 0.302, 0.178, 0.028, 0.156, 0.02).rotation.z = -0.59;
    puff(scale, m.gold, 0, 0.493, 0, 0.312, 0.056, 0.207);
    for (let i = 0; i < 5; i++) {
      const pile = envelope(desk, m);
      pile.position.set(-0.56, i * 0.04 + 0.034, 0);
      pile.rotation.x = -Math.PI / 2;
      pile.rotation.y = i * 0.075;
    }
    const mail = envelope(room, m);
    mail.position.set(0, 1.1, -d + 1.01);
    mail.scale.setScalar(1.33);
    const stamp = part(room, -w + 0.59, 1.145, 0.04);
    box(stamp, dark, 0, 0, 0, 0.32, 0.09, 0.29);
    mesh(stamp, new T.CylinderGeometry(0.069, 0.05, 0.185, 12), m.gold, 0, 0.13, 0);
    puff(stamp, red, 0, 0.263, 0, 0.103);
    box(left, cream, 0, 0.031, 0.04, 0.62, 0.053, 0.43);
    box(left, dark, 0, 0.045, 0.664, 0.432, 0.087, 0.38);
    box(left, red, 0, 0.094, 0.664, 0.34, 0.027, 0.32);
    for (let i = -1; i <= 1; i++)
      mesh(
        left,
        new T.CylinderGeometry(0.088, 0.114, 0.35, 10),
        [m.oak, red, green][i + 1],
        i * 0.196,
        0.19,
        -0.83,
      );
    const ribbon = part(room, w - 0.59, 1.035, 0.07);
    parcel(ribbon, accent, 1.61);
    const carton = box(right, m.cedar, 0, 0.22, 0.07, 0.694, 0.44, 0.583);
    for (const z of [-0.796, 0.834]) {
      const spool = part(right, 0, 0.231, z);
      mesh(spool, new T.CylinderGeometry(0.163, 0.163, 0.46, 14), z < 0 ? red : m.gold, 0, 0, 0);
      for (const s of [-1, 1])
        mesh(spool, new T.CylinderGeometry(0.208, 0.208, 0.049, 14), cream, 0, s * 0.22, 0);
    }
    animators.push((s) => {
      stamp.position.y = 1.145 + Math.abs(Math.sin(s.pulse * Math.PI * 2)) * 0.27 * s.pulse;
      mail.visible = s.mail !== 'empty';
      if (s.mail === 'sorted') mail.position.set(0, 1.289, -d + 1.25);
      else mail.position.set(-w + 0.59, 1.24, 0.329);
      mail.rotation.x = -0.51;
      ribbon.visible = s.wrapped;
      carton.visible = !s.wrapped;
    });
  } else {
    const burrow = part(furniture, 0, 0, -d + 0.664);
    box(burrow, accent, 0, 0.714, 0, 1.97, 1.398, 0.94);
    for (const s of [-1, 1]) {
      const roof = part(burrow, s * 0.533, 1.545, 0);
      roof.rotation.z = -s * 0.4;
      box(roof, m.cedar, 0, 0, 0, 1.239, 0.15, 1.23);
      box(roof, red, 0, 0.105, 0, 1.235, 0.121, 1.34);
      puff(burrow, cream, s * 0.173, 2.093, 0, 0.139, 0.469, 0.11).rotation.z = -s * 0.249;
      puff(burrow, red, s * 0.173, 2.093, 0.079, 0.071, 0.298, 0.053).rotation.z = -s * 0.249;
    }
    box(burrow, dark, 0, 0.315, 0.47, 0.961, 0.61, 0.069);
    puff(burrow, dark, 0, 0.608, 0.47, 0.48, 0.463, 0.052);
    for (let i = 0; i <= 10; i++) {
      const a = i * 0.314;
      puff(burrow, cream, 0.537 * Math.cos(a), 0.61 + 0.539 * Math.sin(a), 0.52, 0.096);
    }
    for (let i = 0; i < 22; i++) {
      const x = Math.sin(i * 2.35) * 0.826;
      box(
        burrow,
        i % 2 ? cream : m.cedar,
        x,
        0.097,
        0.59 + Math.cos(i) * 0.25,
        0.07,
        0.067,
        0.478,
      ).rotation.y = i;
    }
    const dishes = part(room, w - 0.59, 0.58, -0.01);
    for (let i = -1; i <= 1; i++) {
      puff(right, cream, 0, 0.056, i * 0.749, 0.365, 0.088, 0.33);
      puff(right, red, 0, 0.105, i * 0.749, 0.329, 0.077, 0.315);
      for (let k = -1; k <= 1; k++) {
        const carrot = part(dishes, 0, 0.186, i * 0.749 + k * 0.132);
        mesh(carrot, new T.ConeGeometry(0.071, 0.368, 9), fur, 0, 0, 0).rotation.z = 1.57;
        puff(carrot, green, 0.201, 0.021, 0, 0.094, 0.071, 0.053);
      }
    }
    const snack = dishes.children[4];
    const bunny = makeRabbit(room, m, shadow, fur),
      pip = makeRabbit(room, m, shadow);
    puff(left, red, 0, 0.063, 0.013, 0.444, 0.112, 0.771);
    for (const s of [-1, 1]) puff(left, cream, 0, 0.146, s * 0.874, 0.396, 0.177, 0.32);
    bunny.base.position.set(-w + 0.57, 0.701, 0);
    bunny.base.rotation.y = 1.05;
    pip.base.position.set(0, 0.12, -d + 1.485);
    animators.push((s, t) => {
      const k = T.MathUtils.smoothstep(Math.sin(Math.PI * s.feed), 0, 0.875);
      pip.base.position.set(
        k * (w - 1.56),
        0.12 * (1 - k) + 0.26 * (1 - k * 0.92) * Math.abs(Math.sin(s.feed * Math.PI * 6)),
        -d + 1.485 + k * 0.48,
      );
      pip.base.rotation.y = 0.19 * Math.sin(t * 2) * (1 - k) + k * 1.46;
      const nibble = T.MathUtils.smoothstep(k, 0.42, 1);
      snack.position.set(
        -0.45 * nibble,
        0.186 - nibble * (0.31 + 0.027 * Math.sin(t * 17)),
        -0.44 * nibble,
      );
      snack.scale.setScalar(
        s.carrots && s.feed < 0.43 ? T.MathUtils.smoothstep(s.feed, 0.24, 0.43) : 1,
      );
      pip.body.rotation.x = nibble * 0.07 * Math.sin(t * 17);
      bunny.body.position.y = Math.abs(Math.sin(10 * s.pet)) * s.pet * 0.195;
      bunny.body.rotation.z = 0.23 * Math.sin(s.pet * 11) * s.pet;
      bunny.body.scale.y = 1 + 0.035 * Math.sin(t * 2.4);
    });
  }
  bake(walls);
  bake(furniture);
  return {
    room,
    update(s: ShopState, t: number) {
      for (const animate of animators) animate(s, t);
    },
  };
}
