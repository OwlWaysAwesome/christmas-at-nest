import { loft, miniature, modelHomes } from './loft';
import * as T from 'three';
import { at, bake, box, lamp, mesh, part, puff, type Palette } from './timber';
import { contact } from '../game/yard';

export function makeWorkshop(hall: T.Group, m: Palette, shadow: T.Texture) {
  const floor = part(hall, 0, 3.7, 0);
  floor.name = 'North Pole workshop';
  const room = part(floor);
  const sides = [-1, 1];
  // The existing east landing forms the fourth corner. Leave an open stairwell.
  box(room, m.cedar, -2.19, -0.16, 0, 11.22, 0.32, 10.72);
  box(room, m.cedar, 4.57, -0.16, 1.44, 2.3, 0.32, 7.84);
  for (let i = 0; i < 19; i++) {
    const z = -2.43 + i * 0.425;
    box(room, m.oak, 5.63, 0.39, z, 0.1, 0.78, 0.1);
    if (i % 6 === 0) puff(room, m.gold, 5.63, 0.86, z, 0.1);
  }
  box(room, m.honey, 5.63, 0.77, 1.39, 0.16, 0.11, 7.85);
  // Toy shelves with brass-edged books and little wrapped packages.
  const inks = [m.red, m.pine, m.oak, m.honey];
  const attic = loft(floor, m);
  for (const side of sides) {
    const shelf = side === 1 ? attic.shelf : part(room, -5.36, 0, -2.37);
    box(shelf, m.trim, 1.12 * side, 1.31, -0.17, 2.22, 2.62, 0.14);
    for (const edge of [0.04, 2.2]) box(shelf, m.oak, side * edge, 1.3, 0, 0.09, 2.6, 0.47);
    for (let i = 0; i < 5; i++) {
      const y = i * 0.61 + 0.14;
      box(shelf, m.cedar, side * 1.12, y, 0, 2.24, 0.108, 0.48);
      if (i === 4) break;
      if (side === -1) {
        for (const j of [0, 1, 2]) parcel(shelf, -0.44 - j * 0.65, y + 0.26, 0, inks[(i + j) % 4]);
        continue;
      }
      for (let j = 0; j < 10; j++) {
        const x = 0.22 + j * 0.195,
          h = 0.32 + 0.16 * Math.sin(4 * j + 2 * i) ** 2;
        const pull = i === 2 && j === 4;
        box(
          shelf,
          pull ? m.red : inks[(j + i) % 4],
          x,
          y + 0.055 + h / 2,
          pull ? 0.176 : 0.04,
          0.18,
          h,
          0.32,
          0.014,
        );
        box(
          shelf,
          pull ? m.light : m.gold,
          x,
          y + 0.14,
          pull ? 0.34 : 0.21,
          0.16,
          0.026,
          0.02,
          0.008,
        );
      }
    }
  }
  bake(attic.shelf);
  for (const s of sides) {
    box(room, m.oak, -7.28, 0.24, s * 1.85 + 0.45, 0.79, 0.48, 0.16);
    lamp(room, m, -7.26, 1.08, s * 1.83 + 0.45, 0.82);
  }
  box(room, m.oak, -7.28, 0.46, 0.45, 0.85, 0.18, 4.42);
  box(room, m.red, -7.28, 0.62, 0.45, 0.81, 0.21, 3.11, 0.09);
  // A mantel clock and berry garland above the railway.
  mesh(room, new T.CylinderGeometry(0.67, 0.67, 0.18, 40), m.trim, -1.33, 1.64, -5.05).rotation.x =
    Math.PI / 2;
  mesh(room, new T.CircleGeometry(0.565, 40), m.honey, -1.33, 1.64, -4.947);
  mesh(room, new T.TorusGeometry(0.575, 0.036, 6, 40), m.gold, -1.33, 1.64, -4.932);
  for (let j = 0; j < 12; j++) {
    const a = (Math.PI * j) / 6;
    puff(room, m.oak, -1.33 + 0.48 * Math.sin(a), 1.64 + 0.48 * Math.cos(a), -4.924, 0.027);
  }
  box(room, m.trim, -1.43, 1.73, -4.91, 0.058, 0.35, 0.03, 0.012).rotation.z = 0.87;
  box(room, m.trim, -1.28, 1.83, -4.9, 0.046, 0.44, 0.03, 0.012).rotation.z = -0.26;
  puff(room, m.red, -1.33, 1.64, -4.86, 0.061);
  // Green runner from the landing, with woven borders.
  box(room, m.pine, 1.95, 0.013, -2.65, 5.9, 0.022, 1.72, 0.009);
  for (const s of sides)
    box(room, m.honey, 1.95, 0.027, -2.65 + s * 0.73, 5.86, 0.008, 0.034, 0.003);
  function parcel(g: T.Group, x: number, y: number, z: number, mat: T.Material) {
    box(g, mat, x, y, z, 0.55, 0.39, 0.52);
    box(g, m.gold, x, y, z, 0.088, 0.4, 0.536, 0.012);
    box(g, m.gold, x, y, z, 0.56, 0.405, 0.08, 0.012);
    for (const s of sides)
      puff(g, m.gold, x + 0.074 * s, y + 0.21, z, 0.108, 0.054, 0.063).rotation.z = s * 0.46;
  }
  function desk(x: number, z: number, w: number, d: number) {
    const g = part(room, x, 0, z);
    for (const a of sides)
      for (const b of sides)
        box(g, m.trim, a * (w * 0.5 - 0.24), 0.43, b * (d * 0.5 - 0.2), 0.18, 0.86, 0.18);
    box(g, m.oak, 0, 0.85, 0, w, 0.19, d, 0.06);
    box(g, m.honey, 0, 0.89, 0, w + 0.012, 0.026, d + 0.012, 0.01);
    at(floor, contact(shadow, w * 1.62, d * 1.8, 0.63), x, 0.038, z);
    return g;
  }
  const wrap = desk(2.25, 3.6, 3.2, 1.45);
  box(wrap, m.pine, 0, 0.954, 0, 2.45, 0.016, 1.11, 0.006);
  lamp(wrap, m, 1.26, 1.14, 0.25, 0.79);
  for (let i = 0; i < 3; i++)
    mesh(
      wrap,
      new T.CylinderGeometry(0.092, 0.092, 0.92, 14),
      inks[i],
      -1.26 + i * 0.185,
      1.05,
      -0.06,
    ).rotation.x = Math.PI * 0.5;
  const parcels = [0, 1, 2].map((i) => {
    const present = part(floor, 2.25 + 0.64 * (i - 1) + 0.22, 0.97, 3.6, i * 0.22);
    parcel(present, 0, 0.2, 0, inks[i]);
    bake(present);
    return present;
  });
  // Mechanical tabletop railway. All wheels follow the same arc-length parameterized oval.
  const trainTable = desk(-3.7, 0.74, 4.95, 2.92);
  box(trainTable, m.snow, 0, 0.99, 0, 4.83, 0.095, 2.8, 0.045);
  const oval = new T.CatmullRomCurve3(
    Array.from({ length: 48 }, (_, i) => {
      const a = (i * Math.PI) / 24;
      return new T.Vector3(2.04 * Math.sin(a), 1.088, 1.04 * Math.cos(a));
    }),
    true,
  );
  for (const s of sides) {
    const rail = oval.clone();
    for (const v of rail.points) {
      v.x *= 1 + s * 0.046;
      v.z *= 1 + s * 0.089;
    }
    mesh(trainTable, new T.TubeGeometry(rail, 80, 0.026, 5, true), m.gold, 0, 0, 0);
  }
  for (let i = 0; i < 50; i++) {
    const v = oval.getPointAt(i / 50),
      t = oval.getTangentAt(i / 50);
    box(trainTable, m.trim, v.x, 1.052, v.z, 0.075, 0.039, 0.32, 0.01).rotation.y = Math.atan2(
      -t.z,
      t.x,
    );
  }
  miniature(trainTable, m);
  bake(room);
  const cars = [m.red, m.pine, m.red].map((mat, i) => {
    const g = part(floor, -3.7, 0, 0.74);
    box(g, mat, 0, 0.136, 0, 0.61, 0.137, 0.29);
    for (const s of sides)
      for (const t of sides)
        mesh(
          g,
          new T.CylinderGeometry(0.084, 0.084, 0.046, 10),
          m.trim,
          s * 0.19,
          0.078,
          t * 0.142,
        ).rotation.x = Math.PI / 2;
    if (i === 0) {
      box(g, m.red, -0.14, 0.315, 0, 0.28, 0.27, 0.291);
      box(g, m.light, -0.14, 0.337, 0, 0.156, 0.14, 0.304);
      box(g, m.pine, -0.14, 0.489, 0, 0.36, 0.085, 0.38);
      mesh(g, new T.CylinderGeometry(0.09, 0.049, 0.218, 10), m.oak, 0.164, 0.303, 0);
      puff(g, m.light, 0.32, 0.194, 0, 0.061);
    } else {
      const cargo = part(g, 0, 0.32, 0);
      cargo.scale.setScalar(0.54);
      parcel(cargo, 0, 0, 0, i === 1 ? m.red : m.pine);
    }
    bake(g);
    return g;
  });
  let trainTime = 0,
    phase = 0,
    wrapped = 0,
    age = 0;
  const nearTrain = (p: T.Vector3) =>
    Math.hypot(Math.max(0, Math.abs(p.x + 3.7) - 2.46), Math.max(0, Math.abs(p.z + 17.26) - 1.46)) <
    1.68;
  function action(p: T.Vector3) {
    if (nearTrain(p)) return trainTime > 0 ? 'Stop the toy train' : 'Wind the toy train';
    if (Math.hypot(p.x - 2.25, p.z + 14.4) < 2.58)
      return wrapped === 3 ? 'Send the gifts' : 'Wrap a present';
    return null;
  }
  return {
    attic,
    setHomes: modelHomes(floor, m),
    action,
    windTrain() {
      trainTime = trainTime > 0 ? 0 : 28;
      return trainTime ? 'All aboard the Nest Express!' : 'Back at the station.';
    },
    activate(p: T.Vector3) {
      if (nearTrain(p)) {
        trainTime = trainTime > 0 ? 0 : 28;
        return trainTime ? 'All aboard the Nest Express!' : 'Back at the station.';
      }
      wrapped = (wrapped + 1) % 4;
      age = 0;
      return wrapped === 0
        ? 'Three gifts sent to Santa’s sleigh!'
        : wrapped === 3
          ? 'All wrapped. Send them to Santa!'
          : wrapped + ' of 3 gifts wrapped';
    },
    get status() {
      return { trainTime, wrapped, phase };
    },
    update(dt: number) {
      attic.update(dt);
      age += dt;
      trainTime = Math.max(0, trainTime - dt);
      if (!floor.visible) return;
      phase = (phase + 0.149 * dt * Math.min(1, trainTime * 1.5)) % 1;
      cars.forEach((car, i) => {
        const u = (phase + 1 - i * 0.079) % 1;
        const tangent = oval.getTangentAt(u);
        car.position.copy(oval.getPointAt(u)).add(trainTable.position);
        car.rotation.y = Math.atan2(-tangent.z, tangent.x);
      });
      parcels.forEach((g, i) => {
        g.visible = i < wrapped;
        g.scale.setScalar(i === wrapped - 1 ? T.MathUtils.smoothstep(age, 0, 0.32) : 1);
      });
    },
  };
}
