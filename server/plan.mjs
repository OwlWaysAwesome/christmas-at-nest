// A plan uses five rows of floors and two banks of shared edges.
// Tiles: . snow, f floor, n/s roof ridges along Z/X. Edges: . open, w wall, d door, p pane.
export const size = 5,
  pitch = 1.25;
export const blankPlan = () => ({ tiles: '.'.repeat(25), edges: '.'.repeat(60) });
export const tileAt = (x, z) => (x < 0 || z < 0 || x >= size || z >= size ? -1 : z * size + x);
export const tileCenter = (i) => ({ x: ((i % 5) - 2) * pitch, z: (Math.floor(i / 5) - 2) * pitch });
export const hasFloor = (plan, i) => i >= 0 && i < 25 && plan.tiles[i] !== '.';
export const floorAt = (plan, x, z) =>
  hasFloor(plan, tileAt(Math.floor(x / pitch + 2.5), Math.floor(z / pitch + 2.5)));
export const seams = Array.from({ length: 60 }, (_, i) => {
  const vertical = i >= 30,
    k = i % 30;
  const col = k % (vertical ? 6 : 5),
    row = Math.floor(k / (vertical ? 6 : 5));
  const a = tileAt(col - (vertical ? 1 : 0), row - (vertical ? 0 : 1)),
    b = tileAt(col, row);
  return {
    i,
    vertical,
    col,
    row,
    a,
    b,
    x: (col - (vertical ? 2.5 : 2)) * pitch,
    z: (row - (vertical ? 2 : 2.5)) * pitch,
  };
});
export const borders = (i) => seams.filter((e) => e.a === i || e.b === i);
export const outer = (plan, e) => hasFloor(plan, e.a) !== hasFloor(plan, e.b);
// Treat a walled courtyard differently from the snow around the plot.
function flood(start, pass) {
  const seen = new Set(start);
  for (const tile of seen)
    for (const e of borders(tile)) {
      const next = tile === e.a ? e.b : e.a;
      if (next >= 0 && !seen.has(next) && pass(e, next)) seen.add(next);
    }
  return seen;
}
function exterior(plan) {
  const outside = flood([-1], (_, next) => !hasFloor(plan, next));
  return seams.filter(
    (e) =>
      outer(plan, e) && (outside.has(e.a) || outside.has(e.b)) && '.d'.includes(plan.edges[e.i]),
  );
}
export function entrance(plan) {
  // Prefer the south face for the address plate, then any other exterior door.
  const candidates = exterior(plan);
  const score = (e) =>
    (plan.edges[e.i] === 'd' ? 20 : 0) +
    (!e.vertical && hasFloor(plan, e.a) ? 5 : 0) -
    Math.hypot(e.x, e.z);
  const e = candidates.sort((a, b) => score(b) - score(a))[0];
  if (!e) return { x: 0, z: 3.1, yaw: 0, index: -1 };
  return {
    x: e.x,
    z: e.z,
    yaw: (e.vertical ? Math.PI / 2 : 0) + (hasFloor(plan, e.a) ? 0 : Math.PI),
    index: e.i,
  };
}
export function timber(plan) {
  const floors = plan.tiles.replaceAll('.', '').length,
    roofs = plan.tiles.replace(/[.f]/g, '').length;
  const edges = plan.edges.replaceAll('.', '').length;
  return Math.ceil((floors * 2 + edges * 2 + roofs) / 15);
}
export function furnitureFits(plan, x, z, r) {
  if (!floorAt(plan, x, z)) return false;
  for (const e of seams) {
    const edge = plan.edges[e.i];
    if (edge === '.' && !outer(plan, e)) continue;
    const dx = Math.abs(e.x - x),
      dz = Math.abs(e.z - z);
    const gap = Math.hypot(Math.max(0, (e.vertical ? dz : dx) - pitch / 2), e.vertical ? dx : dz);
    if (gap < r + (edge === 'd' ? 0.38 : 0.07)) return false;
  }
  return true;
}
export const itemRadius = {
  bench: 0.75,
  armchair: 0.72,
  stool: 0.43,
  table: 0.78,
  bookcase: 0.68,
  presents: 0.7,
  tree_festive: 1.05,
};
export function planError(p, room = []) {
  if (
    !p ||
    typeof p.tiles !== 'string' ||
    typeof p.edges !== 'string' ||
    p.tiles.length !== 25 ||
    p.edges.length !== 60 ||
    /[^.fns]/.test(p.tiles) ||
    /[^.wdp]/.test(p.edges)
  )
    return 'Invalid floor plan';
  const tiles = Array.from({ length: 25 }, (_, i) => i).filter((i) => hasFloor(p, i));
  if (!tiles.length) return 'Add a floor tile to begin';
  for (const e of seams)
    if (p.edges[e.i] !== '.' && !hasFloor(p, e.a) && !hasFloor(p, e.b))
      return 'Place walls beside a floor';
  // First check physical continuity, then that all rooms can be entered from outside.
  if (flood([tiles[0]], (_, next) => hasFloor(p, next)).size !== tiles.length)
    return 'Connect the floor tiles along an edge';
  if (!exterior(p).length) return 'Add a door to an outside wall';
  const accessible = flood([-1], (e) => '.d'.includes(p.edges[e.i]));
  if (tiles.some((i) => !accessible.has(i))) return 'Add a door to the sealed room';
  if (room.some((o) => !furnitureFits(p, o.x, o.z, itemRadius[o.kind] ?? 0.65)))
    return 'Move furniture clear of the new walls and floor edges';
  return '';
}
