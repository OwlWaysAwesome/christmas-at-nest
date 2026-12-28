import * as T from 'three';
import {
  pitch as P,
  size,
  entrance,
  seams,
  outer,
  tileCenter,
  hasFloor,
  type Plan,
  type Exterior,
  exteriorOf,
} from '../../server/plan.mjs';
import { part, box, mesh, puff, bake, type Palette } from '../world/timber';
import { roofLights, windowGarland, doorWreath } from './exteriorDecor';
import { deck } from './homestead';
import { plaque } from './trail';
import type { BuildRecord } from './net';

// Merge neighboring roof tiles into continuous gables. An L or a courtyard
// becomes multiple wings. Changing the ridge on one wing keeps it independent.
function roofRuns(plan: Plan) {
  const cells = [...plan.tiles],
    runs = [];
  for (let i = 0; i < size * size; i++) {
    const type = cells[i];
    if (type !== 'n' && type !== 's') continue;
    const start = tileCenter(i);
    let width = 1,
      depth = 1;
    while ((i % size) + width < size && cells[i + width] === type) width++;
    while (
      i + depth * size < size * size &&
      cells.slice(i + depth * size, i + depth * size + width).every((v) => v === type)
    )
      depth++;
    for (let z = 0; z < depth; z++) cells.fill('.', i + z * size, i + z * size + width);
    runs.push({
      x: start.x + ((width - 1) * P) / 2,
      z: start.z + ((depth - 1) * P) / 2,
      run: ((type === 'n' ? width : depth) * P) / 2,
      span: ((type === 'n' ? depth : width) * P) / 2,
      angle: type === 'n' ? 0 : Math.PI / 2,
    });
  }
  return runs;
}

