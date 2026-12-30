import * as T from 'three';
import { at, part, box, puff, lamp, bake, haze, mesh, type Palette } from '../world/timber';
import { terrainHeightAt as ground } from '../world/env';
import { contact } from './yard';
import { summitPath } from './layout';

export function plaque(
  parent: T.Group,
  title: string,
  width: number,
  x: number,
  y: number,
  z: number,
  credit = '',
) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = credit ? 246 : 166;
  const h = canvas.height,
    c = canvas.getContext('2d')!;
  c.fillStyle = '#123d40';
  c.fillRect(0, 0, 768, h);
  c.strokeStyle = '#eebe72';
  c.lineWidth = 6;
  c.strokeRect(8, 8, 752, h - 16);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff3d6';
  c.font = '600 88px Fredoka, sans-serif';
  c.fillText(title, 384, credit ? 89 : h / 2, 610);
  c.fillStyle = '#ffc464';
  c.font = '600 49px Nunito,sans-serif';
  if (credit) c.fillText(credit, 384, 176, 630);
  for (const a of [48, 720]) c.fillText('✦', a, h / 2);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const panel = mesh(
    parent,
    new T.PlaneGeometry(width, (width * h) / 768),
    new T.MeshBasicMaterial({ map }),
    x,
    y,
    z,
  );
  panel.name = 'Painted nameplate';
  return panel;
}
export function trail(root: T.Group, m: Palette, halo: T.Texture) {
  const detail = part(root),
    signs = part(root),
    posts: number[][] = [];
  const line = new T.CatmullRomCurve3(summitPath.map(([x, z]) => new T.Vector3(x, 0, z)));
  function cord(g: T.Group, start: T.Vector3, end: T.Vector3, count: number, sag: number) {
    const mid = start.clone().lerp(end, 0.5);
    mid.y -= sag;
    const path = new T.CatmullRomCurve3([start, mid, end]);
    mesh(g, new T.TubeGeometry(path, count, 0.023, 6), m.trim, 0, 0, 0);
    for (let i = 0; i < count; i++) {
      const p = path.getPointAt((i + 0.5) / count);
      puff(g, i % 5 === 0 ? m.red : m.light, p.x, p.y - 0.064, p.z, 0.077, 0.104, 0.077);
    }
  }
  for (let i = 2; i <= 13; i += 2) {
    const t = i / 15,
      v = line.getPointAt(t),
      dir = line.getTangentAt(t);
    const s = i % 4 ? 1 : -1;
    const x = v.x + dir.z * 2.02 * s,
      z = v.z - dir.x * 2.02 * s;
    if (Math.hypot(x + 30, z + 22.4) < 4.8) continue;
    const g = part(detail, x, ground(x, z), z);
    box(g, m.trim, 0, 0.52, 0, 0.18, 1.48, 0.18, 0.025);
    box(g, m.gold, 0, 1.05, 0, 0.22, 0.08, 0.22);
    lamp(g, m, 0, 1.45, 0, 1.04);
    haze(g, halo, 0, 1.45, 0, 2.25, 2.25, 0.52);
    puff(g, m.snow, 0, 0.015, 0, 0.53, 0.22, 0.41);
    posts.push([x, z, 0.34]);
    if (i === 6 || i === 10) {
      for (const j of [-1, 1]) {
        const rail = part(g, 0, 0, 0, Math.atan2(dir.x, dir.z));
        const h = ground(x + j * dir.x * 1.26, z + j * dir.z * 1.26) - g.position.y;
        for (const [y, mat] of [
          [0.66, m.oak],
          [0.74, m.snow],
        ] as const)
          box(rail, mat, 0, y + h / 2, j * 0.63, 0.15, 0.094, 1.3, 0.028).rotation.x =
            -j * Math.atan(h / 1.26);
        box(rail, m.oak, 0, h + 0.22, j * 1.2, 0.13, 1.03, 0.13);
      }
    }
  }
  // A single direction sign at the fork. The arch is visible from the bend.
  {
    const x = -12.9,
      z = -10.1,
      a = 0.45;
    const g = part(detail, x, ground(x, z), z, a);
    box(g, m.trim, 0, 0.95, 0, 0.18, 2.38, 0.17);
    box(g, m.oak, 0, 1.78, 0, 2.97, 0.74, 0.19, 0.04);
    box(g, m.snow, 0, 2.19, 0, 3.07, 0.14, 0.26, 0.062);
    const p = part(signs, x, g.position.y, z, a);
    plaque(p, 'Games  ↗', 2.86, 0, 1.78, 0.103);
    posts.push([x, z, 0.4]);
  }
  const entrance = part(detail, -30, ground(-30, -22.4), -22.4, 1.06);
  for (const s of [-1, 1]) {
    const x = s * 3.35;
    box(entrance, m.stone, x, 0.33, 0, 0.88, 1.38, 0.88, 0.092);
    box(entrance, m.oak, x, 2.55, 0, 0.47, 4.27, 0.46, 0.064);
    for (const y of [1.1, 3.48, 4.41]) box(entrance, m.gold, x, y, 0, 0.56, 0.16, 0.54);
    box(entrance, m.trim, x * 0.79, 3.85, 0, 0.25, 2.18, 0.23, -0).rotation.z = s * 0.86;
    lamp(entrance, m, x, 3.09, 0.36, 1.3);
    haze(entrance, halo, x, 3.09, 0.47, 3.6, 3.6, 0.73);
    box(entrance, m.red, x - s * 0.53, 3.28, 0.16, 0.68, 1.68, 0.08);
    box(entrance, m.gold, x - s * 0.53, 3.19, 0.23, 0.32, 0.32, 0.05).rotation.z = Math.PI / 4;
    posts.push([
      entrance.position.x + x * Math.cos(entrance.rotation.y),
      entrance.position.z - x * Math.sin(entrance.rotation.y),
      0.56,
    ]);
  }
  box(entrance, m.trim, 0, 4.76, 0, 7.94, 1.33, 0.49, 0.08);
  box(entrance, m.snow, 0, 5.48, 0, 8.15, 0.29, 0.73, 0.12);
  const sign = part(
    signs,
    entrance.position.x,
    entrance.position.y,
    entrance.position.z,
    entrance.rotation.y,
  );
  plaque(sign, 'Games Park', 5.2, 0, 4.76, 0.26);
  plaque(sign, 'Village', 5.2, 0, 4.76, -0.26).rotation.y = Math.PI;
  cord(entrance, new T.Vector3(-3.3, 4.15, 0), new T.Vector3(3.3, 4.15, 0), 23, 0.5);
  for (const x of [-57, -47, -35, -25]) {
    const y = ground(x, -30);
    box(detail, m.trim, x, y + 2.8, -30, 0.18, 6.1, 0.18);
    lamp(detail, m, x, y + 6.1, -30, 1.22);
    posts.push([x, -30, 0.32]);
    if (x !== -25) {
      const next = x === -47 ? -35 : x + 10;
      cord(
        detail,
        new T.Vector3(x, y + 5.94, -30),
        new T.Vector3(next, ground(next, -30) + 5.94, -30),
        20,
        0.62,
      );
    }
  }
  bake(detail);
  return posts;
}

