import * as T from 'three';
import { bake, box, haze, lamp, mesh, part, puff, type Palette } from '../world/timber';
import type { WorldBuildContext } from '../world/types';
import type { Actor } from './cast';
import { landmarks } from './layout';

export function makeFishing(ctx: WorldBuildContext, m: Palette) {
  const { x, z } = landmarks.fishing;
  const site = part(ctx.scene, x, -0.04, z, -0.46);
  site.name = 'The fishing hole';
  site.userData.stageblock = { role: 'prop' };
  const dock = part(site);
  const water = new T.MeshStandardMaterial({ color: '#174673', roughness: 0.18, metalness: 0.32 });
  const rim = mesh(dock, new T.TorusGeometry(0.52, 0.091, 7, 32), m.snow, 0, 0.039, 0);
  rim.rotation.x = -Math.PI / 2;
  mesh(dock, new T.CircleGeometry(0.534, 40), water, 0, 0.014, 0).rotation.x = -Math.PI / 2;
  box(dock, m.trim, -1, 0.31, -0.5, 0.65, 0.62, 0.67);
  for (const y of [0.12, 0.48]) box(dock, m.cedar, -1, y, -0.5, 0.73, 0.17, 0.72);
  lamp(dock, m, -1, 0.92, -0.5, 1.2);
  haze(site, ctx.pbr.warmHaloMap, -1, 0.98, -0.43, 2.54);
  box(dock, m.cedar, 0.91, 0.9, -0.63, 0.12, 1.84, 0.12);
  box(dock, m.red, 0.64, 1.61, -0.63, 0.54, 0.34, 0.054).rotation.z = 0.12;
  const tip = new T.Vector3(0, 1.31, 0);
  const spare = mesh(
    site,
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        new T.Vector3(-0.91, 0.47, -0.18),
        new T.Vector3(-0.48, 1.21, 0),
        tip,
      ]),
      14,
      0.03,
      8,
    ),
    m.oak,
    0,
    0,
    0,
  );
  bake(dock);
  const rod = mesh(site, new T.CylinderGeometry(0.014, 0.027, 1, 8), m.oak, 0, 0, 0);
  const grip = new T.Vector3(),
    lineTip = new T.Vector3(),
    vertical = new T.Vector3(0, 1, 0),
    axis = new T.Vector3();
  function segment(mesh: T.Mesh, a: T.Vector3, b: T.Vector3) {
    axis.subVectors(b, a);
    mesh.scale.y = axis.length();
    mesh.quaternion.setFromUnitVectors(vertical, axis.normalize());
    mesh.position.copy(a).lerp(b, 0.5);
  }
  const float = part(site);
  puff(float, m.red, 0, 0, 0, 0.125, 0.128, 0.125);
  puff(float, m.snow, 0, -0.045, 0, 0.126, 0.075, 0.126);
  box(float, m.gold, 0, 0.15, 0, 0.032, 0.22, 0.032);
  const thread = mesh(site, new T.CylinderGeometry(0.007, 0.007, 1, 5), m.honey, 0, 0, 0);
  const ripple = mesh(site, new T.RingGeometry(0.93, 1, 32), m.light, 0, 0.04, 0);
  ripple.rotation.x = -Math.PI / 2;
  const fish = part(site);
  fish.name = 'Sunfish';
  puff(fish, m.gold, 0, 0, 0, 0.32, 0.18, 0.108);
  mesh(fish, new T.ConeGeometry(0.139, 0.235, 3), m.red, -0.36, 0, 0).rotation.z = -Math.PI / 2;
  for (const s of [-1, 1]) puff(fish, m.trim, 0.18, 0.05, 0.079 * s, 0.03);
  bake(fish);
  let elapsed = -1,
    wait = 0,
    release = 0;
  const biting = () => elapsed >= wait && elapsed >= 0;
  return {
    get status() {
      return { elapsed, biting: biting(), release };
    },
    label() {
      if (release > 0) return null;
      return elapsed < 0 ? 'Cast a line' : biting() ? 'Reel in!' : 'Wait for a bite…';
    },
    interact() {
      if (elapsed < 0) {
        elapsed = 0;
        wait = 2 + Math.random() * 2.5;
        return { message: 'Watch the float. Reel in when it dips!', win: false };
      }
      const win = biting();
      elapsed = -1;
      if (win) release = 1.8;
      return {
        message: win ? 'A golden sunfish! Back into the lake it goes.' : 'Too soon! Cast again.',
        win,
      };
    },
    update(
      dt: number,
      t: number,
      p: T.Vector3,
      reduced: boolean,
      toast: (s: string) => void,
      player: Actor,
    ) {
      if (Math.hypot(p.x - x, p.z - z) > 3.25) elapsed = -1;
      if (elapsed >= 0) {
        elapsed += dt;
        if (elapsed > wait + 2.36) {
          elapsed = -1;
          toast('It got away. Try another cast!');
        }
      }
      release = Math.max(0, release - dt);
      fish.visible = release > 0;
      if (fish.visible) {
        const k = 1 - release / 1.8;
        fish.position.set(
          -0.25 + 0.51 * k,
          0.064 + Math.sin(k * Math.PI) * (reduced ? 0.47 : 1.32),
          0.14,
        );
        fish.rotation.z = reduced ? 0 : 1.22 * Math.cos(k * Math.PI);
      }
      ripple.visible = biting();
      ripple.scale.setScalar(0.24 + 0.18 * (reduced ? 1 : (elapsed * 2) % 1));
      float.position.y = biting()
        ? 0.005 + 0.023 * Math.sin(t * 18)
        : 0.16 + 0.035 * Math.sin(t * 3);
      rod.visible = elapsed >= 0;
      spare.visible = !rod.visible;
      lineTip.copy(tip);
      if (rod.visible) {
        site.worldToLocal(grip.copy(player.pose.palm(-1)).lerp(player.pose.palm(1), 0.5));
        const cast = T.MathUtils.smoothstep(elapsed, 0, 0.48);
        lineTip.set(grip.x, 0, grip.z);
        const range = lineTip.length();
        lineTip.multiplyScalar(1 - Math.min(0.92, 1.1 / Math.max(range, 0.01)) * cast);
        lineTip.y = grip.y + 0.46 + 0.69 * (1 - cast) + 0.02 * Math.sin(t * 3);
        segment(rod, grip, lineTip);
        float.position.x = grip.x * (1 - cast);
        float.position.z = grip.z * (1 - cast);
        float.position.y += 1.07 * (1 - cast) + 0.26 * Math.sin(Math.PI * cast);
      } else float.position.x = float.position.z = 0;
      segment(thread, lineTip, float.position);
    },
  };
}
