import * as T from 'three';
import type { WestShop } from '../game/layout';
import { box, mesh, part, puff, type Palette } from './timber';

export function envelope(parent: T.Group, m: Palette) {
  const mail = part(parent);
  box(mail, m.snow, 0, 0, 0, 0.48, 0.31, 0.04, 0.018);
  for (const s of [-1, 1])
    box(mail, m.oak, s * 0.109, 0.047, 0.022, 0.28, 0.018, 0.012, 0.004).rotation.z = s * 0.64;
  puff(mail, m.red, 0, -0.027, 0.03, 0.05, 0.05, 0.021);
  return mail;
}

// Keep displays on the window side, leaving the steps and gift landing clear.
export function shopfront(g: T.Group, m: Palette, shop: WestShop, face: number) {
  if (shop === 'Bakery') {
    const counter = part(g, -1.42, 0, face + 0.79);
    for (let i = -4; i <= 4; i++) {
      const stripe = i % 2 ? m.snow : m.red;
      box(counter, stripe, i * 0.32, 2.52, -0.12, 0.324, 0.092, 1.08).rotation.x = 0.34;
      puff(counter, stripe, i * 0.32, 2.31, 0.37, 0.162, 0.18, 0.066);
    }
    box(counter, m.red, 0, 0.39, 0, 2.41, 0.8, 0.68);
    for (let i = -3; i <= 3; i++) box(counter, m.honey, i * 0.34, 0.4, 0.35, 0.16, 0.7, 0.03);
    box(counter, m.trim, 0, 0.8, 0, 2.59, 0.12, 0.86);
    for (const x of [-0.64, 0.64]) {
      box(counter, m.gold, x, 0.89, 0, 1.09, 0.065, 0.64);
      for (let i = -1; i <= 1; i++) {
        const u = x + i * 0.33;
        if (x < 0) {
          puff(counter, m.cedar, u, 1.04, 0, 0.16, 0.14, 0.28);
          for (const z of [-0.12, 0, 0.12])
            puff(counter, m.honey, u, 1.166 - Math.abs(z) * 0.11, z, 0.11, 0.02, 0.028).rotation.y =
              0.27;
        } else {
          for (const z of [-0.15, 0.15]) {
            puff(counter, m.cedar, u, 0.968, z, 0.148, 0.073, 0.148);
            for (let k = 0; k < 3; k++)
              puff(
                counter,
                m.trim,
                u + 0.07 * Math.cos(k * 2.1),
                1.028,
                z + 0.07 * Math.sin(k * 2.1),
                0.023,
              );
          }
        }
      }
    }
  } else if (shop === 'Post Office') {
    const pillar = part(g, -1.96, 0, face + 0.89, 0.18);
    for (const [y, r, h, color] of [
      [0.81, 0.365, 1.62, m.red],
      [0.12, 0.42, 0.25, m.trim],
      [0.27, 0.387, 0.05, m.gold],
      [1.58, 0.42, 0.13, m.gold],
    ] as const)
      mesh(pillar, new T.CylinderGeometry(r, r, h, 20), color, 0, y, 0);
    puff(pillar, m.snow, 0, 1.65, 0, 0.45, 0.21, 0.45);
    box(pillar, m.gold, 0, 1.29, 0.34, 0.56, 0.21, 0.1);
    box(pillar, m.trim, 0, 1.29, 0.39, 0.48, 0.102, 0.027);
    envelope(pillar, m).position.set(0, 0.83, 0.37);
    for (let i = 0; i < 2; i++) {
      const parcel = part(g, -0.91, 0.22 + i * 0.44, face + 0.85, i ? -0.23 : 0.08);
      box(parcel, i ? m.honey : m.cedar, 0, 0, 0, 0.81, 0.43, 0.66);
      box(parcel, m.red, 0, 0, 0, 0.09, 0.45, 0.68);
      box(parcel, m.red, 0, 0, 0, 0.83, 0.45, 0.09);
    }
  } else {
    const hutch = part(g, 1.57, 0, face + 0.73);
    box(hutch, m.pine, 0, 0.47, 0, 1.51, 0.97, 0.86);
    box(hutch, m.trim, -0.21, 0.3, 0.44, 0.61, 0.55, 0.05);
    puff(hutch, m.trim, -0.21, 0.56, 0.44, 0.305, 0.26, 0.025);
    for (const s of [-1, 1]) {
      const roof = part(hutch, s * 0.43, 1.065, 0);
      roof.rotation.z = -s * 0.36;
      box(roof, m.oak, 0, 0, 0, 0.97, 0.11, 1.14);
      box(roof, m.snow, 0, 0.09, 0, 0.99, 0.13, 1.16, 0.06);
    }
    puff(hutch, m.honey, -0.21, 0.05, 0.53, 0.44, 0.07, 0.25);
    box(hutch, m.oak, 0.59, 0.18, 0.78, 0.73, 0.4, 0.5);
    for (const i of [-1, 0, 1]) {
      const carrot = part(hutch, 0.59 + i * 0.17, 0.41, 0.78, 0);
      carrot.rotation.z = -i * 0.38;
      mesh(carrot, new T.ConeGeometry(0.102, 0.41, 8), m.cedar, 0, 0, 0).rotation.x = Math.PI;
      for (const s of [-1, 1])
        puff(carrot, m.pine, s * 0.05, 0.28, 0, 0.046, 0.138, 0.05).rotation.z = -s * 0.41;
    }
  }
}

