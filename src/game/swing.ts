import * as T from 'three';
import { at, bake, box, haze, lamp, mesh, part, puff, type Palette } from '../world/timber';
import type { WorldBuildContext } from '../world/types';
import { fadeName, ground, makeNameplate } from './cast';
import { landmarks } from './layout';
import { contact } from './yard';

export async function makeSwing(ctx: WorldBuildContext, m: Palette, shadow: T.Texture) {
  const { scene: rider } = await ctx.gltfLoader.loadAsync('./cast/dori.glb');
  const { x, z } = landmarks.swing;
  const root = part(ctx.scene, x, ground(x, z), z, -0.46);
  root.name = 'Dori’s cedar swing';
  // The joinery, pegs, lights and crossbar are one grounded structure.
  root.userData.stageblock = { role: 'prop' };
  const frame = part(root);
  box(frame, m.oak, 0, 3.68, 0, 3.72, 0.26, 0.31, 0.08);
  box(frame, m.snow, 0, 3.856, 0, 3.77, 0.17, 0.39, 0.08);
  const sides = [-1, 1];
  for (const s of sides) {
    for (const t of sides) {
      box(frame, m.cedar, s * 1.26, 1.81, t * 0.461, 0.21, 3.8, 0.21, 0.052).rotation.x = -t * 0.25;
      puff(frame, m.snow, s * 1.26, 0.082, t * 0.92, 0.4, 0.165, 0.32);
      at(root, contact(shadow, 1.4, 1.16), s * 1.26, 0.03, t * 0.92);
    }
    box(frame, m.trim, s * 1.26, 1.13, 0, 0.234, 0.15, 1.51);
    box(frame, m.oak, s * 1.035, 3.34, 0, 0.184, 0.9, 0.2).rotation.z = s * 0.64;
    lamp(frame, m, s * 1.59, 3.25, 0, 0.76);
    haze(root, ctx.pbr.warmHaloMap, s * 1.59, 3.25, 0.1, 1.9);
    mesh(frame, new T.TorusGeometry(0.094, 0.031, 6, 16), m.gold, 0.49 * s, 3.535, 0).rotation.y =
      Math.PI / 2;
  }
  for (let i = -12; i <= 12; i++) {
    const x = i * 0.134,
      y = 3.49 + 0.18 * (x / 1.6) ** 2;
    puff(frame, m.pine, x, y, 0.205, 0.133, 0.089, 0.096).rotation.z = i * 0.05;
    if (i % 2 === 0) puff(frame, i % 4 === 0 ? m.light : m.red, x, y - 0.059, 0.278, 0.058);
  }
  bake(frame);
  const pivot = part(root, 0, 3.51, 0);
  pivot.name = 'Dori';
  pivot.userData.stageblock = { role: 'actor', allowFloat: true, allowOverlap: true };
  const seat = part(pivot);
  box(seat, m.oak, 0, -2.539, 0, 1.21, 0.144, 0.65, 0.065);
  box(seat, m.red, -0.034, -2.432, -0.024, 0.864, 0.097, 0.541, 0.048);
  // The source is seated. Run each rope through the corresponding closed hand.
  const size = 0.97,
    centerY = -2.398 + 0.31 * size,
    centerZ = 0.315 * size;
  for (const s of sides) {
    const grip = new T.Vector3(
      0.444 * s * size,
      centerY + (s < 0 ? 0.5 : 0.435) * size,
      centerZ - (s < 0 ? 0.074 : 0.22) * size,
    );
    const top = new T.Vector3(s * 0.49, 0, 0);
    const knot = new T.Vector3(s * 0.49, -2.49, 0.18);
    for (const [a, b] of [
      [top, grip],
      [grip, knot],
      [grip, new T.Vector3(s * 0.49, -2.49, -0.23)],
    ]) {
      mesh(seat, new T.TubeGeometry(new T.LineCurve3(a, b), 1, 0.023, 8), m.honey, 0, 0, 0);
    }
    for (const z of [-0.23, 0.18]) puff(seat, m.gold, 0.49 * s, -2.601, z, 0.052);
  }
  bake(seat);
  rider.scale.multiplyScalar(size);
  at(pivot, rider, 0, centerY, centerZ);
  rider.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.castShadow = true;
    if (o.material instanceof T.MeshStandardMaterial) {
      o.material.envMapIntensity = 0.48;
      o.material.normalScale.set(0.17, 0.17);
      o.material.roughnessMap = null;
      o.material.roughness = 0.81;
      o.material.metalness = 0.038;
      o.material.emissiveMap = o.material.map;
      o.material.emissive.set('#ffdbba');
      o.material.emissiveIntensity = 0.16;
    }
  });
  const name = at(pivot, makeNameplate('Dori'), 0, centerY + 1.2, 0.25);
  const shade = at(root, contact(shadow, 2.33, 1.4, 0.67), 0, 0.035, 0);
  let energy = 0,
    boost = 0;
  return {
    push() {
      energy = 1;
    },
    get status() {
      return { angle: pivot.rotation.x, boost, visible: name.visible };
    },
    update(dt: number, t: number, p: T.Vector3, indoor: boolean, reduced: boolean) {
      root.visible = !indoor;
      energy *= Math.exp(-0.19 * dt);
      boost += (energy - boost) * (1 - Math.exp(-dt * 3));
      const angle = reduced ? 0 : Math.sin(t * 1.94) * (0.221 + 0.248 * boost);
      pivot.rotation.x = angle;
      shade.position.z = 0.13 - 2.52 * Math.sin(angle);
      fadeName(name, p.distanceTo(root.position), ctx.camera);
    },
  };
}
