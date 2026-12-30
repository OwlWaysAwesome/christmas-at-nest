import * as T from 'three';

// Replace only touched metre squares with a fine grid. The edges interpolate
// the same triangles as the original terrain, including UVs and lamp spill.
export function powderField(
  parent: T.Group,
  chunks: T.Mesh[],
  cols: number,
  width: number,
  depth: number,
  stride: number,
) {
  const n = 18,
    row = n + 1,
    size = row * row,
    capacity = 96;
  const geo = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(capacity * size * 3), 3);
  const normals = new T.BufferAttribute(new Float32Array(capacity * size * 3), 3);
  const uv = new T.BufferAttribute(new Float32Array(capacity * size * 2), 2);
  const spill = new T.BufferAttribute(new Float32Array(capacity * size), 1);
  const indices = new T.BufferAttribute(new Uint16Array(capacity * n * n * 6), 1);
  geo
    .setAttribute('position', positions)
    .setAttribute('normal', normals)
    .setAttribute('uv', uv)
    .setAttribute('spill', spill)
    .setIndex(indices);
  const patch = new T.Mesh(geo, chunks[0].material);
  patch.name = 'Soft snow';
  patch.frustumCulled = false;
  patch.receiveShadow = true;
  parent.add(patch);
  const base = chunks[0].geometry.attributes;
  const dirX = Math.round(parent.position.x + base.position.getX(0)),
    dirZ = Math.round(base.position.getZ(0));
  const rest = new Float32Array(size * capacity),
    depths = new Float32Array(size * capacity);
  const slots = Array.from({ length: capacity }, (_, id) => ({
    id,
    x: 0,
    z: 0,
    life: 0,
    restore: () => {},
  }));
  const active = new Map<number, (typeof slots)[number]>();
  const key = (x: number, z: number) => x * 1024 + z;
  function remove(slot: (typeof slots)[number]) {
    slot.restore();
    indices.array.fill(0, slot.id * n * n * 6, (slot.id + 1) * n * n * 6);
    indices.needsUpdate = true;
    active.delete(key(slot.x, slot.z));
    slot.life = 0;
  }
  function subdivide(x: number, z: number) {
    const ix = x - dirX,
      iz = z - dirZ;
    if (ix < 0 || iz < 0 || ix >= stride - 1 || iz >= (chunks.length / cols) * depth) return;
    const slot = slots.reduce((a, b) => (a.life <= b.life ? a : b));
    if (slot.life) remove(slot);
    const source = chunks[Math.floor(iz / depth) * cols + Math.floor(ix / width)].geometry.index!;
    const offset = ((iz % depth) * width + (ix % width)) * 6;
    const original = source.array.slice(offset, offset + 6);
    source.array.fill(0, offset, offset + 6);
    source.needsUpdate = true;
    slot.restore = () => {
      source.array.set(original, offset);
      source.needsUpdate = true;
    };
    slot.x = x;
    slot.z = z;
    active.set(key(x, z), slot);
    const start = slot.id * size;
    let ptr = slot.id * n * n * 6;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const k = start + j * row + i,
          u = i / n,
          v = j / n;
        const a = iz * stride + ix;
        const sample = (attr: T.BufferAttribute | T.InterleavedBufferAttribute, c: number) => {
          const h = attr.getComponent(a, c),
            r = attr.getComponent(a + 1, c),
            b = attr.getComponent(a + stride, c),
            d = attr.getComponent(a + stride + 1, c);
          return u + v < 1
            ? h + (r - h) * u + (b - h) * v
            : d + (r - d) * (1 - v) + (b - d) * (1 - u);
        };
        rest[k] = sample(base.position, 1);
        depths[k] = 0;
        positions.setXYZ(k, x - parent.position.x + u, rest[k], z + v);
        uv.setXY(k, sample(base.uv, 0), sample(base.uv, 1));
        spill.setX(k, sample(base.spill, 0));
        if (i < n && j < n) {
          indices.array.set([k, k + row, k + 1, k + 1, k + row, k + row + 1], ptr);
          ptr += 6;
        }
      }
    uv.needsUpdate = spill.needsUpdate = indices.needsUpdate = true;
    return slot;
  }
  let dirty = false,
    elapsed = 0,
    foot = 1;
  function dent(x: number, z: number, angle: number, w: number, l: number, d: number) {
    const s = Math.sin(angle),
      c = Math.cos(angle),
      r = Math.max(w, l) * 1.32;
    for (let a = Math.floor(x - r); a <= x + r; a++)
      for (let b = Math.floor(z - r); b <= z + r; b++) {
        const slot = active.get(key(a, b)) ?? subdivide(a, b);
        if (!slot) continue;
        slot.life = 26;
        for (let j = 0; j <= n; j++)
          for (let i = 0; i <= n; i++) {
            const dx = a + i / n - x,
              dz = b + j / n - z;
            const f = ((dx * c - dz * s) / w) ** 2 + ((dx * s + dz * c) / l) ** 2;
            if (f > 1.65) continue;
            const k = slot.id * size + j * row + i;
            const h = f < 1 ? d * (1 - f * f) : -0.024 * Math.sin((f - 1) * 4.83);
            depths[k] = depths[k] > 0 || h > 0 ? Math.max(depths[k], h) : Math.min(depths[k], h);
          }
      }
    dirty = true;
  }
  function update(dt: number) {
    elapsed += dt;
    if (!dirty && elapsed < 0.16) return;
    const fill = Math.exp(-elapsed * 0.12);
    for (const slot of active.values()) {
      slot.life -= elapsed;
      if (slot.life <= 0) {
        remove(slot);
        continue;
      }
      const start = slot.id * size;
      for (let k = start; k < start + size; k++) {
        const h = depths[k] * fill;
        depths[k] = h;
        positions.setY(k, rest[k] - h);
      }
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const k = start + j * row + i;
          const dx =
            ((positions.getY(i ? k - 1 : k) - positions.getY(i < n ? k + 1 : k)) * n) /
            (i && i < n ? 2 : 1);
          const dz =
            ((positions.getY(j ? k - row : k) - positions.getY(j < n ? k + row : k)) * n) /
            (j && j < n ? 2 : 1);
          const len = Math.hypot(dx, 1, dz);
          normals.setXYZ(k, dx / len, 1 / len, dz / len);
        }
    }
    patch.visible = active.size > 0;
    if (patch.visible) positions.needsUpdate = normals.needsUpdate = true;
    elapsed = 0;
    dirty = false;
  }
  patch.visible = false;
  return {
    dent,
    update,
    stamp(x: number, z: number, yaw: number) {
      foot *= -1;
      dent(
        x + Math.cos(yaw) * foot * 0.124,
        z - Math.sin(yaw) * foot * 0.124,
        yaw + foot * 0.1,
        0.117,
        0.204,
        0.122,
      );
    },
    get count() {
      return active.size;
    },
    clear() {
      for (const slot of active.values()) remove(slot);
      patch.visible = false;
    },
    dispose() {
      geo.dispose();
    },
  };
}
