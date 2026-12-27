import { itemRadius } from './plan.mjs';

// Metres, +X east and -Z north. The client, offline saves and live village share
// one plot layout. Even a rotated five-square house clears the lanes.
export const bounds = { west: -120, east: 106, north: -80, south: 75 };
export const meadow = { west: -112, east: -45, north: -16, south: 36 };
export const streets = [-16, -3, 10, 23, 36];
export const lots = streets.slice(1).flatMap((street, row) =>
  Array.from({ length: 6 }, (_, column) => ({
    x: -51 - 11 * column,
    z: street - 6.5,
    name: String.fromCharCode(65 + row) + (column + 1),
  })),
);
export function inMeadow(x, z) {
  return x >= meadow.west && x <= meadow.east && z >= meadow.north && z <= meadow.south;
}
export function lotAt(x, z) {
  if (inMeadow(x, z)) return lots.find((p) => Math.abs(p.x - x) < 5.2 && Math.abs(p.z - z) < 5.5);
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
    return lot && lot.x === x && lot.z === z ? '' : 'Choose a marked plot in Pine Meadow.';
  }
  if (inMeadow(x, z)) {
    const lot = lotAt(x, z);
    const radius = gardenRadius[kind] ?? 1.65;
    if (
      !lot ||
      Math.hypot(x - lot.x, z - lot.z) < 4.12 + radius ||
      streets.some((street) => Math.abs(z - street) < radius + 0.78) ||
      [meadow.west, -78.5, meadow.east].some((lane) => Math.abs(x - lane) < radius + 0.78)
    )
      return 'Leave the plot and lanes clear.';
  } else if (x < -55 || x > 47 || z < -38 || z > 43) {
    return 'Decorate the village or your garden in Pine Meadow.';
  }
  return '';
}
