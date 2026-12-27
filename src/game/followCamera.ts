import * as T from 'three';
import { villageBuildings as cottages, nearbyPines, nearbyForest } from './layout';
import { terrainHeightAt } from '../world/env';

// Constrain the rendered view, never the player's orbit. This lets the camera
// return to the requested distance after the character clears an obstruction.
export function createCameraBoom(camera: T.PerspectiveCamera) {
  const blocks: { bounds: T.Box3; toLocal: T.Matrix4 }[] = [];
  function add(x: number, z: number, w: number, d: number, bottom: number, top: number, angle = 0) {
    const bounds = new T.Box3(
      new T.Vector3(-w / 2, bottom, -d / 2),
      new T.Vector3(w / 2, top, d / 2),
    );
    blocks.push({
      bounds,
      toLocal: new T.Matrix4().makeRotationY(angle).setPosition(x, 0, z).invert(),
    });
  }
  add(0, -18, 16.24, 11.42, 0, 8.2);
  add(0, -18, 17.1, 8, 7, 11.6);
  add(0, -11.22, 16.4, 2.5, 3.38, 4.6);
  add(0, -11.3, 4.6, 3, 3.4, 5.65);
  for (const h of cottages) {
    const base = terrainHeightAt(h.x, h.z);
    add(h.x, h.z, h.w + 0.27, h.d + 0.26, base, base + 6.3, h.angle);
    add(
      h.x + Math.sin(h.angle) * 0.55,
      h.z + Math.cos(h.angle) * 0.55,
      h.w + 0.65,
      h.d + 1.78,
      base + 2.38,
      base + 4.05,
      h.angle,
    );
  }
  for (const [x, z, s] of [...nearbyPines, [-24, 24, 1.8]]) {
    const y = terrainHeightAt(x, z);
    // The snow skirt extends almost two metres from the trunk.
    add(x, z, 4.04 * s + 0.46, 4.04 * s + 0.46, y + 0.46 * s, y + 3.87 * s);
    add(x, z, 2.67 * s + 0.42, 2.67 * s + 0.42, y + 3.87 * s, y + 6.45 * s);
  }
  const anchor = new T.Vector3(),
    view = new T.Vector3(),
    hit = new T.Vector3(),
    ray = new T.Ray(),
    local = new T.Ray();
  // Query only the grid cells along the boom. Each seeded fir has a unique
  // X coordinate. Cache its base height after the first pass through the woods.
  const heights = new Map<number, number>();
  const canopy = new T.Box3();
  let reach = 0;
  function checkFir(x: number, z: number, scale: number) {
    const along = (x - anchor.x) * view.x + (z - anchor.z) * view.z;
    if (along < 0 || along > reach + 4) return;
    let y = heights.get(x);
    if (y === undefined) {
      y = terrainHeightAt(x, z);
      heights.set(x, y);
    }
    const radius = 1.78 * scale;
    canopy.min.set(x - radius, y + 0.67 * scale, z - radius);
    canopy.max.set(x + radius, y + 5.8 * scale, z + radius);
    if (!canopy.containsPoint(anchor) && ray.intersectBox(canopy, hit))
      reach = Math.min(reach, hit.distanceTo(anchor) - 0.2);
  }
  let clearance = 1;
  return function present(
    rig: T.PerspectiveCamera,
    target: T.Vector3,
    player: T.Vector3,
    indoor: boolean,
    dt: number,
    snap: boolean,
  ) {
    if (camera.fov !== rig.fov) {
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(rig.position);
    camera.quaternion.copy(rig.quaternion);
    if (indoor) {
      // Follow the stair from its open end. Keep the railing to the left of the avatar.
      const rise = T.MathUtils.smootherstep(player.y, 0.68, 3.55);
      const stairs =
        T.MathUtils.smootherstep(player.x, 4.3, 6.46) *
        T.MathUtils.smoothstep(player.y, 0.48, 1.88);
      camera.position.x = T.MathUtils.lerp(camera.position.x, 6.88, stairs);
      const distance = camera.position.z - target.z;
      camera.position.z -= rise * Math.max(0, distance - 8.6) * 0.78;
      camera.position.y = Math.min(camera.position.y, 6.61);
      camera.position.y = Math.max(camera.position.y, 6.49 * rise);
      camera.position.x = T.MathUtils.clamp(camera.position.x, -7, 7);
      camera.lookAt(target);
      clearance = 1;
      return;
    }
    anchor.copy(player);
    anchor.y += 1.16;
    const distance = anchor.distanceTo(rig.position);
    ray.set(anchor, view.subVectors(rig.position, anchor).normalize());
    let limit = 1;
    for (const b of blocks) {
      local.copy(ray).applyMatrix4(b.toLocal);
      if (local.intersectBox(b.bounds, hit) && !b.bounds.containsPoint(local.origin)) {
        limit = Math.min(limit, Math.max(0.035, (hit.distanceTo(local.origin) - 0.19) / distance));
      }
    }
    reach = limit * distance;
    for (let s = 0; s < reach + 2; s += 4) {
      nearbyForest(anchor.x + s * view.x, anchor.z + s * view.z, checkFir);
    }
    if (distance > 0) limit = Math.max(0.035, reach / distance);
    clearance =
      snap || limit < clearance
        ? limit
        : T.MathUtils.lerp(clearance, limit, 1 - Math.exp(-dt * 5.8));
    if (clearance > 0.999) clearance = 1;
    camera.position.lerpVectors(anchor, rig.position, clearance);
    const y = terrainHeightAt(camera.position.x, camera.position.z) + 1.05;
    // The extra height keeps the avatar in view with their back to a wall.
    camera.position.y = Math.max(y, camera.position.y + 1.28 * (1 - clearance) ** 2);
    camera.lookAt(view.lerpVectors(anchor, target, clearance * clearance));
  };
}
