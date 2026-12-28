import {keepOpen,routes} from '../../server/range.mjs';
import { streets, lots, meadow, lanes } from '../../server/valley.mjs';
import { MathUtils } from 'three';

// Coordinates are metres, with north along negative Z.
export const landmarks = {
  market: { x: 0, z: -60 },
  curling: { x: 81, z: -29 },
  bells: { x: 70, z: 48 },
  cottage: { x: 0, z: -18 },
  card: { x: 3.65, z: -7.25 },
  // Same shoreline profile, 3x the width and 5x the depth. Keep the pier on the west bank.
  lake: { x: 33.35, z: -10.45, rx: 22.5, rz: 27.5 },
  swing: { x: 8.15, z: -3.64 },
  fishing: { x: 27, z: -6.8 },
  pier: { x: 16.5, z: 2.5 },
  wishingTree: { x: -24, z: 24 },
  bonfire: { x: 26, z: 25 },
  bridge: { x: 16, z: 17 },
  overlook: { x: 0, z: 34 },
  bell: { x: 3.7, z: 33.65 },
  basket: { x: 1.0, z: 35.6 },
} as const;

export type CottageActivity = 'Bowling' | 'Archery' | 'Skiing';

export const cottages: Array<{
  name: string;
  activity: CottageActivity;
  doorLabel: string;
  x: number;
  z: number;
  angle: number;
  w: number;
  d: number;
  doorSide: -1 | 1;
}> = [
  {
    name: 'Bowling Parlor',
    activity: 'Bowling',
    doorLabel: 'Enter Bowling Parlor',
    x: -20,
    z: -10,
    angle: 0.36,
    w: 6.8,
    d: 5.2,
    doorSide: 1,
  },
  {
    name: 'Archery Cabin',
    activity: 'Archery',
    doorLabel: 'Enter Archery Range',
    x: -27,
    z: -2,
    angle: 0.54,
    w: 5.7,
    d: 5.1,
    doorSide: 1,
  },
  {
    name: 'Alpine Ski Lodge',
    activity: 'Skiing',
    doorLabel: 'Step onto Ski Slope',
    x: -33,
    z: 7,
    angle: 0.85,
    w: 6.2,
    d: 4.9,
    doorSide: -1,
  },
];

// The lower doors still serve West Lane deliveries. Both ends of the
// trail lead to the same sports, with independent porches and collisions.
export const northstar = cottages.map((c, i) => ({
  ...c,
  x: [-54, -43, -32][i],
  z: [-35, -37, -35][i],
  angle: [0.31, 0, -0.31][i],
  w: [9.4, 9.2, 9.4][i],
  d: 7.3,
}));
export const villageBuildings = [...cottages, ...northstar];
export const summitPath = [
  [-4, -5],
  [-10, -6],
  [-13.8, -8],
  [-14.4, -13.6],
  [-17, -16],
  [-22, -17.6],
  [-27, -20],
  [-31, -23.6],
  [-37, -24],
  [-43, -28],
];
// Preserve the old foundations beneath pre-expansion saves.
export const oldFoundations = [
  [-17.75, 8.95],
  [-7.6, 18.65],
  [-39, -9],
  [-48, 1],
  [-46, 16],
  [-39, 27],
  [-27, 36],
  [24.5, 38],
  [38.5, 28],
  [43, 37],
];
export const hilltop = (x: number, z: number) => x < -29 && x > -64 && z < -19 && z > -46;
export function cottageDoorPose(c: (typeof cottages)[number]) {
  const localX = 1.31 * c.doorSide;
  const localZ = c.d * 0.5 + 0.1;
  const cosA = Math.cos(c.angle);
  const sinA = Math.sin(c.angle);
  const doorX = c.x + localX * cosA + localZ * sinA;
  const doorZ = c.z - localX * sinA + localZ * cosA;
  const porchDist = 1.65;
  const porchX = doorX + sinA * porchDist;
  const porchZ = doorZ + cosA * porchDist;
  return { doorX, doorZ, porchX, porchZ, outYaw: c.angle };
}
export function lakeWobble(a: number) {
  return 1 + 0.042 * Math.sin(2 * a - 0.5) + 0.05 * Math.cos(3 * a + 1.1) + 0.024 * Math.cos(6 * a);
}
export function lakeDistanceNorm(x: number, z: number) {
  const l = landmarks.lake,
    dx = (x - l.x) / l.rx,
    dz = (z - l.z) / l.rz;
  return Math.hypot(dx, dz) / lakeWobble(Math.atan2(dz, dx));
}

