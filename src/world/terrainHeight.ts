import * as THREE from 'three';
import { railDistance, runX } from '../../server/range.mjs';
import { bounds, meadow as subdivision } from '../../server/valley.mjs';
import { oldFoundations, settlementHeight, streamX, lakeDistanceNorm } from '../game/layout.ts';

// ---------------------------------------------------------------------------
// Deterministic 2D value noise & FBM for sculpted open-world winter valley
// ---------------------------------------------------------------------------
export function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3.0 - 2.0 * xf);
  const v = yf * yf * (3.0 - 2.0 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const gateways = [
  [92, 67],
  [94, 0],
];
export function terrainHeightAt(x: number, z: number) {
  const edge = Math.max(bounds.west - x, x - bounds.east, bounds.north - z, z - bounds.south);
  const rim = smoothstep(-10, 29, edge + 4 * Math.cos(z * 0.09) + 4 * Math.sin(x * 0.2));
  const valley = 0.12 + 0.36 * (fbm(0.16 * x, 0.16 * z, 2) - 0.45);
  const meadow =
    valley *
    smoothstep(
      0,
      3,
      Math.min(
        Math.max(Math.abs(x) - 11, Math.abs(z + 16) - 9),
        Math.hypot(x + 24, z - 24) - 8,
        Math.hypot(x - 26, z - 25) - 7,
        Math.abs(z - 17) + Math.max(0, Math.abs(x - 16) - 5) - 2,
      ),
    );
  const ridge =
    rim * (6 + 17 * fbm(x * 0.059 + 23, z * 0.054, 4) + 3 * Math.cos(x * 0.2 + z * 0.11));
  const hills =
    smoothstep(29, 58, -z) * (1 - rim) * (2 + 4 * fbm(x * 0.045, z * 0.047, 3)) +
    smoothstep(43, 72, Math.hypot(x, z)) * (1 - rim) * (0.4 + 3 * fbm(x * 0.04, z * 0.052, 3));
  const cliff =
    4.2 *
    (1 - smoothstep(5.5, 11.5, Math.hypot(x, Math.max(0, z - 35) * 1.03))) *
    smoothstep(13, 31, z);
  let y = meadow + ridge + hills;
  y = THREE.MathUtils.lerp(y, cliff, smoothstep(0, 1, cliff));
  const lake = lakeDistanceNorm(x, z);
  y = THREE.MathUtils.lerp(
    -0.18,
    Math.min(y, 0.145) + Math.max(0, y - 0.145) * smoothstep(1.04, 1.48, lake),
    smoothstep(0.956, 1.026, lake),
  );
  if (z > 3 && z < 47) {
    const creek = Math.abs(x - streamX(z));
    y = THREE.MathUtils.lerp(
      y,
      -0.19,
      (1 - smoothstep(1.3, 2.14, creek)) * smoothstep(3, 4.5, z) * (1 - smoothstep(42, 46, z)),
    );
  }
  // Ease the switchback onto a level terrace without a seam at its edges.
  const terrace =
    smoothstep(13, 31, -x) *
    (1 - smoothstep(61, 72, -x)) *
    smoothstep(10, 23, -z) *
    (1 - smoothstep(44, 57, -z));
  y = THREE.MathUtils.lerp(y, 1.55, terrace);
  for (const [gx, gz] of oldFoundations) {
    const d = (x - gx) ** 2 + (z - gz) ** 2;
    if (d < 58) y = THREE.MathUtils.lerp(0.14, y, smoothstep(22, 58, d));
  }
  // Feather the four clearings into the surrounding hills. No per-plot
  // height queries or seams between neighbouring foundations.
  const district = Math.max(
    subdivision.west - x,
    x - subdivision.east,
    Math.min(x + 62.5, -8 - z),
    Math.min(x + 80, -44 - z),
    subdivision.north - z,
    z - subdivision.south,
  );
  if (district < 11) y = THREE.MathUtils.lerp(0.14, y, smoothstep(2, 11, district));
  y = settlementHeight(x, z, y);
  if (x > 85) {
    const mix = THREE.MathUtils.lerp;
    const blend = smoothstep(88, 99, x);
    let east = y + 2 * fbm(0.04 * x, 0.04 * z, 2);
    const plain = (distance: number, level: number, feather: number) => {
      east = mix(level, east, smoothstep(0, feather, distance));
    };

    plain(Math.max(Math.abs(x - 229) - 23, Math.abs(z - 27) - 19), 2.4, 7);
    plain(Math.hypot((x - 145) * 0.85, z + 46) - 23, 2, 6);
    // The fishing station and cabin share a gentle descent, with the
    // higher banks kept outside the approach from the north.
    plain(Math.max(Math.abs(x - 147) - 6, -92 - z, z + 64), 2 + 0.4 * smoothstep(68, 91, -z), 9);
    const progress = Math.max(0, Math.min(1, (z + 69) / 118));
    const hill =
      2.4 + 21 * (1 - smoothstep(-0.09, 1.07, progress)) + 0.24 * Math.sin(progress * 9 * Math.PI);
    plain(Math.max(Math.abs(x - runX(z)) - 10, -78 - z, z - 56), hill, 14);
    // The track and all station platforms share one datum. Give the
    // terminal a level apron even beside the foot of the sled hill.
    plain(railDistance(x, z) - 7, 2.4, 7);
    y = mix(y, east, blend);
    // Level the two timber gateways across their entire span.
    for (const [gx, gz] of gateways) {
      const distance = Math.max(Math.abs(x - gx) - 1.6, Math.abs(z - gz) - 4.25);
      if (distance < 5) y = mix(2.4, y, smoothstep(0, 5, distance));
    }
  }
  return y;
}
