// Tiles and two banks of shared seams, horizontal first.
export const timberPerFir = 6;
export const size = 7,
  pitch = 1.5,
  halfSpan = (size * pitch) / 2,
  roomLimit = 48;
const mid = (size - 1) / 2,
  bank = size * (size + 1);
export const blankPlan = () => ({ tiles: '.'.repeat(size * size), edges: '.'.repeat(bank * 2) });
export const tileAt = (x, z) => (x < 0 || z < 0 || x >= size || z >= size ? -1 : z * size + x);
export const tileCenter = (i) => ({
  x: ((i % size) - mid) * pitch,
  z: (Math.floor(i / size) - mid) * pitch,
});
export const hasFloor = (plan, i) => i >= 0 && i < size * size && plan.tiles[i] !== '.';
export const floorAt = (plan, x, z) =>
  hasFloor(plan, tileAt(Math.floor((x + halfSpan) / pitch), Math.floor((z + halfSpan) / pitch)));
export const seams = Array.from({ length: bank * 2 }, (_, i) => {
  const vertical = i >= bank,
    k = i % bank,
    stride = vertical ? size + 1 : size;
  const col = k % stride,
    row = Math.floor(k / stride);
  return {
    i,
    vertical,
    row,
    col,
    a: tileAt(col - Number(vertical), row - Number(!vertical)),
    b: tileAt(col, row),
    x: (col - mid - Number(vertical) / 2) * pitch,
    z: (row - mid - Number(!vertical) / 2) * pitch,
  };
});
export function migratePlan(plan) {
  if (
    typeof plan?.tiles !== 'string' ||
    typeof plan.edges !== 'string' ||
    plan.tiles.length !== 25 ||
    plan.edges.length !== 60
  )
    return plan;
  const pad = (size - 5) / 2;
  const tiles = blankPlan().tiles.split('');
  for (let i = 0; i < 25; i++)
    tiles[tileAt((i % 5) + pad, Math.floor(i / 5) + pad)] = plan.tiles[i];
  const edges = seams.map(({ vertical, row, col }) => {
    const x = col - pad,
      z = row - pad,
      width = vertical ? 6 : 5;
    return x < 0 || z < 0 || x >= width || z >= 11 - width
      ? '.'
      : plan.edges[(vertical ? 30 : 0) + z * width + x];
  });
  return { tiles: tiles.join(''), edges: edges.join('') };
}
export function migrateBuild(build) {
  if (!build) return build;
  const layout = migratePlan(build.layout);
  if (layout === build.layout) return build;
  // Keep each piece on its original tile, including off-centre furniture.
  return {
    ...build,
    layout,
    room: Array.isArray(build.room)
      ? build.room.map((v) =>
          Number.isFinite(v?.x) && Number.isFinite(v?.z)
            ? { ...v, x: (v.x * pitch) / 1.25, z: (v.z * pitch) / 1.25 }
            : v,
        )
      : build.room,
  };
}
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
// Exterior choices follow the structure when a home moves or is remodelled.
// An unsupported feature stays dormant until that part of the house returns.
export function exteriorTargets(plan) {
  if (!plan) return { lights: true, garlands: 6, wreath: true };
  return {
    lights: /[ns]/.test(plan.tiles),
    garlands: seams.filter((e) => outer(plan, e) && plan.edges[e.i] === 'p').length,
    wreath: plan.edges[entrance(plan).index] === 'd',
  };
}

export function validExterior(value) {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 4 &&
    ['classic', 'gold', 'frost'].includes(value.style) &&
    ['lights', 'garlands', 'wreath'].every((key) => typeof value[key] === 'boolean')
  );
}

export function exteriorOf(build) {
  return (
    build.exterior ?? { lights: false, garlands: false, wreath: !build.layout, style: 'classic' }
  );
}