// One shoreline exclusion for the rendered trees, player and camera colliders.
export const nearbyPines = [
  [-11, -15, 1.27],
  [9.7, -26, 1.14],
  [-36, 2, 0.79],
  [-40, 7, 1.22],
  [-28, -12, 1.3],
  [-19, -21, 0.89],
  [15, -32, 1.14],
  [18, -35, 1.07],
  [24, -39, 1.4],
  [28, -40, 1.11],
  [37, -41, 1.4],
  [42, -39, 1.18],
  [52, -33, 1.29],
  [55, -30, 1.08],
  [58, -24, 1.26],
  [59, -14, 1.39],
  [60, -11, 1.1],
  [59, -8, 1.32],
  [55, 2, 1.1],
  [52, 7, 1.27],
  [48, 13, 1.16],
  [41, 20, 1.23],
  [37, 21, 1.05],
  [35, 27, 1.12],
  [33, 30, 0.76],
  [17, 33, 0.72],
  [-32, 24, 1.17],
  [-31, 19, 1.05],
  [-27, 16, 0.93],
  [-22.5, 14.9, 0.88],
  [-12.8, 22.75, 0.95],
  [-14, 27.7, 0.86],
  [-33, 28, 0.7],
  [-12, 34, 0.94],
  [12, 35, 0.76],
].filter(([x, z]) => lakeDistanceNorm(x, z) >= 1.12);
export const postSites = [
  [-3.5, -4.4],
  [-14.4, -3.6],
  [-21, 1.6],
  [-25.9, 8.3],
  [-26.7, 14.3],
  [-14.28, 15.65],
  [-9.6, 14.4],
  [12, 2.1],
  [20.6, 17.3],
];
// A continuous promenade joins all four sides of the valley. Short cuts
// join it to the lower village, the original Northstar ascent and the pier.
export const promenade = [
  [-45, 10],
  [-43, 1],
  [-44, -13],
  [-42, -20],
  [-43, -28],
  [-31, -29],
  [-23, -37],
  [-20, -50],
  [-11, -56],
  [0, -56],
  [16, -54],
  [42, -57],
  [64, -60],
  [86, -51],
  [94, -35],
  [91, -21],
  [81, -19],
  [76, -9],
  [79, 8],
  [86, 26],
  [80, 43],
  [70, 52],
  [53, 49],
  [36, 56],
  [16, 63],
  [0, 60],
  [-21, 56],
  [-43, 61],
  [-45, 64],
  [-80, 64],
];
export const meadowRoads = [
  ...streets.map((z) => [
    [meadow.west, z],
    [z < -44 ? -80 : z < -8 ? -62.5 : meadow.east, z],
  ]),
  ...lanes.map((x) => [
    [x, x === meadow.east ? -8 : x === -62.5 ? -44 : meadow.north],
    [x, meadow.south],
  ]),
];
export const fences = lots.flatMap(({ x, z }) => [
  ...[-1, 1]
    .filter((s) => !lots.some((p) => p.x === x + s * 17.5 && p.z === z))
    .map((s) => ({ x: x + s * 10.3, z, vertical: true })),
  ...[-1, 1]
    .filter((s) => !lots.some((p) => p.z === z + s * 18 && p.x === x))
    .map((s) => ({ x, z: z + s * 10.55, vertical: false })),
]);
export const meadowApproach = [
  [0, 3],
  [-8, 5.6],
  [-16, 6.8],
  [-25, 9.8],
  [-28, 11.9],
  [-32, 12.7],
  [-37, 10],
  [-45, 10],
];
export const outerTrails = [
  promenade,
  meadowApproach,
  [
    [-24, 29],
    [-29, 34],
    [-39, 37],
    [-45, 28],
  ],
  [
    [-20, -50],
    [-11, -40],
    [-10, -28],
    [-12, -19],
    [-14.4, -13.6],
  ],
  [
    [9, -22],
    [11, -33],
    [6, -47],
    [0, -56],
  ],
  [
    [81, -19],
    [68, -9],
    [62, 6],
    [51, 20],
    [40, 22],
    [30, 24],
    [26, 25],
  ],
  [
    [26, 25],
    [37, 27],
    [48, 30],
    [59, 41],
    [70, 52],
  ],
  [
    [0, 34],
    [-1, 45],
    [0, 60],
  ],
  [
    [-62.5, -26],
    [-53, -29],
  ],
  ...meadowRoads,
  ...routes,
];
export const trails = [
  ...outerTrails,
  [
    [0, -11],
    [0, -6],
    [-0.35, -2],
    [0.65, 3],
    [-2, 9],
    [-10, 13],
    [-18, 18],
    [-22, 22],
  ],
  [
    [0, -5],
    [-9, -6],
    [-16, -4.4],
    [-22, 1],
    [-28, 9],
    [-27, 15],
    [-24, 19],
  ],
  [
    [-19, -7.4],
    [-18, -5],
  ],
  [
    [-25.6, 0.25],
    [-23, 2.3],
  ],
  [
    [-30.9, 8.6],
    [-28.4, 10.4],
  ],
  [
    [0, -5],
    [7, -6],
    [10.5, -9],
    [9.75, -17],
    [9, -22],
  ],
  [
    [-2, 9],
    [4, 11],
    [10, 15],
    [13, 16],
    [19, 18],
    [23, 21],
    [26, 25],
  ],
  [
    [0.5, 4.2],
    [6, 5.2],
    [10, 5],
    [15, 3],
  ],
  [
    [7, 13],
    [8.2, 9],
    [11, 5],
  ],
  [
    [-2, 9],
    [-1, 16],
    [1, 23],
    [-1, 30],
    [0, 34],
  ],
  summitPath,
  [
    [-53, -29],
    [-49, -27],
    [-43, -28],
    [-37, -27],
    [-32, -30],
  ],
  ...northstar.map((c) => {
    const p = cottageDoorPose(c);
    return [
      [c.x, -28],
      [p.porchX, p.porchZ],
      [p.doorX, p.doorZ],
    ];
  }),
];
// Also used for keeping the evergreen border off the walking routes.
const segments = trails.flatMap((path) =>
  path.slice(1).map(([x, z], i) => {
    const [a, b] = path[i],
      dx = x - a,
      dz = z - b;
    return { a, b, dx, dz, length2: dx * dx + dz * dz };
  }),
);
export function nearTrail(x: number, z: number, r: number) {
  return segments.some(({ a, b, dx, dz, length2 }) => {
    const t = MathUtils.clamp(((x - a) * dx + (z - b) * dz) / length2, 0, 1);
    return (x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 < r * r;
  });
}
export function streamX(z: number) {
  const d = z - 17;
  return 16 - 0.56 * d + 0.85 * Math.sin(0.39 * d) + Math.max(0, d - 7) * 0.56;
}
export function inLodge(x: number, z: number, alreadyInside = false) {
  return Math.abs(x) < 7.95 && z < (alreadyInside ? -12.12 : -12.61) && z > -23.55;
}
export function lodgeFloor(x: number, z: number, upper = false) {
  if (Math.abs(x) < 8.05 && z >= -23.55 && z <= -10.52) {
    if (upper && x < 5.72 && z < -12.5) return 3.7;
    if (z <= -20.5 && x >= 3.45) return 3.7;
    if (x >= 5.72 && z <= -14.1) return 0.4 + 3.3 * MathUtils.clamp((-14.1 - z) / 6.4, 0, 1);
    return 0.4;
  }
  if (Math.abs(x) < 1.85 && z > -10.52 && z < -9.02) return (0.4 * (-9.02 - z)) / 1.5;
  return null;
}

// Box collision in each building's own frame. The porch, doorway and stairs
// share the continuous world coordinates used for multiplayer and footsteps.
export function resolveWalls(x: number, z: number, upper = false): [number, number] {
  function block(cx: number, cz: number, w: number, d: number, a = 0) {
    const c = Math.cos(a),
      s = Math.sin(a);
    const u = (x - cx) * c - (z - cz) * s,
      v = (x - cx) * s + (z - cz) * c;
    const dx = w / 2 + 0.31 - Math.abs(u),
      dz = d / 2 + 0.31 - Math.abs(v);
    if (dx <= 0 || dz <= 0) return;
    if (dx < dz) {
      x += Math.sign(u || 1) * dx * c;
      z -= Math.sign(u || 1) * dx * s;
    } else {
      x += Math.sign(v || 1) * dz * s;
      z += Math.sign(v || 1) * dz * c;
    }
  }
  if (x < meadow.east + 3 && z > meadow.north - 3 && z < meadow.south + 3) {
    for (const fence of fences) {
      if (Math.abs(x - fence.x) > 5 || Math.abs(z - fence.z) > 5) continue;
      block(fence.x, fence.z, fence.vertical ? 0.21 : 8.2, fence.vertical ? 8.2 : 0.21);
    }
  }
  for (const h of villageBuildings) block(h.x, h.z, h.w, h.d, h.angle);
  if (z < -9 && Math.abs(x) < 9) {
    for (const s of [-1, 1]) {
      block(7.92 * s, -18, 0.23, 11);
      block(4.6 * s, -12.5, 6.8, 0.22);
      block(5 * s, -10.77, 6, 0.18);
    }
    block(0, -23.43, 16, 0.27);
    if (upper) {
      // The only way off the gallery is via the top of the stairwell.
      block(0, -12.53, 16, 0.24);
      block(5.72, -16.5, 0.16, 8);
      block(-5.3, -22.32, 4.34, 1.57);
      block(-3.7, -17.26, 4.95, 2.92);
      block(2.25, -14.4, 3.2, 1.45);
      block(-7.42, -17.55, 0.82, 4.5);
      return [x, z];
    }
    block(-3.25, -22.87, 3.4, 1.25);
    block(-6.1, -19.8, 2.3, 2.3);
    block(-6.58, -16.96, 1.5, 1.4);
    block(-3.65, -16.8, 3.25, 1.28);
    block(3, -17.3, 3.75, 2.15);
    block(5.72, -17.69, 0.12, 5.9);
    block(4.6, -20.5, 2.22, 0.14);
    block(3.45, -21.96, 0.12, 3);
  }
  return [x, z];
}

// Walkable trees use the same seeded coordinates for rendering and collisions.
// A five-metre grid also prevents doubled trunks and keeps clear sightlines.
export const forestSites: number[][] = [];
const cells = new Map<number, number[][]>();
const cell = (n: number) => Math.floor(n / 5);
export function nearbyForest(
  x: number,
  z: number,
  visit: (x: number, z: number, scale: number) => void,
) {
  for (let i = cell(x) - 1; i <= cell(x) + 1; i++)
    for (let j = cell(z) - 1; j <= cell(z) + 1; j++) {
      const entries = cells.get(i * 128 + j);
      if (entries) for (const [u, v, s] of entries) visit(u, v, s);
    }
}
function seedWoods() {
  let seed = 202612;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 7800; i++) {
    const x = i<2700?random()*298-149:random()*530-148,
      z = i<2700?random()*210-105:random()*294-147;
    if((i>=2700&&x<149&&Math.abs(z)<105)||keepOpen(x,z))continue;
    if (
      Math.hypot(x, z - 3) < 44 ||
      hilltop(x, z) ||
      lakeDistanceNorm(x, z) < 1.15 ||
      (z > 29 && z < 51 && Math.abs(x) < 36) ||
      (x > -120 && x < -39 && z > -67 && z < 69) ||
      (Math.abs(x) < 15 && Math.abs(z + 60) < 12) ||
      (Math.abs(x) < 6 && z > -50 && z < -32) ||
      (Math.abs(x - 70) < 7 && z > 48 && z < 73) ||
      (Math.abs(x - 81) < 9 && z > -18 && z < -5) ||
      (Math.abs(x - 81) < 10 && Math.abs(z + 29) < 16) ||
      Math.hypot(x - 70, z - 48) < 12 ||
      oldFoundations.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 46) ||
      nearbyPines.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 9) ||
      nearTrail(x, z, 3.85)
    )
      continue;
    let free = true;
    nearbyForest(x, z, (a, b) => {
      if ((x - a) ** 2 + (z - b) ** 2 < 10) free = false;
    });
    if (!free) continue;
    const key = cell(x) * 128 + cell(z);
    if (!cells.has(key)) cells.set(key, []);
    const site = [x, z, 0.68 + random() ** 2 * 0.97];
    cells.get(key)!.push(site);
    forestSites.push(site);
  }
}
seedWoods();
