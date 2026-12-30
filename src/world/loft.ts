import * as T from 'three';
import { bake, box, lamp, mesh, part, puff, type Palette } from './timber';
import { landmarks, villageBuildings } from '../game/layout';

export function miniature(table: T.Group, m: Palette) {
  // Compress the compass axes independently to fit the oval. The bell tower,
  // lake and ring of cottages keep their bearings from the real village.
  const world = part(table, 0, 1.04, 0.08);
  const spot = (x: number, z: number) => part(world, (x - 9) * 0.016, 0, (z + 6) * 0.009);
  const ice = new T.MeshStandardMaterial({ color: 0x76c8e7, roughness: 0.28 });
  const pond = spot(landmarks.lake.x, landmarks.lake.z);
  puff(pond, ice, 0, 0.007, 0, 0.35, 0.024, 0.24);
  for (const [x, z, size] of [
    [0, -18, 1.5],
    [-13, 6, 1],
    [landmarks.market.x, landmarks.market.z, 1],
    [landmarks.bells.x, landmarks.bells.z, 0.7],
    [landmarks.curling.x, landmarks.curling.z, 0.8],
    ...villageBuildings.map((h) => [h.x, h.z, 0.75]),
  ]) {
    const home = spot(x, z);
    home.scale.setScalar(size);
    box(home, m.cedar, 0, 0.069, 0, 0.142, 0.13, 0.12, 0.006);
    box(home, m.light, 0, 0.075, 0.061, 0.072, 0.05, 0.006, 0);
    for (const s of [-1, 1]) {
      box(home, m.red, 0.043 * s, 0.168, 0, 0.119, 0.024, 0.155, 0).rotation.z = -s * 0.62;
      box(home, m.snow, 0.046 * s, 0.183, 0, 0.12, 0.016, 0.163, 0.006).rotation.z = -s * 0.62;
    }
    box(home, m.trim, 0.043, 0.2, -0.04, 0.027, 0.092, 0.024, 0);
  }
  for (const [x, z] of [
    [-24, 24],
    [-52, -9],
    [-66, -18],
    [5, 39],
    [55, -26],
    [20, -42],
    [64, 3],
    [-15, 34],
  ]) {
    const tree = spot(x, z);
    if (x === -24) {
      tree.scale.setScalar(1.55);
      puff(tree, m.light, 0, 0.256, 0, 0.035);
    }
    for (let i = 0; i < 3; i++) {
      mesh(tree, new T.ConeGeometry(0.091 - i * 0.016, 0.134, 8), m.pine, 0, 0.083 + i * 0.055, 0);
      mesh(tree, new T.ConeGeometry(0.068 - i * 0.012, 0.105, 8), m.snow, 0, 0.116 + i * 0.055, 0);
    }
  }
  // The meadow occupies a smaller inset so even the outermost homes fit inside the rails.
  for (const x of [-82, -65, -48]) {
    const lane = spot(x, 7);
    box(lane, m.honey, 0, 0.007, 0, 0.032, 0.012, 0.773, 0);
  }
  for (const z of [-24, -6, 12, 30, 48]) {
    const road = spot(-69, z);
    box(road, m.honey, 0, 0.012, 0, 0.547, 0.008, 0.022, 0);
  }
  const fire = spot(26, 25);
  puff(fire, m.glass, 0, 0.056, 0, 0.041, 0.095, 0.047);
  for (let i = 0; i < 6; i++)
    puff(fire, m.stone, Math.cos(i * 1.047) * 0.082, 0.024, Math.sin(i * 1.047) * 0.082, 0.03);
  const bridge = spot(16, 17);
  box(bridge, m.oak, 0, 0.037, 0, 0.17, 0.042, 0.061, 0.008);
  const bell = spot(0, 34);
  box(bell, m.pine, 0, 0.08, 0, 0.072, 0.15, 0.07, 0.005);
  puff(bell, m.gold, 0, 0.17, 0, 0.05);
  const park = spot(landmarks.bells.x, landmarks.bells.z);
  mesh(park, new T.TorusGeometry(0.098, 0.016, 5, 18), m.red, 0, 0.14, 0.072);
}

