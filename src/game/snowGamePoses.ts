import * as T from 'three';
import type { SnowRound } from '../../server/snowGames.mjs';
import { ground, type Actor } from './cast';
import { sides, smooth } from './pose';

const { sin, cos, PI } = Math;
const { lerp, clamp } = T.MathUtils;

export function piggyback(
  carrier: Actor,
  rider: Actor,
  r: SnowRound,
  now: number,
  reduced: boolean,
) {
  const age = (now - r.starts) / 1000;
  const t = r.finished ? (now - r.finished) / 1000 : 0;
  const drop = smooth(t, 0.08, 0.91);
  const tumble = drop * (1 - smooth(t, 1.5, 2.32));
  if (r.finished) carrier.step(0, r.center.x, r.center.z, r.yaw, 0, true);
  const wobble =
    r.warning && !reduced ? 0.13 * sin(age * 11) * smooth(now - r.warning, 0, 550) * (1 - drop) : 0;
  const weight = smooth(age, 0, 0.55),
    lift = smooth(age, 0.13, 0.64);
  const crouch = 0.19 * (1 - smooth(age, 0.25, 0.64)) * smooth(age, 0, 0.22);
  const p = carrier.root.position,
    angle = carrier.root.rotation.y;
  const back = lerp((carrier.pose.arms ? 0.42 : 0.28) * weight, 1.23, drop);
  const bob = reduced ? 0 : 0.023 * sin(age * 7);
  const seat = carrier.scale * (carrier.pose.arms ? 0.73 : 0.89);
  const h = seat - (rider.pose.arms ? rider.scale * 0.485 : 0);
  const origin = rider.root.position;
  const x = lerp(origin.x, p.x - sin(angle) * back, weight);
  const z = lerp(origin.z, p.z - cos(angle) * back, weight);
  // The rider's root remains at snow level for travel and collision tests.
  rider.step(
    0,
    x,
    z,
    angle,
    (h + bob - crouch) * lift * (1 - drop),
    true,
    lerp(p.y, ground(x, z), drop),
  );
  rider.shade.visible = rider.penumbra.visible = lift < 0.35 || drop > 0.85;
  const a = carrier.pose,
    b = rider.pose;
  a.crouch(crouch);
  a.tilt('Chest', 0.25 * weight * (1 - drop), 0, wobble);
  a.tilt('Head', -0.17 * weight);
  b.tilt('Chest', 0.28 * lift * (1 - drop), 0, -wobble);
  if (tumble) {
    for (const pose of [a, b]) {
      pose.shift(0, (pose === a ? -0.43 : -0.51) * tumble, 0);
      pose.tilt('Hips', (pose === a ? -0.49 : -1.3) * tumble);
    }
  }
  b.tilt('Head', -0.15 * lift, 0.11 * lift);
  for (const side of sides) {
    const suffix = side > 0 ? 'L' : 'R';
    b.tilt(
      'Thigh' + suffix,
      -1.48 * lift * (1 - drop) - 0.47 * tumble,
      0,
      0.58 * side * lift * (1 - drop),
    );
    if (tumble) {
      a.tilt('Thigh' + suffix, -1.12 * tumble);
      a.tilt('Knee' + suffix, 0.32 * tumble);
      for (const pose of [a, b]) pose.reach(side, pose.point(side * 0.65, 0.42, 0.22), tumble);
    }
    b.tilt('Knee' + suffix, (1.53 + bob * 3) * lift * (1 - drop) + 0.9 * tumble);
    b.tilt('Foot' + suffix, -0.26 * lift * (1 - drop));
    a.reach(side, a.point(side * 0.29, seat - 0.17, -0.21), weight * (1 - drop), 1.1, 0.36, 0.8);
    b.reach(
      side,
      a.point(side * 0.21, carrier.scale * 0.72, 0.16),
      weight * (1 - drop),
      1.25,
      0.3,
      0.1,
    );
  }
}

