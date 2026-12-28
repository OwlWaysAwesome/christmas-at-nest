import { MathUtils } from 'three';
import { mod } from '../../../server/range.mjs';

let offset = 0;

export function syncTime(epoch: number) {
  if (Number.isFinite(epoch)) offset = epoch - Date.now();
}
export const rangeTime = () => Date.now() + offset;

// Eight real minutes per day. Weather drifts across midnight independently.
export function weatherAt(ms: number) {
  const t = ms / 1000,
    phase = mod(t, 480) / 480;
  const height = -Math.cos(phase * Math.PI * 2);
  const day = MathUtils.smoothstep(height, -0.26, 0.26);
  const dusk = 1 - MathUtils.smoothstep(Math.abs(height), 0.02, 0.45);
  const cloud = 0.5 + 0.32 * Math.sin(t * 0.037) + 0.18 * Math.cos(t * 0.079);
  const storm = MathUtils.smoothstep(cloud, 0.69, 0.94);
  const snow = MathUtils.smoothstep(cloud, 0.17, 0.85);
  const aurora = (1 - day) * (1 - storm * 0.83) * (0.68 + 0.32 * Math.sin(t * 0.058));
  const hour = Math.floor(phase * 24);
  return {
    phase,
    day,
    dusk,
    height,
    snow,
    storm,
    aurora,
    cloud,
    clock:
      String(hour).padStart(2, '0') + ':' + String(Math.floor(phase * 1440) % 60).padStart(2, '0'),
    label:
      storm > 0.55
        ? 'Blizzard'
        : aurora > 0.48
          ? 'Northern lights'
          : snow > 0.52
            ? 'Snowfall'
            : dusk > 0.45
              ? phase < 0.5
                ? 'Sunrise'
                : 'Sunset'
              : day > 0.5
                ? 'Fair skies'
                : 'Starlight',
  };
}
