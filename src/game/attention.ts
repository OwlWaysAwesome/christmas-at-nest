import * as T from 'three';
import type { Actor } from './cast';
import { envelope, sides } from './pose';

// Eye centres in the cast's original bind space. Their painted irises share
// the facial surface, so use two tiny relative shapes instead of loose spheres.
const eyes: Record<string, number[]> = {
  girl_pigtails: [0.054, 0.289, 0.118, 0.032],
  boy_striped: [0.053, 0.282, 0.111, 0.029],
  grandpa: [0.037, 0.386, 0.119, 0.021],
  fairy_spring: [0.03, 0.335, 0.088, 0.02],
  fairy_autumn: [0.031, 0.325, 0.066, 0.02],
  kitten: [0.087, 0.152, 0.428, 0.045],
  phoenix_chick: [0.072, 0.137, 0.217, 0.045],
};
export function eyeControls(mesh: T.SkinnedMesh, id: string) {
  const profile = eyes[id];
  if (!profile) return;
  const geo = mesh.geometry;
  if (!geo.morphAttributes.position) {
    const pos = geo.getAttribute('position');
    const [cx, cy, cz, r] = profile;
    const dx = new Float32Array(pos.count * 3),
      dy = new Float32Array(pos.count * 3);
    const index = mesh.skeleton.bones.findIndex((b) => b.name === 'Head');
    if (index < 0) return;
    const scale = mesh.skeleton.boneInverses[index].elements[0];
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i) * scale) - cx,
        y = pos.getY(i) * scale - cy,
        z = pos.getZ(i) * scale - cz;
      const weight = 1 - T.MathUtils.smoothstep(Math.hypot(x, y * 0.85, z), r * 0.39, r * 1.27);
      dx[i * 3] = (weight * r * 0.19) / scale;
      dy[i * 3 + 1] = (weight * r * 0.13) / scale;
    }
    geo.morphTargetsRelative = true;
    geo.morphAttributes.position = [new T.BufferAttribute(dx, 3), new T.BufferAttribute(dy, 3)];
  }
  mesh.updateMorphTargets();
  return mesh.morphTargetInfluences;
}

class Attention {
  yaw = 0;
  pitch = 0;
  eye = 0;
  up = 0;
  still = 0;
  age = 0;
  target?: Actor;
  variant = Math.floor(Math.random() * 4);
  delay = 2.7 + Math.random() * 3;

  x = NaN;
  z = NaN;
}
const { damp, clamp } = T.MathUtils;
export function attention() {
  const states = new WeakMap<Actor, Attention>();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function update(a: Actor, near: Actor[], dt: number, allowIdle: boolean, allowLook: boolean) {
    let s = states.get(a);
    if (!s) {
      s = new Attention();
      states.set(a, s);
    }
    const pose = a.pose,
      p = a.root.position;
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    s.x = p.x;
    s.z = p.z;
    const idle = allowIdle && a.resting && d < 0.004;
    s.still = idle ? s.still + dt : 0;
    const az = a.root.rotation.y;
    let choice: Actor | undefined,
      best = 4.9,
      look = 0,
      pitch = 0;
    if (allowLook)
      for (const b of near) {
        if (a === b || !b.root.visible) continue;
        const q = b.root.position,
          dx = q.x - p.x,
          dz = q.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.21 || dist > 4.8 || Math.abs(q.y - p.y) > 1.38) continue;
        const rel = Math.atan2(dx, dz) - az,
          angle = Math.atan2(Math.sin(rel), Math.cos(rel));
        if (Math.abs(angle) > 1.48) continue;
        const rating = dist + Math.abs(angle) * 0.47 - (s.target === b ? 0.86 : 0);
        if (rating >= best) continue;
        choice = b;
        best = rating;
        look = angle;
        pitch = Math.atan2(
          p.y + a.scale * 0.8 + a.liftHeight - q.y - b.scale * 0.8 - b.liftHeight,
          dist,
        );
      }
    s.age = s.target === choice ? s.age + dt : 0;
    s.target = choice;
    if (choice) {
      const nod = envelope(s.age, 0.18, 0.23, 0.53);
      pitch += 0.111 * nod;
      const release = envelope((s.age % 6.5) - 3.92, 0.43, 1.28, 2.41);
      look *= 1 - release;
    }
    if (idle && s.still > s.delay && !reduced.matches && pose.arms) {
      const t = s.still - s.delay,
        w = envelope(t, 0.65, 2.17, 2.98);
      if (s.variant === 0) {
        pitch += 0.39 * w;
        look = look * (1 - w) + 0.2 * w;
        pose.reach(1, pose.point(0.135, 1.03, 0.42), w);
        pose.reach(-1, pose.point(0.083 + 0.046 * Math.sin(9 * t), 1.02, 0.41), w);
        pose.tilt('HandL', 0.17 * w, 0.54 * w * Math.sin(t * 4));
      } else if (s.variant === 1) {
        pose.tilt('Chest', -0.19 * w, 0, 0.084 * w * Math.sin(t * 2));
        pitch -= 0.23 * w;
        for (const side of sides)
          pose.reach(
            side,
            pose.point(side * (0.43 + 0.12 * Math.sin(3 * t)), a.scale * 1.11, 0.13),
            w,
            1,
            0.25,
            0.4,
          );
      } else if (s.variant === 2) {
        look = T.MathUtils.lerp(look, 0.89 * Math.sin(t * 2.22), w);
        pose.tilt('Chest', 0, 0.16 * w * Math.sin(t * 2.22));
      } else {
        pitch += 0.21 * w;
        pose.crouch(0.04 * w);
        for (const side of sides)
          pose.reach(
            side,
            pose.point(0.046 * side, 1.02 + 0.057 * side * Math.sin(17 * t), 0.39),
            w,
            1.22,
            0.6,
            0.35,
          );
      }
      if (t >= 3) {
        s.still = 0;
        s.delay = 3.8 + Math.random() * 4.8;
        s.variant = (s.variant + 1) % 4;
      }
    }
    const amt = reduced.matches ? 0.38 : 1;
    s.eye = damp(s.eye, clamp((look - s.yaw) * 1.6, -1, 1) * amt, 22, dt);
    s.up = damp(s.up, -clamp((pitch - s.pitch) * 2.6, -1, 1) * amt, 22, dt);
    s.yaw = damp(s.yaw, clamp(look * 0.73, -0.82, 0.82) * amt, 6, dt);
    s.pitch = damp(s.pitch, clamp(pitch * 0.73, -0.33, 0.39) * amt, 7, dt);
    if (allowLook) pose.tilt(pose.bones.Head ? 'Head' : 'owl_head', s.pitch, s.yaw, -0.035 * s.yaw);
    if (a.gaze) {
      a.gaze[0] = allowLook ? s.eye : 0;
      a.gaze[1] = allowLook ? s.up : 0;
    }
  }
  return {
    update,
    status(a: Actor) {
      const s = states.get(a);
      return (
        s && {
          yaw: s.yaw,
          eyes: a.gaze?.slice(),
          nearby: !!s.target,
          idle: s.still > s.delay ? s.variant : null,
        }
      );
    },
  };
}
