import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, box, puff, mesh, haze } from '../world/timber';
import type { WorldBuildContext } from '../world/types';

type Point = [number, number, number];
const sides = [-1, 1];
const paint = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.62 });
const gold = paint('#ffbf44'),
  lacquer = paint('#cf1a32'),
  evergreen = paint('#1f755c');
const fur = paint('#bc6533'),
  cream = paint('#fff0cf'),
  hoof = paint('#391b24'),
  antler = paint('#69301c');
const magic = new T.MeshBasicMaterial({ color: new T.Color(2.33, 1.23, 0.43), fog: false });
const litRed = new T.MeshBasicMaterial({ color: new T.Color(6, 0.045, 0.016), fog: false });
const painted = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.53,
  color: '#302741',
  envMapIntensity: 0.04,
  emissive: '#101a32',
  emissiveIntensity: 0.53,
  fog: false,
});

function cord(g: T.Group, m: T.Material, r: number, ...path: Point[]) {
  const points = path.map((v) => new T.Vector3(...v));
  return mesh(
    g,
    new T.TubeGeometry(new T.CatmullRomCurve3(points), path.length * 4, r, 7),
    m,
    0,
    0,
    0,
  );
}
// Bake the little painted parts once per joint, leaving the moving pieces independent.
function join(g: T.Group) {
  g.updateWorldMatrix(true, true);
  const inverse = g.matrixWorld.clone().invert();
  const pieces: T.BufferGeometry[] = [];
  const sources: T.Mesh[] = [];
  g.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return;
    const geo = o.geometry.clone().applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    if (!geo.index)
      geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) o.material.color.toArray(colors, i);
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    pieces.push(geo);
    sources.push(o);
  });
  sources.forEach((o) => o.removeFromParent());
  if (pieces.length) g.add(new T.Mesh(mergeGeometries(pieces), painted));
  pieces.forEach((o) => o.dispose());
}
function carriage(ctx: WorldBuildContext, train: T.Group) {
  const g = part(train);
  g.name = 'Cranberry sleigh';
  box(g, lacquer, 0, 0.64, 0, 3, 0.69, 1.39, 0.19);
  box(g, gold, 0, 0.34, 0, 3.02, 0.12, 1.42, 0.058);
  box(g, lacquer, -1.34, 1, 0, 0.32, 1.38, 1.48, 0.13).rotation.z = 0.22;
  box(g, lacquer, 1.41, 0.89, 0, 0.23, 1.1, 1.46, 0.11).rotation.z = -0.23;
  for (const s of sides) {
    const z = 0.65 * s;
    cord(
      g,
      gold,
      0.063,
      [-1.96, 0.23, z],
      [-1.74, 0.03, z],
      [1.06, 0, z],
      [1.81, 0.14, z],
      [2.05, 0.55, z],
      [1.82, 0.76, z],
      [1.71, 0.55, z],
    );
    for (const x of [-0.97, 0.98]) box(g, gold, x, 0.2, z, 0.12, 0.37, 0.11).rotation.z = x * 0.42;
    const side = new T.Shape();
    side.moveTo(-1.44, 0.39);
    side.lineTo(1.48, 0.39);
    side.lineTo(1.63, 1.44);
    side.bezierCurveTo(1, 1.48, 0.88, 1.02, 0.23, 1.04);
    side.bezierCurveTo(-0.7, 1, -0.75, 1.84, -1.62, 1.7);
    side.closePath();
    mesh(
      g,
      new T.ExtrudeGeometry(side, {
        depth: 0.08,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 2,
      }),
      lacquer,
      0,
      0,
      z - 0.04,
    );
    cord(
      g,
      gold,
      0.061,
      [-1.67, 1.7, z],
      [-1.09, 1.64, z],
      [-0.24, 1.14, z],
      [0.34, 1.06, z],
      [1.26, 1.46, z],
      [1.67, 1.44, z],
    );
    for (let i = -3; i < 4; i++)
      puff(g, magic, i * 0.4, 0.67 + 0.13 * (i % 2) ** 2, z * 1.16, 0.052);
    puff(g, gold, 0, 0.72, z * 1.17, 0.1, 0.31, 0.06);
    puff(g, gold, 0, 0.72, z * 1.17, 0.27, 0.1, 0.06);
    haze(g, ctx.pbr.warmHaloMap, 1.55, 1.23, z, 1.42, 1.42, 0.78);
    puff(g, magic, 1.55, 1.23, z, 0.09);
    cord(
      g,
      gold,
      0.023,
      [1.47, 1.27, z],
      [2.25, 0.99, z],
      [4.15, 1.65, z * 0.53],
      [5.45, 1.22, z * 0.5],
      [7.36, 1.66, z * 0.46],
      [8.68, 1.28, z * 0.5],
      [10.58, 1.63, z * 0.48],
    );
  }
  for (const [i, x] of [-1.05, -0.61, -0.92].entries()) {
    const a = part(g, x, 1.31 + i * 0.3, i % 2 ? 0.24 : -0.19, i * 0.55);
    a.rotation.z = 0.3 - i * 0.3;
    box(a, [evergreen, gold, lacquer][i], 0, 0, 0, 0.81, 0.76, 0.78, 0.05);
    box(a, cream, 0, 0, 0, 0.135, 0.79, 0.806);
    box(a, cream, 0, 0.39, 0, 0.82, 0.055, 0.12);
    for (const s of sides) puff(a, gold, 0.1 * s, 0.49, 0, 0.16, 0.095, 0.06).rotation.z = 0.46 * s;
  }
  join(g);
  return g;
}
function reindeer(ctx: WorldBuildContext, train: T.Group, index: number) {
  const g = part(train, 3.73 + index * 3.23, 0.27, 0);
  g.name = 'Reindeer ' + (index + 1);
  g.scale.setScalar(0.89);
  const body = part(g);
  const coat = index === 1 ? paint('#8b4124') : fur;
  puff(body, coat, 0, 0.94, 0, 0.905, 0.474, 0.43);
  puff(body, cream, 0.04, 0.79, 0, 0.69, 0.336, 0.39);
  puff(body, coat, 0.63, 1.34, 0, 0.39, 0.65, 0.35).rotation.z = 0.41;
  puff(body, cream, 0.84, 1.26, 0, 0.24, 0.54, 0.32).rotation.z = 0.34;
  puff(body, cream, -0.93, 1.14, 0, 0.29, 0.145, 0.165).rotation.z = -0.58;
  puff(body, lacquer, 0.77, 1.55, 0, 0.43, 0.101, 0.42).rotation.z = 0.43;
  puff(body, gold, 1.11, 1.32, 0, 0.112);
  for (const s of sides) {
    cord(body, antler, 0.039, [-0.33, 1.29, s * 0.22], [-0.2, 1, s * 0.43], [0.04, 0.59, s * 0.22]);
    for (let j = 0; j < 4; j++)
      puff(body, cream, -0.58 + 0.172 * j, 1.07 + (j % 2) * 0.11, s * 0.374, 0.05);
    puff(body, gold, -0.23, 1.04, s * 0.455, 0.086);
  }
  join(body);
  const head = part(g, 0.87, 1.79, 0);
  puff(head, coat, 0.08, 0, 0, 0.445, 0.408, 0.37);
  puff(head, cream, 0.452, -0.078, 0, 0.3, 0.211, 0.26);
  puff(head, index === 2 ? litRed : hoof, 0.69, 0.015, 0, 0.132, 0.125, 0.164);
  if (index === 2)
    haze(head, ctx.pbr.warmHaloMap, 0.73, 0.01, 0, 1.35, 1.35, 0.84).material.color.set('#ff2222');
  for (const s of sides) {
    puff(head, hoof, 0.278, 0.034, s * 0.307, 0.078, 0.094, 0.054);
    puff(head, cream, 0.302, 0.07, s * 0.356, 0.02);
    const ear = part(head, -0.235, 0.174, s * 0.29);
    ear.rotation.x = 0.66 * s;
    ear.rotation.z = 0.84;
    puff(ear, coat, 0, 0.13, 0, 0.124, 0.286, 0.084);
    puff(ear, cream, 0, 0.149, 0.058 * s, 0.078, 0.19, 0.046);
    const z = 0.186 * s;
    cord(
      head,
      antler,
      0.058,
      [-0.12, 0.26, z],
      [-0.19, 0.585, 1.36 * z],
      [-0.47, 0.79, 1.85 * z],
      [-0.54, 1, 2 * z],
    );
    cord(
      head,
      antler,
      0.047,
      [-0.215, 0.6, z * 1.41],
      [0.04, 0.75, z * 1.6],
      [0.084, 0.91, z * 1.71],
    );
    cord(head, antler, 0.045, [-0.4, 0.768, z * 1.8], [-0.32, 1.105, z * 2.18]);
  }
  join(head);
  const legs: { hip: T.Group; knee: T.Group; end: number; s: number }[] = [];
  for (const end of sides)
    for (const s of sides) {
      const hip = part(g, 0.56 * end, 0.89, s * 0.235);
      puff(hip, coat, 0, -0.2, 0, 0.163, 0.35, 0.15);
      join(hip);
      const knee = part(hip, 0, -0.41, 0);
      puff(knee, coat, 0, -0.15, 0, 0.088, 0.28, 0.089);
      puff(knee, hoof, 0.014, -0.382, 0, 0.126, 0.108, 0.108);
      join(knee);
      legs.push({ hip, knee, end, s });
    }
  return function gallop(t: number) {
    const beat = t * 8.4 - index * 0.87;
    g.position.y = 0.46 + 0.108 * Math.sin(beat);
    body.rotation.z = 0.032 * Math.cos(beat);
    head.rotation.z = 0.09 * Math.sin(beat - 0.35);
    head.position.y = 1.79 + body.rotation.z * 0.9;
    for (const { hip, knee, end, s } of legs) {
      const phase = beat + s * 0.49 + (end < 0 ? Math.PI : 0);
      hip.rotation.z = 0.52 * end + 0.76 * Math.sin(phase);
      knee.rotation.z = -0.32 - 0.76 * Math.max(0, Math.cos(phase));
    }
  };
}

