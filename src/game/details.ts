import * as T from 'three';
import { ground } from './cast';

// The same GLB submeshes occur dozens of times. Keep visibility at the group
// level so switching floors doesn't change the transforms of baked instances.
export function batchRepeats(parent: T.Object3D, items: T.Object3D[]) {
  parent.updateWorldMatrix(true, true);
  const transform = parent.matrixWorld.clone().invert();
  const sets = new Map<string, T.Mesh[]>();
  for (const obj of items)
    obj.traverseVisible((mesh) => {
      if (
        !(mesh instanceof T.Mesh) ||
        mesh instanceof T.InstancedMesh ||
        mesh instanceof T.SkinnedMesh ||
        Array.isArray(mesh.material)
      )
        return;
      const key = mesh.geometry.uuid + mesh.material.uuid;
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key)!.push(mesh);
    });
  for (const copies of sets.values()) {
    if (copies.length < 2) continue;
    const first = copies[0];
    const instances = new T.InstancedMesh(first.geometry, first.material, copies.length);
    instances.castShadow = first.castShadow;
    instances.receiveShadow = first.receiveShadow;
    instances.name = 'Copies of ' + first.name;
    copies.forEach((mesh, i) => {
      instances.setMatrixAt(i, new T.Matrix4().multiplyMatrices(transform, mesh.matrixWorld));
      mesh.removeFromParent();
    });
    parent.add(instances);
  }
}

// A ring of shallow snow impressions, spaced by the animated stride.
export function footprintTrail(parent: T.Object3D) {
  const capacity = 22;
  const geometry = new T.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
  const material = new T.MeshBasicMaterial({
    color: 0x524c81,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const stamps = new T.InstancedMesh(geometry, material, capacity);
  stamps.name = 'Tracks in the snow';
  stamps.frustumCulled = false;
  stamps.count = 0;
  parent.add(stamps);
  let cursor = 0;
  const pose = new T.Object3D();
  function stamp(x: number, z: number, heading: number) {
    const side = cursor % 2 ? -1 : 1;
    x += Math.cos(heading) * side * 0.124;
    z -= Math.sin(heading) * side * 0.124;
    const y = ground(x, z);
    if (y < -0.02) return;
    const slopeX = (ground(x + 0.05, z) - ground(x - 0.05, z)) * 10;
    const slopeZ = (ground(x, z + 0.05) - ground(x, z - 0.05)) * 10;
    pose.position.set(x, y + 0.018, z);
    pose.scale.set(0.081, 1, 0.144);
    pose.rotation.set(-slopeZ, 0, slopeX);
    pose.rotateY(heading + side * 0.108);
    pose.updateMatrix();
    stamps.setMatrixAt(cursor % capacity, pose.matrix);
    stamps.count = Math.min(++cursor, capacity);
    stamps.instanceMatrix.needsUpdate = true;
  }
  return {
    stamp,
    clear() {
      cursor = stamps.count = 0;
    },
  };
}