export function modularHome(m: Palette, plan: Plan, accent: string, exterior?: Exterior) {
  const root = new T.Group(),
    foot = part(root),
    room = part(root, 0, deck),
    roof = part(root);
  const paint = new T.MeshStandardMaterial({ color: accent, roughness: 0.72 });
  const H = 2.66,
    entry = entrance(plan);
  const panels = new Map<number, T.Group>(),
    hinges: { x: number; z: number; vertical: boolean; leaf: T.Group }[] = [];
  const panel = (side: number) => {
    if (!panels.has(side)) panels.set(side, part(root));
    return panels.get(side)!;
  };
  const supports = new Set<string>();
  for (let i = 0; i < size * size; i++) {
    if (!hasFloor(plan, i)) continue;
    const { x, z } = tileCenter(i);
    box(foot, m.stone, x, -0.23, z, P, 0.78, P, 0.02);
    for (let j = -2; j <= 2; j++)
      box(
        foot,
        (i + j) % 3 === 0 ? m.cedar : m.oak,
        x,
        deck - 0.055,
        z + (j * P) / 5,
        P - 0.005,
        0.11,
        P / 5 - 0.009,
        0.012,
      );
    if (plan.tiles[i] === 'f') continue;
    for (let j = -2; j <= 2; j++)
      box(roof, j === 0 ? m.oak : m.cedar, x + (j * P) / 5, H - 0.03, z, P / 5 - 0.005, 0.09, P);
    box(roof, m.trim, x, H - 0.105, z - P / 2 + 0.06, P, 0.12, 0.12);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const u = x + (a * P) / 2,
          v = z + (b * P) / 2,
          key = u + ',' + v;
        if (supports.has(key)) continue;
        supports.add(key);
        const near = seams.filter((e) => Math.abs(e.x - u) + Math.abs(e.z - v) === P / 2);
        if (near.some((e) => plan.edges[e.i] !== '.')) continue;
        if (near.some((e) => [e.a, e.b].some((n) => !hasFloor(plan, n) || plan.tiles[n] === 'f'))) {
          box(roof, m.trim, u, H / 2, v, 0.12, H, 0.12);
          box(roof, m.gold, u, H - 0.26, v, 0.168, 0.075, 0.168);
        }
      }
  }
  let sign: T.Group | undefined;
  for (const edge of seams) {
    const { i, x, z, vertical } = edge,
      k = plan.edges[i],
      outside = outer(plan, edge);
    if (k === '.' && (!outside || i !== entry.index)) continue;
    const side = (vertical ? 1 : 0) + (hasFloor(plan, edge.a) ? 0 : 2),
      angle = (side * Math.PI) / 2;
    const group = panel(outside ? side : vertical ? 5 : 4);
    const g = part(group, x, deck, z, angle),
      base = part(foot, x, deck, z, angle);
    if (i === entry.index) {
      // Keep the address small enough for a single bay.
      sign = g;
      if (exterior?.lights && k==='d') {
        // Set the sign on spacers so the cable passes behind it.
        for(const side of [-1,1]) box(g,m.trim,side*0.52,2.21,0.17,0.144,0.29,0.24);
        sign=part(g,0,0,0.17);
      }
      if (k === '.') {
        box(g, m.trim, -0.53, 0.51, 0.27, 0.07, 1.18, 0.08);
        sign = part(g, -0.53, -1.29, 0.29);
      }
      box(sign, m.trim, 0, 2.21, 0.145, 1.39, 0.435, 0.11, 0.026);
      box(sign, m.snow, 0, 2.45, 0.145, 1.41, 0.08, 0.15, 0.034);
    }
    if (k === '.') continue;
    for (const s of [-1, 1]) {
      box(g, m.trim, s * 0.62, 1.22, 0, 0.26, 2.45, 0.204, 0.01);
      box(base, m.trim, s * 0.62, 0.16, 0, 0.26, 0.32, 0.214, 0.018);
    }
    box(g, m.trim, 0, 2.34, 0, P, 0.14, 0.21);
    box(g, m.oak, 0, 2.435, 0, P, 0.14, 0.18);
    if (k === 'd') {
      box(g, m.cedar, 0, 2.12, 0, 1.02, 0.33, 0.15);
      for (const s of [-1, 1]) box(base, m.trim, s * 0.528, 1.012, 0, 0.07, 2.024, 0.212, 0.008);
      box(base, m.trim, 0, 1.988, 0, 1.117, 0.09, 0.212, 0.008);
      box(foot, m.honey, x, deck + 0.014, z, vertical ? 0.21 : 0.98, 0.035, vertical ? 0.98 : 0.21);
      const leaf = part(
        root,
        x - 0.485 * Math.cos(angle),
        deck,
        z + 0.485 * Math.sin(angle),
        angle,
      );
      const pivot = part(leaf);
      box(pivot, paint, 0.485, 0.971, 0, 0.975, 1.936, 0.098);
      for (const s of [-1, 1]) {
        for (let j = 1; j < 5; j++)
          box(pivot, m.trim, j * 0.194, 0.968, s * 0.051, 0.012, 1.878, 0.009, 0);
        box(pivot, m.gold, 0.797, 0.896, s * 0.082, 0.08, 0.23, 0.044, 0.016);
        puff(pivot, m.honey, 0.797, 0.922, s * 0.121, 0.054);
        box(pivot, m.glass, 0.484, 1.49, s * 0.058, 0.404, 0.404, 0.022, 0.022).rotation.z = 0.785;
        for (const a of [0, Math.PI / 2])
          box(pivot, m.trim, 0.484, 1.49, s * 0.076, 0.038, 0.58, 0.032, 0.008).rotation.z = a;
      }
      if (i === entry.index && exterior?.wreath) {
        // Keep the keyhole and the diamond window clear. The ornament swings with the leaf.
        const hook = part(pivot, 0.484, 0.903, 0.133);
        hook.scale.setScalar(0.78);
        doorWreath(hook, m, exterior.style);
      }
      bake(pivot);
      hinges.push({ x, z, vertical, leaf: pivot });
      if (outside)
        for (let j = 0; j < 2; j++)
          box(base, m.oak, 0, -0.116 - j * 0.085, 0.21 + j * 0.295, 1.21, 0.19, 0.315);
    } else {
      box(base, m.cedar, 0, 0.177, 0, P, 0.354, 0.158, 0.006);
      box(base, m.trim, 0, 0.064, 0, P, 0.115, 0.194, 0.014);
      for (let j = 0; j < 8; j++) {
        if (k === 'p' && j >= 2 && j <= 5) continue;
        box(g, j % 3 === 0 ? m.oak : m.cedar, 0, 0.476 + j * 0.241, 0, 1.043, 0.238, 0.155, 0.009);
      }
      if (k === 'p') {
        box(g, m.glass, 0, 1.317, 0, 0.91, 0.988, 0.056);
        for (const s of [-1, 1]) {
          box(g, paint, s * 0.472, 1.317, 0, 0.081, 1.132, 0.2);
          box(g, paint, 0, 1.317 + s * 0.51, 0, 1.041, 0.091, 0.222);
          box(g, m.trim, 0, 1.317, s * 0.049, 0.043, 0.96, 0.055);
          box(g, m.trim, 0, 1.345, s * 0.049, 0.934, 0.045, 0.055);
        }
        if (outside && exterior?.garlands) windowGarland(part(g, 0, 1.317), m, exterior.style);
        if (outside) box(g, m.snow, 0, 0.873, 0.135, 1.05, 0.078, 0.19, 0.032);
      }
    }
  }
  let top = H;
  for (const r of roofRuns(plan)) {
    const { run, span } = r,
      rise = 0.22 + run * 0.53,
      pitch = Math.atan2(rise, run);
    top = Math.max(top, H + rise + 0.3);
    const g = part(roof, r.x, H, r.z, r.angle);
    if (exterior?.lights) roofLights(g, exterior.style, run, span, rise, false);
    const triangle = new T.Shape();
    triangle.moveTo(-run, 0);
    triangle.lineTo(run, 0);
    triangle.lineTo(0, rise);
    triangle.closePath();
    const end = mesh(
      g,
      new T.ExtrudeGeometry(triangle, { depth: span * 2, bevelEnabled: false }),
      m.cedar,
      0,
      0,
      -span,
    );
    end.name = 'Gable';
    for (const s of [-1, 1]) {
      const slope = part(g, s * run * 0.5, rise * 0.5);
      slope.rotation.z = -s * pitch;
      const length = Math.hypot(run, rise) + 0.46;
      box(slope, paint, 0, 0.032, 0, length, 0.173, span * 2 + 0.42, 0.032);
      box(slope, m.snow, 0, 0.198, 0, length + 0.044, 0.221, span * 2 + 0.5, 0.075);
      if (run > 1.6 && s === 1) {
        mesh(g, new T.CircleGeometry(0.277, 24), m.glass, 0, rise * 0.385, span + 0.022);
        box(g, m.trim, 0, rise * 0.385, span + 0.038, 0.037, 0.56, 0.049);
        box(g, m.trim, 0, rise * 0.385, span + 0.038, 0.56, 0.037, 0.049);
      }
    }
  }
  for (const g of [foot, roof, ...panels.values()]) bake(g);
  function name(r: BuildRecord) {
    if (sign) plaque(sign, r.label || 'Home', 1.33, 0, 2.21, 0.211, 'Built by ' + r.builderName);
  }
  function cutaway(open: boolean, camera: T.Vector3, face?: number) {
    roof.visible = !open;
    for (const [side, g] of panels) {
      if (face !== undefined) {
        const dot = Math.cos(face - (side * Math.PI) / 2);
        g.visible = side < 4 ? dot < -0.99 : Math.abs(dot) > 0.99;
      } else {
        const toward = [camera.z, camera.x, -camera.z, -camera.x, 1, 1][side];
        g.visible = !open || toward < -0.25;
      }
    }
  }
  return { root, room, paint, roof, top, hinges, cutaway, name, hearth: undefined };
}

