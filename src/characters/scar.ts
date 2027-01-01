import * as T from 'three';
import { sculpt } from './sculpt';

// Use the village gesture skeleton with a completely separate fox mesh.
// All dimensions here are in bind space, before the actor's world scale.
export function dressFox(rig: T.Object3D) {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.77 });
  const joint = (name: string) => sculpt(rig.getObjectByName(name)!, material);
  const fur = '#ed6b25',
    white = '#fff1d4',
    cocoa = '#4b241f',
    black = '#21131e',
    scarf = '#bf1034',
    gold = '#ffb62e';
  const head = joint('Head');
  head.oval(fur, 0, 0.128, 0, 0.206, 0.174, 0.165);
  const eyes = new T.Group();
  rig.getObjectByName('Head')!.add(eyes);
  eyes.position.set(0, 0.139, 0.147);
  const face = sculpt(eyes, material);
  const body = joint('Chest');
  body.oval(fur, 0, 0.025, 0, 0.118, 0.184, 0.099);
  body.oval(white, 0, 0.012, 0.047, 0.108, 0.15, 0.071);
  body.piece(new T.CylinderGeometry(0.106, 0.153, 0.154, 24), white, 0, -0.08, 0).scale(1, 1, 0.88);
  body.oval(scarf, 0, 0.18, 0, 0.153, 0.055, 0.129);
  body.oval('#e1203d', 0, 0.155, 0.009, 0.149, 0.038, 0.129, 0.12);
  body.oval(scarf, -0.102, 0.062, 0.104, 0.035, 0.114, 0.022, -0.32);
  for (const i of [-1, 1]) {
    const side = i === 1 ? 'L' : 'R';
    // Ears taper and tilt outwards, with a dark guard hair cap and peach lining.
    const ear = (
      color: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
    ) => {
      const g = new T.ConeGeometry(1, 1, 18, 6);
      const a = g.attributes.position;
      for (let j = 0; j < a.count; j++) {
        const round = 1 + 0.56 * (a.getY(j) + 0.5);
        a.setXYZ(j, a.getX(j) * round, a.getY(j), a.getZ(j) * round);
      }
      g.computeVertexNormals();
      head.piece(g.scale(w, h, d), color, x * i, y, z, -i * 0.42);
    };
    ear(cocoa, 0.155, 0.303, -0.013, 0.105, 0.226, 0.068);
    ear(fur, 0.148, 0.283, -0.009, 0.112, 0.19, 0.069);
    ear('#ffb08c', 0.151, 0.292, 0.036, 0.071, 0.144, 0.036);
    head.oval(white, 0.105 * i, 0.071, 0.078, 0.111, 0.072, 0.076, 0.21 * i);
    head.oval(white, 0.16 * i, 0.079, 0.062, 0.083, 0.035, 0.055, 0.39 * i);
    head.oval(fur, 0.136 * i, 0.129, 0.073, 0.094, 0.047, 0.058, 0.22 * i);
    face.oval(cocoa, i * 0.086, 0, -0.009, 0.039, 0.05, 0.024, -i * 0.13, 0, i * 0.39);
    face.oval(black, i * 0.083, 0.003, 0.001, 0.03, 0.042, 0.023, 0, 0, i * 0.39);
    face.oval('#ffffff', i * 0.083 - 0.008, 0.019, 0.022, 0.01);
    face.oval(black, i * 0.118, 0.027, -0.008, 0.024, 0.005, 0.008, 0.55 * i);
    head.oval(cocoa, i * 0.083, 0.202, 0.133, 0.032, 0.007, 0.006, -0.19 * i);
    body.oval(gold, i * 0.057, 0.086, 0.106, 0.014);
    for (const [a, b] of [
      ['Arm', 'Elbow'],
      ['Elbow', 'Hand'],
      ['Thigh', 'Knee'],
      ['Knee', 'Foot'],
    ]) {
      const end = rig.getObjectByName(b + side)!.position;
      const limb = joint(a + side);
      const radius = a === 'Thigh' ? 0.062 : a === 'Knee' ? 0.047 : 0.039;
      limb.oval(
        a === 'Knee' || a === 'Elbow' ? cocoa : fur,
        end.x / 2,
        end.y / 2,
        end.z / 2,
        radius,
        end.length() / 2 + 0.029,
        radius,
        Math.atan2(end.x, -end.y),
      );
      limb.finish();
    }
    const paw = joint('Hand' + side);
    paw.oval(cocoa, 0.006 * i, -0.012, 0.008, 0.046, 0.054, 0.044);
    paw.oval(cocoa, -0.024 * i, 0.007, 0.044, 0.022);
    paw.finish();
    const foot = joint('Foot' + side);
    foot.oval(cocoa, 0, -0.006, 0.033, 0.061, 0.05, 0.091);
    foot.finish();
  }
  head.oval(cocoa, 0, 0.045, 0.157, 0.049, 0.028, 0.022);
  head.oval('#ff8978', 0, 0.035, 0.174, 0.025, 0.012, 0.007);
  for (const i of [-1, 1]) {
    head.oval(white, i * 0.03, 0.079, 0.16, 0.059, 0.044, 0.055);
    head.oval(scarf, 0.113 + i * 0.037, 0.253, 0.12, 0.048, 0.04, 0.023, -0.42 + i * 0.44);
  }
  head.oval(gold, 0.114, 0.254, 0.145, 0.019);
  head.oval(black, 0, 0.105, 0.21, 0.035, 0.025, 0.024);
  head.oval('#ffddbf', -0.009, 0.116, 0.23, 0.009, 0.004, 0.004);
  head.finish();
  face.finish();
  body.finish();
  const tail = new T.Group();
  rig.getObjectByName('Hips')!.add(tail);
  tail.position.set(0, 0, -0.064);
  const plume = sculpt(tail, material);
  plume.oval('#cd4e20', 0, 0.015, -0.117, 0.086, 0.087, 0.152, 0, 0.24);
  plume.oval(fur, 0, 0.107, -0.258, 0.125, 0.126, 0.204, 0, 0.73);
  plume.oval(white, 0, 0.236, -0.368, 0.108, 0.106, 0.141, 0, 1.06);
  plume.piece(new T.ConeGeometry(0.094, 0.17, 18), white, 0, 0.321, -0.395, 0, -0.23);
  plume.finish();
  return (time: number) => {
    tail.rotation.y = -0.86 + 0.31 * Math.sin(time * 3.6);
    tail.rotation.x = 0.12 * Math.cos(time * 4);
    eyes.scale.y = 1 - 0.94 * Math.pow(Math.max(0, Math.cos(time * 1.63)), 160);
  };
}
