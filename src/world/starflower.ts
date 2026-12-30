import * as T from 'three';
import { bake, part, puff, type Palette } from './timber';
import { terrainHeightAt } from './env';

// Each bloom grows out of its own patch of snow. Draw the whole meadow in
// four batches, including the points of light that drift off the flowers.
export function starflowers(root: T.Group, m: Palette, x: number, z: number) {
  const meadow = part(root, x, terrainHeightAt(x, z), z);
  meadow.name = 'Starflower Hollow';
  const petal = new T.MeshStandardMaterial({
    color: 0x97dfff,
    emissive: 0x438ad2,
    roughness: 0.25,
  });
  const stalk = new T.MeshStandardMaterial({ color: 0x46868c, emissive: 0x103256 });
  const flower = part(meadow);
  puff(flower, stalk, 0, 0.22, 0, 0.018, 0.26, 0.018);
  for (const s of [-1, 1])
    puff(flower, stalk, s * 0.074, 0.134, 0, 0.046, 0.156, 0.042).rotation.z = -s * 0.67;
  for (let j = 0; j < 6; j++) {
    const whorl = part(flower, 0, 0.427, 0, (j * Math.PI) / 3);
    puff(whorl, petal, 0, 0.054, 0.12, 0.067, 0.047, 0.147).rotation.x = -0.51;
  }
  puff(flower, m.light, 0, 0.505, 0, 0.083);
  bake(flower);
  const count = 72;
  const beds: T.InstancedMesh[] = [];
  flower.traverse((o) => {
    if (o instanceof T.Mesh) {
      // bake leaves the single glowing center as a scaled unit sphere.
      o.updateMatrix();
      const geometry = o.geometry.clone().applyMatrix4(o.matrix);
      const bed = new T.InstancedMesh(geometry, o.material, count);
      bed.frustumCulled = false;
      bed.instanceMatrix.setUsage(T.DynamicDrawUsage);
      beds.push(bed);
      meadow.add(bed);
    }
  });
  flower.removeFromParent();
  const seeds = Array.from({ length: count }, (_, i) => {
    const a = i * 2.4,
      r = 1.79 + (i % 9) * 0.214 + 0.25 * Math.sin(3 * a);
    const dx = Math.sin(a) * r,
      dz = Math.cos(a) * r;
    return { dx, dz, y: terrainHeightAt(x + dx, z + dz) - meadow.position.y, r, a };
  });
  const embers = new T.InstancedMesh(new T.OctahedronGeometry(0.031), m.light, count);
  embers.frustumCulled = false;
  meadow.add(embers);
  const model = new T.Object3D();
  let last = -1;
  return (visible: boolean, age: number, t: number, player: T.Vector3, reduced: boolean) => {
    meadow.visible = visible && player.distanceToSquared(meadow.position) < 50 ** 2;
    if (!meadow.visible) return;
    const close = player.distanceToSquared(meadow.position) < 13 ** 2;
    embers.visible = close;
    if (last === age && !close) return;
    last = age;
    for (const [i, { dx, dz, y, r, a }] of seeds.entries()) {
      const grow = reduced
        ? 1
        : T.MathUtils.smoothstep(age, 0.55 * (r - 1.7), 0.55 * (r - 1.7) + 0.96);
      const dist = Math.hypot(player.x - x - dx, player.z - z - dz);
      const open = 1 - T.MathUtils.smoothstep(dist, 0.25, 1.99);
      const size = grow * (0.47 + (i % 7) * 0.101 + open * 0.49);
      model.position.set(dx, y, dz);
      model.rotation.set(0, a, 0);
      model.scale.setScalar(size);
      model.updateMatrix();
      for (const bed of beds) bed.setMatrixAt(i, model.matrix);
      const rise = reduced ? 0.24 : (t * 0.16 + i * 0.612) % 1;
      model.position.set(
        dx + 0.23 * Math.sin(6 * rise + a),
        y + 0.49 * size + rise * (1.55 + open),
        dz + 0.21 * Math.cos(a + 4 * rise),
      );
      model.scale.setScalar(size * Math.sin(Math.PI * rise) * (1 + open));
      model.updateMatrix();
      embers.setMatrixAt(i, model.matrix);
    }
    for (const bed of [...beds, embers]) bed.instanceMatrix.needsUpdate = true;
  };
}
