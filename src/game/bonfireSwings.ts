import * as T from 'three';
import { box, mesh, part, puff, bake, haze, lamp, type Palette } from '../world/timber';
import type { AudioModule } from '../world/types';
import { ground, type Actor } from './cast';
import { swingX, swingZ } from '../../server/play.mjs';
import type { PlayerNetState } from './net';

export function bonfireSwings(
  parent: T.Group,
  m: Palette,
  halo: T.Texture,
  audio: AudioModule,
  burst: (x: number, y: number, z: number, n: number) => void,
) {
  const y = ground(25.5, swingZ),
    root = part(parent, 25.5, y, swingZ),
    frame = part(root);
  root.name = 'Bonfire swings';
  const posts: [number, number, number][] = [];
  box(frame, m.oak, 0, 3.93, 0, 9.85, 0.27, 0.31);
  box(frame, m.snow, 0, 4.12, 0, 9.89, 0.17, 0.39, 0.08);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      box(frame, m.cedar, s * 4.35, 1.93, t * 0.58, 0.24, 4.21, 0.23).rotation.x = -t * 0.292;
      posts.push([25.5 + s * 4.35, swingZ + 1.16 * t, 0.49]);
      puff(frame, m.snow, 4.35 * s, 0.06, 1.16 * t, 0.435, 0.175, 0.353);
    }
    box(frame, m.trim, s * 4.35, 1.3, 0, 0.26, 0.14, 1.76);
    box(frame, m.cedar, s * 4.07, 3.6, 0, 0.166, 0.92, 0.16).rotation.z = -s * 0.83;
    lamp(frame, m, 4.78 * s, 3.45, 0, 0.91);
    haze(root, halo, 4.78 * s, 3.42, 0, 2);
    const glow = mesh(
      root,
      new T.PlaneGeometry(4, 4),
      new T.MeshBasicMaterial({
        map: halo,
        color: 0xffaa55,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      4.35 * s,
      0.092,
      0,
    );
    glow.rotation.x = -Math.PI / 2;
  }
  const length = 3.16;
  const bays = Array.from({ length: 4 }, (_, i) => {
    const x = swingX(i) - 25.5,
      pivot = part(root, x, 3.77, 0);
    for (let j = 0; j < 17; j++) {
      const u = j / 17,
        h = 3.94 - 0.25 * Math.sin(u * Math.PI);
      puff(frame, m.pine, x + 2.12 * (u - 0.5), h, 0.198, 0.128, 0.097, 0.085);
      if (j % 3 === 1)
        puff(frame, j % 2 ? m.light : m.glass, x + 2.12 * (u - 0.5), h - 0.065, 0.277, 0.053);
    }
    for (const s of [-1, 1]) {
      mesh(
        frame,
        new T.TorusGeometry(0.107, 0.029, 6, 16),
        m.stone,
        x + 0.44 * s,
        3.774,
        0,
      ).rotation.y = Math.PI / 2;
      box(pivot, m.honey, s * 0.44, -length * 0.5, 0, 0.033, length + 0.19, 0.033);
      for (let j = 0; j < 3; j++)
        puff(pivot, m.trim, s * 0.44, -length + 0.05 * j, 0, 0.052, 0.04, 0.052);
    }
    box(pivot, m.cedar, 0, -length - 0.082, 0, 1.05, 0.108, 0.52);
    box(pivot, m.red, 0, -length, 0, 0.868, 0.098, 0.47, 0.046);
    for (const s of [-1, 1]) {
      box(pivot, m.honey, s * 0.266, -length + 0.051, 0, 0.023, 0.008, 0.458, 0);
      box(pivot, m.pine, 0, -length + 0.052, s * 0.142, 0.855, 0.008, 0.03, 0);
    }
    bake(pivot);
    return { pivot, a: 0, v: 0 };
  });
  bake(frame);
  const seat = new T.Vector3(),
    hand = seat.clone();
  function ride(
    index: number,
    actor: Actor,
    dt: number,
    pump = false,
    brake = false,
    source?: PlayerNetState | 'guest',
  ) {
    const bay = bays[index],
      prev = bay.v;
    if (source && source !== 'guest') {
      bay.a = T.MathUtils.damp(
        bay.a,
        (source.swingAngle ?? 0) + 0.04 * (source.swingVelocity ?? 0),
        18,
        dt,
      );
      bay.v = source.swingVelocity ?? 0;
    } else {
      const drive =
        pump && !brake && !(bay.a * bay.v >= 0 && Math.abs(bay.a) > 0.64)
          ? (Math.sign(bay.v) || 1) * 1.67 * Math.exp(-bay.a * bay.a * 3)
          : 0;
      bay.v += ((-9.81 / length) * Math.sin(bay.a) + drive - bay.v * (brake ? 2.71 : 0.17)) * dt;
      const cap = Math.sqrt(
        Math.max(0, ((2 * 9.81) / length) * (Math.cos(bay.a) - Math.cos(1.28))),
      );
      if (bay.v * bay.a > 0) bay.v = T.MathUtils.clamp(bay.v, -cap, cap);
      bay.a = T.MathUtils.clamp(bay.a + bay.v * dt, -1.28, 1.28);
      if (!source && prev * bay.v <= 0 && Math.abs(bay.a) > 0.33) {
        audio.cue('creak');
        if (Math.abs(bay.a) > 0.88) burst(seat.x, seat.y, seat.z, 9);
      }
      if (!source && Math.abs(bay.v) > 1.54 && Math.abs(prev) <= 1.54) audio.cue('rush');
    }
    bay.pivot.rotation.x = bay.a;
    bay.pivot.localToWorld(seat.set(0, -length + 0.052, 0));
    actor.play('Sit');
    actor.step(dt, seat.x, seat.z, Math.PI, 0, true, seat.y);
    actor.pose.tilt('Chest', -0.39 * bay.a + 0.085 * bay.v);
    for (const s of [-1, 1]) {
      actor.pose.reach(s, bay.pivot.localToWorld(hand.set(-s * 0.44, -length + 0.59, 0)), 1);
      actor.pose.tilt(s > 0 ? 'KneeL' : 'KneeR', -0.32 * bay.v - 0.28 * bay.a);
    }
  }
  return {
    root,
    posts,
    bays,
    ride,
    push(index: number) {
      const b = bays[index];
      b.v = (Math.sign(b.v) || 1) * Math.min(2.3, Math.abs(b.v) + 1.72);
    },
    idle(taken: Set<number>, dt: number) {
      bays.forEach((b, i) => {
        if (!taken.has(i)) {
          b.v -= dt * (3.1 * Math.sin(b.a) + b.v * 1.05);
          b.a += b.v * dt;
          b.pivot.rotation.x = b.a;
        }
      });
    },
  };
}
