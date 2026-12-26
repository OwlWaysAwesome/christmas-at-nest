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
  // A low rail on the back gives both palms a solid contact on the return stroke.
  for (const side of sides) box(seat, m.oak, side * 0.39, -2.577, -0.301, 0.065, 0.15, 0.065);
  box(seat, m.honey, 0, -2.636, -0.301, 0.89, 0.084, 0.085, 0.035);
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
  const bone = (key: string) => rider.getObjectByName(key)!;
  const neck = bone('Neck'),
    spine = bone('Spine'),
    hair = bone('Hair');
  const limbs = ['L', 'R'].map((side) => ({
    thigh: bone('Thigh' + side),
    knee: bone('Knee' + side),
    ankle: bone('Ankle' + side),
    arm: bone('Shoulder' + side),
    elbow: bone('Forearm' + side),
  }));
  // Her right hand stays on the rope. The left arm can reach around a
  // visitor once the swing has settled, then return to the same grip.
  const free = limbs[0];
  const hand = bone('GripL');
  const anchor = hand.position.clone();
  const forearm = new T.Vector3()
    .subVectors(anchor, spine.position)
    .sub(free.arm.position)
    .sub(free.elbow.position);
  const upper = new T.Vector3(),
    lower = new T.Vector3(),
    wrist = new T.Vector3();
  const rotate = new T.Quaternion();
  let embrace = 0;
  function returnHug(weight: number) {
    hand.position.copy(anchor);
    hand.quaternion.identity();
    if (weight < 0.001) return;
    // Pass outside the rope and cradle the back of the visitor's head.
    hand.position.lerp(wrist.set(0.374, 0.027, 0.218).sub(hand.parent!.position), weight);
    hand.position.x += 0.078 * Math.sin(Math.PI * weight);
    hand.rotation.x = 1.68 * weight;
    hand.getWorldPosition(wrist);
    spine.worldToLocal(wrist).sub(free.arm.position);
    const a = free.elbow.position.length(),
      b = forearm.length();
    const d = Math.min(a + b - 0.001, wrist.length());
    const reach = (a * a - b * b + d * d) / (2 * d);
    wrist.normalize();
    upper.set(0.68, -1, -0.34);
    upper
      .addScaledVector(wrist, -upper.dot(wrist))
      .setLength(Math.sqrt(Math.max(0, a * a - reach * reach)))
      .addScaledVector(wrist, reach);
    lower.copy(wrist).multiplyScalar(d).sub(upper);
    rotate.setFromUnitVectors(wrist.copy(free.elbow.position).normalize(), upper.normalize());
    free.arm.quaternion.slerp(rotate, weight);
    rotate.setFromUnitVectors(wrist.copy(forearm).normalize(), lower.normalize());
    free.elbow.quaternion.slerp(rotate.premultiply(free.arm.quaternion.clone().invert()), weight);
  }
  const viewer = new T.Vector3();
  const seatPoint = new T.Vector3();
  const origin = root.position;
  let angle = 0,
    velocity = 0,
    kick = 0,
    hello = 0,
    cuddle = 0,
    looks = 0;
  const omega = Math.sqrt(9.81 / 2.53);
  const amplitude = () => Math.hypot(angle, velocity / omega);
  const maximum = (reduced: boolean) => (reduced ? 0.115 : 0.56);
  return {
    root,
    get position() {
      return pivot.localToWorld(seatPoint.set(0, -2.54, 0));
    },
    // Predict the rear turning point so the player waits clear of the moving seat.
    rearZ() {
      const a = amplitude();
      return -2.636 * Math.sin(a) - 0.363 * Math.cos(a);
    },
    handle(side: number) {
      return pivot.localToWorld(new T.Vector3(side * 0.185, -2.636, -0.363));
    },
    ready() {
      return (
        amplitude() < 0.015 ||
        (angle > 0 && velocity <= 0 && -velocity < amplitude() * omega * 0.19)
      );
    },
    push(reduced: boolean) {
      // Add kinetic energy in the forward direction without teleporting the seat.
      const peak = Math.min(maximum(reduced), amplitude() + (reduced ? 0.038 : 0.185));
      velocity = -omega * Math.sqrt(Math.max(0, peak * peak - angle * angle));
      kick = 1;
    },
    greet() {
      hello = 1.85;
    },
    get status() {
      return { angle, amplitude: amplitude(), boost: amplitude() / 0.56, visible: name.visible };
    },
    update(
      dt: number,
      t: number,
      p: T.Vector3,
      indoor: boolean,
      reduced: boolean,
      hugging: boolean,
      squeeze = 0,
    ) {
      root.visible = !indoor;
      const cap = maximum(reduced);
      // Integrate the damped oscillator analytically, even on slow frames.
      const damping = hugging ? 4.8 : amplitude() > cap ? 2.5 : 0.042;
      const decay = Math.exp(-damping * dt);
      const c = Math.cos(dt * omega),
        s = Math.sin(dt * omega);
      const old = angle;
      angle = decay * (angle * c + (velocity * s) / omega);
      velocity = decay * (velocity * c - old * omega * s);
      pivot.rotation.x = angle;
      shade.position.z = 0.06 - 2.52 * Math.sin(angle);
      kick *= Math.exp(-dt * 1.7);
      hello = Math.max(0, hello - dt);
      const near = 1 - T.MathUtils.smoothstep(p.distanceTo(origin), 2.2, 5.6);
      root.worldToLocal(viewer.copy(p));
      const gaze = T.MathUtils.clamp(
        Math.atan2(viewer.x + 0.1, Math.max(0.4, viewer.z)),
        -0.68,
        0.68,
      );
      looks += (gaze * near - looks) * (1 - Math.exp(-dt * 3));
      cuddle += (Number(hugging) - cuddle) * (1 - Math.exp(-dt * 3.5));
      const breath = reduced ? 0 : Math.sin(t * 2.55);
      const nod = Math.sin(hello * Math.PI * 2.16) * Math.sin((hello * Math.PI) / 1.85);
      const lean = breath * 0.021 + angle * 0.31 + kick * 0.07 + cuddle * 0.255;
      spine.rotation.set(lean, 0.16 * cuddle, -0.095 * cuddle);
      neck.rotation.set(
        0.12 * near - 0.52 * lean + 0.13 * nod,
        looks * 0.68 + 0.08 * breath,
        0.055 * breath + 0.13 * cuddle,
      );
      hair.rotation.set(-0.55 * lean + 0.11 * velocity, -0.54 * neck.rotation.y, -0.065 * nod);
      limbs.forEach(({ thigh, knee, ankle, arm, elbow }, i) => {
        const dangling = reduced ? 0 : 0.086 * Math.sin(t * 2.15 + i * 1.8);
        thigh.rotation.y = -0.54 * cuddle;
        knee.rotation.x = dangling + angle * 0.58 - 0.21 * kick + 0.1 * cuddle;
        ankle.rotation.x = -0.42 * dangling - 0.11 * velocity + 0.1 * kick;
        arm.rotation.x = -lean * 0.74;
        elbow.rotation.x = -0.45 * lean;
      });
      embrace += (squeeze - embrace) * (1 - Math.exp(-dt * 14));
      returnHug(embrace);
      fadeName(name, p.distanceTo(origin), ctx.camera);
    },
  };
}
export type Swing = Awaited<ReturnType<typeof makeSwing>>;