export function modelHomes(floor: T.Group, m: Palette) {
  const model = part(floor, -3.7, 1.04, 0.82);
  const house = part(model);
  box(house, m.cedar, 0, 0.044, 0, 0.101, 0.076, 0.072, 0.004);
  box(house, m.light, 0, 0.044, 0.039, 0.043, 0.024, 0.005, 0);
  for (const s of [-1, 1]) {
    box(house, m.red, s * 0.029, 0.097, 0, 0.082, 0.012, 0.088, 0).rotation.z = -s * 0.62;
    box(house, m.snow, s * 0.031, 0.108, 0, 0.08, 0.012, 0.097, 0).rotation.z = -s * 0.62;
  }
  bake(house);
  const batches = house.children.flatMap((o) =>
    o instanceof T.Mesh ? [new T.InstancedMesh(o.geometry, o.material, 160)] : [],
  );
  house.removeFromParent();
  for (const b of batches) {
    b.count = 0;
    b.frustumCulled = false;
    model.add(b);
  }
  const pose = new T.Matrix4();
  return (homes: { x: number; z: number; yaw: number }[]) => {
    for (const b of batches) {
      b.count = homes.length;
      b.visible = b.count > 0;
      homes.forEach(({ x, z, yaw }, i) => {
        pose.makeRotationY(yaw).setPosition(-1.19 + (x + 80) * 0.0084, 0.013, (z + 6) * 0.0069);
        b.setMatrixAt(i, pose);
      });
      b.instanceMatrix.needsUpdate = true;
    }
  };
}