// Hares follow short runs along the banks, stopping between bounds to listen.
export function trailHares(root: T.Group, m: Palette, shadow: T.Texture) {
  const fur = new T.MeshStandardMaterial({ color: '#fff6e5', roughness: 0.91 });
  const ink = new T.MeshStandardMaterial({ color: '#311f29' });
  const animals = [
    [-11, -9.2, -9.6, -10.9],
    [-23.4, -19.4, -21.5, -21.3],
    [-33, -21.8, -34.7, -20.1],
    [-41, -26.4, -39, -25.2],
  ].map(([x, z, u, v], i) => {
    const run = part(root, x, ground(x, z), z, Math.atan2(u - x, v - z)),
      body = part(run, 0, 0.26),
      head = part(body, 0, 0.17, 0.186);
    run.scale.setScalar(i === 1 ? 0.91 : 1.09);
    const shade = at(run, contact(shadow, 1.07, 1.18, 0.59), 0, 0.026, 0);
    puff(body, fur, 0, 0, -0.056, 0.203, 0.204, 0.294);
    puff(body, m.snow, 0, 0.038, -0.34, 0.105);
    puff(body, i % 2 ? m.red : m.pine, 0, 0.077, 0.135, 0.179, 0.082, 0.16);
    puff(head, fur, 0, 0.006, 0.01, 0.182, 0.178, 0.178);
    puff(head, ink, 0, -0.028, 0.193, 0.025, 0.017, 0.018);
    for (const s of [-1, 1]) {
      puff(head, ink, s * 0.102, 0.036, 0.154, 0.024, 0.031, 0.023);
      puff(body, fur, s * 0.13, -0.164, -0.12, 0.102, 0.104, 0.16);
      puff(body, fur, s * 0.09, -0.18, 0.179, 0.062, 0.086, 0.115);
    }
    bake(head);
    const ears = [-1, 1].map((s) => {
      const ear = part(head, s * 0.057, 0.126, 0.003);
      puff(ear, fur, 0, 0.147, 0, 0.062, 0.186, 0.052);
      puff(ear, m.cedar, 0, 0.147, 0.035, 0.031, 0.14, 0.02);
      ear.rotation.z = -s * 0.21;
      return ear;
    });
    let side = 0,
      phase = 0,
      timer = i + 1.3;
    const yaw = Math.atan2(u - x, v - z);
    return (dt: number, t: number, p: T.Vector3) => {
      const dist = Math.hypot(p.x - run.position.x, p.z - run.position.z);
      // Distant hares rest in place instead of popping out of the landscape.
      if (dist > 19) return;
      timer -= dt;
      if (phase === 0 && (timer <= 0 || (dist < 2.65 && timer < 4))) phase = 0.001;
      let lift = 0;
      if (phase > 0) {
        phase = Math.min(1, phase + dt * 0.92);
        const step = (phase * 3) % 1;
        const k =
          side +
          ((1 - side * 2) * (Math.floor(phase * 3) + T.MathUtils.smoothstep(step, 0.05, 0.94))) / 3;
        run.position.set(x + (u - x) * k, 0, z + (v - z) * k);
        run.position.y = ground(run.position.x, run.position.z);
        lift = 4 * step * (1 - step);
        body.rotation.x = -0.31 * Math.sin(step * 2 * Math.PI);
        if (phase === 1) {
          phase = 0;
          side = 1 - side;
          timer = 5.6 + i * 0.7;
        }
      }
      run.rotation.y = T.MathUtils.damp(run.rotation.y, yaw + side * Math.PI, 9, dt);
      body.position.y = 0.26 + lift * 0.25 + Math.sin(t * 4 + i) * 0.008;
      shade.scale.setScalar(1 - lift * 0.34);
      head.rotation.y = Math.sin(t * 1.3 + i) * 0.45;
      ears.forEach(
        (ear, j) =>
          (ear.rotation.x =
            -0.12 - 0.79 * lift - 0.36 * Math.pow(Math.max(0, Math.sin(t * 2.9 + j + i)), 16)),
      );
    };
  });
  return (dt: number, t: number, p: T.Vector3) => animals.forEach((update) => update(dt, t, p));
}
