import * as T from 'three';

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
