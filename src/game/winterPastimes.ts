import { landmarks } from './layout';
import * as T from 'three';
import { terrainHeightAt } from '../world/env';
import { bake, box, mesh, part, puff } from '../world/timber';
import type { AudioModule } from '../world/types';
import type { Actor } from './cast';
import { createSightline } from './sightline';
import { smooth, envelope, sides } from './pose';

const { sin, cos, PI, hypot } = Math;
export const sites = {
  cocoa: landmarks.cocoa,
  robin: landmarks.robin,
  toss: landmarks.toss,
};
type Job = keyof typeof sites;
const rail = { x: sites.toss.x, z: sites.toss.z - 4.9 };
export const winterObstacles = [
  ...[-0.8, 0, 0.8].map((dx) => [sites.cocoa.x + dx, sites.cocoa.z, 0.67]),
  [sites.robin.x, sites.robin.z, 0.58],
  ...[-1.52, -0.76, 0, 0.76, 1.52].map((dx) => [rail.x + dx, rail.z, 0.57]),
  [sites.toss.x - 1.08, sites.toss.z, 0.53],
];
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const paint = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.76 });
const cedar = paint('#945035'),
  spruce = paint('#28635b'),
  dark = paint('#3f2727'),
  red = paint('#c63142'),
  snow = paint('#fff8ec'),
  brass = paint('#f2a442'),
  slate = paint('#44556d'),
  breast = paint('#f2783d'),
  cream = paint('#ffe4a7'),
  lamp = new T.MeshBasicMaterial({ color: new T.Color(2.8, 1.74, 0.56) });
const place = (parent: T.Group, { x, z }: { x: number; z: number }) =>
  part(parent, x, terrainHeightAt(x, z), z);
const barrel = (
  parent: T.Group,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  base = r,
) => mesh(parent, new T.CylinderGeometry(r, base, h, 18), m, x, y, z);