// These silhouettes read all the way from the West Lane map landing.
export function shopCrest(g: T.Group, m: Palette, shop: WestShop, face: number, high: number) {
  const ink = new T.MeshStandardMaterial({ color: '#341e22' });
  const icing = new T.MeshStandardMaterial({
    color: '#fff0c7',
    emissive: '#b77848',
    emissiveIntensity: 0.49,
  });
  if (shop === 'Post Office') {
    const clock = part(g, 0, high + 1.024, face + 0.128);
    mesh(clock, new T.TorusGeometry(0.788, 0.112, 10, 40), m.gold, 0, 0, 0.086);
    mesh(
      clock,
      new T.CircleGeometry(0.757, 40),
      new T.MeshBasicMaterial({ color: '#ffe1a1' }),
      0,
      0,
      0.091,
    );
    for (let i = 0; i < 12; i++) {
      const tick = part(clock);
      tick.rotation.z = (i * Math.PI) / 6;
      box(tick, ink, 0, 0.623, 0.1, 0.046, i % 3 ? 0.083 : 0.16, 0.036, 0.008);
    }
    puff(clock, m.gold, 0, 0, 0.192, 0.091);
    const emblem = envelope(g, m);
    emblem.position.set(0, high + 2.21, face + 0.19);
    emblem.scale.setScalar(1.52);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        box(
          g,
          m.gold,
          s * (0.65 - 0.079 * i),
          high + 2.35 - i * 0.112,
          face + 0.181,
          0.51 - i * 0.144,
          0.068,
          0.08,
        ).rotation.z = s * 0.19;
      box(g, m.pine, 2.31 * s, 1.62, face + 0.118, 0.34, 2.53, 0.16);
      for (const y of [0.52, 2.58]) box(g, m.gold, 2.31 * s, y, face + 0.215, 0.4, 0.105, 0.104);
    }
    return;
  }
  if (shop === 'Bakery') {
    box(g, m.trim, 1.31, high + 0.85, face + 0.52, 0.51, 0.59, 0.52);
    const glaze = part(g, 1.31, high + 0.85, face + 0.83);
    puff(glaze, m.trim, 0, 0, 0, 0.922, 0.674, 0.097);
    const dough = new T.MeshStandardMaterial({
      color: '#ffaf43',
      emissive: '#dd6b1b',
      emissiveIntensity: 0.4,
    });
    const pts = [
      [-0.47, -0.31],
      [0.36, 0.41],
      [0.744, 0.105],
      [0.589, -0.266],
      [0, -0.421],
      [-0.589, -0.266],
      [-0.744, 0.105],
      [-0.36, 0.41],
      [0.47, -0.31],
    ];
    const curve = new T.CatmullRomCurve3(
      pts.map(([x, y], i) => new T.Vector3(x, y, i < 3 ? 0.22 : 0.13)),
    );
    mesh(glaze, new T.TubeGeometry(curve, 54, 0.118, 10), dough, 0, 0, 0);
    for (let i = 0; i < 14; i++) {
      const p = curve.getPointAt((i + 0.5) / 14);
      puff(glaze, icing, p.x, p.y, p.z + 0.108, 0.033);
    }
    for (let i = -13; i <= 13; i++)
      puff(g, icing, i * 0.25, 2.716, face + 0.942, 0.142, 0.119, 0.116);
    for (const x of [-3.3, 3.3])
      for (let j = 0; j < 12; j++)
        box(g, j % 2 ? m.red : icing, x, 0.148 + j * 0.224, face + 0.74, 0.17, 0.228, 0.18);
    return;
  }
  box(g, m.trim, -1.31, high + 0.86, face + 0.54, 0.51, 0.59, 0.53);
  const bunny = part(g, -1.31, high + 0.883, face + 0.86);
  for (const s of [-1, 1]) {
    const ear = part(bunny, 0.332 * s, 0.773, 0);
    ear.rotation.z = -s * 0.245;
    puff(ear, icing, 0, 0.312, 0.148, 0.221, 0.72, 0.138);
    puff(ear, m.red, 0, 0.312, 0.261, 0.116, 0.465, 0.056);
  }
  puff(bunny, icing, 0, 0.029, 0.078, 0.74, 0.604, 0.214);
  for (const s of [-1, 1]) {
    puff(bunny, ink, s * 0.253, 0.108, 0.282, 0.074);
    puff(bunny, m.snow, s * 0.238, 0.128, 0.349, 0.018);
    puff(bunny, m.red, s * 0.421, -0.077, 0.258, 0.082, 0.047, 0.016);
  }
  puff(bunny, m.red, 0, -0.049, 0.294, 0.078, 0.056, 0.025);
  for (const s of [-1, 1]) {
    box(g, m.pine, 1.15 + s * 1.116, 1.633, face + 0.14, 0.323, 1.56, 0.121);
    for (let i = -3; i <= 3; i++)
      box(g, m.honey, 1.15 + s * 1.116, 1.646 + 0.18 * i, face + 0.229, 0.308, 0.053, 0.08);
  }
  for (let i = -12; i <= 12; i++) {
    const x = i * 0.24,
      y = 2.686 - 0.117 * Math.sin((x + 3) * 2.12);
    puff(g, m.pine, x, y, face + 1, 0.174, 0.114, 0.114);
    if (i % 3 === 0) puff(g, m.light, x, y - 0.091, face + 1.09, 0.049);
  }
}
