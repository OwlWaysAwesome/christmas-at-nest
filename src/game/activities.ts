import * as T from 'three';
import { bake, box, haze, mesh, part, puff } from '../world/timber';
import type { WorldBuildContext } from '../world/types';
import { terrainHeightAt } from '../world/env';
import { cottages, landmarks } from './layout';

type Spot = { x: number; z: number };
const gifts = { x: -6.29, z: -9.13 },
  friend = { x: -10.17, z: -8.03 };
const distance = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.z - q.z);
const colors = ['#d52543', '#327b61', '#4665cc'];
const knit = colors.map((color) => new T.MeshStandardMaterial({ color, roughness: 0.88 }));
const coal = new T.MeshStandardMaterial({ color: '#351d19' });
const brass = new T.MeshStandardMaterial({ color: '#ffd474', metalness: 0.34 });
const snow = new T.MeshStandardMaterial({ color: '#eef7ff', roughness: 0.94 });
const glow = new T.MeshBasicMaterial({ color: new T.Color(5.4, 2.42, 0.33) });
const starShape = new T.Shape();
for (let i = 0; i < 10; i++) {
  const a = (i * Math.PI) / 5,
    r = i % 2 ? 0.19 : 0.398;
  if (i === 0) starShape.moveTo(0, r);
  else starShape.lineTo(r * Math.sin(a), r * Math.cos(a));
}
starShape.closePath();
const star = new T.ExtrudeGeometry(starShape, {
  depth: 0.079,
  bevelThickness: 0.038,
  bevelSize: 0.033,
  bevelSegments: 3,
});
star.center();

function snowCompanion(group: T.Group) {
  const base = part(group, friend.x, terrainHeightAt(friend.x, friend.z), friend.z, 0.27);
  const mound = part(base);
  mound.name = 'Snow for the new friend';
  puff(mound, snow, 0, 0.167, 0, 0.46, 0.17, 0.44);
  puff(mound, snow, 0.25, 0.119, 0.26, 0.23, 0.12, 0.18);
  const body = part(base);
  puff(body, snow, 0, 0.34, 0, 0.41, 0.423, 0.394);
  for (const y of [0.32, 0.5]) puff(body, coal, 0, y, 0.385, 0.041);
  for (const s of [-1, 1]) {
    box(body, coal, 0.41 * s, 0.57, 0, 0.042, 0.49, 0.054, 0.016).rotation.z = -s * 1.03;
    box(body, coal, 0.528 * s, 0.688, 0, 0.04, 0.19, 0.046, 0.012).rotation.z = -s * 0.28;
  }
  const face = part(base);
  puff(face, snow, 0, 0.996, 0, 0.341);
  for (const s of [-1, 1]) puff(face, coal, 0.128 * s, 1.054, 0.311, 0.038);
  for (let j = -2; j <= 2; j++) puff(face, coal, j * 0.052, 0.865 + 0.008 * j * j, 0.308, 0.014);
  mesh(
    face,
    new T.ConeGeometry(0.052, 0.232, 12),
    new T.MeshStandardMaterial({ color: '#ff7523' }),
    0,
    0.983,
    0.407,
  ).rotation.x = 1.59;
  puff(face, knit[0], 0, 0.752, 0, 0.317, 0.084, 0.314);
  box(face, knit[0], 0.194, 0.61, 0.293, 0.134, 0.319, 0.086, 0.034).rotation.z = 0.26;
  const cap = part(base, 0, 1.214, 0);
  cap.rotation.z = -0.21;
  const hat = knit[1].clone();
  puff(cap, hat, 0, 0.074, 0, 0.279, 0.207, 0.272);
  puff(cap, snow, 0, 0, 0, 0.316, 0.058, 0.317);
  puff(cap, snow, -0.018, 0.289, 0, 0.091);
  for (const obj of [mound, body, face, cap]) bake(obj);
  return {
    base,
    update(step: number, k: number) {
      mound.visible = step === 0;
      body.visible = step >= 1;
      face.visible = step >= 2;
      cap.visible = step >= 3;
      hat.color.set(colors[(step + 1) % 3]);
      const newest = [mound, body, face, cap][Math.min(step, 3)];
      for (const obj of [mound, body, face, cap]) obj.scale.setScalar(obj === newest ? k : 1);
    },
  };
}