function cocoaStand(root: T.Group, scenery: T.Group) {
  const stall = place(scenery, sites.cocoa);
  box(stall, spruce, 0, 0.48, 0, 2.07, 0.92, 0.79);
  box(stall, cedar, 0, 0.96, 0, 2.31, 0.112, 0.96);
  for (let i = -4; i <= 4; i++) box(stall, cedar, i * 0.226, 0.45, 0.41, 0.203, 0.82, 0.04, 0.014);
  for (const s of sides) {
    box(stall, cedar, s * 0.95, 1.47, -0.26, 0.11, 1.92, 0.11);
    box(stall, snow, s * 1.04, 0.16, 0.41, 0.53, 0.24, 0.45, 0.1);
    for (let i = 0; i < 5; i++)
      box(stall, cream, s * 0.95, 1.1 + i * 0.23, -0.26, 0.122, 0.092, 0.122, 0.012);
  }
  for (let i = -5; i <= 5; i++) {
    const m = i % 2 ? red : cream;
    box(stall, m, i * 0.228, 2.23, 0.04, 0.232, 0.12, 1.35, 0.025).rotation.x = 0.22;
    puff(stall, m, i * 0.228, 2.065, 0.68, 0.119, 0.129, 0.059);
    puff(stall, lamp, i * 0.228, 1.95, 0.66, 0.036);
  }
  box(stall, snow, 0, 2.338, 0.035, 2.56, 0.129, 1.39, 0.061).rotation.x = 0.22;
  barrel(stall, spruce, -0.66, 1.29, -0.045, 0.2, 0.52);
  for (const h of [1.06, 1.49]) barrel(stall, brass, -0.66, h, -0.045, 0.21, 0.042);
  puff(stall, brass, -0.66, 1.55, -0.045, 0.2, 0.084, 0.2);
  for (let i = 0; i < 4; i++) barrel(stall, cream, 0.56, 1.1 + i * 0.092, 0, 0.128, 0.16, 0.096);
  // Small mug emblem on the counter front
  barrel(stall, red, 0, 0.56, 0.51, 0.209, 0.33, 0.173);
  mesh(stall, new T.TorusGeometry(0.085, 0.025, 7, 15), brass, 0.206, 0.57, 0.51);
  for (const s of sides) puff(stall, cream, 0.045 * s, 0.735, 0.51, 0.073);
  const mug = part(root);
  barrel(mug, red, 0, 0, 0, 0.096, 0.158, 0.079);
  barrel(mug, cream, 0, 0.076, 0, 0.1, 0.016);
  barrel(mug, dark, 0, 0.086, 0, 0.091, 0.005);
  mesh(mug, new T.TorusGeometry(0.048, 0.012, 6, 15), cream, 0.09, 0.006, 0);
  for (const s of sides) box(mug, snow, 0.036 * s, 0.094, 0.013 * s, 0.041, 0.029, 0.04, 0.009);
  bake(mug);
  const rest = stall.localToWorld(vec(0, 1.096, 0.346));
  mug.position.copy(rest);
  const vapor = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({
      color: '#fff8dc',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
    9,
  );
  vapor.frustumCulled = false;
  root.add(vapor);
  const wisp = new T.Object3D();
  function steam(time: number) {
    for (let i = 0; i < 9; i++) {
      const u = (time * 0.72 + i / 9) % 1;
      const r = 0.046 * sin(PI * u);
      wisp.position
        .set(0.036 * sin(u * 6 + i), 0.115 + u * 0.39, 0.024 * cos(3 * i + u))
        .add(mug.position);
      wisp.scale.set(r, 1.9 * r, r);
      wisp.updateMatrix();
      vapor.setMatrixAt(i, wisp.matrix);
    }
    vapor.instanceMatrix.needsUpdate = true;
  }
  return { mug, rest, steam };
}

function feeder(root: T.Group, scenery: T.Group) {
  const base = place(scenery, sites.robin);
  box(base, cedar, 0, 0.59, 0, 0.114, 1.24, 0.114);
  box(base, red, 0, 1.18, 0, 0.92, 0.11, 0.65);
  for (const s of sides) {
    box(base, cedar, 0.35 * s, 1.47, -0.14, 0.074, 0.56, 0.074);
    box(base, spruce, 0.26 * s, 1.86, 0, 0.654, 0.086, 0.81).rotation.z = -s * 0.53;
    box(base, snow, 0.26 * s, 1.936, 0, 0.67, 0.086, 0.85).rotation.z = -s * 0.53;
    puff(base, cream, 0.16 * s, 1.25, 0.091, 0.107, 0.038, 0.08);
  }
  puff(base, lamp, 0, 1.805, -0.15, 0.085);
  const bird = part(root),
    body = part(bird),
    head = part(bird, 0, 0.262, 0.084);
  puff(body, slate, 0, 0.142, 0, 0.161, 0.14, 0.212);
  puff(body, breast, 0, 0.142, 0.104, 0.152, 0.133, 0.131);
  puff(body, slate, 0, 0.143, -0.219, 0.08, 0.042, 0.155).rotation.x = 0.29;
  puff(head, slate, 0, 0, 0, 0.14, 0.132, 0.138);
  puff(head, breast, 0, -0.049, 0.06, 0.132, 0.112, 0.108);
  mesh(head, new T.ConeGeometry(0.042, 0.097, 8), brass, 0, -0.028, 0.178).rotation.x = PI / 2;
  for (const s of sides) {
    puff(head, dark, s * 0.088, 0.017, 0.103, 0.023);
    puff(head, snow, s * 0.09, 0.026, 0.121, 0.007);
    puff(body, brass, s * 0.058, 0.013, 0.034, 0.023, 0.016, 0.061);
  }
  bake(head);
  bake(body);
  const wings = sides.map((s) => {
    const wing = part(bird, 0.121 * s, 0.2, -0.025);
    puff(wing, slate, 0.117 * s, 0, 0, 0.171, 0.041, 0.136);
    puff(wing, cream, 0.096 * s, 0.035, 0.006, 0.021, 0.011, 0.11);
    return wing;
  });
  const perch = base.localToWorld(vec(0.12, 1.24, 0.172));
  bird.position.copy(perch);
  bird.scale.setScalar(0.7);
  bird.rotation.order = 'YXZ';
  return { bird, head, wings, perch };
}

function snowGame(root: T.Group, scenery: T.Group) {
  const arena = place(root, rail);
  const rack = place(scenery, rail);
  for (const s of sides) {
    box(rack, cedar, 1.58 * s, 0.83, 0, 0.16, 1.71, 0.16);
    puff(rack, snow, 1.58 * s, 1.735, 0, 0.14, 0.079, 0.14);
    for (let i = 0; i < 6; i++) box(rack, red, 1.58 * s, 0.23 * i + 0.22, 0, 0.17, 0.104, 0.17);
  }
  box(rack, spruce, 0, 0.64, 0, 3.29, 0.265, 0.121);
  box(rack, brass, 0, 0.77, 0, 3.23, 0.043, 0.14);
  box(rack, cedar, 0, 1.78, -0.03, 3.54, 0.16, 0.184);
  box(rack, snow, 0, 1.89, -0.03, 3.56, 0.107, 0.2);
  mesh(rack, new T.ConeGeometry(0.14, 0.225, 4), lamp, 0, 1.626, 0.102).rotation.z = PI;
  for (let i = -4; i <= 4; i++) if (i) puff(rack, lamp, i * 0.35, 1.694, 0.043, 0.047);
  const bin = place(scenery, { x: sites.toss.x - 1.08, z: sites.toss.z });
  barrel(bin, cedar, 0, 0.211, 0, 0.382, 0.55, 0.309);
  for (const y of [0.14, 0.413]) barrel(bin, spruce, 0, y, 0, 0.36 + y * 0.11, 0.079);
  for (let i = 0; i < 6; i++)
    puff(bin, snow, 0.216 * sin((i * PI) / 3), 0.55, 0.216 * cos((i * PI) / 3), 0.132);
  puff(bin, snow, 0, 0.685, 0, 0.15);
  const mark = place(scenery, sites.toss);
  mesh(mark, new T.RingGeometry(0.55, 0.604, 40), lamp, 0, 0.042, 0).rotation.x = -PI / 2;
  const carriage = part(arena, 0, 1.22, 0.142);
  box(carriage, brass, 0, -0.36, -0.09, 0.105, 0.26, 0.11);
  const target = part(carriage);
  for (const [m, r, z] of [
    [red, 0.38, 0],
    [cream, 0.282, 0.023],
    [red, 0.201, 0.044],
    [lamp, 0.106, 0.06],
  ] as const)
    barrel(target, m, 0, 0, z, r, 0.047).rotation.x = PI / 2;
  const lamps = [-1, 0, 1].map((i) => puff(arena, spruce, i * 0.28, 2.036, 0, 0.094));
  const ball = puff(root, snow, 0, 0, 0, 0.129);
  ball.visible = false;
  return { carriage, target, lamps, ball };
}

// The range and the village snowball fights share the same wind-up and palm contact.
export const releaseTime = 0.988;
export function packAndThrow(actor: Actor, ball: T.Mesh, t: number, released: boolean) {
  const { pose } = actor;
  const down = envelope(t, 0.28, 0.33, 0.71),
    wind = smooth(t, 0.32, 0.76),
    fire = smooth(t, 0.76, 1.026);
  const arm = envelope(t, 0.24, 1.02, 1.36);
  pose.crouch(0.28 * down);
  pose.tilt('Chest', 0.72 * down + 0.21 * fire * arm, 0.48 * wind * arm - 0.92 * fire * arm);
  pose.tilt('Head', 0.12 * down, -0.43 * wind * arm + 0.61 * fire * arm);
  pose.reach(
    1,
    pose.point(0.164 + 0.21 * wind, 0.41 + wind * 0.62, 0.27 + 0.21 * wind - 0.54 * fire),
    arm,
  );
  pose.reach(
    -1,
    pose.point(
      -0.164 - 0.196 * wind + 0.23 * fire,
      0.39 + 1.045 * wind - 0.14 * fire,
      0.31 - 0.48 * wind + 0.71 * fire,
    ),
    arm,
    1,
    0.15,
  );
  if (!released && t >= 0.255) {
    ball.visible = true;
    ball.position.copy(pose.palm(-1));
    ball.scale.setScalar(0.139 * smooth(t, 0.25, 0.43));
  }
}

export function winterPastimes(
  parent: T.Group,
  audio: AudioModule,
  burst: (x: number, y: number, z: number, n: number) => void,
  toast: (s: string, ms?: number) => void,
  onWin: () => void,
) {
  const root = part(parent);
  root.name = 'Lodge green';
  const scenery = part(root);
  const { mug, rest, steam } = cocoaStand(root, scenery);
  const { bird, head, wings, perch } = feeder(root, scenery);
  const crumbs = part(root);
  for (const i of [-1, 0, 1]) puff(crumbs, brass, i * 0.026, 0, 0.012 * i * i, 0.014);
  bake(crumbs);
  crumbs.visible = false;
  const { ball, target, carriage, lamps } = snowGame(root, scenery);
  // Only fixed scenery should soften when it blocks the player.
  bake(scenery);
  const sightline = createSightline();
  sightline.protect(scenery);
  let phase = 0,
    hits = 0,
    throws = 0,
    best = 0,
    finished = 0,
    spin = 0;
  let active: ReturnType<typeof perform> | undefined;
  try {
    best = Number(localStorage.getItem('nest.snow.best')) || 0;
  } catch {}
  function nearby(p: T.Vector3) {
    for (const job of ['cocoa', 'robin', 'toss'] as const) {
      const site = sites[job];
      if (job === 'cocoa' && p.z < site.z + 0.42) continue;
      // Approach the throwing mark without stepping through the basket.
      if (job === 'toss' && p.x < site.x - 0.83 && Math.abs(p.z - site.z) < 1.1) continue;
      if (hypot(p.x - site.x, p.z - site.z) < (job === 'toss' ? 1.85 : 2.16)) return job;
    }
  }
  function label(job: Job) {
    if (job === 'cocoa') return 'Sip hot cocoa';
    if (job === 'robin') return 'Feed the robin';
    if (finished > 0) return 'Play again · Best ' + best + ' throws';
    return throws ? 'Throw · ' + hits + '/3 hits' : 'Snowball toss';
  }
  function flap(amount: number, t: number) {
    wings.forEach(
      (wing, i) => (wing.rotation.z = sides[i] * (-1.22 + amount * (1.39 + 0.87 * sin(t * 34)))),
    );
  }
  // Visitors can use both stations at once. Only the player's action owns the camera.
  const inUse = new Set<Job>();
  function perform(job: Job, actor: Actor, listener?: T.Vector3) {
    const site = sites[job],
      p = actor.root.position;
    const yaw = job !== 'robin' ? PI : Math.atan2(site.x - p.x, site.z - p.z);
    const reach = job === 'toss' ? 0 : job === 'cocoa' ? 0.86 : 1.16;
    const x = site.x - sin(yaw) * reach,
      z = site.z - cos(yaw) * reach;
    const takeoff = vec(),
      hand = vec(),
      launch = vec();
    const goal = target.getWorldPosition(vec());
    // Lock the slider when the player commits. Aim at the gold tip, even on a miss.
    const strike = Math.abs(carriage.position.x) < 0.41;
    const landing = vec(rail.x, goal.y, goal.z + 0.14);
    let t = 0,
      contact = false,
      released = false,
      landed = false;
    if (job === 'toss' && finished > 0) {
      finished = hits = throws = 0;
    }
    const action = {
      job,
      walking: true,
      done: false,
      update(a: Actor, dt: number) {
        const dx = x - p.x,
          dz = z - p.z,
          d = hypot(dx, dz);
        if (d > 0.012) {
          const step = Math.min(d, dt * 2.8);
          const angle = Math.atan2(dx, dz);
          a.move(dt, p.x + (step * dx) / d, p.z + (step * dz) / d, angle, 2.8, false);
          return angle;
        }
        if (action.walking && job === 'robin') takeoff.copy(bird.position);
        action.walking = false;
        inUse.add(job);
        a.play('Idle', 1, 0.14);
        a.step(dt, x, z, yaw);
        t += dt;
        const pose = a.pose;
        if (job === 'cocoa') {
          const grip = envelope(t, 0.43, 2.31, 2.79),
            lift = envelope(t - 0.43, 0.73, 1.15, 1.88);
          const sip = envelope(t - 1.05, 0.31, 0.56, 0.83);
          pose.tilt('Chest', 0.19 * grip - 0.2 * lift);
          pose.tilt('Head', 0.18 * grip - 0.18 * lift - 0.13 * sip);
          const lips = pose.bones.Head.getWorldPosition(vec());
          const drinking = pose.point(0, lips.y - p.y + 0.082, 0.208);
          mug.position.copy(rest).lerp(drinking, lift);
          mug.rotation.set(-0.35 * sip, yaw, 0, 'YXZ');
          for (const s of sides) pose.reach(s, mug.localToWorld(vec(s * 0.104, 0, -0.018)), grip);
          if (!contact && t > 0.43) {
            if (!listener || listener.distanceToSquared(p) < 64) audio.cue('cup');
            contact = true;
          }
          if (!released && t > 2.31) {
            if (!listener || listener.distanceToSquared(p) < 64) audio.cue('cup');
            released = true;
          }
          action.done = t >= 2.8;
        } else if (job === 'robin') {
          const w = envelope(t, 0.64, 3.15, 3.78);
          pose.tilt('Chest', 0.1 * w, 0.18 * w);
          pose.tilt('Head', (0.21 + 0.047 * sin(8 * t)) * w, -0.36 * w);
          pose.reach(-1, pose.point(-0.24, 0.9, 0.54), w);
          const flight = smooth(t, 0.52, 1.38),
            back = smooth(t, 2.48, 3.35);
          if (t < 2.5) hand.copy(pose.palm(-1)).add(vec(0, 0.03, 0));
          crumbs.visible = t > 0.39 && t < 2.28;
          const peckYaw = yaw + 0.76;
          crumbs.position.copy(hand).add(vec(-0.088 * sin(peckYaw), 0.011, -0.088 * cos(peckYaw)));
          crumbs.scale.setScalar(1 - 0.7 * smooth(t, 1.5, 2.26));
          bird.position.copy(takeoff).lerp(hand, flight).lerp(perch, back);
          bird.position.y += 0.46 * (sin(PI * flight) + sin(PI * back));
          const facing = yaw + PI + (peckYaw - yaw) * flight + PI * smooth(t, 2.48, 3.05);
          const turn = facing - bird.rotation.y;
          bird.rotation.y += Math.atan2(sin(turn), cos(turn)) * (1 - Math.exp(-dt * 13));
          const peck = envelope(t - 1.38, 0.21, 0.87, 1.1) * (0.5 - 0.5 * cos(13 * (t - 1.38)));
          bird.rotation.x = 0.66 * peck;
          flap(Math.min(1, 4 * (sin(PI * flight) + sin(PI * back))), t);
          head.rotation.x = 1.17 * peck;
          if (!contact && t >= 1.38) {
            contact = true;
            if (!listener || listener.distanceToSquared(p) < 64) audio.cue('robin');
          }
          if (!released && t >= 2.48) {
            released = true;
            if (!listener || listener.distanceToSquared(p) < 64) audio.cue('robin');
          }
          action.done = t >= 3.78;
        } else {
          packAndThrow(a, ball, t, released);
          if (!released && t >= releaseTime) {
            launch.copy(ball.position);
            released = true;
            audio.cue('snowThrow');
          }
          if (released && !landed) {
            const u = Math.min(strike ? 1 : 1.42, (t - releaseTime) / 0.58);
            ball.position.copy(launch).lerp(landing, u);
            ball.position.y += 4 * 0.57 * u * (1 - u);
            if (
              u >= 1 &&
              (strike ||
                ball.position.y < terrainHeightAt(ball.position.x, ball.position.z) + 0.14 ||
                u >= 1.42)
            ) {
              landed = true;
              ball.visible = false;
              throws++;
              burst(ball.position.x, ball.position.y, ball.position.z, strike ? 24 : 7);
              if (strike) {
                spin = 0.51;
                hits++;
                if (hits === 3) {
                  best = best ? Math.min(throws, best) : throws;
                  try {
                    localStorage.setItem('nest.snow.best', String(best));
                  } catch {}
                  finished = 6;
                  onWin();
                  toast('All three lit! ' + throws + ' throws · Best ' + best, 2400);
                  audio.cue('win');
                } else audio.cue('targetHit');
              } else {
                audio.cue('snowLand');
                if (throws === 1) toast('Throw when the bullseye passes the gold tip.', 2200);
              }
            }
          }
          action.done = t >= 1.93;
        }
        return yaw;
      },
    };
    return action;
  }
  function start(job: Job, actor: Actor) {
    active = perform(job, actor);
    return active;
  }
  function update(dt: number, time: number, current: unknown, inside: boolean) {
    root.visible = !inside;
    if (active && current !== active) active = undefined;
    if (!inUse.has('cocoa')) {
      mug.position.lerp(rest, 1 - Math.exp(-dt * 17));
      mug.rotation.x = T.MathUtils.damp(mug.rotation.x, 0, 17, dt);
    }
    steam(time);
    if (!inUse.has('robin')) {
      crumbs.visible = false;
      bird.rotation.x = 0;
      const returning = bird.position.distanceToSquared(perch) > 0.015;
      bird.position.lerp(perch, 1 - Math.exp(-dt * 6));
      const turn = 0.36 + 0.47 * sin(time * 2.15) - bird.rotation.y;
      bird.rotation.y += Math.atan2(sin(turn), cos(turn)) * (1 - Math.exp(-dt * 6));
      head.rotation.x = 0.14 + 0.14 * sin(time * 4);
      flap(returning ? 1 : 0, time);
    }
    if (active?.job !== 'toss') {
      ball.visible = false;
      phase += dt * (1.65 + hits * 0.33);
      carriage.position.x = 1.154 * sin(phase);
      if (finished > 0 && (finished -= dt) <= 0) hits = throws = 0;
    }
    inUse.clear();
    spin = Math.max(0, spin - dt);
    target.rotation.x = 2 * PI * smooth(spin, 0, 0.51);
    lamps.forEach((bulb, i) => (bulb.material = i < hits ? lamp : spruce));
  }
  const eye = vec(),
    focus = vec(),
    rotation = new T.Quaternion();
  let amount = 0;
  function frame(camera: T.PerspectiveCamera, actor: Actor, dt: number, enabled: boolean) {
    const job =
      active?.job ?? (throws && nearby(actor.root.position) === 'toss' ? 'toss' : undefined);
    if (!enabled) {
      amount = 0;
      return;
    }
    const close = !!job && !active?.walking;
    amount = T.MathUtils.damp(amount, close ? 1 : 0, close ? 5 : 4.5, dt);
    if (amount < 0.002) return;
    if (close) {
      const position = actor.root.position;
      const a = actor.root.rotation.y + (job === 'robin' ? -1.69 : 1.39);
      const range = camera.aspect < 0.9 ? 4.9 : 3.45;
      if (job === 'toss') {
        eye.set(rail.x + 1.25, 3.1, sites.toss.z + (camera.aspect < 0.9 ? 6.2 : 4.42));
        focus.set(rail.x, 1.1, rail.z + 1.28);
      } else {
        eye.set(sin(a) * range, 1.73, cos(a) * range).add(position);
        focus.copy(actor.pose.point(0, 1.12, 0.31));
      }
    }
    rotation.copy(camera.quaternion);
    camera.position.lerp(eye, amount);
    camera.lookAt(focus);
    camera.quaternion.slerp(rotation, 1 - amount);
  }
  return {
    updateSightline(camera: T.PerspectiveCamera, player: T.Vector3) {
      // A close-up already has a clear view. Keep the counter solid near the hands.
      sightline.update(camera, player, amount > 0.05);
    },
    visit(job: 'cocoa' | 'robin', actor: Actor, listener: T.Vector3) {
      return perform(job, actor, listener);
    },
    nearby,
    label,
    start,
    update,
    frame,
    get status() {
      return { job: active?.job, hits, throws, best, x: carriage.position.x };
    },
  };
}
