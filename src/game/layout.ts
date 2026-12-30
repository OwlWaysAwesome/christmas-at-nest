import { keepOpen, routes } from '../../server/range.mjs';
import { streets, lots, meadow, lanes } from '../../server/valley.mjs';
import { shop } from '../../server/cafe.mjs';
import { MathUtils } from 'three';

// Coordinates are metres, with north along negative Z.
export const landmarks = {
  park: { x: -41, z: -28 },
  market: { x: 0, z: -44 },
  curling: { x: 68, z: -17 },
  bells: { x: 53, z: 37 },
  cafe: shop,
  cocoa: { x: 8, z: 1.1 },
  robin: { x: -15.4, z: -1.4 },
  toss: { x: 40, z: 34 },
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

export type WestShop = 'Bakery' | 'Post Office' | 'Bunny Hut';
export type CottageUse = CottageActivity | WestShop;
export function isSport(use: CottageUse): use is CottageActivity {
  return use === 'Bowling' || use === 'Archery' || use === 'Skiing';
}

type Building<Use extends CottageUse = CottageUse> = {
  name: string;
  activity: Use;
  doorLabel: string;
  x: number;
  z: number;
  angle: number;
  w: number;
  d: number;
  doorSide: -1 | 1;
};

export const cottages: Building<WestShop>[] = [
  {
    name: 'Bakery',
    activity: 'Bakery',
    doorLabel: 'Pick up warm cookies',
    x: -23,
    z: -10,
    angle: 0.44,
    w: 6.8,
    d: 5.2,
    doorSide: 1,
  },
  {
    name: 'Post Office',
    activity: 'Post Office',
    doorLabel: 'Collect a letter',
    x: -30,
    z: -2,
    angle: 0.74,
    w: 5.7,
    d: 5.1,
    doorSide: 1,
  },
  {
    name: 'Bunny Hut',
    activity: 'Bunny Hut',
    doorLabel: 'Take Pip for a walk',
    x: -36,
    z: 5,
    angle: 1.08,
    w: 6.2,
    d: 4.9,
    doorSide: -1,
  },
];

export const northstar: Building<CottageActivity>[] = [
  {
    name: 'Bowling Parlor',
    activity: 'Bowling',
    doorLabel: 'Enter Bowling Parlor',
    x: -53,
    z: -37,
    angle: 0.24,
    w: 9.4,
    d: 7.3,
    doorSide: 1,
  },
  {
    name: 'Archery Cabin',
    activity: 'Archery',
    doorLabel: 'Enter Archery Range',
    x: -41,
    z: -39,
    angle: 0,
    w: 9.2,
    d: 7.3,
    doorSide: 1,
  },
  {
    name: 'Alpine Ski Lodge',
    activity: 'Skiing',
    doorLabel: 'Step onto Ski Slope',
    x: -29,
    z: -37,
    angle: -0.24,
    w: 9.4,
    d: 7.3,
    doorSide: -1,
  },
];
export const villageBuildings = [...cottages, ...northstar];
// Both the service window and the front step are usable on West Lane.
export function shopAt({ x, z }: { x: number; z: number }) {
  return cottages.find((h) => {
    const dx = x - h.x,
      dz = z - h.z;
    const c = Math.cos(h.angle),
      s = Math.sin(h.angle);
    const front = dx * s + dz * c - h.d / 2;
    return front > 0 && front < 2.4 && Math.abs(dx * c - dz * s) < h.w / 2 - 0.28;
  });
}
export const summitPath = [
  [-14, -5],
  [-15, -11],
  [-16, -15],
  [-20, -18],
  [-26, -20],
  [-31, -23],
  [-35, -24],
  [-39, -26],
  [-41, -28],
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
// Flat snow under each full footprint, including steps and roof supports.
// The surrounding bank blends into the natural hills beyond the walkable apron.
type Pad = readonly [
  x: number,
  z: number,
  halfWidth: number,
  halfDepth: number,
  y: number,
  feather: number,
];
const { market, curling, bells, toss } = landmarks;
const pads: Pad[] = [
  [0, -17, 9, 9, 0, 3],
  [shop.x, shop.z, shop.halfWidth + 1, shop.halfDepth + 1.4, 0, 2.5],
  ...cottages.map(({ x, z }) => [x, z, 5, 5, 0.14, 3] as const),
  [-41, -35, 17.7, 10, 1.55, 3.8],
  [-30, -22.4, 2.6, 3.7, 1.55, 3.6],
  [market.x, market.z + 1, 10, 5, 2.65, 9],
  [curling.x, curling.z, 5, 11.5, 1.25, 6],
  [bells.x, bells.z + 1, 5.5, 5, 1.4, 6],
  [toss.x, toss.z - 2, 4, 5, 0.14, 4],
  [25.5, 37, 10, 7.5, 0.14, 3],
  [26, 25, 5, 4.8, 0.14, 2],
  [landmarks.swing.x, landmarks.swing.z, 2.1, 2, 0, 1.3],
  [landmarks.cocoa.x, landmarks.cocoa.z, 2.1, 1.7, 0, 1.4],
  [landmarks.robin.x, landmarks.robin.z, 1.5, 1.5, 0.08, 1.5],
  [-118, -7, 2.4, 3, 0.14, 3],
  [-118, 23, 2.4, 3, 0.14, 3],
];
export function settlementHeight(x: number, z: number, y: number) {
  if (x > 80 || z < -61 || z > 48 || x < -125) return y;
  // Blend overlapping shoulders without disturbing the neighbouring pad.
  let weight = 0,
    height = 0,
    natural = 1;
  for (const [cx, cz, w, d, level, shoulder] of pads) {
    const edge = Math.max(Math.abs(x - cx) - w, Math.abs(z - cz) - d);
    if (edge <= 0) return level;
    if (edge >= shoulder) continue;
    const t = MathUtils.smoothstep(edge, 0, shoulder);
    const influence = (1 - t) / t;
    height += level * influence;
    weight += influence;
    natural *= t;
  }
  return weight ? MathUtils.lerp(height / weight, y, natural) : y;
}
export const hilltop = (x: number, z: number) => x < -29 && x > -64 && z < -19 && z > -46;
export function cottageDoorPose(c: Building) {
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
  [7, -26.8, 1.04],
  [-36, -3, 0.9],
  [-42, 1, 1.18],
  [-31, -12, 1.17],
  [-17, -23, 0.89],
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
  [35, 29, 1.02],
  [34.8, 32.15, 0.76],
  [17, 33, 0.72],
  [-32, 24, 1.17],
  [-31, 19, 1.05],
  [-29, 16, 0.93],
  [-20, 16.8, 0.82],
  [-10.8, 25, 0.95],
  [-14, 27.7, 0.86],
  [-33, 28, 0.7],
  [-12, 34, 0.94],
  [12, 35, 0.76],
].filter(([x, z]) => lakeDistanceNorm(x, z) >= 1.12);
export const postSites = [
  [-4.8, -3.05],
  [-16.5, -6.65],
  [-23.4, -2.2],
  [-29.7, 3.2],
  [-26.3, 14.6],
  [-18.65, 11.6],
  [-7.7, 11.15],
  [12, 1.1],
  [21, 16],
];
// Walk around the lake, with a spur into each venue. Keep the rink,
// the stalls and the bonfire seating out of through traffic.
export const promenade = [
  [-45, 10],
  [-45, -8],
  [-41, -18],
  [-41, -28],
  [-29, -28],
  [-24, -31],
  [-13, -38],
  [0, -38],
  [11, -38],
  [20, -46],
  [37, -48],
  [54, -42],
  [65, -34],
  [77, -26],
  [78, -12],
  [74, -4],
  [68, 0],
  [61, 11],
  [54, 20],
  [51, 26],
  [61, 34],
  [60, 41],
  [53, 42],
  [39, 48],
  [19, 50],
  [0, 53],
  [-21, 51],
  [-36, 47],
  [-45, 46],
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
// The lower lane faces the bakery. End the spurs at the actual doors
// so rotated cottages and future edits retain their porch approaches.
export const meadowApproach = [
  [0, 5],
  [-4, 9],
  [-7, 13],
  [shop.x, 13],
  [-19, 13],
  [-25, 11],
  [-30, 11],
  [-37, 11],
  [-45, 10],
];
const westLane = [
  [0, -5],
  [-7, -5],
  [-14, -5],
  [-19, -4],
  [-24, 1],
  [-27, 6],
  [-30, 11],
];
function porches(houses: Building[], junctions: number[][]) {
  return houses.map((c, i) => {
    const p = cottageDoorPose(c);
    return [junctions[i], [p.porchX, p.porchZ], [p.doorX, p.doorZ]];
  });
}
export const outerTrails = [
  promenade,
  meadowApproach,
  [
    [-24, 29],
    [-32, 34],
    [-39, 34],
    [-45, 28],
  ],
  [
    [-16, -15],
    [-12, -21],
    [-11, -31],
    [-7, -38],
  ],
  [
    [9.7, -20],
    [12, -29],
    [11, -38],
  ],
  [
    [68, -9],
    [68, 0],
    [84, 0],
  ],
  [
    [54, 20],
    [43, 23],
    [33, 21],
    [26, 20],
    [21, 18],
  ],
  [
    [31, 22],
    [32, 26],
    [31, 30],
    [31, 34],
    [36, 35],
    [40, 35],
    [46, 40],
    [53, 42],
  ],
  [
    [53, 42],
    [70, 53],
  ],
  [
    [-62.5, -26],
    [-53, -28],
    [-41, -28],
  ],
  ...meadowRoads,
  ...routes,
];
export const trails = [
  ...outerTrails,
  [
    [0, -11],
    [0, -5],
    [0, 0],
    [0, 5],
    [0, 11],
    [0, 19],
    [0, 29],
    [0, 34],
  ],
  westLane,
  ...porches(cottages, westLane.slice(3, 6)),
  [
    [-14, -5],
    [-15, -0.4],
  ],
  [
    [shop.x, 13],
    [shop.x, shop.z + shop.halfDepth + 0.38],
  ],
  [
    [-7, 13],
    [-13, 17],
    [-17, 21],
    [-19, 26],
    [-24, 29],
  ],
  [
    [-25, 11],
    [-24, 16],
    [-24, 19],
  ],
  [
    [0, -5],
    [5, -6],
    [9.6, -8],
    [9.7, -20],
  ],
  [
    [0, 5],
    [6, 5],
    [10, 4],
    [14.5, 2.5],
  ],
  [
    [8, 4.5],
    [8, 2.1],
  ],
  [
    [0, 11],
    [7, 13],
    [12, 17],
    [16, 17],
    [20, 17],
    [21, 18],
    [22, 21],
  ],
  [
    [10, 4],
    [9, 9],
    [7, 13],
  ],
  [
    [0, -38],
    [0, -42],
  ],
  summitPath,
  ...porches(
    northstar,
    northstar.map((c) => [c.x, -28]),
  ),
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
export function resolveWalls(
  x: number,
  z: number,
  upper = false,
  passage = false,
): [number, number] {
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
  block(shop.x, shop.z, 2 * shop.halfWidth, 2 * shop.halfDepth);
  for (const h of villageBuildings) block(h.x, h.z, h.w, h.d, h.angle);
  for (const h of cottages) {
    if (Math.abs(x - h.x) > 7 || Math.abs(z - h.z) > 7) continue;
    const u = -1.45 * h.doorSide,
      v = h.d / 2 + 0.69;
    const c = Math.cos(h.angle),
      s = Math.sin(h.angle);
    block(
      h.x + u * c + v * s,
      h.z - u * s + v * c,
      h.activity === 'Bakery' ? 2.55 : 2,
      1.35,
      h.angle,
    );
  }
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
      block(-3.08, -21.74, 0.16, 3.24);
      block(-6.48, -20.34, 2.34, 0.56);
      if (!passage) block(-4.23, -20.24, 2.24, 0.51);
      block(-6.55, -21.94, 1.47, 2.09);
      block(0.98, -22.69, 3.62, 1);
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

// Keep the marked timber lots clear of the seeded forest and walking lanes.
export const timberFirs = [
  [-5.45, 1.75],
  [-4.2, 15.2],
  [-20, -15],
  [5.4, 9],
  [-4.3, 18.4],
  [-34, 17.3],
  [-33, -7.6],
  [-10.8, -11.7],
  [-21, -22.8],
  [-28.7, -15.6],
  [-24.4, -24.8],
  [-35, -15.3],
  [-38.5, -12.8],
  [-37, -18],
  [-51, -17.6],
  [-54, -20.5],
  [-58, -19.6],
  [-60.3, -32],
  [-49, -44],
  [-36, -42.9],
  [-39, 17],
  [-37, 21],
  [-30, 29],
  [-18, 32],
  [20.8, 27.8],
  [36.2, 25.6],
  [38, 19],
  [10, 11.7],
  [-8, 24.1],
  [-7.4, 19.5],
  [-17.8, -26.5],
  [-8.8, -28.6],
  [-15, -29],
  [4.5, -28.7],
  [-41, -4.65],
  [-42, 14.8],
  [-53, 68],
  [-68, 68],
  [-89, 68],
  [-109, 68],
  [-118, 1],
  [-118, 15],
  [13, -53],
  [60, -28],
  [64, 46],
  [46, 26],
  [-29, 51],
];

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
    const x = i < 2700 ? random() * 298 - 149 : random() * 530 - 148,
      z = i < 2700 ? random() * 210 - 105 : random() * 294 - 147;
    if ((i >= 2700 && x < 149 && Math.abs(z) < 105) || keepOpen(x, z)) continue;
    if (
      Math.hypot(x, z - 3) < 44 ||
      hilltop(x, z) ||
      lakeDistanceNorm(x, z) < 1.15 ||
      (z > 29 && z < 51 && Math.abs(x) < 36) ||
      (x > -120 && x < -39 && z > -67 && z < 69) ||
      (Math.abs(x - landmarks.market.x) < 14 && Math.abs(z - landmarks.market.z) < 14) ||
      (Math.abs(x - landmarks.curling.x) < 10 && Math.abs(z - landmarks.curling.z - 3) < 19) ||
      Math.hypot(x - landmarks.bells.x, z - landmarks.bells.z - 2) < 11 ||
      Math.hypot(x - landmarks.toss.x, z - landmarks.toss.z + 2) < 8 ||
      (x > 15 && x < 37 && z > 40 && z < 63) ||
      oldFoundations.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 46) ||
      timberFirs.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 10) ||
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