// A taut three-strand rope with a loose center ribbon and contrasting team grips.
// Clone the template for simultaneous matches and share all geometry and materials.
export function ropeTemplate() {
  const root = new T.Group(),
    cord = new T.Group();
  const gold = new T.MeshStandardMaterial({ color: 0xffcd67, roughness: 0.86 });
  const red = new T.MeshStandardMaterial({ color: 0xff3a4a, emissive: 0x520811 });
  const blue = new T.MeshStandardMaterial({ color: 0x31bcff, emissive: 0x08345a });
  const cream = new T.MeshStandardMaterial({ color: 0xfff0c9 });
  const grip = new T.CylinderGeometry(0.057, 0.057, 0.42, 12).rotateX(PI / 2);
  const band = new T.CylinderGeometry(0.059, 0.059, 0.05, 12).rotateX(PI / 2);
  for (const s of sides) {
    const flag = new T.Mesh(new T.BoxGeometry(0.08, 0.06, 0.88), s < 0 ? red : blue);
    flag.rotation.y = PI / 2;
    flag.position.z = s * 0.85;
    root.add(flag);
    const end = new T.Group();
    for (let i = 0; i < 3; i++) {
      const points = Array.from({ length: 193 }, (_, k) => {
        const a = (k * PI) / 4 + (i * PI * 2) / 3;
        return new T.Vector3(0.021 * cos(a), 0.021 * sin(a), (s * k) / 192);
      });
      end.add(
        new T.Mesh(
          new T.TubeGeometry(new T.CatmullRomCurve3(points), 192, 0.021, 5),
          i === 0 ? cream : gold,
        ),
      );
    }
    end.name = 'end' + s;
    cord.add(end);
    for (let i = 0; i < 3; i++) {
      const handle = new T.Group();
      handle.name = 'handle' + s + ':' + i;
      handle.add(new T.Mesh(grip, s < 0 ? red : blue));
      for (const sign of sides) {
        const ring = new T.Mesh(band, cream);
        ring.position.z = sign * 0.15;
        handle.add(ring);
      }
      cord.add(handle);
    }
  }
  const ribbon = new T.Mesh(new T.BoxGeometry(0.036, 0.37, 0.108), red);
  ribbon.position.y = -0.14;
  ribbon.name = 'ribbon';
  cord.add(ribbon, new T.Mesh(new T.SphereGeometry(0.092, 10, 8), gold));
  cord.name = 'cord';
  root.add(cord);
  return root;
}

