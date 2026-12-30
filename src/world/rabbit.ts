import * as T from 'three';
import { at, bake, box, part, puff, type Palette } from './timber';
import { contact } from '../game/yard';

export function makeRabbit(root: T.Group, m: Palette, shadow: T.Texture, fur: T.Material = m.snow) {
  const base = part(root);
  at(base, contact(shadow, 0.94, 1.15, 0.65), 0, 0.025, 0);
  const body = part(base);
  puff(body, fur, 0, 0.245, -0.044, 0.223, 0.217, 0.323);
  puff(body, fur, 0, 0.285, -0.369, 0.105);
  puff(body, fur, 0, 0.471, 0.158, 0.222, 0.21, 0.201);
  puff(body, m.red, 0, 0.343, 0.115, 0.252, 0.072, 0.213);
  box(body, m.red, -0.198, 0.293, -0.091, 0.093, 0.096, 0.429).rotation.x = 0.39;
  const dark = new T.MeshStandardMaterial({ color: '#241523' });
  const blush = new T.MeshStandardMaterial({ color: '#ff9c97' });
  for (const s of [-1, 1]) {
    puff(body, fur, s * 0.155, 0.109, -0.155, 0.113, 0.108, 0.191);
    puff(body, fur, s * 0.109, 0.086, 0.164, 0.069, 0.087, 0.114);
    puff(body, dark, s * 0.12, 0.506, 0.323, 0.038);
    puff(body, m.snow, s * 0.12, 0.518, 0.356, 0.011);
    const ear = part(body, s * 0.082, 0.593, 0.115);
    ear.rotation.z = -s * 0.24;
    ear.rotation.x = -0.28;
    puff(ear, fur, 0, 0.149, 0, 0.072, 0.228, 0.075);
    puff(ear, blush, 0, 0.161, 0.047, 0.044, 0.159, 0.036);
  }
  puff(body, blush, 0, 0.443, 0.363, 0.04, 0.03, 0.02);
  bake(body);

  return { base, body };
}