export function makeSleigh(ctx: WorldBuildContext) {
  const path = part(ctx.scene);
  path.name = 'Christmas Eve flight';
  path.visible = false;
  path.userData.stageblock = { role: 'atmosphere' };
  const train = part(path),
    ride = carriage(ctx, train);
  const herd = [0, 1, 2].map((i) => reindeer(ctx, train, i));
  let mixer: T.AnimationMixer | undefined;
  const santa = part(ride, 0.33, 0.361, 0);
  // Stream the wave separately. The village can open before the sleigh arrives.
  void ctx.gltfLoader.loadAsync('./cast/santa.glb').then(({ scene, animations }) => {
    santa.add(scene);
    santa.rotation.y = 0.7;
    santa.scale.setScalar(1.52);
    santa.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.frustumCulled = false;
        o.material.fog = false;
        o.material.color.set('#29233a');
        o.material.envMapIntensity = 0.035;
        o.material.emissive.set('#090d19');
      }
    });
    mixer = new T.AnimationMixer(scene);
    mixer.clipAction(animations[0]).play();
  });
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(1), magic, 96);
  sparks.frustumCulled = false;
  train.add(sparks);
  const spark = new T.Object3D();
  const forward = new T.Vector3();
  let elapsed = 0,
    delay = 3.6,
    side = 1,
    span = 0,
    pass = 0,
    speed = 0;
  let duration = 4.1;
  let festival = false;
  function launch() {
    const camera = ctx.camera;
    camera.getWorldDirection(forward);
    const pitch = Math.asin(forward.y);
    const top = pitch + T.MathUtils.degToRad(camera.fov * 0.5);
    // Slightly lower than the high pass, still clearly above the lodge and framed below the top bar.
    const distance = T.MathUtils.clamp(
      (29.5 - camera.position.y) / Math.tan(Math.max(0.025, top - 0.055)),
      76,
      152,
    );
    forward.y = 0;
    forward.normalize();
    path.position.copy(camera.position).addScaledVector(forward, distance);
    path.position.y = Math.max(
      26.0,
      camera.position.y + Math.tan(Math.max(0.045, top - 0.125)) * distance - 0.5,
    );
    path.rotation.y = Math.atan2(-forward.x, -forward.z) + (side === 1 ? 0 : Math.PI);
    // Turn Santa toward the valley in both directions.
    santa.rotation.y = side === 1 ? 0.7 : Math.PI - 0.7;
    duration = festival ? 5.4 : 4.1;
    const scale = (festival ? 2.55 : T.MathUtils.clamp(distance / 43, 1.04, 1.66)) *
      (camera.aspect < 1 ? (festival ? 0.77 : 0.84) : 1);
    path.scale.setScalar(scale);
    span =
      (distance * Math.tan(T.MathUtils.degToRad(camera.fov * 0.5)) * camera.aspect) / scale + 14;
    speed = (2 * span) / duration;
    path.visible = true;
    elapsed = 0;
    pass++;
    side *= -1;
  }
  return {
    request(special = false) {
      if (special) {
        // A passing ambient sleigh must not swallow the bell's answer.
        festival = true;
        path.visible = false;
        delay = 0;
      } else if (!path.visible) delay = 0.25;
    },
    get status() {
      return {
        pass,
        active: path.visible,
        elapsed,
        delay,
        festival,
        altitude: path.position.y,
        speed,
        duration,
      };
    },
    update(dt: number, hidden: boolean) {
      if (hidden) {
        festival = false;
        if (path.visible) {
          path.visible = false;
          delay = 5;
        }
        return;
      }
      if (!mixer) return;
      if (!path.visible) {
        delay -= dt;
        if (delay > 0) return;
        launch();
      }
      elapsed += dt;
      if (elapsed > duration) {
        path.visible = false;
        festival = false;
        delay = 36;
        return;
      }
      const t = elapsed / duration;
      train.position.set(
        speed * elapsed - span - 4,
        0.82 * Math.cos(t * Math.PI * 2) + 0.18 * Math.sin(elapsed * 2.4),
        1.85 * Math.sin(t * Math.PI),
      );
      train.rotation.z =
        0.05 * Math.sin(t * 2 * Math.PI + Math.PI) + 0.016 * Math.sin(elapsed * 2.3);
      ride.position.y = 0.065 * Math.cos(elapsed * 4.8);
      mixer.update(dt * 1.2);
      for (const step of herd) step(elapsed);
      for (let i = 0; i < sparks.count; i++) {
        const f = (i * 0.618 + elapsed * 0.98) % 1;
        spark.position.set(
          -1.64 - 13 * f,
          0.22 + Math.sin(i * 253.7 + elapsed * 2.8) * (0.16 + f * 0.78) - f * f * 0.68,
          Math.cos(i * 4) * 0.66,
        );
        spark.scale.setScalar((0.012 + 0.036 * Math.cos(i + elapsed * 8) ** 2) * (1 - f));
        spark.scale.y *= 1.76;
        spark.updateMatrix();
        sparks.setMatrixAt(i, spark.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    },
  };
}
