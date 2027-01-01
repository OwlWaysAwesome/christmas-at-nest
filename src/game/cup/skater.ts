import * as T from 'three';
import { sculpt } from '../../characters/sculpt';
import { part } from '../../world/timber';
import { coats } from './paint';

const ink = '#162542',
  snow = '#fff9ef',
  gold = '#ffb328';
export function starShape() {
  const outline = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.52 : 1,
      a = (i * Math.PI) / 5;
    const x = Math.sin(a) * r,
      y = Math.cos(a) * r;
    if (i) outline.lineTo(x, y);
    else outline.moveTo(x, y);
  }
  outline.closePath();
  return new T.ExtrudeGeometry(outline, {
    depth: 0.22,
    bevelSize: 0.085,
    bevelThickness: 0.1,
    bevelSegments: 2,
  }).translate(0, 0, -0.11);
}

export function penguin(scene: T.Scene, index: number, material: T.Material) {
  const root = part(scene),
    pivot = part(root, 0, 0.27),
    torso = part(pivot);
  const red = !index,
    coat = coats[index],
    shade = red ? '#b31646' : '#00788b';
  const b = sculpt(torso, material);
  b.oval(ink, 0, 0.69, 0, 0.74, 0.81, 0.63);
  b.oval(snow, 0, 0.62, 0.27, 0.61, 0.67, 0.474);
  b.oval(ink, 0, 1.55, 0, 0.842, 0.772, 0.77);
  b.oval(snow, 0, 1.38, 0.48, 0.665, 0.468, 0.33);
  for (const i of [-1, 1]) {
    b.oval(snow, 0.274 * i, 1.59, 0.418, 0.398, 0.465, 0.387);
    b.oval(ink, 0.289 * i, 1.604, 0.768, 0.116, 0.154, 0.069, -i * 0.12);
    b.oval('#ffffff', 0.289 * i - 0.029, 1.657, 0.824, 0.04);
    b.oval('#ff9785', 0.466 * i, 1.4, 0.727, 0.112, 0.054, 0.026, 0, 0, i * 0.39);
  }
  b.oval('#ed7420', 0, 1.33, 0.822, 0.147, 0.071, 0.142);
  b.oval(gold, 0, 1.413, 0.825, 0.193, 0.097, 0.19);
  b.oval(shade, 0, 1.014, 0, 0.797, 0.184, 0.822, 0.08);
  b.oval(coat, 0, 1.085, 0, 0.81, 0.172, 0.84, -0.1);
  b.oval(coat, 0, 2.03, -0.067, 0.808, 0.557, 0.785, 0.08);
  b.oval(shade, 0, 1.966, 0, 0.868, 0.152, 0.82, 0.08);
  b.oval(coat, 0, 2.031, 0, 0.876, 0.147, 0.831, 0.08);
  for (let i = 0; i < 26; i++) {
    const a = (i * Math.PI) / 13;
    b.oval(
      i % 2 ? '#ffedca' : shade,
      0.866 * Math.sin(a),
      2.041 + 0.07 * Math.sin(a),
      0.823 * Math.cos(a),
      0.027,
      0.077,
      0.027,
    );
  }
  b.oval(snow, -0.168, 2.61, -0.116, 0.217);
  b.piece(starShape().scale(0.164, 0.164, 0.164), gold, 0, 2.088, 0.863, 0.11);
  for (let i = 0; i < 30; i++) {
    const a = (i * Math.PI) / 15;
    b.oval(
      coat,
      0.786 * Math.sin(a),
      1.095 - 0.077 * Math.sin(a),
      0.81 * Math.cos(a),
      0.062,
      0.129,
      0.052,
      0.22,
    );
  }
  b.finish();
  const ribbon = part(pivot, 0.4, 1, -0.51);
  const r = sculpt(ribbon, material);
  r.oval(coat, 0.05, 0, -0.458, 0.166, 0.08, 0.58, 0, 0.12);
  r.oval(shade, -0.15, -0.11, -0.306, 0.14, 0.065, 0.49, 0, -0.12);
  for (let i = 0; i < 3; i++)
    r.block(snow, 0.05, -0.004 + 0.12 * i * 0.1, -0.69 - i * 0.097, 0.287, 0.144, 0.044, 0, 0.12);
  r.finish();
  const hat = sculpt(pivot, material);
  hat.piece(new T.CylinderGeometry(0.588, 0.537, 0.244, 24), gold, 0, 2.497, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    hat.piece(
      new T.ConeGeometry(0.205, 0.346, 5),
      gold,
      Math.sin(a) * 0.464,
      2.736,
      Math.cos(a) * 0.464,
    );
    hat.oval('#fff29e', Math.sin(a) * 0.464, 2.91, Math.cos(a) * 0.464, 0.057);
  }
  const crown = hat.finish();
  const limbs = [-1, 1].map((i) => {
    const wing = part(pivot, i * 0.65, 1, 0),
      w = sculpt(wing, material);
    w.oval(ink, i * 0.193, -0.219, 0.104, 0.191, 0.467, 0.218, i * 0.62, -0.31);
    w.finish();
    const skate = part(root, i * 0.387, 0.287, 0),
      boot = sculpt(skate, material);
    boot.oval(gold, 0, 0.084, 0.065, 0.265, 0.165, 0.402);
    boot.oval(ink, 0, -0.014, 0.114, 0.286, 0.16, 0.456);
    boot.block('#d2e6fc', 0, -0.214, 0.12, 0.07, 0.142, 0.752);
    boot.finish();
    return { i, wing, skate };
  });
  const stick = part(pivot, 0, 0, 0.884);
  const h = sculpt(stick, material);
  h.block('#703722', 0, 0.489, 0, 0.119, 2.07, 0.102, 0.88);
  h.block('#f9bf66', 0, 0.489, 0.053, 0.069, 2.07, 0.014, 0.88);
  h.block(ink, 0.767, -0.099, 0.242, 0.156, 0.219, 0.602);
  h.block(snow, 0.767, -0.099, 0.385, 0.162, 0.225, 0.077);
  h.finish();
  stick.scale.x = red ? 1 : -1;
  let yaw = 0;
  function pose(
    t: number,
    dt: number,
    facing: number,
    speed: number,
    dash: boolean,
    stun: boolean,
    hockey: boolean,
    crowned: boolean,
    cheer: boolean,
  ) {
    const beat = Math.sin(14 * t + index),
      weight = 1 - Math.exp(-dt * 16);
    yaw += Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw)) * (dt ? weight : 1);
    root.rotation.y = yaw;
    crown.visible = crowned;
    stick.visible = hockey;
    pivot.rotation.x = stun ? -0.28 : dash ? 0.32 : speed * 0.145;
    stick.position.y = Math.sin(pivot.rotation.x) * 1.2;
    stick.rotation.x = dash ? -0.76 : -pivot.rotation.x;
    pivot.rotation.z = stun ? 0.26 * Math.sin(t * 23) : beat * 0.087 * speed;
    pivot.position.y =
      0.27 +
      0.028 * Math.cos(t * 4) +
      0.081 * Math.abs(beat) * speed +
      (cheer ? 0.37 * Math.abs(Math.sin(t * 10)) : 0);
    ribbon.rotation.set(0.185 + speed * 0.34, 0.33 * Math.sin(t * 6), 0.1);
    stick.rotation.y = (red ? 1 : -1) * (dash ? -0.52 : 0.08 * Math.sin(t * 6));
    for (const { i, wing, skate } of limbs) {
      const push = Math.max(0, i * beat) * speed;
      skate.position.z = -0.47 * push + 0.093 * i;
      skate.rotation.x = -0.4 * push;
      skate.position.y = 0.287 + 0.168 * push;
      wing.rotation.z = i * (cheer ? 1.32 : dash ? 0.6 : 0.17 * beat * speed);
      wing.rotation.x = hockey ? -1.12 : push * 0.9;
    }
  }
  return { root, pose };
}
