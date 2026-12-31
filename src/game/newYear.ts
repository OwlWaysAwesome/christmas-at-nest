import * as T from 'three';
import type { SeatAnchor, WishRecord } from './valley';
import type { AudioModule, EnvModule } from '../world/types';
import { duration, finale, makeDisplay, score, type Shell } from './fireworks';

// Only the Wishing Tree shortcut is seasonal. The bench works all year.
export function holidayShortcut(date = new Date()) {
  return (
    (date.getMonth() === 11 && date.getDate() === 31) ||
    (date.getMonth() === 0 && date.getDate() === 1)
  );
}

export function newYear(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  env: EnvModule,
  audio: AudioModule,
) {
  let sky: ReturnType<typeof makeDisplay> | undefined;
  let shells: Shell[] = [];
  let palette: string[] = [];
  let outdoors = true;
  let age = -1,
    started = 0,
    still = false;
  let seat: SeatAnchor | undefined;
  const smooth = T.MathUtils.smoothstep;
  const shot = new T.PerspectiveCamera();
  const wash = new T.Color();
  function finish() {
    sky?.dispose();
    sky = undefined;
    shells = [];
    seat = undefined;
    age = -1;
  }
  function begin(colors: string[], elapsedMs: number, reduced: boolean) {
    if (!sky || colors.join() !== palette.join()) {
      sky?.dispose();
      palette = colors;
      shells = score(palette);
      sky = makeDisplay(shells, innerWidth < 700 || matchMedia('(pointer:coarse)').matches);
      scene.add(sky.group);
    }
    started = performance.now() - elapsedMs;
    age = elapsedMs * 0.001;
    still = reduced;
  }
  return {
    get age() {
      return age;
    },
    get watching() {
      return !!seat;
    },
    get twilight() {
      if (!sky || !outdoors) return 0;
      if (still) return seat ? 1 : 0;
      return smooth(age, 0, 1.7) * (1 - smooth(age, 23.6, duration));
    },
    sync(elapsedMs: number, colors: string[], reduced: boolean) {
      if (elapsedMs < 0 || elapsedMs >= duration * 1000) return;
      begin(colors, elapsedMs, reduced);
    },
    start(wishes: WishRecord[], reduced: boolean, viewer?: SeatAnchor) {
      if (!viewer && sky) return;
      if (!sky)
        begin(
          wishes
            .slice(-6)
            .map((w) => w.color)
            .filter(Boolean),
          0,
          reduced,
        );
      seat = viewer;
      still = reduced;
    },
    update(release: boolean, reduced: boolean, outside: boolean, player: T.Vector3) {
      if (!sky) return;
      outdoors = outside;
      sky.group.visible = outside;
      // Treat the display as distant sky beyond the settlement, including East Valley.
      // Keep it inside the camera's far plane without moving the local skyline.
      const distance = Math.hypot(player.x, player.z + 30);
      const shift = distance > 90 ? 1 - 90 / distance : 0;
      sky.group.position.set(player.x * shift, 0, (player.z + 30) * shift);
      const previous = age;
      age = (performance.now() - started) * 0.001;
      if (release) seat = undefined;
      if (age > duration) return finish();
      still = reduced;
      sky.uniforms.age.value = still ? finale : age;
      sky.uniforms.height.value = renderer.domElement.height;
      if (!outdoors || still) return;
      const volume = seat ? 1 : 0.34;

      for (const shell of shells) {
        const { at, x, radius, y } = shell;
        // Light arrives before the report. Keep the rapid fan quieter than the big shells.
        const report = at + 0.18;
        const launch = at - (0.65 + y * 0.026);
        if (previous < launch && age >= launch && age - launch < 0.2 && radius >= 8)
          audio.firework?.(x / 38, volume * 0.5, true);
        if (previous < report && age >= report && age - report < 0.2)
          audio.firework?.(x / 38, volume * Math.min(1, radius / 14), false);
      }
    },
    frame(camera: T.PerspectiveCamera, manual: boolean) {
      if (!sky) return;
      if (manual) seat = undefined;
      sky.uniforms.aspect.value = camera.aspect;
      if (!seat) return;
      const t = still ? finale : age;
      const portrait = 1 - smooth(camera.aspect, 0.5, 1.45);
      const open = smooth(t, 2.9, 7);
      const sweep = smooth(t, 7, 14.6);
      const pull = smooth(t, 14.6, 19);
      const returnHome = smooth(t, 22.5, 25.9);
      // Slip out under the pavilion lintel, then climb above the roofline.
      // A lateral dolly follows the wave of color before centering on the lodge.
      const shoulder = seat.x < -2.35 ? -3.42 : seat.x + 0.46;
      const aisle = T.MathUtils.lerp(shoulder, -1.35, smooth(open, 0, 0.23));
      const x = T.MathUtils.lerp(aisle, -6, smooth(open, 0.46, 1)) + sweep * 15 - 9 * pull;
      const y = seat.y + 1.16 + smooth(t, 4.9, 9) * 5.1 + sweep * 3.1 - 5 * pull;
      const z = seat.z + 1.54 - 10.2 * open - 5 * sweep + 10 * pull;
      shot.position.set(x, y, z);
      const track =
        T.MathUtils.lerp(-12, 12, smooth(t, 6.8, 10.9)) *
        smooth(t, 5.8, 7.1) *
        (1 - smooth(t, 10.95, 12.45));
      shot.lookAt(
        track * (1 - 0.56 * portrait),
        13 + 9 * open + 4 * smooth(t, 10, 12) - 6 * pull,
        -28,
      );
      const fov = 51 + 4 * open - 4 * sweep + 3 * pull + portrait * 27;
      const k = still ? 1 : 1 - returnHome;
      camera.position.lerp(shot.position, k);
      camera.position.y += Math.sin(returnHome * Math.PI) * 4.2;
      camera.quaternion.slerp(shot.quaternion, k);
      camera.fov = T.MathUtils.lerp(camera.fov, fov, k);
      camera.updateProjectionMatrix();

      // The environment resets its sky light each tick. Let snow and roofs catch each burst.
      if (still) return;
      wash.setRGB(0, 0, 0);
      for (const shell of shells) {
        const d = t - shell.at;
        if (d < 0 || d > 1.3) continue;
        const amount = 0.032 * shell.radius * smooth(d, 0, 0.115) * Math.exp(-3.2 * d);
        wash.r += shell.color.r * amount;
        wash.g += shell.color.g * amount;
        wash.b += shell.color.b * amount;
      }
      env.hemiLight.color.add(wash);
    },
  };
}
