import * as T from 'three';
import { mesh, type Palette } from '../world/timber';
import type { Exterior } from '../../server/plan.mjs';

const fir = new T.MeshStandardMaterial({ color: '#0c5e42', roughness: 0.8 });
const tips = new T.MeshStandardMaterial({ color: '#28a46a' });
const cord = new T.MeshStandardMaterial({ color: '#322b25' });
const bauble = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.38 });
const bulb = (r: number, g: number, b: number) =>
  new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
const warm = bulb(5.4, 2.36, 0.55),
  pearl = bulb(3.1, 3.1, 2.3);
const schemes = {
  classic: {
    ribbon: bauble('#eb1237'),
    bulbs: [warm, bulb(4.3, 0.09, 0.15), warm, bulb(0.1, 2.8, 1.14)],
  },
  gold: { ribbon: bauble('#ffac29'), bulbs: [warm, bulb(5.2, 1.42, 0.19), pearl, warm] },
  frost: {
    ribbon: bauble('#48bbff'),
    bulbs: [pearl, bulb(0.2, 1.28, 4), pearl, bulb(0.42, 2.6, 3.5)],
  },
};
const leaf = new T.IcosahedronGeometry(1, 0);
const bead = new T.SphereGeometry(1, 8, 5);
const line = new T.CylinderGeometry(1, 1, 1, 5);
const up = new T.Vector3(0, 1, 0);
function join(group: T.Group, mat: T.Material, a: T.Vector3, b: T.Vector3, width: number) {
  const delta = b.clone().sub(a);
  const stem = mesh(group, line, mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  stem.scale.set(width, delta.length(), width);
  stem.quaternion.setFromUnitVectors(up, delta.normalize());
}

// Work in each roof wing's local axes. The bulb drops stay vertical even on
// steep gables. Everything here gets batched with its supporting roof or wall.
export function roofLights(
  group: T.Group,
  style: Exterior['style'],
  run: number,
  span: number,
  rise: number,
  legacy: boolean,
  distant = false,
) {
  const { bulbs } = schemes[style];
  const slope = Math.atan2(rise, run);
  const extension = legacy ? 0.545 : 0.23;
  const end = span + (legacy && !distant ? 0.745 : 0.267);
  const edge = run + Math.cos(slope) * extension;
  const bottom = -Math.sin(slope) * extension;
  function strand(start: T.Vector3, finish: T.Vector3, eave: boolean) {
    const length = start.distanceTo(finish);
    const count = Math.max(2, Math.ceil(length / (distant ? 0.48 : 0.265)));
    // Eaves sag in short spans between clips. Gables follow the fascia.
    const spans = Math.max(1, Math.round(length / 1.46));
    const sample = (u: number) => {
      const p = start.clone().lerp(finish, u);
      const t = (u * spans) % 1;
      p.y -= (legacy && !distant ? 0.091 : 0.026) + (eave ? 0.235 : 0.068) * t * (1 - t);
      return p;
    };
    let prior = sample(0);
    for (let i = 0; i < count; i++) {
      const p = sample((i + 0.5) / count),
        next = sample((i + 1) / count);
      const drop = distant ? 0.058 : i % 2 ? 0.09 : 0.056;
      if (!distant) {
        join(group, cord, prior, next, 0.012);
        mesh(group, leaf, cord, p.x, p.y - drop / 2, p.z).scale.set(0.023, drop * 0.65, 0.023);
      }
      const r = distant ? 0.077 : 0.057;
      mesh(group, distant ? leaf : bead, bulbs[i % bulbs.length], p.x, p.y - drop, p.z).scale.set(
        r,
        r * 1.29,
        r,
      );
      prior = next;
    }
  }
  for (const s of [-1, 1]) {
    const x = s * edge;
    for (const t of [-1, 1])
      strand(new T.Vector3(0, rise, t * end), new T.Vector3(x, bottom, t * end), false);
    strand(new T.Vector3(x, bottom, -end), new T.Vector3(x, bottom, end), true);
  }
}

function bow(
  group: T.Group,
  m: Palette,
  ribbon: T.Material,
  x: number,
  y: number,
  z: number,
  scale: number,
) {
  for (const s of [-1, 1]) {
    const loop = mesh(group, bead, ribbon, x + s * 0.105 * scale, y + 0.02 * scale, z);
    loop.scale.set(0.124, 0.088, 0.057).multiplyScalar(scale);
    loop.rotation.z = s * 0.33;
    const tail = mesh(group, leaf, ribbon, x + s * 0.067 * scale, y - 0.093 * scale, z - 0.018);
    tail.scale.set(0.056, 0.16, 0.04).multiplyScalar(scale);
    tail.rotation.z = s * 0.42;
  }
  mesh(group, bead, m.gold, x, y, z + 0.04).scale.setScalar(0.064 * scale);
}

// Window origin is the centre of the pane, +Z faces out into the village.
export function windowGarland(
  group: T.Group,
  m: Palette,
  style: Exterior['style'],
  legacy = false,
  distant = false,
) {
  const { ribbon, bulbs } = schemes[style];
  const width = legacy ? 0.716 : 0.516,
    height = legacy ? 0.736 : 0.575;
  const z = legacy ? 0.322 : 0.158;
  const corners: [number, number][] = [
    [-width, -height + 0.12],
    [-width, height],
    [0, height - 0.118],
    [width, height],
    [width, -height + 0.12],
  ];
  for (let i = 1; i < corners.length; i++) {
    const a = new T.Vector3(...corners[i - 1], z);
    const b = new T.Vector3(...corners[i], z);
    join(group, fir, a, b, distant ? 0.088 : 0.06);
    if (distant) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const n = Math.ceil(a.distanceTo(b) / 0.084);
    for (let j = 0; j < n; j++) {
      const p = a.clone().lerp(b, j / n);
      const sprig = mesh(group, leaf, j % 3 ? m.pine : tips, p.x, p.y, z + 0.023);
      sprig.scale.set(0.136, 0.058, 0.058);
      sprig.rotation.z = angle + (j % 2 ? 0.62 : -0.62);
      if (j % 3 === 1)
        mesh(group, bead, j % 2 ? ribbon : bulbs[0], p.x, p.y, z + 0.068).scale.setScalar(0.038);
    }
  }
  if (!distant) bow(group, m, ribbon, 0, height - 0.115, z + 0.095, legacy ? 1 : 0.81);
}

const ring = new T.TorusGeometry(0.301, 0.071, 7, 32);
for (const geometry of [leaf, bead, line, ring]) geometry.userData.sharedTrim = true;
export function doorWreath(group: T.Group, m: Palette, style: Exterior['style'], distant = false) {
  const { ribbon, bulbs } = schemes[style];
  mesh(group, ring, fir, 0, 0, 0);
  if (distant) return;
  for (let j = 0; j < 30; j++) {
    const a = (j * Math.PI) / 15,
      c = Math.cos(a),
      s = Math.sin(a);
    for (const side of [-1, 1]) {
      const r = 0.297 + side * 0.044;
      const sprig = mesh(group, leaf, [fir, tips, m.pine][j % 3], s * r, c * r, 0.054);
      sprig.scale.set(0.121, 0.059, 0.059);
      sprig.rotation.z = -a + side * 0.53;
    }
    if (j % 3 === 0)
      mesh(group, bead, j % 2 ? ribbon : bulbs[0], 0.305 * s, 0.305 * c, 0.115).scale.setScalar(
        j % 2 ? 0.047 : 0.033,
      );
  }
  bow(group, m, ribbon, 0, 0.274, 0.135, 0.87);
}
