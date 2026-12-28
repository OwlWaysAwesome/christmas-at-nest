import {
  mount,
  coversWall,
  sameSpot,
  decorSpots,
  pieceExtent,
  pieceFits,
  roomLimit,
  pitch,
  tileCenter,
} from '../../server/plan.mjs';
import { halfDepth, halfWidth } from './homestead';
import type { BuildRecord, RoomItem } from './net';

// The camera and pointer share the same coordinates as the saved floor plan.
export function floorBounds(home: BuildRecord) {
  if (!home.layout) return { x: 0, z: 0, width: 2 * halfWidth, depth: 2 * halfDepth };
  const cells = [...home.layout.tiles].flatMap((v, i) => (v === '.' ? [] : [tileCenter(i)]));
  const xs = cells.map((p) => p.x),
    zs = cells.map((p) => p.z);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    z: (Math.min(...zs) + Math.max(...zs)) / 2,
    width: Math.max(...xs) - Math.min(...xs) + pitch,
    depth: Math.max(...zs) - Math.min(...zs) + pitch,
  };
}

export function placementProblem(home: BuildRecord, item: RoomItem, skip?: number) {
  const items = home.room ?? [];
  if (items.length >= roomLimit && skip === undefined)
    return 'Room full. Recycle a piece to make space.';
  const { kind, x, z, yaw } = item;
  const layer = mount(kind);
  if (layer) {
    const found = decorSpots(home.layout, items, kind, skip).find((s) => sameSpot(s, item));
    if (found && (layer === 'surface' || Math.cos(found.yaw - yaw) > 0.99999)) return '';
    return layer === 'surface'
      ? 'Choose a free spot on a table, shelf or mantel'
      : 'Choose a free wall';
  }
  const half = pieceExtent(kind, yaw);
  if (home.layout) {
    if (!pieceFits(home.layout, item)) return 'Move clear of the wall or doorway';
  } else {
    if (Math.abs(x) > halfWidth - 0.15 - half.x || Math.abs(z) > halfDepth - 0.15 - half.z)
      return 'Keep the whole piece on the floor';
    if (Math.abs(x) < 1.08 + half.x * 0.75 && Math.abs(z) > 1.62 - half.z * 0.6)
      return 'Keep the door and fire clear';
  }
  for (let i = 0; i < items.length; i++) {
    const other = items[i];
    if (mount(other.kind) === 'wall' && coversWall(item, other, other.kind))
      return 'Leave space for the wall decoration';
    if (i === skip || mount(other.kind) || (other.kind === 'rug') !== (kind === 'rug')) continue;
    const dx = Math.abs(other.x - x),
      dz = Math.abs(other.z - z);
    const size = pieceExtent(other.kind, other.yaw);
    // Round pieces can nestle beside each other. Broad pieces need clearance at their corners.
    const round = half.x === half.z && size.x === size.z;
    if (
      round
        ? Math.hypot(dx, dz) < (half.x + size.x) * 0.87
        : dx < (half.x + size.x) * 0.96 && dz < (half.z + size.z) * 0.96
    )
      return 'Move away from the other piece';
  }
  return '';
}

// Probe in order of distance. A drag gets a small catchment so pieces don't
// teleport between rooms. A newly chosen item may start anywhere that fits.
const steps = Array.from({ length: 23 * 23 }, (_, i) => {
  const dx = (i % 23) - 11,
    dz = Math.floor(i / 23) - 11;
  return { dx, dz, d: dx * dx + dz * dz };
}).sort((a, b) => a.d - b.d);

export function nearestSpace(home: BuildRecord, item: RoomItem, skip?: number, initial = false) {
  const scale = initial ? 0.5 : 0.1;
  const test = { ...item };
  for (const { dx, dz, d } of steps) {
    if (!initial && d > 100) break;
    test.x = Math.round((item.x + dx * scale) * 10) / 10;
    test.z = Math.round((item.z + dz * scale) * 10) / 10;
    if (!placementProblem(home, test, skip)) return test;
  }
  return item;
}
