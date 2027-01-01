import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake rigid pieces together per joint. The palette lives in vertex colors,
// so the whole joint can turn, cast a shadow and draw in one call.
export function sculpt(parent: T.Object3D, material: T.Material) {
  const parts: T.BufferGeometry[] = [];
  function piece(
    geometry: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    tilt = 0,
    pitch = 0,
    yaw = 0,
  ) {
    const g = geometry.index
      ? geometry
      : geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i));
    g.rotateX(pitch).rotateZ(tilt).rotateY(yaw).translate(x, y, z);
    const tint = new T.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
    return g;
  }
  function oval(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    tilt = 0,
    pitch = 0,
    yaw = 0,
  ) {
    return piece(new T.SphereGeometry(1, 18, 12).scale(w, h, d), color, x, y, z, tilt, pitch, yaw);
  }
  function block(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
    pitch = 0,
    yaw = 0,
  ) {
    return piece(new T.BoxGeometry(w, h, d), color, x, y, z, tilt, pitch, yaw);
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    parent.add(mesh);
    parts.forEach((g) => g.dispose());
    parts.length = 0;
    return mesh;
  }
  return { piece, oval, block, finish };
}
