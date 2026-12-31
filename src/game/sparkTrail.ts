// Follow progress along the path, even where a bend leads away from the lamp.
// Once a visitor wanders off, finding another path isn't a request for directions.
export function sparkTrail() {
  let best = Infinity,
    x = 0,
    z = 0,
    idle = 0,
    fading = false,
    opacity = 1;
  return {
    get quiet() {
      return fading;
    },
    get opacity() {
      return opacity;
    },
    beginLeg(requested = false) {
      if (fading && !requested) return;
      best = Infinity;
      idle = 0;
      fading = false;
      opacity = 1;
    },
    update(dt: number, p: { x: number; z: number }, stepsLeft: number) {
      if (!fading) {
        if (stepsLeft < best) {
          best = stepsLeft;
          x = p.x;
          z = p.z;
          idle = 0;
        }
        idle += dt;
        // Allow time to read a speech bubble or sidestep an obstacle.
        fading = !Number.isFinite(stepsLeft) || idle >= 8 || Math.hypot(p.x - x, p.z - z) >= 3.25;
      }
      if (fading) opacity = Math.max(0, opacity - dt / 0.8);
      return opacity;
    },
  };
}
