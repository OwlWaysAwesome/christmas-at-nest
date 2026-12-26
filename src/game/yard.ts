import * as T from 'three';
import type { WorldBuildContext } from '../world/types';

const TAU = Math.PI * 2;
export function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const p = c.getContext('2d')!,
    grad = p.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.33, '#ffffffad');
  grad.addColorStop(0.68, '#ffffff32');
  grad.addColorStop(1, '#ffffff00');
  p.fillStyle = grad;
  p.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

export function contact(map: T.Texture, width: number, depth: number, opacity = 0.66) {
  const shadow = new T.Mesh(
    new T.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x271c42,
      transparent: true,
      opacity,
      map,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  shadow.renderOrder = 1;
  return shadow;
}

export function buildYard(ctx: WorldBuildContext) {
  const group = new T.Group();
  ctx.scene.add(group);
  const dummy = new T.Object3D();
  const rand = Math.random;
  const emit = new T.MeshBasicMaterial({ color: new T.Color(3.6, 2.15, 0.76) });
  // Keep a soft fill on the player without blowing out snow as the light crosses a fir.
  const fill = new T.PointLight(0xffecda, 2, 8, 0.5);
  group.add(fill);
  const bursts = new T.InstancedMesh(new T.OctahedronGeometry(0.061), emit, 144);
  bursts.name = 'Wandering sparks';
  bursts.userData.stageblock = { role: 'atmosphere' };
  bursts.frustumCulled = false;
  bursts.count = 0;
  group.add(bursts);
  const particles: { p: T.Vector3; v: T.Vector3; t: number }[] = [];
  function burst(x: number, y: number, z: number, amount = 24) {
    for (let i = 0; i < amount; i++) {
      const a = TAU * rand(),
        v = (amount === 1 ? 0.39 : amount > 25 ? 5 : 1.7) * rand();
      particles.push({
        p: new T.Vector3(x, y, z),
        v: new T.Vector3(
          v * Math.sin(a),
          amount === 1 ? 0.21 : rand() * (amount > 25 ? 6 : 3) + 1,
          v * Math.cos(a),
        ),
        t: amount === 1 ? 0.58 : 1,
      });
    }
  }
  function update(dt: number, t: number) {
    for (let j = particles.length - 1; j >= 0; j--) {
      const p = particles[j];
      p.t -= dt * 0.98;
      p.v.y -= dt * 7.8;
      p.p.addScaledVector(p.v, dt);
      if (p.t <= 0 || p.p.y < 0) particles.splice(j, 1);
    }
    bursts.count = Math.min(144, particles.length);
    for (let i = 0; i < bursts.count; i++) {
      const p = particles[i];
      dummy.position.copy(p.p);
      dummy.scale.set(0.75, 1.72, 0.75).multiplyScalar(p.t);
      dummy.rotation.set(i + t * 2, t * 4, i * t);
      dummy.updateMatrix();
      bursts.setMatrixAt(i, dummy.matrix);
    }
    bursts.instanceMatrix.needsUpdate = true;
  }
  return { group, update, burst, fill };
}
