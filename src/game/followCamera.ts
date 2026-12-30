import { seams, pitch, outer } from '../../server/plan.mjs';
import type { BuildRecord } from './net';
import * as T from 'three';
import { landmarks, villageBuildings as cottages, nearbyPines, nearbyForest } from './layout';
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
  add(landmarks.cafe.x, landmarks.cafe.z, 11.4, 8.4, 0, 5.9);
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
  const matrix = new T.Matrix4();
  let boom = 0,
    clearance = 1;
  return function present(
    rig: T.PerspectiveCamera,
    target: T.Vector3,
    player: T.Vector3,
    indoor: boolean,
    dt: number,
    snap: boolean,
    home?: BuildRecord,
    eyeHeight = 1.25,
  ) {
    if (camera.fov !== rig.fov) {
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(rig.position);
    camera.quaternion.copy(rig.quaternion);
    if (indoor) {
      // The virtual orbit keeps its zoom. Only shorten the rendered boom.
      anchor.copy(player);
      anchor.y += eyeHeight;
      view.subVectors(rig.position, target);
      const desired = view.length();
      view.normalize();
      ray.set(anchor, view);
      local.copy(ray);
      if (home) {
        matrix.makeRotationY(home.yaw).setPosition(home.x, player.y, home.z).invert();
        local.applyMatrix4(matrix);
      }
      let distance = desired <= 0.85 ? 0 : desired;
      function wall(x: number, z: number, w: number, d: number, low: number, high: number) {
        canopy.min.set(x - w / 2, low, z - d / 2);
        canopy.max.set(x + w / 2, high, z + d / 2);
        if (local.intersectBox(canopy, hit))
          distance = Math.min(distance, Math.max(0, hit.distanceTo(local.origin) - 0.155));
      }
      if (home) {
        wall(0, 0, 18, 18, -1, 0.035);
        wall(0, 0, 18, 18, home.layout ? 2.18 : 2.1, 6);
        if (home.layout) {
          for (const e of seams)
            if (home.layout.edges[e.i] !== '.' || outer(home.layout, e))
              wall(e.x, e.z, e.vertical ? 0.22 : pitch, e.vertical ? pitch : 0.22, -1, 4);
        } else {
          for (const side of [-1, 1]) {
            wall(3.2 * side, 0, 0.23, 6, -1, 4);
            wall(0, side * 2.8, 7, 0.23, -1, 4);
          }
        }
      } else {
        for (const side of [-1, 1]) {
          wall(7.9 * side, -18, 0.43, 11, 0, 8);
          // Leave a camera path through the open front doorway.
          wall(4.68 * side, -12.5, 7.64, 0.5, 0, 8);
        }
        wall(0, -23.5, 17, 0.5, 0, 8);
        wall(0, -12.5, 2, 0.5, 2.91, 8);
        if (Math.abs(player.x) >= 1.72 || player.z <= -15.9) {
          wall(0, -12.5, 2, 0.5, 0, 3);
        } else distance = Math.min(distance, 3.25);
        wall(0, -18, 17, 12, 6.8, 11);
        wall(0, -18, 17, 12, -1, 0.43);
        wall(-1.08, -18, 13.62, 11, 3.13, 3.74);
        wall(5.65, -21.98, 4.4, 3, 3.26, 3.74);
        if (player.x > 3)
          for (let j = 0; j < 17; j++)
            wall(6.82, -14.1 - ((j + 0.5) * 6.4) / 17, 2.16, 0.387, 0, 0.45 + ((j + 1) * 3.3) / 17);
      }
      boom = Math.min(distance, snap ? distance : T.MathUtils.damp(boom, distance, 9, dt));
      camera.position.copy(anchor).addScaledVector(view, boom);
      camera.quaternion.copy(rig.quaternion);
      clearance = 1;
      return boom;
    }
    boom = 0;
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