export function loft(floor: T.Group, m: Palette) {
  const fixed = part(floor),
    shelf = part(floor, -5.36, 0, -2.24);
  const sides = [-1, 1];
  box(fixed, m.cedar, -3.37, 0.63, -4.53, 2.84, 1.28, 0.144);
  box(fixed, m.oak, -3.37, 1.29, -4.53, 2.89, 0.075, 0.25);
  box(fixed, m.trim, -3.08, 1.49, -3.74, 0.16, 3.02, 3.24);
  box(fixed, m.oak, -5.43, 2.8, -2.24, 4.75, 0.49, 0.44);
  for (let i = 0; i < 12; i++)
    puff(
      fixed,
      i % 3 ? m.pine : m.gold,
      -7.48 + 0.37 * i,
      2.69 - 0.12 * Math.sin(i * 0.57),
      -1.91,
      0.2,
      0.12,
      0.125,
    );
  const bed = part(fixed, -6.55, 0, -3.94);
  box(bed, m.trim, 0, 0.29, 0, 1.47, 0.43, 2.09);
  box(bed, m.pine, 0, 0.7, -1, 1.52, 1.32, 0.15);
  box(bed, m.red, 0, 0.52, 0, 1.42, 0.21, 2.02, 0.104);
  box(bed, m.snow, 0, 0.71, -0.69, 1.18, 0.19, 0.49, 0.094);
  for (const s of sides) {
    puff(bed, m.gold, s * 0.69, 1.42, -1, 0.094);
    box(bed, m.honey, 0, 0.63, 0.63 + s * 0.09, 1.4, 0.013, 0.054, 0);
  }
  box(fixed, m.red, -4.54, 0.022, -3.84, 2.22, 0.04, 1.92);
  for (const s of sides) box(fixed, m.honey, -4.54, 0.046, -3.84 + s * 0.83, 2.2, 0.01, 0.047, 0);
  lamp(fixed, m, -5.29, 1.43, -4.91, 0.84);
  // Oven, hotplate and a two-door pantry with striped cocoa tins.
  const cooker = part(fixed, 0.18, 0, -4.66);
  box(cooker, m.pine, 0, 0.47, 0, 1.53, 0.94, 0.88);
  box(cooker, m.trim, 0, 0.41, 0.453, 1.26, 0.57, 0.062);
  box(cooker, m.glass, 0, 0.41, 0.491, 1.03, 0.34, 0.018, 0.008);
  box(cooker, m.gold, 0, 0.74, 0.54, 1.14, 0.056, 0.064);
  box(cooker, m.stone, 0, 0.96, 0, 1.62, 0.085, 0.98);
  for (const s of sides) {
    puff(cooker, m.gold, s * 0.54, 0.85, 0.47, 0.072, 0.072, 0.039);
    puff(cooker, m.trim, s * 0.36, 1.013, 0, 0.277, 0.026, 0.28);
  }
  const cupboard = part(fixed, 2, 0, -4.8),
    doors: T.Group[] = [];
  box(cupboard, m.trim, 0, 1.06, -0.31, 1.64, 2.12, 0.15);
  for (let i = 0; i < 4; i++) {
    box(cupboard, m.cedar, 0, 0.15 + i * 0.63, 0, 1.7, 0.094, 0.73);
    if (i === 3) break;
    for (let j = -2; j <= 2; j++) {
      mesh(
        cupboard,
        new T.CylinderGeometry(0.119, 0.115, 0.32, 12),
        j % 2 ? m.red : m.pine,
        j * 0.278,
        0.363 + i * 0.63,
        0,
      );
      puff(cupboard, m.gold, j * 0.278, 0.54 + i * 0.63, 0, 0.127, 0.043, 0.127);
    }
  }
  for (const s of sides) {
    box(cupboard, m.oak, s * 0.81, 1.05, 0, 0.104, 2.12, 0.74);
    const door = part(floor, 2 + s * 0.84, 0, -4.39);
    box(door, m.oak, -s * 0.42, 1.05, 0, 0.83, 2.07, 0.1);
    box(door, m.cedar, -s * 0.42, 1.05, 0.058, 0.66, 1.84, 0.056);
    puff(door, m.gold, -s * 0.7, 1.06, 0.141, 0.071);
    bake(door);
    doors.push(door);
  }
  bake(fixed);
  let open = false,
    pantry = false,
    progress = 0;
  const food = part(floor, 0.18, 1.03, -4.66);
  const plate = part(food, -0.36, 0, 0);
  puff(plate, m.snow, 0, 0, 0, 0.32, 0.035, 0.29);
  const dough = new T.MeshStandardMaterial({ color: '#f1b45a' });
  for (const s of sides)
    for (const t of sides) {
      puff(plate, dough, 0.124 * s, 0.049, 0.108 * t, 0.111, 0.036, 0.1);
      for (let j = 0; j < 3; j++)
        puff(
          plate,
          m.trim,
          0.124 * s + 0.049 * Math.cos(j * 2),
          0.082,
          0.108 * t + 0.051 * Math.sin(j * 2),
          0.016,
        );
    }
  const pot = part(food, 0.36, 0, 0);
  mesh(pot, new T.CylinderGeometry(0.198, 0.159, 0.27, 18), m.red, 0, 0.139, 0);
  puff(pot, m.trim, 0, 0.275, 0, 0.192, 0.022, 0.192);
  box(pot, m.oak, 0.28, 0.18, 0, 0.34, 0.062, 0.077);
  bake(plate);
  bake(pot);
  const steam = Array.from({ length: 6 }, () => puff(food, m.snow, 0, 0, 0, 0.043));
  food.visible = false;
  function cook(recipe: string, stage: string, time: number) {
    food.visible = !!recipe;
    plate.visible = recipe === 'cookies';
    pot.visible = !plate.visible;
    dough.color.set(stage === 'burnt' ? '#361f1b' : stage === 'ready' ? '#d97d2f' : '#ffdb95');
    steam.forEach((p, i) => {
      const t = (time * 0.95 + i / 6) % 1;
      p.visible = stage !== 'heating';
      p.material = stage === 'burnt' ? m.trim : m.snow;
      p.position.set(
        (plate.visible ? -0.36 : 0.36) + Math.cos(i * 4 + t) * 0.123,
        0.31 + t * 0.71,
        Math.sin(i * 3) * 0.16,
      );
      p.scale.setScalar((stage === 'burnt' ? 0.137 : 0.052) * (1 - t));
    });
  }
  return {
    shelf,
    cook,
    get open() {
      return open;
    },
    get passable() {
      return progress > 0.85;
    },
    get pantry() {
      return pantry;
    },
    reveal() {
      open = true;
    },
    toggle() {
      pantry = !pantry;
    },
    update(dt: number) {
      progress = T.MathUtils.damp(progress, open ? 1 : 0, 4.5, dt);
      shelf.position.x = -5.36 - progress * 1.96;
      doors.forEach(
        (door, i) =>
          (door.rotation.y = T.MathUtils.damp(
            door.rotation.y,
            pantry ? sides[i] * 1.81 : 0,
            7,
            dt,
          )),
      );
    },
  };
}
