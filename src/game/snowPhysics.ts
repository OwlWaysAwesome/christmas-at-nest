import * as T from 'three';
import { isOnFrozenPond, terrainHeightAt } from '../world/env';
import { bake, part, puff, type Palette } from '../world/timber';
import type { AudioModule, EnvModule } from '../world/types';
import type { Actor } from './cast';
import { nearbyForest, nearbyPines, lodgeFloor, resolveWalls } from './layout';
import type { forestry } from './forestry';
import { envelope } from './pose';

export function snowPhysics(
  parent: T.Group,
  m: Palette,
  env: EnvModule,
  grove: ReturnType<typeof forestry>,
  audio: AudioModule,
) {
  const { powder } = env;
  const banks = part(parent);
  const bumps: [number, number, number][] = [
    [18.8, -2, 0.87],
    [29.5, 4.8, 1],
    [37, -16, 1.06],
    [42, -6, 0.91],
  ];
  for (const [x, z, r] of bumps) {
    puff(banks, m.stone, x, -0.08, z, r * 0.7, 0.56, r * 0.69);
    puff(banks, m.snow, x, 0.27, z, r * 0.64, 0.29, r * 0.65);
    puff(banks, m.snow, x + 0.31, 0.08, z + 0.22, 0.39, 0.24, 0.34);
  }
  bake(banks);
  function treeAt(x: number, z: number, limit = 2.05) {
    let found: { x: number; y: number; z: number; scale: number; pivot?: T.Group } | undefined;
    const check = (a: number, b: number, scale: number, pivot?: T.Group) => {
      const d = Math.hypot(a - x, b - z);
      if (d > limit) return;
      limit = d;
      found = { x: a, y: terrainHeightAt(a, b), z: b, scale, pivot };
    };
    const fir = grove.nearest(x, z);
    if (fir && fir.d <= limit) check(fir.pos.x, fir.pos.z, 1, grove.trees[fir.id].pivot);
    nearbyForest(x, z, check);
    for (const [a, b, s] of nearbyPines) check(a, b, s);
    return found;
  }
  type Fir = NonNullable<ReturnType<typeof treeAt>>;
  const drops = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), m.snow, 256);
  drops.frustumCulled = false;
  drops.count = 0;
  parent.add(drops);
  const flake = new T.Object3D();
  const falls = new Map<number, { tree: Fir; age: number }>();
  const hits = new Map<Actor, number>();
  const kicks = new Map<Actor, number>();
  function shake(tree: Fir, actor: Actor) {
    if (falls.has(tree.x) || falls.size >= 4) return;
    kicks.set(actor, 0);
    falls.set(tree.x, { tree, age: 0 });
  }
  // Powder lands where people are at impact, so the kicker can duck away.
  function shower(dt: number, actors: Actor[], local: Actor, toast: (text: string) => void) {
    let count = 0;
    for (const fall of falls.values()) {
      const { tree } = fall,
        { x, y, z, scale } = tree;
      const t = (fall.age += dt),
        age = t - 0.25;
      if (age < 0) continue;
      const lean = 0.12 * Math.sin(age * 23) * Math.max(0, 1 - age);
      if (tree.pivot) tree.pivot.rotation.z += lean;
      else env.bendFir(x, lean);
      if (age < dt && local.root.position.distanceToSquared(new T.Vector3(x, y, z)) < 225)
        audio.cue('axe');
      if (age >= 0.62 && age - dt < 0.62) {
        for (const a of actors) {
          const p = a.root.position;
          if (Math.hypot(p.x - x, p.z - z) > 1.85 * scale || Math.abs(p.y - y) > 1.75) continue;
          hits.set(a, 0);
          if (a === local) {
            audio.cue('snowLand');
            toast('Snow down your collar!');
          }
        }
      }
      for (let i = 0; i < 58; i++) {
        const u = age - (i % 7) * 0.023,
          r = scale * (0.45 + (i % 11) * 0.121 + u * 0.39);
        const h = (2.24 + (i % 5) * 0.48) * scale - 5.8 * u * u;
        if (u < 0 || h < 0) continue;
        flake.position.set(x + Math.sin(i * 2.4) * r, y + h, z + Math.cos(i * 2.4) * r);
        flake.scale.setScalar(0.056 + (i % 4) * 0.05);
        flake.rotation.set(i, u * 4, u * 3);
        flake.updateMatrix();
        drops.setMatrixAt(count++, flake.matrix);
      }
      if (age > 1.3) falls.delete(x);
    }
    for (const [a, t] of kicks) {
      const w = envelope(t, 0.23, 0.29, 0.52);
      a.pose.tilt('ThighR', -1.33 * w);
      a.pose.tilt('KneeR', 0.42 * w);
      a.pose.tilt('Chest', -0.26 * w);
      a.pose.tilt('ArmL', -0.51 * w);
      if (t > 0.53) kicks.delete(a);
      else kicks.set(a, t + dt);
    }
    for (const [a, t] of hits) {
      const w = envelope(t, 0.12, 0.4, 1);
      a.pose.crouch(0.24 * w);
      a.pose.tilt('Chest', 0.54 * w);
      a.pose.tilt('Head', 0.39 * w, Math.sin(t * 23) * w * 0.47);
      const head = a.pose.bones.Head;
      if (head && a.root.visible && count + 3 <= drops.instanceMatrix.count) {
        // Snow sticks to the moving head and slides off as the actor shakes.
        const fall = T.MathUtils.smoothstep(t, 0.54, 1.38);
        const top = a.id === 'grandpa' ? 0.25 : 0.326;
        for (let j = -1; j <= 1; j++) {
          flake.position.set(
            j * (0.069 + 0.133 * fall),
            top - 0.018 * Math.abs(j) - 0.32 * fall * fall,
            0.03 + 0.136 * fall,
          );
          head.localToWorld(flake.position);
          flake.rotation.set(0, t * 3, fall * j);
          flake.scale.set(0.138, 0.082, 0.144).multiplyScalar((1 - fall) * (1 - 0.3 * Math.abs(j)));
          flake.updateMatrix();
          drops.setMatrixAt(count++, flake.matrix);
        }
      }
      if (t > 1.38) hits.delete(a);
      else hits.set(a, t + dt);
    }
    drops.count = count;
    drops.visible = count > 0;
    if (count) drops.instanceMatrix.needsUpdate = true;
  }
  const balls = [
    [-2.4, -4.4],
    [20, 23],
    [-9, 17],
    [39, 37],
  ].map(([x, z]) => ({
    mesh: puff(parent, m.snow, x, terrainHeightAt(x, z) + 0.28, z, 0.32),
    v: new T.Vector2(),
    home: [x, z],
    idle: 0,
  }));
  function trail(x: number, z: number, dx: number, dz: number, width: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.105));
    for (let i = 1; i <= n; i++) {
      const a = x + (dx * i) / n,
        b = z + (dz * i) / n;
      if (!isOnFrozenPond(a, b) && lodgeFloor(a, b) === null)
        powder.dent(a, b, Math.atan2(dx, dz), width, 0.15, 0.081);
    }
  }
  function roll(dt: number, p: T.Vector3, velocity: T.Vector2) {
    for (const ball of balls) {
      const { mesh, v, home } = ball,
        q = mesh.position;
      const d = p.distanceTo(q);
      if (
        d < 0.72 &&
        velocity.lengthSq() > 0.24 &&
        velocity.x * (q.x - p.x) + velocity.y * (q.z - p.z) > 0
      ) {
        v.set(q.x - p.x, q.z - p.z).setLength(velocity.length() + 1.8);
        ball.idle = 0;
      }
      if (v.lengthSq() < 0.018) {
        if ((ball.idle += dt) > 35 && d > 18 && Math.hypot(home[0] - p.x, home[1] - p.z) > 18) {
          q.set(home[0], terrainHeightAt(home[0], home[1]) + 0.28, home[1]);
          ball.idle = 0;
        }
        continue;
      }
      const dx = v.x * dt,
        dz = v.y * dt,
        x = q.x + dx,
        z = q.z + dz;
      const [a, b] = resolveWalls(x, z);
      if (Math.hypot(a - x, b - z) > 0.01 || lodgeFloor(x, z) !== null || isOnFrozenPond(x, z)) {
        v.set(0, 0);
        continue;
      }
      trail(q.x, q.z, dx, dz, 0.219);
      q.set(x, terrainHeightAt(x, z) + 0.28, z);
      mesh.rotation.x += dz / 0.32;
      mesh.rotation.z -= dx / 0.32;
      v.multiplyScalar(Math.exp(-1.22 * dt));
    }
  }
  return {
    treeAt,
    shake,
    shower,
    bumps,
    trail,
    roll,
    get positions() {
      return balls.map((b) => b.mesh.position.toArray());
    },
    get falling() {
      return falls.size;
    },
  };
}
