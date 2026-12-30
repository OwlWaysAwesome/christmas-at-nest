// Distances along a rounded rectangular railway, clockwise from the south-west straight.
const r = 24,
  w = 175,
  h = 125,
  q = (Math.PI * r) / 2;
export const circuit = 2 * (w + h) + 4 * q;
export const stations = [
  { name: 'Train Station', x: 136, z: 75, d: 11 },
  { name: 'Snow Fort', x: 242, z: 75, d: 117 },
  { name: 'Sled Hill', x: 282, z: -98, d: w + h + q * 2 + 18 },
  { name: 'Fishing Lake', x: 145, z: -98, d: w + h + q * 2 + 155 },
];
export const leg = 24000,
  dwell = 9500;
export const mod = (x, n) => ((x % n) + n) % n;
export function trainAt(id, now) {
  const k = Math.floor(now / leg),
    t = mod(now, leg);
  const stop = mod(k + id, 4),
    next = (stop + 1) % 4;
  const u = Math.max(0, (t - dwell) / (leg - dwell)),
    f = u * u * (3 - 2 * u);
  return {
    stop,
    next,
    waiting: t < dwell,
    ms: t < dwell ? dwell - t : leg - t,
    d: stations[stop].d + f * mod(stations[next].d - stations[stop].d, circuit),
  };
}
export function railPoint(distance) {
  let d = mod(distance, circuit);
  const arc = (x, z, angle) => ({
    x: x + r * Math.sin(angle),
    z: z + r * Math.cos(angle),
    yaw: Math.PI / 2 + angle,
  });
  if (d < w) return { x: 125 + d, z: 75, yaw: Math.PI / 2 };
  if ((d -= w) < q) return arc(300, 51, d / r);
  if ((d -= q) < h) return { x: 324, z: 51 - d, yaw: Math.PI };
  if ((d -= h) < q) return arc(300, -74, Math.PI / 2 + d / r);
  if ((d -= q) < w) return { x: 300 - d, z: -98, yaw: -Math.PI / 2 };
  if ((d -= w) < q) return arc(125, -74, Math.PI + d / r);
  if ((d -= q) < h) return { x: 101, z: -74 + d, yaw: 0 };
  return arc(125, 51, 1.5 * Math.PI + (d - h) / r);
}
export function railDistance(x, z) {
  const u = Math.abs(x - 212.5) - w / 2,
    v = Math.abs(z + 11.5) - h / 2;
  return Math.abs(Math.hypot(Math.max(0, u), Math.max(0, v)) + Math.min(Math.max(u, v), 0) - r);
}
export const runX = (z) =>
  282 +
  6 *
    Math.sin(((z + 69) * Math.PI) / 55) *
    Math.sin(Math.PI * Math.max(0, Math.min(1, (z + 69) / 118)));

// Organic ice fishing spots spread naturally across Fishing Lake.
export const holes = [
  [145, -43],
  [134, -51],
  [157, -53],
];

export const fort = { x: 229, z: 27 };
export const inFort = (x, z) => Math.abs(x - fort.x) < 21 && Math.abs(z - fort.z) < 17;

// Clean, intuitive trails linking the Village to Train Station, Fishing Lake, Snow Fort, and Sled Hill.
export const routes = [
  [
    [70, 53],
    [84, 67],
    [92, 67],
    [99, 71],
    [103, 70.65],
    [107.11, 67],
    [113, 62],
    [120, 63],
    [136, 69],
    [169, 65],
    [210, 65],
    [242, 69],
    [282, 59],
  ],
  [
    [136, 69],
    [132, 36],
    [152, 11],
    [146, -18],
    [145, -31],
  ],
  [
    [149.9, -57],
    [150.5, -64],
    [145, -92],
    [181, -89],
    [240, -89],
    [282, -92],
    [282, -90],
  ],
  [
    [152, 11],
    [186, 16],
    [208, 22],
    [218, 27],
  ],
  [
    [229, 44],
    [242, 69],
  ],
  [
    [249, 27],
    [262, 38],
    [282, 53],
  ],
  [
    [84, 0],
    [116, 0],
    [132, 6],
    [152, 11],
  ],
];

export function keepOpen(x, z) {
  if (x < 93) return false;
  return (
    railDistance(x, z) < 8 ||
    Math.hypot(x - 145, z + 46) < 27 ||
    (Math.abs(x - runX(z)) < 16 && z >= -86 && z < 65) ||
    (Math.abs(x - 229) < 27 && Math.abs(z - 27) < 23) ||
    stations.some((s) => Math.hypot(x - s.x, z - s.z) < 16)
  );
}
