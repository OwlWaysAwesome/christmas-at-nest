import { festival } from '../cup/passport';
import * as T from 'three';
import { centres } from '../../../server/park.mjs';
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
  starShape,
} from '../../world/timber';
import {
  buildNestPinePrototype,
  createNestVenueAtmosphere,
  makeCanvasTexture,
  V,
  PI,
  sin,
  cos,
} from './worldKit';
import type { Sport, VenueContext } from './events';

const colours = { Bowling: '#9e3440', Archery: '#13665c', Skiing: '#24578c' };
export const stations: Sport[] = ['Bowling', 'Skiing', 'Archery'];
export const stationAt = (x: number): Sport =>
  x < -14 ? 'Bowling' : x > 14 ? 'Archery' : 'Skiing';

// Separate ridges make the view change with the camera, even on the downhill run.
export function mountains(root: T.Group) {
  for (let k = 0; k < 2; k++) {
    const geo = new T.PlaneGeometry(1, 1, 256, 18);
    const pos = geo.attributes.position;
    const colors: number[] = [];
    const rock = new T.Color(k ? '#56658b' : '#435779'),
      snow = new T.Color(k ? '#a9b4d0' : '#c1d3f4');
    for (let i = 0; i < pos.count; i++) {
      const t = 2 * PI * (pos.getX(i) + 0.5),
        h = pos.getY(i) + 0.5;
      const rim =
        22 +
        8 * k +
        5 * sin(8 * t + k) +
        4 * cos(17 * t) +
        9 * Math.abs(sin(t * 11 + 3 * k)) +
        2.8 * cos(37 * t) +
        1.7 * sin(76 * t);
      const r = 78 + 30 * k + h * 29 + 4 * sin(t * 17 + 2 * h) + 4 * cos(t * 33);
      pos.setXYZ(i, r * sin(t), -15 + (rim + 15) * h, r * cos(t));
      const cap = h + 0.06 * cos(t * 48) + 0.045 * sin(t * 83) + 0.04 * sin(t * 9 + h * 12);
      colors.push(
        ...rock
          .clone()
          .lerp(snow, T.MathUtils.smoothstep(cap, 0.69, 0.78))
          .toArray(),
      );
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const ridge = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        flatShading: true,
        roughness: 1,
      }),
    );
    root.add(ridge);
  }
}

