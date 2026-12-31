import * as T from 'three';
import type { AudioModule } from '../world/types';
import { terrainHeightAt } from '../world/env';
import { landmarks } from './layout';
import { hosts } from './lanternNight';
import type { makeSleigh } from './sleigh';
import type { ValleyHandle } from './valley';

export function makeLanternFlight(
  valley: ValleyHandle,
  sleigh: ReturnType<typeof makeSleigh>,
  audio: AudioModule,
) {
  const bell = landmarks.bell;
  const ridge = terrainHeightAt(bell.x, bell.z);
  const shot = new T.PerspectiveCamera();
  const smooth = T.MathUtils.smoothstep;
  const sites = [landmarks.swing, landmarks.bonfire, landmarks.pier];
  let age = -1,
    wave = 0,
    released = false;
  function launch(x: number, z: number, height: number, index: number) {
    valley.releaseLantern(x, terrainHeightAt(x, z) + height, z, hosts[index].color);
  }
  return {
    get age() {
      return age;
    },
    get glow() {
      return age < 0 ? 0 : 1.45 * smooth(age, 0, 1.75) * (1 - smooth(age, 6.5, 9));
    },
    start(reduced: boolean) {
      if (age >= 0) return;
      released = reduced;
      age = wave = 0;
      audio.cue('lantern');
    },
    update(dt: number, player: T.Vector3, moving: boolean, reduced: boolean) {
      if (age < 0) return;
      if (age > 9 || Math.hypot(player.x - bell.x, player.z - bell.z) > 8) {
        age = -1;
        return;
      }
      released ||= moving || reduced;
      if (age < 1.8 && age + dt >= 1.8) sleigh.request(true);
      age += dt;
      // Each host answers from their part of town, then the ridge joins in.
      if (wave < 6 && age >= wave * 0.62) {
        const i = wave % 3;
        const site = sites[i];
        launch(bell.x + (i - 1) * 0.86, bell.z - 0.45, 1.75, i);
        if (!reduced) {
          launch(site.x, site.z, 1.5, i);
          for (const side of [-1, 1]) launch(2 + side * (2.5 + wave * 1.12), 29 - wave * 2, 1.4, i);
        }
        wave++;
      }
    },
    frame(camera: T.PerspectiveCamera, manual: boolean) {
      if (age < 0) return;
      released ||= manual;
      if (released) return;
      const mix = smooth(age, 0.12, 1.7) * (1 - smooth(age, 7.3, 9));
      const phone = camera.aspect < 1;
      shot.position.set(2.7, ridge + 5.1, phone ? 46 : 43);
      shot.lookAt(1, ridge + 6.8, 0);
      camera.position.lerp(shot.position, mix);
      camera.quaternion.slerp(shot.quaternion, mix);
      camera.fov = T.MathUtils.lerp(camera.fov, phone ? 64 : 49, mix);
      camera.updateProjectionMatrix();
    },
  };
}
