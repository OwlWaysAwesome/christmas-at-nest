import * as T from 'three';
import { box, mesh, puff, bake, type Palette } from '../world/timber';
import type { Actor } from './cast';
import type { HeatState } from './net';
import { envelope } from './pose';

export function accessories(m: Palette) {
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 0.05 : 0.118;
    if (!i) star.moveTo(0, r);
    else star.lineTo(r * Math.sin(a), r * Math.cos(a));
  }
  const gold = new T.MeshBasicMaterial({ color: 0xffdc54, side: T.DoubleSide });
  const starGeo = new T.ShapeGeometry(star);
  const coal = new T.MeshStandardMaterial({ color: 0x322c3c, flatShading: true });
  const ember = new T.MeshBasicMaterial({ color: 0xff9746 });
  const lump = new T.DodecahedronGeometry(0.205);
  const steamMat = new T.MeshBasicMaterial({
    color: 0xfff6df,
    transparent: true,
    opacity: 0.31,
    depthWrite: false,
  });
  const capMat = new T.MeshStandardMaterial({ color: 0xfff6e2 });
  const starGroup = new T.Group(),
    cloud = new T.Group(),
    crown = new T.Group(),
    mug = new T.Group(),
    stick = new T.Group();
  for (let i = 0; i < 6; i++) mesh(starGroup, starGeo, gold, 0, 0, 0);
  for (let j = -2; j <= 2; j++)
    puff(
      cloud,
      m.snow,
      j * 0.161,
      0.098 * Math.cos(j * 2.88),
      0.06 * Math.sin(j * 3),
      0.203,
      0.16,
      0.197,
    );
  for (let j = 0; j < 13; j++)
    puff(cloud, m.snow, 0.44 * Math.sin(2.3 * j), 0, 0.29 * Math.cos(2.3 * j), 0.022);
  puff(crown, m.red, 0, 0.039, 0, 0.27, 0.091, 0.23);
  mesh(crown, lump, coal, 0, 0.21, 0);
  for (const side of [-1, 1]) puff(crown, ember, 0.073 * side, 0.238, 0.18, 0.025);
  puff(crown, m.snow, 0, 0.39, 0, 0.137, 0.04, 0.134);
  mesh(mug, new T.CylinderGeometry(0.098, 0.082, 0.185, 12), m.red, 0, 0, 0);
  mesh(mug, new T.TorusGeometry(0.062, 0.017, 6, 15), m.gold, -0.103, 0, 0);
  puff(mug, m.trim, 0, 0.092, 0, 0.088, 0.006, 0.088);
  for (let j = 0; j < 4; j++) puff(mug, steamMat, 0, 0, 0, 0.034);
  box(stick, m.cedar, 0, 0, 0.5, 0.025, 0.025, 1);
  mesh(stick, new T.CylinderGeometry(0.099, 0.102, 0.178, 12), capMat, 0, 0, 1).rotation.x =
    Math.PI / 2;
  for (let j = 0; j < 4; j++) puff(stick, steamMat, 0, 0, 1, 0.045);
  function make(actor: Actor) {
    const prop = (template: T.Group) => {
      const clone = template.clone();
      clone.visible = false;
      actor.root.add(clone);
      return clone;
    };
    const roast = prop(stick);
    (roast.children[1] as T.Mesh).material = capMat.clone();
    return {
      stars: prop(starGroup),
      cloud: prop(cloud),
      crown: prop(crown),
      cup: prop(mug),
      roast,
    };
  }
  const props = new WeakMap<Actor, ReturnType<typeof make>>();
  const dizzies = new WeakMap<Actor, { start: number; strong: boolean }>(),
    swats = new WeakMap<Actor, number>();
  const temp = new T.Vector3(),
    fire = new T.Vector3(26, 1.25, 25);
  const white = new T.Color('#fff7de'),
    tan = new T.Color('#ce7336'),
    black = new T.Color('#281e20');
  return {
    dizzy(actor: Actor, t: number, strong = false) {
      dizzies.set(actor, { start: t, strong });
    },
    swat(actor: Actor, t: number) {
      swats.set(actor, t);
    },
    update(
      actor: Actor,
      time: number,
      h: Partial<HeatState> = {},
      cocoa = false,
      idle = false,
      roasting = 0,
    ) {
      const { root, pose, scale } = actor;
      const hit = dizzies.get(actor),
        age = time - (hit?.start ?? -100),
        swing = time - (swats.get(actor) ?? -100);
      if (swing < 0.54) {
        const w = envelope(swing, 0.135, 0.307, 0.54),
          k = T.MathUtils.smoothstep(swing, 0.12, 0.26);
        pose.tilt('Chest', 0.19 * w, (k - 0.5) * 1.1 * w);
        pose.reach(1, pose.point(0.55 - 0.63 * k, 1.52 - 0.34 * k, -0.11 + 0.86 * k), w);
      }
      let kit = props.get(actor);
      if (!kit) {
        if (!cocoa && !roasting && !h.cloud && !h.crown && age > 1.1) return;
        kit = make(actor);
        props.set(actor, kit);
      }
      const { stars, cloud, crown, cup, roast } = kit;
      stars.visible = age >= 0 && age < 1.1;
      if (stars.visible) {
        const w = envelope(age, 0.074, 0.79, 1.1);
        pose.tilt('Chest', 0.17 * w, 0, 0.41 * w * Math.sin(age * 17));
        pose.tilt('Head', 0, 0, 0.27 * w * Math.cos(age * 17));
        stars.position.y = scale + 0.22;
        stars.scale.setScalar(w * (hit?.strong ? 1.43 : 1));
        stars.children.forEach((o, i) => {
          const a = age * 7 + (i * Math.PI) / 3;
          o.position.set(0.43 * Math.sin(a), 0.08 * Math.sin(3 * a), 0.43 * Math.cos(a));
          o.rotation.set(0, -root.rotation.y, a);
          o.visible = !!hit?.strong || i % 2 === 0;
        });
      }
      crown.visible = !!h.crown;
      cloud.visible = !!h.cloud;
      if (crown.visible) crown.position.set(0, scale - 0.035, 0);
      if (cloud.visible) {
        cloud.position.y = scale + 0.56 + 0.054 * Math.sin(time * 2);
        cloud.children.forEach((o, j) => {
          if (j >= 5) o.position.y = -((time * 1.3 + j * 0.32) % 1) * 0.9;
        });
      }
      cup.visible = cocoa && !roasting;
      roast.visible = roasting > 0;
      if (cup.visible) {
        const sip = idle ? envelope(time % 6, 0.85, 1.52, 2.12) : 0;
        pose.reach(1, pose.point(0.342 - 0.197 * sip, 0.88 + 0.395 * sip, 0.34), 0.92);
        cup.position.copy(root.worldToLocal(pose.palm(1)));
        cup.position.z += 0.082;
        cup.rotation.x = -0.41 * sip;
        cup.children.slice(3).forEach((o, j) => {
          const t = (time * 0.8 + j * 0.25) % 1;
          o.position.set(0.05 * Math.sin(t * 6), 0.125 + 0.27 * t, 0);
          o.scale.setScalar(0.032 * (1 - t));
        });
      }
      if (roast.visible) {
        pose.reach(1, pose.point(0.22, 0.45, 0.46), 1);
        roast.position.copy(root.worldToLocal(pose.palm(1)));
        const length = roast.getWorldPosition(temp).distanceTo(fire) * 0.86;
        roast.lookAt(fire);
        roast.children[0].position.z = length / 2;
        roast.children[0].scale.z = length;
        roast.children[1].position.z = length;
        ((roast.children[1] as T.Mesh).material as T.MeshStandardMaterial).color
          .copy(white)
          .lerp(tan, Math.min(1, roasting / 4))
          .lerp(black, T.MathUtils.smoothstep(roasting, 5, 6.5));
        roast.children.slice(2).forEach((o, j) => {
          o.visible = roasting > 6;
          const t = (time + j * 0.25) % 1;
          o.position.set(0.09 * Math.sin(t * 4), 0.08 + t * 0.57, length);
          o.scale.setScalar(0.129 * (1 - t));
        });
      }
    },
  };
}

export function snowPrints(parent: T.Group) {
  const mat = new T.MeshStandardMaterial({ color: '#acbfdc', roughness: 1 });
  const print = new T.Group();
  puff(print, mat, 0, 0, -0.61, 0.205, 0.017, 0.209);
  puff(print, mat, 0, 0, -0.1, 0.236, 0.016, 0.442);
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const a = i * 0.246 - 0.38,
        b = i * 0.125 + 0.05;
      puff(
        print,
        mat,
        s * 0.462 * Math.cos(a),
        0,
        -0.286 + 0.46 * Math.sin(a),
        0.451,
        0.014,
        0.108,
      ).rotation.y = -a * s;
      puff(
        print,
        mat,
        s * 0.394 * Math.sin(b),
        0,
        0.23 + 0.39 * Math.cos(b),
        0.109,
        0.014,
        0.431,
      ).rotation.y = b * s;
    }
  bake(print);
  const prints: T.Group[] = [];
  return (p: T.Vector3, yaw: number) => {
    const next = prints.length === 48 ? prints.shift()! : print.clone();
    next.position.copy(p);
    next.position.y += 0.014;
    next.rotation.y = yaw;
    parent.add(next);
    prints.push(next);
  };
}