export function createActivities(ctx: WorldBuildContext) {
  const root = part(ctx.scene);
  root.name = 'Village activities';
  const companion = snowCompanion(root);
  const stops = [
    [-10.17, -8.03],
    [-8.88, -6.84],
    [-9.64, -5.32],
    [-11.13, -6.52],
  ];
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    bounds = new T.Sphere(new T.Vector3(), 1.08);
  let stopIndex = 0,
    unseen = 0,
    cooldown = 4;
  function sneak(
    dt: number,
    p: Spot,
    peers: Iterable<{ target: Spot & { inside: boolean } }>,
    busy: boolean,
  ) {
    cooldown -= dt;
    if (cooldown > 0 || busy || distance(p, friend) < 2.7) return;
    const next = (stopIndex + 1) % stops.length,
      [x, z] = stops[next],
      dest = { x, z };
    if (distance(p, dest) < 2.7) return;
    // Peers don't send camera angles. Treat nearby peers as watching.
    for (const { target: q } of peers)
      if (!q.inside && (distance(q, friend) < 22 || distance(q, dest) < 22)) return;
    const camera = ctx.camera;
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const seen = (q: Spot) => {
      bounds.center.set(q.x, terrainHeightAt(q.x, q.z) + 0.77, q.z);
      return root.visible && frustum.intersectsSphere(bounds);
    };
    if (seen(friend) || seen(dest)) {
      unseen = 0;
      return;
    }
    unseen += dt;
    if (unseen < 1.3) return;
    unseen = 0;
    cooldown = 14;
    stopIndex = next;
    friend.x = x;
    friend.z = z;
    companion.base.position.set(x, terrainHeightAt(x, z), z);
    companion.base.rotation.y = Math.atan2(p.x - x, p.z - z);
  }
  const halo = ctx.pbr.warmHaloMap;
  const sparkle = (g: T.Group, x: number, y: number, z: number) => {
    const point = part(g, x, y, z);
    const light = mesh(point, star, glow, 0, 0, 0);
    light.name = 'Floating activity light';
    light.userData.stageblock = { role: 'atmosphere' };
    haze(point, halo, 0, 0, 0.06, 2.34, 2.34, 0.7);
    return point;
  };
  const houses = cottages.map((c, i) => {
    const porch = part(root, c.x, terrainHeightAt(c.x, c.z), c.z, c.angle);
    const x = c.doorSide * 1.31,
      z = c.d * 0.5;
    const gift = part(porch, x - Math.sign(x) * 0.82, 0.31, z + 0.96, 0.33);
    box(gift, knit[i], 0, 0, 0, 0.62, 0.57, 0.6, 0.05);
    box(gift, brass, 0, 0, 0, 0.12, 0.59, 0.62);
    box(gift, brass, 0, 0.08, 0, 0.635, 0.103, 0.62);
    for (const side of [-1, 1])
      puff(gift, brass, 0.09 * side, 0.343, 0, 0.12, 0.063, 0.06).rotation.z = side * 0.54;
    bake(gift);
    const marker = sparkle(porch, x, 2.98, z + 1.04);
    const landing = gift.getWorldPosition(new T.Vector3());
    const atDoor = porch.localToWorld(new T.Vector3(x, 0, z + 0.92));
    return { gift, landing, marker, atDoor, name: c.name, delivered: false };
  });
  const porchKey = 'nest.westLane.gifts.v1';
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(porchKey) || '[]');
    if (Array.isArray(saved)) for (const h of houses) h.delivered = saved.includes(h.name);
  } catch { /* Session only. */ }
  const trail = [
    [19.84, 1.4],
    [21.7, -2.28],
    [25.34, -3.26],
    [29.18, -0.45],
    [27.14, 2.69],
    [23.06, 3.46],
  ].map(([x, z]) => {
    const point = sparkle(root, x, 0.77, z);
    const ring = mesh(root, new T.RingGeometry(0.72, 0.78, 40), glow, x, 0.033, z);
    ring.rotation.x = -Math.PI / 2;
    return { point, ring };
  });
  const pickup = sparkle(root, gifts.x, 1.3, gifts.z);
  const prompt = document.getElementById('activity')!;
  const summary = document.getElementById('activityLabel')!;
  let step = 0,
    bounce = 1,
    delivery = false,
    skating = false,
    next = 0,
    lap = 0,
    best = 0,
    notice = '',
    last = '';
  try {
    best = Number(localStorage.getItem('nest.ice.best')) || 0;
  } catch {}
  function stop() {
    if (skating) skating = false;
    else delivery = false;
    prompt.hidden = true;
    last = '';
  }
  document.getElementById('stopActivity')!.onclick = stop;
  const remaining = () => houses.filter((h) => !h.delivered);
  function giftTarget(p: Spot) {
    if (delivery) return houses.find((h) => !h.delivered && distance(h.atDoor, p) < 2.42)?.landing;
    if (distance(gifts, p) < 2.4 && remaining().length && distance(p, gifts) < distance(p, friend)) return gifts;
  }
  function label(p: Spot) {
    if (skating) return null;
    if (giftTarget(p))
      return delivery ? 'Leave a gift' : remaining().length < houses.length
        ? 'Resume Santa’s deliveries' : 'Deliver Santa’s gifts';
    if (distance(friend, p) < 2.33)
      return (
        ['Roll a snowball', 'Add a face and scarf', 'Finish with a hat'][step] ??
        'Change the snowman’s hat'
      );
    if (distance({ x: 14.72, z: 2.5 }, p) < 3.15)
      return best ? 'Skate again · Best ' + best.toFixed(1) + 's' : 'Skate the star trail';
    return null;
  }
  function startDelivery() {
    delivery = remaining().length > 0;
    return { message: 'Follow the stars to the shop doors on West Lane.' };
  }
  function interact(p: Spot): { message: string; win?: boolean } {
    if (delivery) {
      const house = houses.find((h) => !h.delivered && distance(h.atDoor, p) < 2.42);
      if (house) {
        house.delivered = true;
        try {
          localStorage.setItem(porchKey, JSON.stringify(houses.filter(h => h.delivered).map(h => h.name)));
        } catch { /* Keep the gifts on the porches for this visit. */ }
        if (!remaining().length) {
          stop();
          return { message: 'All three shops have their gifts!', win: true };
        }
        return { message: 'A gift for the ' + house.name + ' · ' + remaining().length + ' left' };
      }
    }
    if (!delivery && giftTarget(p)) return startDelivery();
    skating = true;
    lap = next = 0;
    return { message: 'Skate through the gold stars. The first starts the clock.' };
  }
  function update(
    dt: number,
    time: number,
    p: Spot,
    inside: boolean,
    onStar: (pos: T.Vector3, win: string) => void,
  ) {
    root.visible = !inside;
    bounce = Math.min(1, bounce + dt * 3.4);
    companion.update(step, 1 - 0.86 * Math.cos(4.85 * bounce) * (1 - bounce) ** 2);
    const brightness = 1 - T.MathUtils.smoothstep(distance(gifts, p), 7, 10);
    pickup.visible = !delivery && brightness > 0 && houses.some(h => !h.delivered);
    pickup.scale.setScalar(0.5 * brightness);
    pickup.position.y = 1.18 + 0.11 * Math.sin(time * 2);
    pickup.quaternion.copy(ctx.camera.quaternion);
    notice = '';
    for (const h of houses) {
      h.marker.visible = delivery && !h.delivered;
      h.gift.visible = h.delivered;
      if (h.marker.visible) {
        h.marker.position.y = 2.68 + 0.096 * Math.sin(time * 2.3);
        h.marker.scale.setScalar(0.72);
        h.marker.quaternion.copy(ctx.camera.quaternion);
      }
    }
    // Save porch state, but let the delivery hint yield to other parts of the valley.
    if (delivery && !skating && p.x < 10 && p.z < 15 && p.z > -29 && p.x > -43) {
      const left = remaining().sort((a, b) => distance(a.atDoor, p) - distance(b.atDoor, p));
      notice = 'Gifts ' + (3 - left.length) + '/3  ·  ' + left[0].name;
    }
    if (skating) {
      if (distance(p, landmarks.pier) > 20 || inside) skating = false;
      else {
        if (next > 0) lap += dt;
        const goal = trail[next].point.position;
        if (distance(p, goal) < 1.08) {
          next++;
          let win = '';
          if (next === trail.length) {
            const record = !best || lap < best;
            best = record ? lap : best;
            try {
              localStorage.setItem('nest.ice.best', String(best));
            } catch {}
            win =
              'Six stars in ' +
              lap.toFixed(1) +
              's' +
              (record ? ' · New best!' : ' · Best ' + best.toFixed(1) + 's');
            skating = false;
          }
          onStar(goal, win);
        }
        if (skating)
          notice = 'Ice stars ' + next + '/6' + (next ? '  ·  ' + lap.toFixed(1) + 's' : '');
      }
    }
    trail.forEach(({ point, ring }, i) => {
      point.visible = skating && i >= next;
      ring.visible = skating && i === next;
      if (!point.visible) return;
      point.position.y = (i === next ? 0.83 : 0.27) + 0.085 * Math.sin(time * 2.92 + i);
      point.quaternion.copy(ctx.camera.quaternion);
      point.scale.setScalar(i === next ? 1.05 : 0.3);
      ring.scale.setScalar(1 + 0.16 * Math.sin(time * 3));
    });
    prompt.hidden = !notice;
    if (last !== notice) summary.textContent = last = notice;
  }
  return {
    startDelivery,
    interact,
    label,
    update,
    friend,
    giftTarget,
    sneak,
    buildSnowman() {
      step++;
      bounce = 0;
      return {
        message:
          [
            '',
            'A little snowball needs a face.',
            'One last touch. Add a hat!',
            'A new friend for the lodge!',
          ][step] ?? 'New hat for the snowman!',
        win: step === 3,
      };
    },
    leaveIce() {
      skating = false;
    },
    get status() {
      return { delivery, delivered: houses.length - remaining().length, skating, next, best, step };
    },
  };
}
