import type * as T from 'three';

// Retain lateral momentum on a turn. Glide drag alone brings skaters to rest.
export function skate(v: T.Vector2, input: T.Vector2, speed: number, dt: number) {
  const throttle = input.length();
  if (throttle < 0.032) {
    v.multiplyScalar(Math.exp(-0.64 * dt));
    return;
  }
  input.divideScalar(throttle);
  speed *= throttle;
  const forward = v.dot(input),
    side = v.x * input.y - v.y * input.x;
  const grip = 1 - Math.exp(-2.55 * dt),
    drift = side * Math.exp(-1.12 * dt);
  const drive = forward + (speed - forward) * grip;
  v.set(input.x * drive + input.y * drift, input.y * drive - input.x * drift).clampLength(0, 6.8);
}

export function bounce(v: T.Vector2, dx: number, dz: number) {
  const distance = Math.hypot(dx, dz) || 1;
  const nx = dx / distance,
    nz = dz / distance;
  const hit = -(v.x * nx + v.y * nz);
  if (hit <= 0) return 0;
  v.x += 1.54 * hit * nx;
  v.y += 1.54 * hit * nz;
  return hit;
}