export function arena(
  r: SnowRound,
  actor: (id: string) => Actor | undefined,
  rope: T.Group | undefined,
  now: number,
  pulse: number,
  score: number,
  reduced: boolean,
) {
  const tug = r.kind === 'tug';
  const t = r.finished ? (now - r.finished) / 1000 : -1;
  const recovery = smooth(t, 1.65, 2.55),
    release = smooth(t, 0.12, 0.46);
  const shove = clamp(score / (tug ? 110 : 90), -1, 1);
  const shift = -shove * (tug ? 0.86 : 0.13);
  const slots = [0, 0];
  const { x, z } = r.center;
  const floor = ground(x, z);
  const ropeY = 0.94 + (reduced ? 0 : 0.038 * pulse);
  if (rope) {
    rope.position.set(x, floor + 0.03, z);
    rope.rotation.y = r.yaw;
    const cord = rope.getObjectByName('cord')!;
    cord.position.set(0, ropeY * (1 - smooth(t, 0.2, 0.63)), shift);
    cord.getObjectByName('ribbon')!.rotation.x = reduced ? 0 : sin(now * 0.008) * 0.35;
    rope.visible = t < 1.62;
  }
  for (const { id, team, origin } of r.members) {
    const slot = slots[team]++,
      s = team ? 1 : -1;
    const a = actor(id);
    if (!a?.root.visible) continue;
    const win = r.finished && r.score * s < 0;
    const fall = win ? 0 : smooth(t, 0.18, 0.96) * (1 - recovery);
    const brace = 1 - release;
    const forward = r.yaw + (s > 0 ? PI : 0);
    const distance = tug ? 1.42 + slot * 0.96 : 0.44;
    const offset = shift + s * (distance + fall * (tug ? 0.33 : 1.12));
    const hop = t > 0 && !win ? clamp((t - 0.21) / 0.75, 0, 1) : 0;
    const lift = 4 * hop * (1 - hop) * (reduced ? 0.08 : tug ? 0.23 : 0.85);
    const entry = smooth((now - (r.starts - (tug ? 6000 : 2300))) / 1000, 0, 0.65);
    const progress = entry * (1 - smooth(t, 2.08, 2.92));
    const px = lerp(origin.x, x + sin(r.yaw) * offset, progress);
    const pz = lerp(origin.z, z + cos(r.yaw) * offset, progress);
    const y = ground(px, pz);
    a.step(0, px, pz, forward, lift, true, y);
    const pose = a.pose;
    const effort = pulse * brace;
    pose.crouch((0.107 + 0.068 * effort) * brace);
    pose.tilt('Chest', (tug ? -0.2 - 0.17 * effort : 0.14 + 0.16 * effort) * brace);
    pose.tilt('Head', (tug ? 0.16 : -0.07) * brace);
    if (fall) {
      pose.tilt('Hips', -1.36 * fall);
      pose.shift(0, -0.52 * fall, 0);
      for (const side of ['L', 'R']) {
        pose.tilt('Thigh' + side, -0.5 * fall);
        pose.tilt('Knee' + side, 0.91 * fall);
      }
    }
    if (rope) {
      const grip = rope.getObjectByName('handle' + s + ':' + slot)!;
      grip.position.z = s * (distance - 0.31);
    }
    for (const side of sides) {
      const goal = tug
        ? pose.point(0, floor + ropeY + 0.03 - y, 0.31 + side * 0.125)
        : pose.point(side * 0.184, 0.92, 0.44);
      pose.reach(side, goal, brace * entry, 1, 0.8, 0.4);
      if (win) pose.reach(side, pose.point(side * 0.46, 1.64, 0.18), release * (1 - recovery));
      if (fall) pose.reach(side, pose.point(side * 0.68, 0.3, 0.1), fall);
    }
  }
  if (rope)
    for (const s of sides) {
      const count = slots[s < 0 ? 0 : 1];
      rope.getObjectByName('end' + s)!.scale.z = 1.58 + (count - 1) * 0.96;
      for (let i = 0; i < 3; i++) rope.getObjectByName('handle' + s + ':' + i)!.visible = i < count;
    }
}

// One draw call for the powder kicked up by everyone who lands together.
const flake = new T.IcosahedronGeometry(1, 0);
const powder = new T.MeshStandardMaterial({ color: 0xeefaff, emissive: 0x293b54 });
const puff = new T.Object3D();
export function landingSnow(
  parent: T.Group,
  cloud: T.InstancedMesh | undefined,
  r: SnowRound,
  actor: (id: string) => Actor | undefined,
  now: number,
) {
  const t = (now - r.finished) / 1000 - 0.91;
  if (t >= 0.8) {
    if (cloud) cloud.visible = false;
    return cloud;
  }
  if (!cloud) {
    cloud = new T.InstancedMesh(flake, powder, r.members.length * 26);
    cloud.frustumCulled = false;
    parent.add(cloud);
  }
  cloud.visible = true;
  cloud.count = 0;
  for (const { id, team } of r.members) {
    if (r.score * (team ? -1 : 1) > 0) continue;
    const a = actor(id);
    if (!a?.root.visible) continue;
    const { x, y, z } = a.root.position;
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.4;
      const radius = 0.17 + t * (0.58 + 0.24 * (i % 5));
      const height = 0.05 + t * (1.45 + 0.39 * (i % 7) - 5.2 * t);
      if (height < 0) continue;
      puff.position.set(x + radius * cos(angle), y + height, z + radius * sin(angle));
      puff.scale.setScalar((0.048 + 0.024 * (i % 4)) * (1 - t / 0.8));
      puff.updateMatrix();
      cloud.setMatrixAt(cloud.count++, puff.matrix);
    }
  }
  cloud.instanceMatrix.needsUpdate = true;
  return cloud;
}
