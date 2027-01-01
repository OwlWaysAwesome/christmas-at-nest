import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { CROSSBAR, GOAL, W, H } from '../../../server/rink.mjs';
import { sculpt } from '../../characters/sculpt';
import { part } from '../../world/timber';
import type { WorldBuildContext } from '../../world/types';
import {
  buildNestPinePrototype,
  createNestVenueAtmosphere,
  createSoftDiscTexture,
  makeCanvasTexture,
  V,
} from '../games/worldKit';
import { coats, icePaint } from './paint';
import { starShape } from './skater';

export const units = 30;
export const X = (x: number) => (x - W / 2) / units;
export const Z = (y: number) => (y - H / 2) / units;
const half = W / 2 / units,
  side = H / 2 / units;
const white = '#eeeaff',
  wood = '#703e37',
  cedar = '#aa5940',
  amber = '#ffce65',
  blue = '#163660';

export function arena(ctx: WorldBuildContext) {
  const small = matchMedia('(pointer:coarse)').matches;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2('#6686bc', 0.007);
  const environment = part(scene);
  const air = createNestVenueAtmosphere(environment, false);
  air.keyLight.castShadow = false;
  air.keyLight.intensity = 2.05;
  const front = new T.DirectionalLight('#ffe4bc', 2.25);
  front.position.set(5, 12, 9);
  scene.add(front);
  const satin = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 14,
    specular: 0x28233a,
    toneMapped: false,
  });
  const glow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const timber = new T.MeshLambertMaterial({ vertexColors: true, toneMapped: false });
  const b = sculpt(scene, timber),
    lights = sculpt(scene, glow);
  // Bake pools of lantern light and occlusion into the snow beyond the boards.
  const snow = makeCanvasTexture(1024, 1024, (c, w, h) => {
    c.translate(w / 2, h / 2);
    c.scale(16, 16);
    c.fillStyle = '#324f78';
    c.fillRect(-32, -32, 64, 64);
    function pool(x: number, z: number, r: number, color: string) {
      const g = c.createRadialGradient(x, z, 0, x, z, r);
      g.addColorStop(0, color);
      g.addColorStop(1, color.slice(0, 7) + '00');
      c.fillStyle = g;
      c.fillRect(x - r, z - r, r * 2, r * 2);
    }
    for (let i = 0; i < 120; i++)
      pool(Math.sin(i * 37) * 26, Math.cos(i * 2) * 26, 4.3, '#96bef62e');
    for (const i of [-1, 1]) {
      for (let j = -15; j <= 15; j++) pool(j, i * 9.5, 3, '#02113277');
      for (let j = -9; j <= 9; j++) pool(i * 15.5, j, 3, '#02113277');
      for (let j = -2; j <= 2; j++) pool(j * 6, i * 11.4, 3.3, '#ffc87899');
      for (let j = -1; j <= 1; j++) pool(i * 17.9, j * 6.8, 3.1, '#ffd5989d');
      pool(i * 15.75, 0, 4, i === 1 ? '#00e4e68f' : '#ee33588f');
    }
    for (let j = 0; j < 20000; j++) {
      c.fillStyle = j % 2 ? '#ffffff1c' : '#1524481c';
      c.fillRect(Math.random() * 64 - 32, Math.random() * 64 - 32, 0.078, 0.078);
    }
  }).tex;
  const ground = new T.Mesh(
    new T.PlaneGeometry(64, 64),
    new T.MeshBasicMaterial({ map: snow, toneMapped: false }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.087;
  scene.add(ground);
  // Extend the snow underneath the horizon on ultrawide displays.
  const horizon = new T.Mesh(
    new T.PlaneGeometry(280, 280),
    new T.MeshBasicMaterial({ color: '#324f78', toneMapped: false }),
  );
  horizon.rotation.x = -Math.PI / 2;
  horizon.position.y = -0.14;
  scene.add(horizon);
  const ice = new T.PlaneGeometry(2 * half + 0.2, 2 * side + 0.2);
  const paints = [icePaint(false), icePaint(true)];
  const surface = new T.Mesh(
    ice,
    new T.MeshBasicMaterial({
      map: paints[1],
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.renderOrder = -10;
  scene.add(surface);
  // The mirror sits under the painted frost. A low-resolution pass softens
  // reflected silhouettes without filtering the gameplay layer.
  const mirror = new Reflector(ice, {
    textureWidth: small ? 288 : 640,
    textureHeight: small ? 352 : 384,
    color: 0x909fb4,
    multisample: 0,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -0.018;
  scene.add(mirror);
  const nets = part(scene),
    fills = part(scene);
  const gates = sculpt(fills, timber);
  const goals: T.MeshPhongMaterial[] = [];
  const bulbs: number[] = [];
  const lamp = (x: number, y: number, z: number, r = 0.088) => {
    lights.piece(new T.IcosahedronGeometry(r, 0), '#fff2ad', x, y, z);
    bulbs.push(x, y, z);
  };
  const gap = GOAL / units,
    bar = CROSSBAR / units;
  for (const i of [-1, 1]) {
    const frame = satin.clone();
    goals.push(frame);
    const net = sculpt(nets, frame);
    net.block('#739cba', i * 15.8, -0.105, 0, 1.62, 0.16, 7.22);
    const x = i * half,
      color = coats[i > 0 ? 1 : 0];
    b.block(blue, 0, 0.29, i * (side + 0.22), 30.9, 0.96, 0.46);
    b.block('#d8efff', 0, 0.46, i * (side + 0.22), 30.85, 0.48, 0.49);
    b.block(wood, 0, 0.819, i * (side + 0.22), 30.98, 0.23, 0.57);
    b.block(white, 0, 0.953, i * (side + 0.22), 30.99, 0.08, 0.58);
    for (let j = -14; j <= 14; j++) {
      if (j % 2 === 0) b.block(blue, j, 0.36, i * (side + 0.22), 0.115, 0.78, 0.53);
      lamp(j, 0.779, i * (side - 0.09));
    }
    for (const k of [-1, 1]) {
      const z = (k * (side + gap)) / 2;
      b.block(blue, x + i * 0.21, 0.3, z, 0.46, 1, side - gap);
      b.block(color, x + i * 0.21, 0.77, z, 0.61, 0.25, side - gap);
      b.block(white, x + i * 0.21, 0.918, z, 0.61, 0.073, side - gap);
      for (let j = 4; j <= 9; j++) lamp(x, 0.78, k * j);
      net.block(color, x, bar, gap * k, 0.28, 0.28, 0.28);
      net.block(color, x, bar / 2, gap * k, 0.25, bar, 0.25);
      net.block(color, x + i * 0.8, 0.12, gap * k, 1.66, 0.19, 0.19);
      net.block(color, x + i * 1.6, bar / 2, gap * k, 0.13, bar, 0.13);
      net.block(color, x + i * 0.8, bar, gap * k, 1.64, 0.14, 0.14);
      for (let j = 1; j <= 5; j++)
        net.block(white, x + i * 0.28 * j, bar / 2, gap * k, 0.037, bar, 0.037);
    }
    net.block(color, x, bar, 0, 0.245, 0.245, gap * 2);
    net.block(color, x + i * 1.6, bar, 0, 0.175, 0.175, gap * 2);
    for (let j = -12; j <= 12; j++) {
      net.block(white, x + i * 1.6, bar / 2, (j * gap) / 12, 0.041, bar, 0.041);
      net.block(white, x + i * 0.8, bar, (j * gap) / 12, 1.6, 0.041, 0.041);
    }
    for (let j = 0; j < 8; j++)
      net.block(white, x + i * 1.6, (j * bar) / 8, 0, 0.046, 0.046, gap * 2);
    net.finish();
    gates.block(blue, x + i * 0.21, 0.3, 0, 0.46, 1, gap * 2);
    gates.block(color, x + i * 0.21, 0.77, 0, 0.61, 0.25, gap * 2);
    gates.block(white, x + i * 0.21, 0.918, 0, 0.61, 0.073, gap * 2);
  }
  gates.finish();
  function lantern(x: number, z: number) {
    b.block(wood, x, 0.56, z, 0.24, 1.32, 0.24);
    lights.block(amber, x, 1.54, z, 0.42, 0.65, 0.42);
    b.block(blue, x, 1.22, z, 0.58, 0.12, 0.58);
    b.piece(new T.ConeGeometry(0.56, 0.39, 4), white, x, 2, z, 0, 0, 0.785);
    for (const a of [-1, 1])
      for (const k of [-1, 1]) b.block(wood, x + a * 0.22, 1.56, z + k * 0.22, 0.058, 0.67, 0.058);
    bulbs.push(x, 1.55, z + 0.29);
  }
  for (const sign of [-1, 1]) {
    for (const z of [-6.8, 6.8]) lantern(sign * 17.9, z);
    for (const x of [6, 12]) lantern(sign * x, 11.4);
    for (let j = 0; j < 20; j++) {
      b.piece(
        new T.IcosahedronGeometry(1, 1).scale(1.43, 0.29 + 0.25 * Math.cos(j), 0.81),
        '#acbcd9',
        sign * (0.44 + j * 0.85),
        -0.054,
        10.37 + Math.sin(j * 33) * 0.28,
      );
    }
  }
  for (let j = -8; j <= 8; j++) lamp(j * 1.74, 0.684, 9.529, 0.097);

  // Two banks of spectators leave the foreground clear in both camera orientations.
  const stands = part(scene);
  const fans = sculpt(stands, timber);
  const caps = [coats[0], '#ffc43f', '#ae6dec', coats[1], '#f56c42'];
  for (let row = 0; row < 2; row++) {
    fans.block(wood, 0, 0.42 + row * 0.49, -11.6 - row * 1.33, 28, 1.1 + row * 0.98, 1.39);
    for (let n = 0; n < 21; n++) {
      const x = (n - 10) * 1.27 + 0.2 * row,
        z = -11.58 - row * 1.36,
        y = 1.38 + row * 0.96 + 0.1 * Math.sin(n * 12.5);
      const color = caps[(n * 3 + row) % caps.length];
      const ball = (c: string, x: number, y: number, z: number, r: number) =>
        fans.piece(new T.DodecahedronGeometry(r, 0), c, x, y, z);
      ball('#1b2646', x, y, z, 0.484);
      ball('#fff6e6', x, y - 0.047, z + 0.22, 0.36);
      ball(color, x, y + 0.302, z, 0.402);
      ball(white, x, y + 0.728, z, 0.104);
      ball('#ff9121', x, y, z + 0.566, 0.085);
      for (const sign of [-1, 1]) ball(blue, x + sign * 0.135, y + 0.065, z + 0.539, 0.049);
    }
  }
  fans.finish();
  // Sagging festoon lights and pennants along the grandstand.
  for (const x of [-15, -5, 5, 15]) {
    b.block(wood, x, 2.85, -13.4, 0.25, 6.1, 0.25);
    lamp(x, 6, -13.4, 0.241);
    if (x === 15) continue;
    const wire = (t: number) => 5.8 - 4.8 * t * (1 - t);
    for (let j = 0; j < 16; j++) {
      const t = j / 16,
        y = wire(t),
        dy = wire(t + 1 / 16) - y;
      b.block(
        blue,
        x + 10 * t + 0.3125,
        y + dy / 2,
        -13.4,
        0.7,
        0.057,
        0.057,
        Math.atan2(dy, 0.625),
      );
      lamp(x + 10 * t, y - 0.09, -13.4, 0.112);
      if (j % 2)
        b.piece(
          new T.ConeGeometry(0.326, 0.72, 3),
          caps[(x + j + 15) % 5],
          x + 10 * t,
          y - 0.42,
          -13.39,
          Math.PI,
        );
    }
  }
  const forest = part(environment);
  const trees = buildNestPinePrototype(ctx)(forest, 64);
  for (let i = 0; i < 32; i++) {
    const scale = 0.8 + 0.25 * Math.cos(i * 41);
    if (i % 2 === 0) trees.add(-43 + i * 2.8, -0.4, -30 + Math.sin(i * 7) * 4, scale * 1.8, i);
    if (i < 18 && i % 2 === 0) trees.add(19 + Math.sin(i) * 1.7, -0.44, -18 + i * 2.1, scale, i);
    if (i < 10 && i % 2 === 0)
      trees.add(-20 - Math.abs(4 - i), -0.36, -19 + i * 3.65, scale * 0.91, i);
  }
  for (let i = 0; i < 10; i++) {
    const x = -19 + 4.1 * i;
    trees.add(x, -0.33, 16.2 + 2 * Math.cos(i * 33), 0.65 + 0.18 * Math.cos(i * 12.1), i);
  }
  trees.commit();
  // Only the close silhouettes need reflections. Skip the distant forest
  // and audience for the mirror pass.
  forest.traverse((o) => o.layers.set(1));
  stands.traverse((o) => o.layers.set(1));
  for (let j = -3; j <= 3; j++) {
    const x = j * 7.52,
      z = -19 - Math.abs(Math.sin(j * 32)) * 4;
    const h = 4 + 0.94 * Math.cos(j * 3);
    b.block(cedar, x, h / 2, z, 5.8, h, 5.3);
    b.piece(
      new T.CylinderGeometry(3.73, 3.73, 5.31, 3, 1, false, 0),
      wood,
      x,
      h - 1.39,
      z,
      0,
      Math.PI / 2,
    );
    for (const k of [-1, 1]) {
      b.block(wood, x + k * 1.67, h + 0.64, z, 4.63, 0.43, 6.26, -k * 0.64);
      b.block(white, x + k * 1.67, h + 0.948, z, 4.68, 0.42, 6.35, -k * 0.64);
      for (let n = 0; n < 7; n++) lamp(x + k * (0.34 + n * 0.45), h + 1.83 - 0.334 * n, z + 3.15);
      lights.block(amber, x + 1.54 * k, 2.18, z + 2.68, 1.43, 1.73, 0.089);
      b.block(wood, x + 1.54 * k, 2.18, z + 2.75, 0.14, 1.77, 0.1);
      b.block(wood, x + 1.54 * k, 2.18, z + 2.75, 1.52, 0.14, 0.1);
    }
    lights.piece(starShape().scale(0.56, 0.56, 0.56), amber, x, h + 0.19, z + 2.75);
  }
  b.finish();
  lights.finish();
  const halo = createSoftDiscTexture();
  const garland = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(bulbs, 3)),
    new T.PointsMaterial({
      size: 1.43,
      map: halo,
      blending: T.AdditiveBlending,
      color: 0xff9d2b,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
    }),
  );
  scene.add(garland);
  const key = new T.DirectionalLight('#aacfff', 0.86);
  key.position.copy(V(-12, 6, -5));
  scene.add(key);
  function update(
    camera: T.PerspectiveCamera,
    time: number,
    hockey: boolean,
    lobby: boolean,
    cheer: boolean,
    end = 0,
  ) {
    camera.layers.enable(1);
    air.update(time, camera);
    stands.visible = !lobby;
    surface.material.map = paints[+hockey];
    mirror.visible = lobby || !small;
    surface.material.opacity = lobby ? 0.37 : small ? 0.985 : 0.908;
    nets.visible = hockey;
    goals.forEach((mat, i) => {
      const near = end === (i ? -1 : 1);
      mat.transparent = near;
      mat.opacity = near ? 0.24 : 1;
      mat.depthWrite = !near;
    });
    fills.visible = !hockey;
    stands.position.y = (cheer ? 0.39 : 0.062) * Math.abs(Math.sin(time * (cheer ? 14 : 3)));
  }
  function dispose() {
    const geometries = new Set<T.BufferGeometry>(),
      materials = new Set<T.Material>(),
      textures = new Set<T.Texture>(paints);
    scene.traverse((obj) => {
      if (obj instanceof T.InstancedMesh) obj.dispose();
      if (!(obj instanceof T.Mesh || obj instanceof T.Points)) return;
      geometries.add(obj.geometry);
      if (obj !== mirror) materials.add(obj.material);
      if (obj.material.map) textures.add(obj.material.map);
      if (obj.material instanceof T.ShaderMaterial && obj.material.uniforms.uMap)
        textures.add(obj.material.uniforms.uMap.value);
    });
    // The forest borrows the village bark and snow textures.
    textures.delete(ctx.pbr.oak.map);
    textures.delete(ctx.pbr.snow.normalMap);
    mirror.dispose();
    for (const group of [geometries, materials, textures]) group.forEach((o) => o.dispose());
  }
  return { scene, satin, halo, update, dispose };
}