export function buildPark(ctx: VenueContext) {
  const root = new T.Group(),
    grounds = part(root),
    fixed = part(grounds);
  root.name = 'Northstar Park';
  const air = createNestVenueAtmosphere(root, false);
  const m = palette(ctx.world),
    halo = ctx.world.pbr.warmHaloMap;
  const deck = new T.MeshStandardMaterial({
    color: '#995c40',
    map: ctx.world.pbr.oak.map,
    roughness: 0.68,
  });
  const ink = new T.MeshStandardMaterial({ color: '#15324a', roughness: 0.62 });
  const ice = new T.MeshStandardMaterial({ color: '#c6ddf1', roughness: 0.56, metalness: 0.07 });
  const gold = new T.MeshBasicMaterial({ color: '#ffda84' });
  const star = new T.ShapeGeometry(starShape(8, 1, 0.41));
  const blocks: number[][] = [];
  const gates = new Map<Sport, T.Group>();
  const geometry = new T.PlaneGeometry(248, 228, 124, 114).rotateX(-PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const rise = T.MathUtils.smoothstep(Math.max(Math.abs(x) - 44, z - 36, -z - 33), 0, 26);
    const hill = rise * (4 + 2.6 * cos(0.15 * x) * sin(0.2 * z) + 1.6 * sin(0.42 * x + 0.4 * z));
    p.setY(i, hill - 0.05);
  }
  geometry.computeVertexNormals();
  mesh(fixed, geometry, m.snow, 0, 0, 0);
  mountains(grounds);

  // A wide loop under the gondola, with distinct woven approach carpets.
  box(fixed, ice, 0, -0.058, 14, 88, 0.13, 7.5, 0.055);
  for (const z of [11, 11.12, 17.06, 17.18]) box(fixed, m.snow, 0, 0.014, z, 87.7, 0.008, 0.035, 0);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const x = side * (3.5 + 1.75 * j);
      mesh(fixed, star, j % 4 ? m.snow : gold, x, 0.024, 14)
        .rotateX(-PI / 2)
        .scale.setScalar(j % 4 ? 0.103 : 0.32);
    }
  }
  const sign = (
    group: T.Group,
    title: string,
    subtitle: string,
    tint: string,
    w: number,
    y: number,
    z: number,
  ) => {
    const { tex } = makeCanvasTexture(1024, 240, (c, W, H) => {
      c.fillStyle = tint;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = '#f7cf83';
      c.lineWidth = 6;
      c.strokeRect(10, 10, W - 20, H - 20);
      c.fillStyle = '#ffe8b5';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '800 37px Nunito, sans-serif';
      c.fillText(subtitle, W / 2, 62);
      c.font = '600 123px Fredoka, sans-serif';
      c.fillStyle = '#fff7dc';
      c.fillText(title, W / 2, 149, W - 92);
      for (const side of [-1, 1]) {
        c.save();
        c.translate(W / 2 + side * 409, 64);
        c.rotate(Math.PI / 4);
        c.fillStyle = '#ffda81';
        c.fillRect(-12, -12, 24, 24);
        c.restore();
      }
    });
    box(group, m.trim, 0, y, z, w + 0.2, w * 0.245 + 0.12, 0.34, 0.08);
    mesh(
      group,
      new T.PlaneGeometry(w, w * 0.234),
      new T.MeshBasicMaterial({ map: tex }),
      0,
      y,
      z + 0.18,
    );
    box(group, m.snow, 0, y + w * 0.122 + 0.1, z, w + 0.36, 0.17, 0.55, 0.08);
  };
  const post = (group: T.Group, x: number, z: number, h: number) => {
    box(group, m.trim, x, h * 0.5, z, 0.24, h, 0.24);
    box(group, m.stone, x, 0.31, z, 0.51, 0.65, 0.51, 0.07);
    box(group, m.gold, x, h - 0.08, z, 0.34, 0.11, 0.34);
    lamp(group, m, x, h + 0.53, z, 1.42);
    haze(group, halo, x, h + 0.53, z, 3.3);
  };
  for (const sport of stations) {
    const x = centres[sport],
      color = colours[sport],
      station = part(fixed, x);
    const fabric = new T.MeshStandardMaterial({ color, roughness: 0.9 });
    const width = sport === 'Bowling' ? 19 : sport === 'Skiing' ? 14 : 24;
    const gate = part(grounds, x, 0, 1.2);
    gates.set(sport, gate);
    const ornaments = part(gate, 0, 0, -1.2);
    box(station, deck, 0, -0.058, 3, width, 0.2, 6, 0.06);
    for (let j = 0; j < 12; j++)
      box(station, m.trim, 0, 0.046, 0.25 + j * 0.5, width, 0.009, 0.015, 0);
    box(station, fabric, 0, 0.053, 7.8, 4.4, 0.045, 10, 0.02);
    for (const s of [-1, 1]) {
      box(station, m.honey, s * 2, 0.082, 7.8, 0.07, 0.02, 10, 0);
      for (let j = 0; j < 7; j++)
        box(station, m.honey, s * 1.74, 0.082, 3.67 + j * 1.38, 0.19, 0.016, 0.19, 0).rotation.y =
          PI / 4;
      const col = width / 2 - 0.38;
      box(gate, m.trim, col * s, 2.9, 0, 0.56, 5.9, 0.62);
      box(gate, m.stone, col * s, 0.63, 0, 1, 1.34, 1, 0.09);
      box(gate, m.cedar, (col - 1.02) * s, 4.33, 0, 0.29, 3.21, 0.32).rotation.z = s * 0.75;
      box(gate, fabric, col * s, 3.07, 0.34, 0.73, 2.8, 0.09);
      mesh(gate, star, gold, col * s, 3.15, 0.4).scale.setScalar(0.28);
      lamp(gate, m, s * (col - 0.66), 3.67, 0.35, 1.65);
      haze(gate, halo, s * (col - 0.66), 3.67, 0.4, 3.9);
      festoon(gate, m, V(s * 3.8, 5.2, 0.33), V(s * col, 5.34, 0.33), 12);
      for (const dz of [6.5, 11.5]) {
        post(ornaments, s * 3.95, dz, 1.26);
        blocks.push([x + s * 3.95, dz, 0.57]);
        puff(ornaments, m.snow, s * 3.95, 0.06, dz, 0.78, 0.24, 0.72);
      }
      // Pair of oversized wooden pins, painted target medallions or crossed skis.
      const prop = part(ornaments, s * 5.7, 0.08, 6.2, -s * 0.19);
      blocks.push([x + s * 5.7, 6.2, 1.14]);
      mesh(prop, new T.CylinderGeometry(1.04, 1.18, 0.56, 20), ink, 0, 0.28, 0);
      mesh(prop, new T.CylinderGeometry(1.06, 1.08, 0.09, 20), m.gold, 0, 0.54, 0);
      if (sport === 'Bowling') {
        const profile = [
          [0, 0],
          [0.38, 0],
          [0.53, 0.57],
          [0.47, 0.94],
          [0.23, 1.42],
          [0.2, 1.83],
          [0.31, 2.1],
          [0.23, 2.38],
          [0, 2.45],
        ];
        mesh(
          prop,
          new T.LatheGeometry(
            profile.map(([r, y]) => new T.Vector2(r, y)),
            24,
          ),
          m.snow,
          0,
          0.6,
          0,
        );
        for (const y of [2.11, 2.33])
          mesh(prop, new T.CylinderGeometry(0.24, 0.25, 0.12, 24), m.red, 0, y, 0);
        puff(prop, fabric, -0.47, 1.04, 0.51, 0.49);
      } else if (sport === 'Archery') {
        box(prop, m.oak, 0, 1.36, 0, 0.26, 1.68, 0.3);
        [m.trim, m.snow, ink, m.red, m.gold].forEach((mat, j) => {
          mesh(
            prop,
            new T.CylinderGeometry(1.04 - j * 0.2, 1.04 - j * 0.2, 0.16, 32),
            mat,
            0,
            2,
            j * 0.05,
          ).rotation.x = PI / 2;
        });
      } else
        for (const a of [-1, 1]) {
          const ski = part(prop, 0, 2.06, 0.12 * a);
          ski.rotation.z = a * 0.39;
          box(ski, a < 0 ? m.red : fabric, 0, 0, 0, 0.38, 3.18, 0.16, 0.079);
          for (const y of [0.8, 0.98, -0.96]) box(ski, m.honey, 0, y, 0.09, 0.38, 0.092, 0.03, 0);
          box(ski, m.trim, 0, 0.09, 0.15, 0.3, 0.48, 0.2);
        }
    }
    mesh(station, star, gold, 0, 0.096, 10.66)
      .rotateX(-PI / 2)
      .scale.setScalar(1.18);
    box(gate, m.oak, 0, 5.61, 0, width + 0.36, 0.46, 0.72);
    box(gate, m.snow, 0, 5.94, 0, width + 0.62, 0.26, 0.89, 0.1);
    sign(
      gate,
      sport,
      festival() ? 'NEW YEAR CUP   ★   2027' : 'N O R T H S T A R',
      color,
      7.2,
      5.65,
      0.5,
    );
    mesh(gate, star, m.light, 0, 7.1, 0.54).scale.setScalar(0.59);
    haze(gate, halo, 0, 7.1, 0.63, 3.1);
    bake(gate);
    at(grounds, new T.PointLight('#ffb869', 28, 15, 1.65), x, 4.7, 4.9);
  }
  // Spectator terraces, with chalet roofs beyond the open playing fields.
  const pine = buildNestPinePrototype(ctx.world);
  const grove = pine(grounds, 256);
  let seed = 1919;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function tree(x: number, z: number, size: number) {
    grove.add(x, 0, z, size, random() * PI * 2);
  }
  for (let i = 0; i < 176; i++) {
    const a = (2 * PI * i) / 176,
      r = 49 + random() * 18;
    tree(sin(a) * (r + 6), cos(a) * r, 1.02 + random() * 1.35);
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      tree(s * (44.8 + random() * 3), -27 + j * 6.7, 1.1 + random() * 0.94);
      tree(14 * s + random() * 2, -4 - j * 3.86, 1 + random() * 0.89);
    }
    const seating = part(fixed, 14 * s, 0, 8);
    for (let j = 0; j < 3; j++) {
      box(seating, m.oak, 0, 0.33 + j * 0.33, -j * 0.89, 6.8, 0.6 + j * 0.66, 0.9);
      box(seating, m.snow, 0, 0.68 + j * 0.66, -j * 0.89, 6.95, 0.11, 0.94);
      blocks.push([14 * s + (j - 1) * 2.35, 7, 1.8]);
    }
    for (const t of [-1, 1]) post(seating, 3.44 * t, -1.93, 3.46);
    festoon(seating, m, V(-3.44, 3.5, -1.93), V(3.44, 3.5, -1.93), 14);
    for (const x of [6, 20, 34]) {
      tree(s * x, 27, 1.19);
      blocks.push([s * x, 27, 1.87]);
      puff(fixed, m.snow, s * x, 0.14, 27, 3.2, 0.5, 2.56);
      post(fixed, s * (x + 3), 23.7, 2.6);
      blocks.push([s * (x + 3), 23.7, 0.58]);
      const hut = part(fixed, x * s, 0, 41);
      box(hut, m.cedar, 0, 2.28, 0, 10.4, 4.6, 7.3);
      for (const j of [-1, 1]) {
        const roof = part(hut, 2.84 * j, 5.7, 0);
        roof.rotation.z = -j * 0.47;
        box(roof, m.trim, 0, 0, 0, 6.6, 0.34, 8.95);
        box(roof, m.snow, 0, 0.31, 0, 6.68, 0.36, 9.1, 0.14);
        for (const u of [-1, 1]) {
          const win = part(hut, (2.92 + u * 1.07) * j, 2.44, -3.7);
          box(win, m.glass, 0, 0, 0, 1.46, 1.7, 0.1);
          box(win, m.oak, 0, 0, -0.09, 1.55, 0.09, 0.12);
          box(win, m.oak, 0, 0, -0.09, 0.09, 1.84, 0.12);
        }
        box(hut, m.trim, j * 5.2, 2.31, -3.7, 0.32, 4.6, 0.31);
      }
      box(hut, m.trim, 0, 1.55, -3.71, 1.85, 3.1, 0.25);
      festoon(hut, m, V(-5.2, 4.5, -3.96), V(5.2, 4.5, -3.96), 21);
    }
    for (const z of [18, 32]) tree(s * 45, z, 1.6);
  }
  grove.commit();
  // Summit drop and starting line visible between the two ranges.
  const summit = part(fixed);
  // The run rises from the finish apron to the gondola station.
  const slope = new T.PlaneGeometry(28, 47, 32, 64).rotateX(-PI / 2);
  function courseY(x: number, d: number) {
    const rise = T.MathUtils.smoothstep(d, 1, 49);
    const bank = T.MathUtils.smoothstep(Math.abs(x - 1.6 * sin(d * 0.23)), 5, 10);
    const edge = 1 - T.MathUtils.smoothstep(Math.abs(x), 10, 14);
    return (
      0.008 +
      edge * (rise * 9.4 + bank * (1 + 0.42 * cos(d * 0.72)) * T.MathUtils.smoothstep(d, 0, 8))
    );
  }
  const v = slope.attributes.position;
  for (let i = 0; i < v.count; i++) v.setY(i, courseY(v.getX(i), 23.5 - v.getZ(i)));
  slope.computeVertexNormals();
  mesh(summit, slope, m.snow, 0, 0, -23.5);
  for (const side of [-1, 1]) {
    for (let d = 5; d < 45; d += 8) {
      const x = side * 7 + sin(d * 0.23);
      post(summit, x, -d, courseY(x, d) + 1.45);
    }
    box(summit, m.oak, side * 3.6, 10.65, -44, 0.37, 3.75, 0.37);
  }
  box(summit, m.trim, 0, 12.56, -44, 8.2, 0.48, 0.66);
  box(summit, m.snow, 0, 12.88, -44, 8.4, 0.2, 0.87);
  sign(summit, '450 m', 'N O R T H S T A R', colours.Skiing, 5.4, 12.46, -43.65);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      const d = 2 + j * 4.7,
        x = s * 3.9 + sin(d * 0.23) * 1.6,
        y = courseY(x, d);
      box(summit, m.red, x, y + 0.84, -d, 0.12, 1.76, 0.12);
      box(summit, j % 2 ? m.red : ink, x - s * 0.36, y + 1.45, -d, 0.7, 0.48, 0.06);
    }
    for (let j = 0; j < 4; j++) {
      const slat = box(
        summit,
        j % 2 ? m.red : m.pine,
        s * (2.73 + j * 0.27),
        1.18,
        1,
        0.21,
        2.23,
        0.11,
        0.04,
      );
      slat.rotation.x = -0.22;
    }
  }
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 2; j++)
      box(
        summit,
        (i + j) % 2 ? ink : m.snow,
        (i - 7.5) * 0.5,
        0.024,
        -j * 0.5,
        0.51,
        0.035,
        0.51,
        0,
      );
  // A moving gondola is visible across the stadium skyline.
  const cables = new T.CatmullRomCurve3([V(-82, 24, -36), V(0, 16, -36), V(82, 22, -36)]);
  mesh(fixed, new T.TubeGeometry(cables, 64, 0.051, 6), ink, 0, 0, 0);
  const cars = Array.from({ length: 7 }, (_, i) => {
    const car = part(grounds);
    box(car, ink, 0, -0.77, 0, 0.15, 1.56, 0.14);
    box(car, i % 2 ? m.red : m.pine, 0, -2.5, 0, 2.9, 2.24, 1.94, 0.2);
    box(car, m.snow, 0, -1.38, 0, 3.18, 0.2, 2.14, 0.09);
    box(car, ink, 0, -2.21, 0, 2.99, 1.14, 2, 0.14);
    box(car, m.glass, 0, -2.21, 1, 2.64, 0.88, 0.034);
    for (const s of [-1, 1]) box(car, ink, s * 0.48, -2.21, 1.04, 0.11, 1, 0.08);
    bake(car);
    return car;
  });
  bake(fixed);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    root,
    grounds,
    blocks,
    gates,
    update(t: number) {
      air.update(t, ctx.camera);
      cars.forEach((car, i) =>
        cables.getPointAt((i / 7 + (reduced.matches ? 0 : t * 0.019)) % 1, car.position),
      );
    },
  };
}
