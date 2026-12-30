import { rangeTime, weatherAt } from '../game/range/climate';
import { shopfront, shopCrest } from './shopfront';
import { makeWorkshop } from './gallery';
import * as T from 'three';
import { at, part, palette, mesh, box, puff, bake, lamp, haze } from './timber';
import type { WorldBuildContext } from './types';
import type { CottagePhotoFrame, CottageViewMode } from './christmasCottage';
import {
  villageBuildings,
  cottageDoorPose,
  landmarks,
  isSport,
  type CottageUse,
} from '../game/layout';
import { contact } from '../game/yard';
import { terrainHeightAt } from './env';

export async function buildLodge(ctx: WorldBuildContext, shadow: T.Texture) {
  const m = palette(ctx);
  const root = part(ctx.scene, 0, 0, landmarks.cottage.z);
  root.name = 'Grand Nest Lodge';
  const roof = part(root),
    shell = part(root),
    hall = part(root),
    porch = part(root),
    west = part(ctx.scene);
  roof.name = 'Permanent snow roof';
  shell.name = 'Front wall and porch shutters';
  hall.name = 'Great room';
  west.name = 'West Lane';
  const halo = ctx.pbr.warmHaloMap;
  const signs = [
    ['hearth', 'By the hearth', 'A quiet evening together.'],
    ['aurora', 'Under the aurora', 'The night the whole valley turned green.'],
    ['tree', 'Our Christmas tree', 'A little light for every friend.'],
  ];
  const loader = new T.TextureLoader();
  const [pack, pictures] = await Promise.all([
    ctx.gltfLoader.loadAsync('./assets/christmas_cottage.glb'),
    Promise.all(signs.map(([id]) => loader.loadAsync('./assets/photo_' + id + '.webp'))),
  ]);
  function prop(
    parent: T.Group,
    name: string,
    x: number,
    y: number,
    z: number,
    height: number,
    angle = 0,
  ) {
    const node = pack.scene.children.find((o) => o.name.startsWith(name))!.clone();
    node.position.set(0, 0, 0);
    const bounds = new T.Box3().setFromObject(node);
    node.scale.multiplyScalar(height / (bounds.max.y - bounds.min.y));
    bounds.setFromObject(node);
    const center = bounds.getCenter(new T.Vector3());
    at(part(parent, x, y, z, angle), node, -center.x, -bounds.min.y, -center.z);
    node.traverse((o) => {
      if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true;
    });
    return node.parent!;
  }
  const sig = [-1, 1];
  const smoke: T.Sprite[] = [];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const paint = canvas.getContext('2d')!,
    grad = paint.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'white');
  grad.addColorStop(0.62, '#ffffff83');
  grad.addColorStop(1, '#fff0');
  paint.fillStyle = grad;
  paint.fillRect(0, 0, 64, 64);
  const mist = new T.CanvasTexture(canvas);
  function chimney(g: T.Group, x: number, y: number, z: number) {
    const cap = part(g, x, y, z);
    box(cap, m.stone, 0, -1.52, 0, 0.8, 3, 0.77, 0.072);
    for (let i = 0; i < 5; i++)
      box(
        cap,
        i % 2 ? m.trim : m.oak,
        0.15 * ((i % 3) - 1),
        -0.28 - i * 0.27,
        0.383,
        0.38,
        0.22,
        0.06,
      );
    box(cap, m.oak, 0, 0, 0, 1.03, 0.22, 0.98, 0.05);
    box(cap, m.snow, 0, 0.15, 0, 1.04, 0.15, 1, 0.07);
    for (let i = 0; i < 6; i++)
      smoke.push(
        at(
          cap,
          new T.Sprite(
            new T.SpriteMaterial({
              map: mist,
              transparent: true,
              depthWrite: false,
              color: '#d6ddf1',
            }),
          ),
          0,
          0,
          0,
        ),
      );
  }
  function windowAt(p: T.Group, x: number, y: number, z: number, w: number, h: number, angle = 0) {
    const g = part(p, x, y, z, angle);
    box(g, m.trim, 0, 0, 0, w + 0.31, h + 0.32, 0.18, 0.065);
    box(g, m.honey, 0, 0, 0.08, w + 0.13, h + 0.15, 0.14);
    box(g, m.glass, 0, 0, 0.15, w, h, 0.06);
    box(g, m.oak, 0, 0, 0.21, 0.068, h, 0.065);
    for (const s of sig) box(g, m.oak, 0, h * s * 0.175, 0.21, w, 0.062, 0.07);
    box(g, m.oak, 0, -h / 2 - 0.1, 0.16, w + 0.44, 0.16, 0.46);
    box(g, m.snow, 0, -h / 2 + 0.005, 0.28, w + 0.4, 0.12, 0.27, 0.065);
    haze(g, halo, 0, 0, 0.33, w * 2.4, h * 2.35, 0.48);
  }
  // Local +Z faces the gable. The eaves include the rolled edge of the snow.
  function gable(
    g: T.Group,
    width: number,
    depth: number,
    rise: number,
    wall: T.Material,
    lit = false,
  ) {
    const a = Math.atan2(rise, width / 2),
      r = width / 2 + 0.34;
    const shape = new T.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(0, rise);
    shape.closePath();
    mesh(g, new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), wall, 0, 0, -depth / 2);
    for (const side of sig) {
      const slope = part(g, side * r * 0.5, rise - r * 0.5 * Math.tan(a), 0);
      slope.rotation.z = -side * a;
      const len = r / Math.cos(a) + 0.16;
      box(slope, m.trim, 0, 0, 0, len, 0.23, depth + 0.8, 0.072);
      box(slope, m.snow, 0, 0.24, 0, len + 0.16, 0.38, depth + 1.08, 0.17);
      box(slope, m.cedar, 0, -0.06, depth / 2 + 0.42, len, 0.16, 0.12);
      if (lit) {
        const n = Math.floor(len / 0.42);
        for (let i = 0; i < n; i++)
          puff(slope, m.light, (i / n - 0.5) * len, -0.14, depth / 2 + 0.49, 0.056);
      }
    }
  }
  function ribbon(g: T.Group, x: number, y: number, z: number, w: number) {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const pt = new T.Vector3(x + w * (u - 0.5), y - 0.24 * Math.sin(u * Math.PI), z);
      pts.push(pt);
      if (i % 2 === 0) puff(g, i % 6 === 0 ? m.red : m.light, pt.x, pt.y - 0.08, z + 0.09, 0.074);
    }
    mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, 0.105, 7), m.pine, 0, 0, 0);
  }
  function door(
    g: T.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    mat: T.Material,
  ) {
    const d = part(g, x, y, z);
    box(d, m.trim, 0, h / 2, 0, w + 0.35, h + 0.35, 0.26, 0.09);
    box(d, mat, 0, h / 2, 0.1, w, h, 0.22, 0.08);
    for (const side of sig) box(d, m.oak, side * w * 0.52, h / 2, 0.18, 0.13, h + 0.23, 0.21);
    for (const side of sig)
      box(d, m.trim, w * 0.23 * side, h * 0.24, 0.2, w * 0.4, h * 0.35, 0.066);
    const wreath = part(d, 0, h * 0.68, 0.25);
    wreath.scale.setScalar(w * 0.175);
    mesh(wreath, new T.TorusGeometry(1, 0.29, 9, 32), m.pine, 0, 0, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      puff(wreath, i % 2 ? m.red : m.gold, Math.sin(a), Math.cos(a), 0.26, 0.16);
    }
    for (const s of sig)
      puff(wreath, m.red, s * 0.34, 0.91, 0.4, 0.43, 0.28, 0.17).rotation.z = s * 0.47;
    puff(d, m.gold, w * 0.34, h * 0.44, 0.31, 0.091);
    return d;
  }

  // Front of house and porch. The broad ridge runs east to west.
  // A real opening behind the hinged front door.
  for (const side of sig) box(shell, m.cedar, side * 4.57, 4, 5.51, 6.86, 7.1, 0.26);
  box(shell, m.cedar, 0, 5.4, 5.51, 2.3, 4.22, 0.26);
  box(roof, m.oak, 0, 7.32, 0, 16, 0.48, 11);
  gable(part(roof, 0, 7.36, 0, Math.PI / 2), 11, 16, 3.64, m.cedar);
  for (const s of sig) {
    chimney(roof, s * 5.82, 12.47, 0.85);
    const dormer = part(roof, s * 5.22, 8.95, 4.24);
    box(dormer, m.cedar, 0, -0.68, 0, 2.04, 1.43, 2.8);
    gable(dormer, 2.04, 2.8, 1.18, m.honey);
    windowAt(dormer, 0, -0.52, 1.42, 0.95, 1.03);
    for (const x of [3.86, 6.26]) {
      windowAt(shell, s * x, 2.05, 5.7, 1.35, 1.61);
      windowAt(shell, s * x, 5.77, 5.7, 1.31, 1.53);
    }
    windowAt(shell, s * 1.94, 1.93, 5.7, 0.68, 1.48);
    for (const x of [2.72, 5.05, 7.82]) box(shell, m.trim, x * s, 4.05, 5.69, 0.21, 6.9, 0.25);
    const canopy = part(shell, s * 4.99, 4.02, 6.49);
    canopy.rotation.x = 0.25;
    box(canopy, m.trim, 0, 0, 0, 5.99, 0.24, 2.85);
    box(canopy, m.snow, 0, 0.22, 0, 6.15, 0.32, 2.99, 0.15);
    // Rolled snow softens the join between the canopy and the porch gable.
    puff(canopy, m.snow, -s * 2.84, 0.34, 0.29, 0.36, 0.17, 1.16).rotation.y = -s * 0.22;
    for (const x of [1.92, 4.98, 7.85]) {
      box(shell, m.trim, s * x, 1.97, 7.18, 0.23, 3.36, 0.25);
      box(shell, m.honey, s * x, 3.2, 7.18, 0.34, 0.17, 0.34);
      box(shell, m.stone, s * x, 0.67, 7.18, 0.39, 0.58, 0.39);
      if (x !== 1.92) {
        ribbon(shell, s * (x - 1.45), 3.45, 7.59, 2.9);
        box(shell, m.oak, s * (x - 1.45), 1.23, 7.18, 2.9, 0.13, 0.21);
        box(shell, m.snow, s * (x - 1.45), 1.32, 7.18, 2.88, 0.11, 0.2);
        for (let i = 1; i <= 7; i++)
          box(shell, m.oak, s * (x - 0.36 * i), 0.78, 7.18, 0.1, 0.88, 0.1);
      }
    }
    lamp(shell, m, s * 1.91, 2.63, 7.48, 1.1);
    haze(shell, halo, s * 1.91, 2.62, 7.7, 2.8);
  }
  for (const y of [3.95, 7.24]) box(shell, m.trim, 0, y, 5.68, 16.3, 0.25, 0.26);
  const center = part(roof, 0, 7.55, 3.75);
  box(shell, m.honey, 0, 5.76, 5.67, 5.46, 3.7, 0.56);
  gable(center, 5.46, 4.4, 3.73, m.honey, true);
  for (const x of [-1.63, 0, 1.63]) windowAt(shell, x, 5.73, 5.99, 1.03, 1.59);
  windowAt(center, 0, 0.84, 2.25, 1.16, 1.26);
  for (const s of sig) {
    box(shell, m.oak, s * 2.63, 5.86, 5.99, 0.22, 3.75, 0.18);
    box(center, m.oak, s * 1.94, 0.75, 2.24, 0.15, 1.55, 0.16).rotation.z = s * 0.68;
  }
  box(center, m.trim, 0, -0.13, 2.24, 5.6, 0.19, 0.24);
  gable(part(shell, 0, 3.66, 6.67), 4.13, 2.26, 1.52, m.cedar, true);
  const doorInteractive = door(shell, 0, 0.4, 5.84, 2.22, 2.91, m.red);
  box(porch, m.trim, 0, 0.17, 0.91, 16.04, 0.36, 12.99);
  box(porch, m.cedar, 0, 0.34, 0.91, 16.1, 0.12, 13.1);
  for (let i = 0; i < 4; i++)
    box(porch, m.oak, 0, 0.34 - 0.1 * i, 7.61 + i * 0.37, 3.55, 0.12, 0.4);
  for (const side of sig) {
    // Fresh snow, softly piled up on the long eaves.
    for (let i = 0; i < 13; i++) {
      const x = side * (2.14 + i * 0.482);
      puff(
        shell,
        m.snow,
        x,
        3.9 + 0.042 * Math.sin(3 * x),
        7.88,
        0.34 + 0.05 * Math.cos(x),
        0.156 + 0.058 * Math.sin(8 * x),
        0.23,
      );
    }
    for (let i = 0; i < 10; i++) {
      const x = side * (3.41 + i * 0.51);
      puff(
        roof,
        m.snow,
        x,
        7.18 + 0.04 * Math.cos(x * 5),
        6.09,
        0.41,
        0.182 + 0.052 * Math.sin(6 * x),
        0.31,
      );
    }
  }
  for (const s of sig) {
    const large = part(shell, s * 5.07, 3.94, 7.93);
    for (let i = 0; i < 14; i++) {
      const x = (i - 6.5) * 0.424;
      puff(large, m.light, x, -0.329 + 0.059 * Math.sin(i * 2), -0.05, 0.052, 0.074, 0.052);
    }
  }
  const porchLight = at(root, new T.PointLight('#ffad55', 29, 10, 1.66), 0, 3.05, 8.05);
  prop(root, 'Present_001', -6.52, 0, 8.8, 0.58);
  prop(root, 'Present_003', -5.91, 0, 8.93, 0.43);
  prop(root, 'Snowman_', -8.98, 0, 9.32, 1.8);
  for (const s of sig) {
    for (let i = 0; i < 8; i++)
      puff(
        porch,
        m.snow,
        s * (2.55 + i * 0.83),
        0.13,
        7.61 + 0.16 * Math.cos(i * 4),
        0.52 + 0.28 * Math.sin(i),
        0.21 + 0.055 * Math.sin(i * 6),
        0.52,
      );
  }
  bake(porch);
  bake(roof);
  shell.remove(doorInteractive);
  bake(shell);
  const hinge = part(shell, -1.11, 0.4, 5.84);
  at(hinge, doorInteractive, 1.11, 0, 0);
  // The inward face travels with the same hinge as the porch wreath.
  const innerDoor = part(doorInteractive, 0, 0, -0.13, Math.PI);
  for (let i = -3; i <= 3; i++)
    box(innerDoor, m.red, i * 0.293, 1.43, 0.025, 0.285, 2.76, 0.065, 0.015);
  for (const s of sig) {
    box(innerDoor, m.trim, s * 0.43, 0.68, 0.075, 0.73, 0.86, 0.055, 0.022);
    box(innerDoor, m.red, s * 0.43, 0.68, 0.107, 0.65, 0.77, 0.035, 0.014);
  }
  box(innerDoor, m.oak, 0, 1.98, 0.077, 0.93, 0.93, 0.07).rotation.z = Math.PI / 4;
  box(innerDoor, m.glass, 0, 1.98, 0.117, 0.79, 0.79, 0.04).rotation.z = Math.PI / 4;
  box(innerDoor, m.oak, 0, 1.98, 0.15, 1.19, 0.055, 0.04);
  box(innerDoor, m.oak, 0, 1.98, 0.15, 0.055, 1.19, 0.04);
  box(innerDoor, m.gold, -0.8, 1.25, 0.13, 0.125, 0.29, 0.06, 0.025);
  puff(innerDoor, m.gold, -0.8, 1.29, 0.216, 0.09);
  bake(doorInteractive);

  // The landing and stair remain visible from both levels.
  const room = part(hall);
  // The lintel and rafters remain visible from beneath the roof.
  for (const z of [-4.9, -2.4, 0, 2.5, 5.29]) box(room, m.trim, 0, 7.01, z, 15.7, 0.26, 0.3);
  const lintelRibbon = part(hall);
  ribbon(lintelRibbon, 0, 6.89, 5.49, 15.6);
  bake(lintelRibbon);
  const sideLights = part(hall);
  const structure = part(root);
  box(structure, m.cedar, 0, 3.96, -5.42, 16, 7.25, 0.26);
  for (const s of sig) {
    box(structure, m.cedar, 7.92 * s, 3.96, 0, 0.24, 7.25, 11);
    for (const z of [-3.58, 0, 3.58]) {
      for (const y of [2.34, 5.67])
        windowAt(structure, 8.06 * s, y, z, 1.42, 1.69, (s * Math.PI) / 2);
      box(structure, m.trim, s * 8.09, 3.98, z + 1.5, 0.18, 7.05, 0.21);
    }
    box(structure, m.oak, s * 8.08, 3.99, 0, 0.24, 0.26, 11.04);
    for (const x of [1.67, 5.55])
      for (const y of [2.34, 5.67]) windowAt(structure, x * s, y, -5.58, 1.46, 1.69, Math.PI);
    for (const z of [-3.5, 1.1, 4])
      windowAt(sideLights, 7.76 * s, 3.86, z, 1.4, 2.02, (-s * Math.PI) / 2);
    for (const y of [0.62, 3.63, 6.99]) box(room, m.oak, s * 7.73, y, 0, 0.23, 0.27, 11);
  }
  for (const y of [0.62, 3.63, 6.99]) box(room, m.oak, 0, y, -5.2, 15.8, 0.27, 0.24);
  for (const x of [-7.6, -5.35, -1.11, 3.31, 7.6])
    box(room, m.trim, x, 3.92, -5.22, 0.22, 7.27, 0.22);
  for (const x of [-6.45, 1.1]) windowAt(room, x, 5.33, -5.19, 1.17, 1.85);
  box(room, m.oak, 5.6, 3.54, -3.92, 4.36, 0.32, 2.88);
  for (const s of sig) {
    for (const x of [3.84, 6.33])
      for (const y of [2.04, 5.66]) windowAt(room, x * s, y, 5.31, 1.28, 1.55, Math.PI);
    for (const y of [0.72, 1.11, 3.56, 4.06, 6.82])
      box(room, m.oak, s * 4.5, y, 5.28, 6.77, 0.12, 0.17);
    for (const x of [1.18, 2.65, 5.08, 7.62]) box(room, m.trim, s * x, 3.7, 5.25, 0.16, 6.7, 0.2);
    box(room, m.cedar, s * 1.15, 1.85, 5.56, 0.14, 2.91, 0.58);
  }
  box(room, m.oak, 0, 3.3, 5.52, 2.46, 0.17, 0.64);
  for (let j = -8; j <= 8; j++) box(room, m.oak, -1, 3.32, j * 0.62, 13.38, 0.09, 0.608);
  for (const z of [-4, -2, 0, 2, 4]) box(room, m.trim, -1, 3.23, z, 13.4, 0.16, 0.19);
  const guard = part(hall);
  box(guard, m.honey, 4.63, 4.4, -2.48, 2.48, 0.11, 0.13);
  for (let i = 0; i < 7; i++) box(guard, m.oak, 3.48 + 0.37 * i, 4.02, -2.48, 0.086, 0.85, 0.086);
  for (let i = 0; i < 17; i++) {
    const t = (i + 0.5) / 17,
      z = 3.9 - t * 6.4,
      y = 0.4 + ((i + 1) * 3.3) / 17;
    box(room, m.oak, 6.82, (y + 0.35) / 2, z, 2.16, y - 0.35, 0.38);
    box(room, m.honey, 6.82, y - 0.01, z, 2.21, 0.08, 0.4);
    if (i > 0 && i % 2 === 0) box(room, m.trim, 5.74, y + 0.28, z, 0.11, 0.93, 0.11);
  }
  box(room, m.trim, 5.74, 3.02, 0.4, 0.16, 0.14, 6.61).rotation.x = Math.atan2(3.3, 6.4);
  // Stone mantel and fire
  const hearth = part(room, -3.26, 0.4, -4.78);
  box(hearth, m.trim, 0, 1, 0, 3.1, 2, 0.64);
  for (let j = 0; j < 6; j++) {
    for (const s of sig)
      box(hearth, m.stone, s * 1.25, j * 0.34 + 0.17, 0.21, 0.69, 0.345, 0.87, 0.079);
  }
  box(hearth, m.oak, 0, 2.11, 0.12, 3.5, 0.26, 1.28, 0.075);
  box(hearth, m.stone, 0, 0.11, 0.43, 3.46, 0.22, 1.36, 0.06);
  ribbon(hearth, 0, 2.08, 0.83, 2.97);
  for (let i = 0; i < 5; i++) {
    const log = mesh(
      hearth,
      new T.CylinderGeometry(0.12, 0.13, 1.09, 10),
      m.oak,
      (i - 2) * 0.29,
      0.29,
      0.47,
    );
    log.rotation.x = 1.44;
  }
  const flame = part(hall, -3.26, 0.78, -4.15);
  for (let j = 0; j < 9; j++) {
    const x = (j - 4) * 0.159;
    const tongue = mesh(
      flame,
      new T.ConeGeometry(0.25, 0.72 + 0.58 * Math.cos(x * 2), 12, 5),
      j % 2 ? m.light : m.glass,
      x,
      0.34,
      0.14 * Math.sin(j),
    );
    tongue.rotation.z = 0.34 * Math.sin(j * 9);
  }
  haze(flame, halo, 0, 0.44, 0.35, 4, 3.8, 0.91);
  const fireplaceLight = at(root, new T.PointLight('#ff8839', 0, 10, 1.6), -3.26, 1.65, -3.15);
  const loftGlow = at(root, new T.PointLight('#ffc588', 0, 8, 1.6), 5, 6, -1.95);
  const roomFill = at(root, new T.PointLight('#ffbd79', 0, 14, 1.54), 1.3, 4.6, 0.11);
  for (const x of [-6.5, -3.26, 1.05, 5.43])
    ribbon(room, x, 6.75, -4.95, x === -6.5 ? 2.07 : x === -3.26 ? 4 : 4.13);
  const rocker = prop(hall, 'Armchair_001', -6.58, 0.41, 1.04, 1.36, 1.95);
  for (const [x, z, w, d] of [
    [-3.65, 1.25, 5.3, 2.69],
    [-6.24, -1.62, 4.6, 4.54],
    [3, 0.7, 6.3, 4.4],
    [-6.55, 1.08, 2.84, 2.8],
  ]) {
    const shade = at(hall, contact(shadow, w, d, 0.63), x, 0.445, z);
    shade.name = 'Floor shading';
  }
  const rug = mesh(room, new T.CylinderGeometry(1, 1, 0.025, 48), m.red, -3.57, 0.412, -0.98);
  rug.scale.set(2.87, 1, 2.62);
  for (const r of [2.14, 2.25])
    mesh(room, new T.TorusGeometry(r, 0.024, 5, 54), m.honey, -3.57, 0.431, -0.98).rotation.x =
      Math.PI / 2;
  prop(hall, 'Couch_', -3.65, 0.42, 1.2, 1.38, Math.PI);
  const tree = part(hall);
  prop(tree, 'Christmass_tree_indoor', -6.12, 0.4, -1.8, 3.94);
  for (let i = 0; i < 3; i++)
    prop(hall, 'Present_00' + (i + 1), -6.6 + i * 0.59, 0.41, -0.64, 0.49 + i * 0.08, 0.38 * i);
  // Holiday table with a berry-coloured runner, candles, and cocoa
  const table = part(room, 3, 0.4, 0.7);
  box(table, m.cedar, 0, 0.84, 0, 3.8, 0.19, 1.45, 0.085);
  box(table, m.red, 0, 0.946, 0, 3.87, 0.045, 0.47);
  for (const x of [-1.53, 1.53])
    for (const z of [-0.56, 0.56]) box(table, m.oak, x, 0.42, z, 0.16, 0.84, 0.16);
  for (const s of sig) {
    box(table, m.oak, 0, 0.45, s * 1.01, 3.32, 0.11, 0.41);
    for (const x of [-1.22, 1.22]) box(table, m.oak, x, 0.21, s * 1.01, 0.19, 0.42, 0.36);
    for (const x of [-1.19, 0.97]) {
      const cup = part(table, x, 0.94, s * 0.43);
      mesh(cup, new T.CylinderGeometry(0.102, 0.083, 0.21, 16), m.red, 0, 0.105, 0);
      mesh(cup, new T.CylinderGeometry(0.094, 0.094, 0.013, 16), m.trim, 0, 0.211, 0);
      mesh(cup, new T.TorusGeometry(0.062, 0.018, 6, 15), m.red, 0.11, 0.118, 0);
    }
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.36,
      y = 1.54 - Math.abs(i) * 0.19;
    box(table, m.honey, x, (y + 0.94) / 2, 0, 0.125, y - 0.94, 0.125);
    puff(table, m.light, x, y + 0.085, 0, 0.055, 0.115, 0.055);
    haze(table, halo, x, y + 0.085, 0, 0.86);
  }
  const frames: CottagePhotoFrame[] = [];
  for (const [i, [id, title, caption]] of signs.entries()) {
    const [x, y, w] = [
        [-3.26, 3.68, 2.18],
        [1.08, 2.36, 2.43],
        [5.49, 5.52, 2.43],
      ][i],
      h = w * 0.75;
    const frame = part(hall, x, y, -4.94);
    frame.name = title;
    box(frame, m.trim, 0, 0, 0, w + 0.64, h + 0.64, 0.26, 0.11);
    box(frame, m.cedar, 0, 0, 0.13, w + 0.5, h + 0.5, 0.19, 0.078);
    box(frame, m.snow, 0, 0, 0.21, w + 0.24, h + 0.24, 0.12, 0.047);
    box(frame, m.gold, 0, 0, 0.27, w + 0.09, h + 0.09, 0.058);
    for (const s of sig)
      for (const t of sig) puff(frame, m.snow, s * (w / 2 + 0.18), t * (h / 2 + 0.18), 0.21, 0.065);
    bake(frame);
    const map = pictures[i];
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    mesh(frame, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }), 0, 0, 0.31);
    frames.push({ id, title, caption, imageUrl: './assets/photo_' + id + '.webp', mesh: frame });
  }
  bake(room);
  bake(sideLights);
  const sideGlows: T.Sprite[] = [];
  sideLights.traverse((node) => {
    if (node instanceof T.Sprite) sideGlows.push(node);
  });
  bake(structure);
  bake(guard);
  const workshop = makeWorkshop(hall, m, shadow);
  // Subtle handcrafted carved-timber village plaques for the three West Lane cottages.
  function cottagePlaque(
    parent: T.Group,
    title: string,
    accentHex: string,
    x: number,
    y: number,
    z: number,
    large = false,
  ) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 144;
    const g2 = c.getContext('2d')!;
    g2.fillStyle = '#2d1c16';
    g2.fillRect(0, 0, 512, 144);
    g2.strokeStyle = '#d4a359';
    g2.lineWidth = 7;
    g2.strokeRect(10, 10, 492, 124);
    g2.fillStyle = accentHex;
    g2.fillRect(20, 20, 472, 104);
    g2.strokeStyle = 'rgba(255, 224, 158, 0.45)';
    g2.lineWidth = 3;
    g2.strokeRect(24, 24, 464, 96);
    g2.fillStyle = '#fff3d4';
    g2.textAlign = 'center';
    g2.textBaseline = 'middle';
    g2.font = '600 54px Fredoka, Nunito, sans-serif';
    g2.fillText(title, 256, 74, 430);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const board = part(parent, x, y, z);
    board.scale.setScalar(large ? 1.69 : 1.36);
    box(board, m.trim, 0, 0, -0.04, 1.88, 0.56, 0.1, 0.025);
    box(board, m.snow, 0, 0.3, -0.02, 1.94, 0.1, 0.14, 0.04);
    mesh(
      board,
      new T.PlaneGeometry(1.76, 0.48),
      new T.MeshBasicMaterial({ map: tex }),
      0,
      0,
      0.018,
    );
  }

  // West Lane shops and Northstar lodges share the same hinged doors.
  const cottageDoors: Array<{
    activity: CottageUse;
    name: string;
    doorLabel: string;
    shell: T.Group;
    doorMesh: T.Group;
    hinge: T.Group;
    doorX: number;
    doorZ: number;
    porchX: number;
    porchZ: number;
    outYaw: number;
    openAmount: number;
    approach: boolean;
  }> = [];

  let clockHands: T.Group[] = [];
  villageBuildings.forEach((cottageSpec, index) => {
    const i = index % 3;
    const { x, z, w, d, angle, name, activity, doorLabel, doorSide } = cottageSpec;
    const g = part(west, x, terrainHeightAt(x, z), z, angle);
    g.name = name;
    g.userData.stageblock = { role: 'support', boundsShape: 'cylinder' };
    const face = d / 2,
      wall = isSport(activity)
        ? [m.honey, m.cedar, m.oak][i]
        : activity === 'Post Office'
          ? m.pine
          : activity === 'Bakery'
            ? m.cedar
            : m.honey,
      high = [3.35, 3.7, 3.18][i];
    box(g, m.stone, 0, 0.17, 0, w + 0.23, 0.56, d + 0.2, 0.115);
    box(g, wall, 0, high / 2, 0, w, high, d, 0.08);
    const front = i === 1;
    gable(
      part(g, 0, high, 0, front ? 0 : Math.PI / 2),
      front ? w : d,
      front ? d : w,
      front ? 3.33 : 2.83,
      wall,
      front,
    );
    chimney(g, i === 2 ? -1.64 : 1.72, high + 3.6, -0.44);
    for (const s of sig) {
      for (const t of sig)
        box(g, m.trim, s * (w / 2 - 0.06), high / 2, t * face, 0.19, high + 0.2, 0.21);
      for (const t of sig)
        windowAt(g, s * (w / 2 + 0.035), 1.69, t * 1.06, 1.05, 1.33, (s * Math.PI) / 2);
      if (!front) windowAt(g, s * (w / 2 + 0.06), high + 0.84, 0, 0.93, 1.06, (s * Math.PI) / 2);
    }
    box(g, m.trim, 0, high - 0.15, face, w + 0.24, 0.18, 0.27);
    const apron = part(g, 0, 2.92, face + 0.36);
    apron.rotation.x = 0.24;
    box(apron, m.trim, 0, 0, 0, w + 0.15, 0.15, 1.19);
    box(apron, m.snow, 0, 0.152, 0, w + 0.34, 0.22, 1.26, 0.11);
    for (const s of sig) box(g, m.trim, s * (w * 0.5 - 0.09), 1.43, face + 0.74, 0.11, 2.92, 0.14);
    const sign = doorSide;
    if (i === 1) {
      for (const lx of [-2.4, -1.54, -0.67, 0.2, 1.07, 1.94]) {
        const ly = 2.45 - 0.18 * Math.cos(2.3 * lx);
        box(g, m.oak, lx, 2.66, face + 1, 0.039, 0.36, 0.04);
        lamp(g, m, lx, ly - 0.19, face + 1, 0.61);
        haze(g, halo, lx, ly - 0.19, face + 1.1, 1.87, 1.87, 0.76);
      }
    }
    // Warm recessed doorway glow behind the swinging door
    box(g, m.glass, 1.31 * sign, 1.32, face + 0.04, 1.24, 2.18, 0.06);
    const doorObj = door(
      g,
      1.31 * sign,
      0.18,
      face + 0.1,
      1.33,
      2.29,
      isSport(activity) ? [m.red, m.pine, m.cedar][i] : i === 2 ? m.pine : m.red,
    );
    box(g, m.oak, 1.31 * sign, 0.12, face + 0.35, 1.98, 0.26, 1.01);
    windowAt(g, -1.15 * sign, 1.64, face + 0.05, i === 0 ? 2.42 : 1.56, 1.31);
    if (activity === 'Post Office') {
      box(g, m.trim, 0, high - 0.08, face + 0.12, w - 0.19, 0.16, 0.23);
    } else if (front) windowAt(g, 0, high + 0.81, face + 0.05, 1.13, 1.24);
    else {
      const dormer = part(g, 1.31 * sign, high + 0.91, face - 0.8);
      box(dormer, wall, 0, -0.49, 0, 1.94, 1.17, 2.1);
      gable(dormer, 1.94, 2.1, 1.14, wall);
      if (isSport(activity)) windowAt(dormer, 0, -0.2, 1.08, 0.73, 0.86);
    }
    for (const s of i === 1 ? [] : [-0.04]) {
      lamp(g, m, s, 2.39, face + 0.37);
      haze(g, halo, s, 2.4, face + 0.65, 2.5);
    }
    if (!isSport(activity)) {
      shopfront(g, m, activity, face);
      shopCrest(g, m, activity, face, high);
    } else if (i === 0) {
      // Bowling Parlor: wooden porch bench + turned maple bowling pins & dark hardwood ball
      box(g, m.oak, -1.3, 0.48, face + 1, 2.36, 0.17, 0.49);
      for (const s of sig) box(g, m.trim, -1.3 + s * 0.9, 0.24, face + 1, 0.14, 0.49, 0.44);
      for (const px of [-2.05, -1.78, -1.52]) {
        mesh(g, new T.CylinderGeometry(0.055, 0.095, 0.44, 10), m.snow, px, 0.79, face + 0.98);
        mesh(g, new T.CylinderGeometry(0.06, 0.06, 0.05, 10), m.red, px, 0.9, face + 0.98);
      }
      puff(g, m.pine, -1.06, 0.71, face + 0.98, 0.145);
    } else if (i === 1) {
      // Archery Cabin: garland + woven straw practice target leaning beside the door + arrow quiver
      ribbon(g, 0, 3.3, face + 0.28, w - 0.45);
      const tStand = part(g, -1.65, 0.82, face + 0.72, 0.22);
      tStand.rotation.x = -0.18;
      mesh(
        tStand,
        new T.CylinderGeometry(0.62, 0.62, 0.14, 22).rotateX(Math.PI / 2),
        m.cedar,
        0,
        0,
        0,
      );
      mesh(
        tStand,
        new T.CylinderGeometry(0.46, 0.46, 0.15, 20).rotateX(Math.PI / 2),
        m.snow,
        0,
        0,
        0.005,
      );
      mesh(
        tStand,
        new T.CylinderGeometry(0.3, 0.3, 0.16, 18).rotateX(Math.PI / 2),
        m.red,
        0,
        0,
        0.01,
      );
      mesh(
        tStand,
        new T.CylinderGeometry(0.14, 0.14, 0.17, 16).rotateX(Math.PI / 2),
        m.gold,
        0,
        0,
        0.015,
      );
      mesh(g, new T.CylinderGeometry(0.12, 0.1, 0.55, 10), m.trim, -0.78, 0.32, face + 0.56);
    } else {
      // Alpine Ski Lodge: firewood stack + leaning vintage wooden skis & bamboo poles
      for (let j = 0; j < 9; j++) {
        const row = Math.floor(j / 4);
        mesh(
          g,
          new T.CylinderGeometry(0.145, 0.145, 0.76, 10),
          m.oak,
          0.75 + (j % 4) * 0.32 + row * 0.15,
          0.145 + row * 0.284,
          face + 0.45,
        ).rotation.x = 1.57;
      }
      for (const sx of [-0.15, 0.04, 0.28, 0.46]) {
        const ski = box(
          g,
          sx < 0.15 ? m.red : m.pine,
          sx,
          0.96,
          face + 0.42,
          0.1,
          1.85,
          0.04,
          0.012,
        );
        ski.rotation.x = -0.22;
        ski.rotation.z = sx < 0.15 ? 0.06 : -0.05;
      }
    }
    for (const s of sig)
      for (let j = 0; j < 5; j++)
        puff(g, m.snow, s * w * 0.51, 0.13, (j - 2) * 1.1, 0.66, 0.18 + j * 0.02, 0.7);
    const pad = contact(shadow, w * 1.77, d * 1.81, 0.65);
    at(g, pad, 0, 0.035, 0);

    // Lit lintels and moulded snow caps tie the two streets together.
    for (const side of [-1, 1]) {
      const col = side * (w / 2 - 0.36);
      box(g, m.trim, col, 1.43, face + 0.18, 0.18, 2.9, 0.24);
      for (const y of [0.34, 2.47]) box(g, m.gold, col, y, face + 0.18, 0.23, 0.096, 0.28);
      if (isSport(activity)) {
        windowAt(g, col * 0.81, 1.53, face + 0.035, 1.06, 1.45);
        for (let j = 0; j < 6; j++)
          box(g, wall, col * 0.83, 0.31 + j * 0.48, face + 0.024, 1.66, 0.064, 0.064);
      }
    }
    if (isSport(activity)) {
      for (let j = -9; j <= 9; j++)
        puff(g, j % 4 === 0 ? m.red : m.light, j * 0.49, high + 0.04, face + 0.31, 0.072);
      box(g, m.oak, 0, 0.07, face + 0.52, w - 0.36, 0.2, 1.16, 0.045);
      for (let j = 0; j < 3; j++)
        box(g, m.trim, 0, 0.173, face + 0.16 + j * 0.31, w - 0.46, 0.016, 0.033);
    }
    // Detach the hinged door before baking the static cottage shell so it swings smoothly!
    g.remove(doorObj);
    bake(g);
    if (activity === 'Post Office') {
      clockHands = [0.39, 0.56].map((length, j) => {
        const pivot = part(g, 0, high + 1.024, face + 0.272 + j * 0.025);
        box(pivot, m.trim, 0, length * 0.5, 0, 0.069, length, 0.04);
        return pivot;
      });
    }
    cottagePlaque(
      g,
      activity,
      activity === 'Bunny Hut' ? '#355637' : ['#5b242c', '#18443f', '#223d58'][i],
      1.31 * sign,
      isSport(activity) ? 3.38 : 3.16,
      face + 1.08,
      isSport(activity),
    );
    const cHinge = part(g, 1.31 * sign - 0.665, 0.18, face + 0.1);
    at(cHinge, doorObj, 0.665, 0, 0);
    bake(doorObj);
    const pose = cottageDoorPose(cottageSpec);
    cottageDoors.push({
      activity,
      name,
      doorLabel,
      shell: g,
      doorMesh: doorObj,
      hinge: cHinge,
      ...pose,
      openAmount: 0,
      approach: false,
    });
  });

  let mode: CottageViewMode = 'exterior';
  let reveal = 0,
    doorOpen = 0,
    approach = false;
  const facadeGlows: T.Sprite[] = [];
  shell.traverse((o) => {
    if (o instanceof T.Sprite) facadeGlows.push(o);
  });
  function draw() {
    const k = T.MathUtils.smootherstep(reveal, 0, 1);
    shell.visible = true;
    hall.visible = reveal > 0 || doorOpen > 0;
    for (const section of [shell, hall]) {
      if (section.visible && !section.parent) root.add(section);
      if (!section.visible && section.parent) section.removeFromParent();
    }
    for (const glow of facadeGlows) glow.visible = reveal < 0.28;
    hinge.rotation.y = doorOpen * 1.58;
    const light = Math.max(k, doorOpen);
    loftGlow.intensity = light * 12;
    roomFill.intensity = light * 44;
    porchLight.intensity = 29 - k * 25;
  }
  draw();
  function setViewMode(next: CottageViewMode, instant = false) {
    mode = next;
    if (instant) {
      reveal = doorOpen = mode === 'exterior' ? 0 : 1;
      draw();
    }
  }
  return {
    root,
    roof,
    doorInteractive,
    cottageDoors,
    photoFrames: frames,
    rocker,
    workshop,
    showLevel(height: number) {
      const rise = T.MathUtils.smootherstep(height, 0.65, 3.5);
      // Tuck the foreground garland behind the lintel before the camera reaches it.
      lintelRibbon.position.y = rise * 0.97;
      sideLights.position.y = rise * 1.46;
      for (const glow of sideGlows) glow.material.opacity = 0.48 - 0.36 * rise;
      roomFill.position.y = 4.6 + rise * 1.24;
    },
    setViewMode,
    approachDoor(x: number, z: number, instant: boolean) {
      approach = Math.abs(x) < 1.72 && z <= -9.7 && z > -15.9;
      for (const cd of cottageDoors) {
        cd.approach = Math.hypot(x - cd.doorX, z - cd.doorZ) < (isSport(cd.activity) ? 2.65 : 1.35);
        if (instant) {
          cd.openAmount = cd.approach ? 1 : 0;
          cd.hinge.rotation.y = cd.openAmount * 1.25;
        }
      }
      if (instant) {
        doorOpen = approach ? 1 : 0;
        draw();
      }
    },
    update(dt: number, t: number) {
      const { phase } = weatherAt(rangeTime());
      clockHands.forEach((hand, i) => {
        hand.rotation.z = -phase * Math.PI * (i ? 48 : 4);
      });
      const open = mode !== 'exterior';
      const k = T.MathUtils.clamp(reveal + (open ? 1 : -1) * dt * 3.3, 0, 1);
      const swing = T.MathUtils.clamp(doorOpen + (approach ? 1 : -1) * dt * 2.75, 0, 1);
      if (k !== reveal || doorOpen !== swing) {
        reveal = k;
        doorOpen = swing;
        draw();
      }
      for (const cd of cottageDoors) {
        const nextOpen = T.MathUtils.clamp(cd.openAmount + (cd.approach ? 1 : -1) * dt * 2.8, 0, 1);
        if (nextOpen !== cd.openAmount) {
          cd.openAmount = nextOpen;
          cd.hinge.rotation.y = nextOpen * 1.25;
        }
      }
      flame.children
        .slice(0, 9)
        .forEach((o, i) => (o.scale.y = 0.87 + 0.26 * Math.sin(t * 7 + i * 4)));
      flame.scale.y = 0.85 + 0.13 * Math.cos(t * 11) + 0.15 * Math.sin(t * 6);
      fireplaceLight.intensity = Math.max(doorOpen, reveal) * (21 + flame.scale.y * 6);
      smoke.forEach((obj, j) => {
        const f = (t * 0.217 + j * 0.166667 + 0.04 * Math.floor(j / 6)) % 1;
        obj.position.set(
          1.46 * f + 0.16 * Math.sin(t * 1.2 + f * 7),
          0.24 + 3.47 * f,
          0.24 * Math.sin(t + f * 8),
        );
        obj.scale.setScalar(0.53 + 2.14 * f);
        obj.material.opacity = 0.51 * (1 - f);
      });
    },
  };
}