export function timber(plan) {
  const floors = plan.tiles.replaceAll('.', '').length,
    roofs = plan.tiles.replace(/[.f]/g, '').length;
  const edges = plan.edges.replaceAll('.', '').length;
  return Math.ceil((floors * 2 + edges * 2 + roofs) / 19);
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
// Mounts are derived from the plan and the saved position. Old rooms and
// multiplayer updates can keep the same four fields per piece.
const mounts = new Map([
  ...['fairy_lights', 'garland'].map((k) => [k, 'trim']),
  ...['wreath', 'stockings', 'paper_star', 'wall_shelf'].map((k) => [k, 'wall']),
  ...['mini_tree', 'snow_globe', 'ginger_house', 'candles', 'cocoa', 'nutcracker'].map((k) => [
    k,
    'surface',
  ]),
]);
export const mount = (kind) => mounts.get(kind);

export const itemRadius = {
  ...Object.fromEntries([...mounts.keys()].map((kind) => [kind, 0])),
  fireplace: 0.83,
  couch: 0.91,
  rug: 0,
  dining: 0.96,
  bed: 1.08,
  lamp: 0.3,
  painting: 0.24,
  bench: 0.75,
  armchair: 0.72,
  stool: 0.43,
  table: 0.78,
  bookcase: 0.68,
  presents: 0.7,
  tree_festive: 1.05,
};
// Half sizes in the furniture's own axes. A shelf or hearth can sit flush
// against a wall without reserving a circle as deep as it is wide.
const shapes = {
  couch: [0.97, 0.54],
  bed: [0.68, 1.09],
  fireplace: [0.85, 0.38],
  bookcase: [0.62, 0.25],
  painting: [0.58, 0.09],
  dining: [0.91, 0.46],
  rug: [1.25, 0.78],
};
export function pieceExtent(kind, yaw = 0) {
  const dims = shapes[kind];
  if (!dims) return { x: itemRadius[kind] ?? 0.65, z: itemRadius[kind] ?? 0.65 };
  const c = Math.abs(Math.cos(yaw)),
    s = Math.abs(Math.sin(yaw));
  return { x: dims[0] * c + dims[1] * s, z: dims[1] * c + dims[0] * s };
}
export function pieceFits(plan, item) {
  const { x, z, kind, yaw } = item;
  if (!shapes[kind]) return furnitureFits(plan, x, z, itemRadius[kind] ?? 0.65);
  if (!floorAt(plan, x, z)) return false;
  const half = pieceExtent(kind, yaw);
  for (const e of seams) {
    const edge = plan.edges[e.i];
    if (edge === '.' && !outer(plan, e)) continue;
    const pad = kind === 'rug' ? 0.03 : edge === 'd' ? 0.38 : 0.085;
    if (
      Math.abs(x - e.x) < half.x + pad + (e.vertical ? 0 : pitch / 2) &&
      Math.abs(z - e.z) < half.z + pad + (e.vertical ? pitch / 2 : 0)
    )
      return false;
  }
  return true;
}
// Height, depth from the origin, then lateral positions on each usable surface.
// Keep the centre of the dining runner and the two cocoa cups clear.
const surfaces = new Map([
  ['dining', [0.893, 0, -0.7, 0.7]],
  ['table', [0.678, 0, -0.43, 0.43]],
  ['bookcase', [1.765, 0, -0.37, 0, 0.37]],
  ['fireplace', [1.373, 0, -0.51, 0, 0.51]],
  ['wall_shelf', [1.36, 0.196, -0.385, 0, 0.385]],
]);
function shelfSpots({ kind, x, z, yaw = 0 }, parent) {
  const dims = surfaces.get(kind);
  if (!dims) return [];
  const [y, depth, ...row] = dims;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return row.map((dx) => ({
    x: x + dx * c + depth * s,
    z: z - dx * s + depth * c,
    y,
    yaw,
    parent,
    face: kind === 'wall_shelf' ? yaw : undefined,
  }));
}
export const sameSpot = (a, b) => Math.abs(a.x - b.x) < 0.002 && Math.abs(a.z - b.z) < 0.002;
function surfaceSpots(plan, room) {
  const spots = room.flatMap(shelfSpots);
  // The original cabins have a built-in mantel.
  if (!plan)
    for (const x of [-0.66, 0, 0.66]) spots.push({ x, y: 1.355, z: -2.37, yaw: 0, parent: -1 });
  return spots;
}
export function itemHeight(plan, room, item) {
  const layer = mount(item.kind);
  if (layer === 'surface') return surfaceSpots(plan, room).find((s) => sameSpot(s, item))?.y ?? 0;
  if (layer === 'trim') return 2.26;
  if (layer === 'wall') return item.kind === 'wall_shelf' ? 1.31 : 1.48;
  return 0.028;
}
function wallSpots(plan, kind) {
  const trim = mount(kind) === 'trim';
  const y = itemHeight(plan, [], { kind });
  const spots = [];
  const add = (x, z, yaw) => spots.push({ x, z, yaw, y, face: yaw });
  if (!plan) {
    // Avoid the door, windows and stone chimney in the three original homes.
    for (const side of [-1, 1]) {
      for (const z of [-1.65, 1.65]) add(side * 3.06, z, (-side * Math.PI) / 2);
      if (trim) {
        add(side * 3.06, 0, (-side * Math.PI) / 2);
        for (const z of [-2.66, 2.66]) add(side * 1.96, z, z > 0 ? Math.PI : 0);
      }
    }
    if (trim) add(0, -2.66, 0);
    return spots;
  }
  for (const edge of seams) {
    const type = plan.edges[edge.i];
    if (type !== 'w' && !(trim && type === 'p')) continue;
    // Interior partitions can carry a piece on either face.
    for (const side of [-1, 1]) {
      if (!hasFloor(plan, side === 1 ? edge.b : edge.a)) continue;
      const nx = edge.vertical ? side : 0,
        nz = edge.vertical ? 0 : side;
      add(edge.x + nx * 0.14, edge.z + nz * 0.14, Math.atan2(nx, nz));
    }
  }
  return spots;
}
// A wall shelf needs room for its brackets and anything sitting on it.
// Flat hangings only reserve the shallow strip directly against the wall.
const tallPieces = new Set(['bookcase', 'fireplace', 'painting', 'lamp', 'tree_festive']);
export function coversWall(furniture, spot, kind) {
  if (!tallPieces.has(furniture.kind)) return false;
  const half = pieceExtent(furniture.kind, furniture.yaw);
  const depth = kind === 'wall_shelf' ? 0.416 : 0.13;
  const width = kind === 'wall_shelf' ? 0.63 : 0.45;
  const vertical = Math.abs(Math.sin(spot.yaw)) > 0.5;
  return (
    Math.abs(furniture.x - spot.x) < half.x + (vertical ? depth : width) &&
    Math.abs(furniture.z - spot.z) < half.z + (vertical ? width : depth)
  );
}
export function decorSpots(plan, room, kind, skip) {
  const layer = mount(kind);
  if (!layer) return [];
  const candidates = layer === 'surface' ? surfaceSpots(plan, room) : wallSpots(plan, kind);
  return candidates.filter(
    (s) =>
      !room.some(
        (o, i) =>
          i !== skip &&
          ((mount(o.kind) === layer && sameSpot(s, o)) ||
            (layer === 'wall' && coversWall(o, s, kind))),
      ),
  );
}
export function decorError(plan, room = []) {
  for (const [index, item] of room.entries()) {
    const layer = mount(item.kind);
    if (!layer) continue;
    if (
      !decorSpots(plan, room, item.kind, index).some(
        (s) => sameSpot(s, item) && (layer === 'surface' || Math.cos(s.yaw - item.yaw) > 0.99999),
      )
    )
      return layer === 'surface'
        ? 'Choose a free spot on a table, shelf or mantel'
        : 'Move the hanging decorations to a free wall';
  }
  return '';
}
// Move, rotate or recycle the ornaments resting on this exact piece of furniture.
export function editPiece(room, index, next) {
  const after = room.slice();
  if (index === undefined) return [...after, next];
  const old = room[index];
  const from = shelfSpots(old, index);
  const to = next ? shelfSpots(next, index) : [];
  if (from.length)
    room.forEach((o, i) => {
      if (mount(o.kind) !== 'surface') return;
      const slot = from.findIndex((s) => sameSpot(s, o));
      if (slot < 0) return;
      const dest = to[slot];
      after[i] = dest
        ? { ...o, x: dest.x, z: dest.z, yaw: o.yaw + (next.yaw - old.yaw) }
        : undefined;
    });
  after[index] = next;
  return after.filter(Boolean);
}

export function planError(p, room = []) {
  if (
    !p ||
    typeof p.tiles !== 'string' ||
    typeof p.edges !== 'string' ||
    p.tiles.length !== size * size ||
    p.edges.length !== bank * 2 ||
    /[^.fns]/.test(p.tiles) ||
    /[^.wdp]/.test(p.edges)
  )
    return 'Invalid floor plan';
  const tiles = Array.from({ length: size * size }, (_, i) => i).filter((i) => hasFloor(p, i));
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
  if (room.length > roomLimit) return 'Room full';
  // Also accept previously saved placements that used the circular check.
  if (
    room.some(
      (o) =>
        !mount(o.kind) &&
        !pieceFits(p, o) &&
        !furnitureFits(p, o.x, o.z, itemRadius[o.kind] ?? 0.65),
    )
  )
    return 'Move furniture clear of the new walls and floor edges';
  return decorError(p, room);
}