// Low-detail street view for houses several lots away. Reuse the same seams
// and roof runs as the full model. Only the nearby version needs an interior.
const cube = new T.BoxGeometry();
export function distantHome(m: Palette, record: BuildRecord, paint: T.Material) {
  const group = new T.Group();
  const { layout: plan, kind } = record;
  const exterior = exteriorOf(record);
  const door = plan ? entrance(plan) : undefined;
  const block = (
    parent: T.Group,
    material: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const piece = mesh(parent, cube, material, x, y, z);
    piece.scale.set(w, h, d);
    return piece;
  };
  const alpine = kind === 'house_aframe',
    honey = kind === 'house_cottage';
  const high = plan ? 2.66 : alpine ? 2.57 : 3.04;
  if (plan) {
    for (let i = 0; i < size * size; i++) {
      if (!hasFloor(plan, i)) continue;
      const { x, z } = tileCenter(i);
      block(group, m.oak, x, deck - 0.3, z, P, 0.6, P);
    }
    for (const edge of seams) {
      const k = plan.edges[edge.i];
      if (k === '.' || !outer(plan, edge)) continue;
      const angle = (edge.vertical ? Math.PI / 2 : 0) + (hasFloor(plan, edge.a) ? 0 : Math.PI);
      const g = part(group, edge.x, 0, edge.z, angle);
      if (k === 'p' && exterior.garlands)
        windowGarland(part(g, 0, deck + 1.32), m, exterior.style, false, true);
      if (k === 'd' && edge.i === door?.index && exterior.wreath)
        doorWreath(part(g, 0, 1.17, 0.18), m, exterior.style, true);
      block(g, m.cedar, 0, high / 2, 0, P, high, 0.17);
      block(g, m.trim, -P / 2, high / 2, 0, 0.132, high, 0.21);
      if (k === 'd') block(g, paint, 0, 1.2, 0, 0.95, 1.95, 0.21);
      if (k === 'p') {
        block(g, m.glass, 0, deck + 1.32, 0, 0.9, 1, 0.19);
        block(g, m.trim, 0, deck + 1.32, 0, 0.049, 1, 0.21);
        block(g, m.trim, 0, deck + 1.32, 0, 1, 0.049, 0.21);
      }
    }
  } else {
    block(group, alpine ? m.trim : honey ? m.honey : m.cedar, 0, high / 2, 0, 6.46, high, 5.68);
    for (const side of [-1, 1]) {
      block(group, m.glass, side * 1.94, 1.65, 0, 1.05, 1.14, 5.74);
      block(group, m.glass, 0, 1.65, side * 1.36, 6.52, 1.14, 1.05);
    }
    block(group, paint, 0, 1.35, 2.86, 1.35, 2.18, 0.15);
    if (exterior.wreath) doorWreath(part(group, 0, 1.79, 3.06), m, exterior.style, true);
    if (exterior.garlands)
      for (const s of [-1, 1]) {
        for (const t of [-1, 1])
          windowGarland(
            part(group, s * 1.94, 1.65, t * 2.8, t === 1 ? 0 : Math.PI),
            m,
            exterior.style,
            true,
            true,
          );
        windowGarland(
          part(group, s * 3.2, 1.65, 0, (s * Math.PI) / 2),
          m,
          exterior.style,
          true,
          true,
        );
      }
  }
  const wings = plan
    ? roofRuns(plan)
    : [
        {
          x: 0,
          z: 0,
          angle: honey ? Math.PI / 2 : 0,
          run: honey ? 2.8 : 3.2,
          span: honey ? 3.2 : 2.8,
        },
      ];
  for (const { x, z, run, span, angle } of wings) {
    const roof = part(group, x, high, z, angle);
    const rise = plan ? 0.22 + run * 0.53 : alpine ? 3.78 : honey ? 2.34 : 2.04;
    if (exterior.lights) roofLights(roof, exterior.style, run, span, rise, !plan, true);
    const end = new T.Shape();
    end.moveTo(-run, 0);
    end.lineTo(0, rise);
    end.lineTo(run, 0);
    mesh(
      roof,
      new T.ExtrudeGeometry(end, { depth: 2 * span, bevelEnabled: false }),
      m.cedar,
      0,
      0,
      -span,
    );
    for (const s of [-1, 1]) {
      const slope = part(roof, (s * run) / 2, rise / 2);
      slope.rotation.z = -s * Math.atan2(rise, run);
      const length = Math.hypot(run, rise) + (plan ? 0.46 : 1.09);
      block(slope, paint, 0, 0, 0, length, 0.19, span * 2 + 0.42);
      block(slope, m.snow, 0, 0.19, 0, length + 0.04, 0.225, span * 2 + 0.5);
    }
  }
  bake(group);
  group.traverse((o) => {
    o.castShadow = false;
  });
  return {
    group,
    dispose() {
      group.removeFromParent();
      group.traverse((o) => {
        if (o instanceof T.Mesh && o.geometry !== cube && !o.geometry.userData.sharedTrim)
          o.geometry.dispose();
      });
    },
  };
}
