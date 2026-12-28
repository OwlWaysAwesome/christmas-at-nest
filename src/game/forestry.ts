import * as T from 'three';
import { timberPerFir } from '../../server/plan.mjs';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { at, box, mesh, part, bake, type Palette } from '../world/timber';
import { terrainHeightAt } from '../world/env';
import type { AudioModule } from '../world/types';
import { contact } from './yard';
import type { Actor } from './cast';
import { envelope, smooth } from './pose';

const sites = [
  [-5.45, 1.75],
  [-9, 3.9],
  [-12.25, 1.65],
  [5.95, 6.8],
  [-7.6, 10.4],
  [-13.3, 11.55],
  [-14.5, 4.75],
  [-11.3, -9.84],
  [-16.55, -12.8],
  [-23.4, -14.18],
  [-24.4, -21.64],
  [-29, -25.6],
  [-30.82, -18.45],
  [-39, -19],
  [-44.4, -22.4],
  [-51, -23.1],
  [-57, -26],
  [-58, -30],
  [-47, -41],
  [-38, -42],
  [-38, 12],
  [-35, 17],
  [-30, 29],
  [-18, 32],
  [20.8, 27.8],
  [32.6, 33.5],
  [30.6, 23.2],
  [10, 11.7],
  [-8, 24.1],
  [-12.4, 20.4],
  [-17.8, -26.5],
  [-8.8, -28.6],
  [-4, -31],
  [4.5, -28.7],
  [-42, 7.45],
  [-42, 14.8],
  [-53, 68],
  [-68, 68],
  [-89, 68],
  [-109, 68],
  [-115, 0],
  [-115, 22],
  [13, -53],
  [67, -23],
  [63, 49],
  [49, 25],
  [-29, 51],
];
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function forestry(
  parent: T.Group,
  m: Palette,
  shadow: T.Texture,
  tiers: T.BufferGeometry[],
  pine: T.Material,
) {
  const forest = part(parent);
  const trunk = new T.CylinderGeometry(0.108, 0.211, 2.48, 11),
    stump = new T.CylinderGeometry(0.215, 0.27, 0.57, 11);
  const ribbon = new T.CylinderGeometry(0.205, 0.211, 0.123, 11);
  const disk = new T.CylinderGeometry(0.209, 0.209, 0.023, 12);
  const rings = new T.CylinderGeometry(0.183, 0.183, 0.026, 12);
  const redBand = new T.MeshStandardMaterial({
    color: '#df3545',
    emissive: '#c22722',
    emissiveIntensity: 0.51,
  });
  const base = part(forest);
  const boughs = mergeGeometries(
    tiers.map((geo, j) =>
      geo
        .clone()
        .rotateY(j * 0.78)
        .translate(0, 1 + j * 0.81, 0),
    ),
  );
  const trees = sites.map(([x, z], id) => {
    const y = terrainHeightAt(x, z),
      key = 'nest:fir:' + x + ':' + z;
    let until = 0;
    try {
      until = Number(localStorage.getItem(key)) || 0;
    } catch {}
    mesh(base, stump, m.trim, x, y + 0.25, z);
    mesh(base, disk, m.honey, x, y + 0.54, z);
    const pivot = part(forest, x, y + 0.55, z);
    mesh(pivot, trunk, m.oak, 0, 1.24, 0);
    mesh(pivot, rings, m.honey, 0, 0.004, 0);
    mesh(pivot, ribbon, redBand, 0, 0.325, 0);
    for (const h of [0.245, 0.405]) mesh(pivot, ribbon, m.gold, 0, h, 0).scale.y = 0.21;
    bake(pivot);
    const crown = part(pivot, 0, 1.12, 0, id * 1.81);
    crown.scale.setScalar(0.75 + (id % 4) * 0.078);
    mesh(crown, boughs, pine, 0, 0, 0);
    const shade = at(forest, contact(shadow, 3.6, 3.1, 0.65), x, y + 0.045, z);
    return { id, x, y, z, key, until, pivot, shade, fall: 0, direction: V(), kick: 0 };
  });
  bake(base);
  const axe = part(parent);
  box(axe, m.oak, 0, 0.249, 0, 0.048, 0.774, 0.052, 0.014);
  box(axe, m.trim, 0, 0.04, 0, 0.06, 0.242, 0.063, 0.012);
  const steel = new T.MeshStandardMaterial({
    color: 0xc2d9ea,
    roughness: 0.28,
    metalness: 0.39,
    emissive: 0x314052,
  });
  box(axe, m.red, 0, 0.55, 0, 0.093, 0.159, 0.204, 0.02);
  const shape = new T.Shape();
  shape.moveTo(0.482, 0.049);
  shape.lineTo(0.402, 0.218);
  shape.lineTo(0.682, 0.218);
  shape.lineTo(0.619, 0.049);
  shape.closePath();
  const blade = mesh(
    axe,
    new T.ExtrudeGeometry(shape, { depth: 0.049, bevelEnabled: false }),
    steel,
    -0.024,
    0,
    0,
  );
  blade.rotation.set(Math.PI / 2, 0, Math.PI / 2, 'ZXY');
  blade.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V(0, 1), V(0, 0, 1), V(1)));
  bake(axe);
  axe.visible = false;
  const chips = Array.from({ length: 14 }, (_, i) => {
    const chip = box(parent, i % 2 ? m.honey : m.cedar, 0, 0, 0, 0.065, 0.037, 0.024);
    chip.visible = false;
    return chip;
  });
  let chipAge = 1;
  const chipOrigin = V();
  let job:
    | {
        tree: (typeof trees)[number];
        t: number;
        hits: number;
        yaw: number;
        from: T.Vector3;
        target: T.Vector3;
      }
    | undefined;
  function nearest(x: number, z: number) {
    let best: (typeof trees)[number] | undefined,
      d = Infinity;
    for (const tree of trees) {
      if (tree.until > Date.now() || tree.fall) continue;
      const r = Math.hypot(tree.x - x, tree.z - z);
      if (r < d) {
        d = r;
        best = tree;
      }
    }
    if (best)
      return {
        id: best.id,
        d,
        pos: V(best.x, best.y, best.z),
        label: 'Chop fir  ·  +' + timberPerFir + ' timber',
      };
  }
  function begin(id: number, a: Actor) {
    const tree = trees[id];
    if (!tree || job || tree.until > Date.now()) return;
    const p = a.root.position;
    if (Math.hypot(p.x - tree.x, p.z - tree.z) > 2.51) return;
    const yaw = Math.atan2(tree.x - p.x, tree.z - p.z);
    const target = V(tree.x - Math.sin(yaw) * 1.074, 0, tree.z - Math.cos(yaw) * 1.074);
    job = { tree, t: 0, hits: 0, yaw, from: p.clone(), target };
  }
  function chop(a: Actor, dt: number, audio: AudioModule, grant: () => void) {
    const j = job!,
      { tree, yaw } = j;
    j.t += dt;
    const approach = smooth(j.t, 0, 0.36);
    const p = j.from.clone().lerp(j.target, approach);
    a.play(approach < 1 ? 'Walk' : 'Idle', 1, 0.1);
    a.step(dt, p.x, p.z, yaw);
    if (approach < 1) return yaw;
    const elapsed = j.t - 0.36,
      phase = elapsed % 0.69,
      down = smooth(phase, 0.265, 0.456),
      w = envelope(phase, 0.26, 0.279, 0.46),
      hit = envelope(phase, 0.445, 0.5, 0.69);
    const pose = a.pose;
    pose.crouch(0.092 * hit);
    pose.tilt('Chest', -0.14 * w + 0.32 * hit, 0.48 * w - 0.19 * hit, 0.09 * w);
    pose.tilt('Head', 0.21 - 0.12 * hit, -0.25 * w);
    const grip = pose.point(
      -0.026 - w * 0.093,
      0.89 + w * 0.144 - 0.187 * hit,
      0.312 - w * 0.109 + 0.061 * hit,
    );
    const angle = 0.36 - w * 0.44 + hit * 0.88;
    const axis = V(0, Math.cos(angle), Math.sin(angle)).applyAxisAngle(V(0, 1), yaw);
    pose.reach(1, grip, 1);
    pose.reach(-1, grip.clone().addScaledVector(axis, 0.125), 1);
    axe.visible = true;
    axe.position.copy(grip);
    axe.rotation.set(angle, yaw, 0, 'YXZ');
    if (down === 1 && j.hits === Math.floor(elapsed / 0.69)) {
      j.hits++;
      tree.kick = 1;
      audio.cue('axe');
      chipAge = 0;
      chipOrigin.copy(pose.point(0, 0.67, 0.87));
      if (j.hits === 3) {
        tree.until = Date.now() + 110000;
        tree.fall = 0.001;
        tree.direction.set(Math.cos(yaw), 0, -Math.sin(yaw));
        try {
          localStorage.setItem(tree.key, String(tree.until));
        } catch {}
        audio.cue('timber');
        grant();
      }
    }
    if (elapsed > 2.024) {
      job = undefined;
      axe.visible = false;
    }
    return yaw;
  }
  function tick(dt: number, player: T.Vector3) {
    const now = Date.now();
    for (const t of trees) {
      const nearby = (t.x - player.x) ** 2 + (t.z - player.z) ** 2 < 46 ** 2;
      t.pivot.visible = t.shade.visible = nearby;
      if (!nearby && !t.fall) continue;
      t.kick = Math.max(0, t.kick - dt * 3.85);
      if (t.fall > 0) {
        t.fall += dt;
        t.pivot.quaternion.setFromAxisAngle(
          t.direction,
          1.46 * Math.pow(Math.min(t.fall / 0.9, 1), 2),
        );
        t.pivot.scale.setScalar(1 - smooth(t.fall, 0.9, 1.5));
        if (t.fall > 1.51) t.fall = 0;
      }
      if (!t.fall) {
        const growth = t.until ? 0.055 + 0.945 * smooth(now, t.until - 85000, t.until) : 1;
        t.pivot.scale.setScalar(growth);
        t.pivot.rotation.set(0, 0, Math.sin(t.kick * 7) * 0.035 * t.kick);
      }
      t.shade.scale.setScalar(Math.max(0.31, t.pivot.scale.x));
    }
    if (chipAge < 1) {
      chipAge += dt * 1.8;
      chips.forEach((c, i) => {
        c.visible = chipAge < 1;
        c.position
          .copy(chipOrigin)
          .add(
            V(
              Math.sin(i * 5) * chipAge * 0.68,
              chipAge * (1 + (i % 4) * 0.34) - 2.79 * chipAge ** 2,
              Math.cos(i * 5) * chipAge * 0.68,
            ),
          );
        c.rotation.set(i + chipAge * 5, i, chipAge * 7);
      });
    }
  }
  return {
    nearest,
    begin,
    chop,
    tick,
    trees,
    get yaw() {
      return job?.yaw;
    },
    get busy() {
      return !!job;
    },
    cancel() {
      job = undefined;
      axe.visible = false;
    },
  };
}
