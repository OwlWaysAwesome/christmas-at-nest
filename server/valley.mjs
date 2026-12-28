import { itemRadius } from './plan.mjs';

// Metres, +X east and -Z north. The client, offline saves and live village share
// one plot layout. Even a rotated seven-square house clears the lanes.
export const bounds = { west: -120, east: 346, north: -125, south: 110 };
export const meadow = { west: -115, east: -45, north: -62, south: 64 };
export const streets = Array.from({ length: 8 }, (_, i) => meadow.north + 18 * i);
export const lanes = [meadow.west, -80, -62.5, meadow.east];
export const lots = streets
  .slice(1)
  .flatMap((street, row) =>
    Array.from({ length: 4 }, (_, column) => ({
      x: -53.75 - 17.5 * column,
      z: street - 9,
      name: String.fromCharCode(65 + row) + (column + 1),
    })).filter((p) => p.z >= -8 || p.x < (row === 0 ? -80 : -65)),
  );
export function inMeadow(x, z) {
  return (
    x >= meadow.west &&
    x <= meadow.east &&
    z >= meadow.north &&
    z <= meadow.south &&
    (z >= -8 || x <= (z < -44 ? -80 : -62.5))
  );
}
export function lotAt(x, z) {
  if (inMeadow(x, z)) return lots.find((p) => Math.abs(p.x - x) < 8.7 && Math.abs(p.z - z) < 8.95);
}
const gardenRadius = {
  ...itemRadius,
  tree_pine: 1.15,
  snowman: 0.72,
  arch: 1.65,
  lantern_post: 0.42,
  campfire: 1.05,
  fence: 0.55,
};
export function siteError(kind, x, z, previous) {
  // Existing cottages can still be furnished, renamed and renovated in place.
  if (previous && previous.kind === kind && previous.x === x && previous.z === z) return '';
  if (kind.startsWith('house_')) {
    const lot = lotAt(x, z);
    return lot && lot.x === x && lot.z === z ? '' : 'Pick a plot in Homes.';
  }
  if (inMeadow(x, z)) {
    const lot = lotAt(x, z);
    const radius = gardenRadius[kind] ?? 1.65;
    if (
      !lot ||
      Math.hypot(x - lot.x, z - lot.z) < 7.43 + radius ||
      streets.some((street) => Math.abs(z - street) < radius + 0.78) ||
      lanes.some((lane) => Math.abs(x - lane) < radius + 0.78)
    )
      return 'Leave the plot and lanes clear.';
  } else if (x < -55 || x > 47 || z < -38 || z > 43) {
    return 'Build in Village or Homes.';
  } else {
    const r = gardenRadius[kind] ?? 1.65;
    if (x > 16 - r && x < 35.5 + r && z > 34.5 - r && z < 43.5 + r)
      return 'Leave the playground clear.';
  }
  return '';
}
