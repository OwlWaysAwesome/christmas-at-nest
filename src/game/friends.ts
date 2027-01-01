import { rangeTime } from './range/climate';
import { recline } from './hearth';
import * as T from 'three';
import { bake, box, lamp, mesh, palette, part, puff, type Palette } from '../world/timber';
import type { WorldBuildContext } from '../world/types';
import type { Actor, loadCast } from './cast';
import { landmarks } from './layout';
import { makeSwing } from './swing';
import { makeFishing } from './fishing';

type Job = 'bread' | 'lantern' | 'post' | 'cocoa' | 'wood' | 'skate' | 'books' | 'toys';
type Route = [string, 'girl' | 'boy' | 'fox', Job, ...[number, number][]];
// Boys: Billu (in cast.ts), Piyush, Invuu, Ofey, Baby Bond, Ghostie, Machi, Chiggy, Meet
// Girls: Scar, Billoti, Cookie, Chai, Ananya, Luca, Luna, Yukii, Kai
const routes: Route[] = [
  ['Scar', 'fox', 'bread', [-17.1, -6.14], [-15.88, -3.33], [-11.42, -4.61]],
  ['Piyush', 'boy', 'lantern', [-27, 1.2], [-26, 3.5], [-27.5, 7.3]],
  ['Invuu', 'boy', 'post', [-9, -5.56], [-4.31, -4.93], [-1.6, -8.6]],
  ['Billoti', 'girl', 'books', [-32.2, 8.1], [-31, 10.3], [-36.7, 11]],
  ['Cookie', 'girl', 'bread', [-19.32, -5.8], [-20.12, -1.05], [-21.1, 0.2]],
  ['Chai', 'girl', 'cocoa', [24.2, 21.43], [21.86, 23.85], [22.18, 26.31]],
  ['Ofey', 'boy', 'wood', [30.61, 23.28], [30.73, 26.22], [28.54, 28.17]],
  ['Baby Bond', 'boy', 'toys', [-1.86, -21.43], [-2.11, -19.64], [-4.38, -19.37]],
  ['Ananya', 'girl', 'lantern', [10.96, 2.51], [13.25, 3.16], [15.44, 2.56]],
  [
    'Luca',
    'girl',
    'skate',
    [22.4, 4.34],
    [30.12, 7.34],
    [37.43, 1.58],
    [32.84, -3.38],
    [24.92, -1.64],
  ],
  [
    'Luna',
    'girl',
    'skate',
    [19.5, -4.27],
    [20.13, -13.8],
    [27.4, -18.8],
    [34.6, -14.93],
    [23.27, -9.97],
  ],
  ['Yukii', 'girl', 'lantern', [-20.52, 20.39], [-22.3, 19.62], [-25.9, 20.6]],
  ['Ghostie', 'boy', 'post', [-28.1, 12.3], [-24.5, 11.8], [-20.3, 13.2]],
  ['Machi', 'boy', 'cocoa', [-2.9, 33.02], [-3.62, 30.5], [1.73, 30.28]],
  ['Kai', 'girl', 'wood', [21.3, 17], [18.42, 16.99], [14.61, 16.93]],
  [
    'Chiggy',
    'boy',
    'skate',
    [46, -11],
    [49.26, -17.83],
    [41.4, -26.67],
    [34.58, -21.8],
    [39.22, -11.62],
  ],
  ['Meet', 'boy', 'lantern', [25.61, -7.99], [23.1, -5.48], [21.48, -6.65]],
];
const fabric = ['#b03147', '#00614e', '#3e6299', '#cd7831', '#96527f', '#307c8e'];
function equip(actor: Actor, job: Job | 'play', m: Palette, i: number) {
  const knit = new T.MeshStandardMaterial({ color: fabric[i % fabric.length], roughness: 0.98 });
  if (actor.root.name !== 'fox') {
    const head = actor.model.getObjectByName('Head')!;
    const hat = part(head, 0, 0.272, 0);
    hat.rotation.z = 0.09 * Math.cos(i);
    puff(hat, knit, 0, 0.019, -0.013, 0.184, 0.108, 0.185);
    puff(hat, i % 3 === 0 ? m.snow : knit, 0, -0.014, 0, 0.192, 0.038, 0.19);
    if (i % 3 !== 1) puff(hat, m.snow, -0.028, 0.133, -0.018, 0.044);
    bake(hat);
    actor.model.traverse((o) => {
      if (!(o instanceof T.SkinnedMesh)) return;
      const coat: T.MeshStandardMaterial = (o.material = o.material.clone());
      // Preserve the painted faces and hair. Tint only the blue denim or scarlet stripes.
      coat.onBeforeCompile = (shader) => {
        shader.uniforms.coatTint = { value: knit.color };
        shader.fragmentShader =
          'uniform vec3 coatTint;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
      vec3 dye=diffuseColor.rgb;
      float fabricMask=max(smoothstep(.026,.105,dye.b-max(dye.r,dye.g)),smoothstep(.19,.4,dye.r-dye.g*3.0-dye.b*.8));
      diffuseColor.rgb=mix(dye,coatTint*(.45+1.65*max(dye.b,dye.r)),.84*fabricMask);`,
          );
      };
    });
  }
  if (job === 'skate' || job === 'play') return;
  // Follow the hand in world space, allowing the handle to turn independently of the wrist.
  const hand = actor.model.getObjectByName('HandL')!;
  const item = part(actor.root);
  if (job === 'lantern') {
    lamp(item, m, 0, -0.235, 0, 0.48);
  } else {
    mesh(item, new T.TorusGeometry(0.102, 0.014, 5, 12), m.honey, 0, -0.085, 0);
    if (job === 'wood') {
      for (let j = 0; j < 3; j++)
        mesh(
          item,
          new T.CylinderGeometry(0.064, 0.068, 0.44, 7),
          m.oak,
          (j - 1) * 0.08,
          -0.224 + 0.089 * (j % 2),
          0,
        ).rotation.x = Math.PI / 2;
    } else if (job === 'books') {
      for (let j = 0; j < 3; j++)
        box(item, [m.red, m.honey, m.pine][j], 0, -0.154 - 0.056 * j, 0, 0.22, 0.055, 0.31, 0.012);
    } else if (job === 'bread' || job === 'cocoa') {
      box(item, m.cedar, 0, -0.201, 0, 0.228, 0.148, 0.36, 0.04);
      for (const s of [-1, 1]) {
        if (job === 'bread') puff(item, m.honey, 0, -0.097, s * 0.076, 0.12, 0.078, 0.071);
        else mesh(item, new T.CylinderGeometry(0.068, 0.06, 0.131, 9), m.red, 0, -0.089, 0.084 * s);
      }
    } else {
      box(item, knit, 0, -0.181, 0, 0.23, 0.217, 0.264);
      box(item, m.gold, 0, -0.178, 0, 0.045, 0.231, 0.269, 0.01);
      box(item, m.gold, 0, -0.18, 0, 0.236, 0.044, 0.27, 0.01);
    }
  }
  bake(item);
  return (stow: boolean) => {
    item.visible = !stow;
    if (stow) return;
    item.position.set(0.016, -0.028, 0.008);
    actor.root.worldToLocal(hand.localToWorld(item.position));
    item.rotation.x = -0.33 * item.position.z;
  };
}

export async function createFriends(
  ctx: WorldBuildContext,
  cast: Awaited<ReturnType<typeof loadCast>>,
  shadow: T.Texture,
) {
  const m = palette(ctx);
  const fishing = makeFishing(ctx, m);
  const swing = await makeSwing(ctx, m, shadow);
  // Use the village rigs and winter clothes without giving the playground
  // regulars a delivery route, hand prop or quest marker.
  const playmates = await Promise.all(
    ['Poppy', 'Finn', 'Holly', 'Tobi', 'Mira'].map(async (name, i) => {
      const actor = await cast.spawnExtraActor(i % 2 ? 'boy_striped' : 'girl_pigtails', name);
      equip(actor, 'play', m, i);
      actor.setVisible(false);
      return actor;
    }),
  );
  const workers = await Promise.all(
    routes.map(async ([name, style, job, ...points], i) => {
      const actor = await cast.spawnExtraActor(
        style === 'fox' ? 'fox' : style === 'girl' ? 'girl_pigtails' : 'boy_striped',
        name,
      );
      actor.upstairs = job === 'toys';
      const carry = equip(actor, job, m, i);
      const skating = job === 'skate';
      const speed = skating ? 3.34 : 1.1 + 0.13 * (i % 4);
      const path = new T.CatmullRomCurve3(
        points.map(([x, z]) => new T.Vector3(x, 0, z)),
        skating,
      );
      const length = path.getLength(),
        v = new T.Vector3(),
        tangent = new T.Vector3();
      const sleepMask =
        job === 'toys' ? part(actor.model.getObjectByName('Head')!, 0, 0, 0) : undefined;
      if (sleepMask) {
        const cloth = new T.MeshStandardMaterial({ color: 0x15433b });
        for (const side of [-1, 1]) {
          puff(sleepMask, cloth, 0.053 * side, 0.137, 0.119, 0.059, 0.042, 0.023);
          puff(sleepMask, m.honey, 0.053 * side, 0.138, 0.142, 0.025, 0.004, 0.004);
        }
        bake(sleepMask);
        sleepMask.visible = false;
      }
      let napping = false;
      let position = (0.174 * i) % 1,
        sign = 1,
        rest = 0,
        emoteClip: string | null = null,
        emoteTimer = 0;
      path.getPointAt(position, v);
      actor.step(0, v.x, v.z, 0, 0, true);
      const update = (
        dt: number,
        p: T.Vector3,
        indoors: boolean,
        upper: boolean,
        talkingTo: string | null,
        onBreak: boolean,
        snowPartner: boolean,
      ) => {
        if (emoteTimer > 0) {
          emoteTimer = Math.max(0, emoteTimer - dt);
          if (emoteTimer === 0) emoteClip = null;
        }
        if (onBreak || snowPartner) {
          // Keep the route cursor parked until the visitor has walked back to it.
          const at = actor.root.position;
          actor.setVisible(!indoors && at.distanceToSquared(p) < 42 * 42);
          carry?.(true);
          if (!snowPartner && (talkingTo === name || emoteClip)) {
            actor.play(talkingTo === name ? 'Idle' : emoteClip!);
            actor.step(dt, at.x, at.z, Math.atan2(p.x - at.x, p.z - at.z));
          }
          actor.showName(p, ctx.camera, 0.67);
          return;
        }
        path.getPointAt(position, v);
        const distance = Math.hypot(v.x - p.x, v.z - p.z);
        const visible = distance < 42 && (actor.upstairs ? indoors && upper : !indoors);
        const talking = talkingTo === name;
        const nearPlayer = visible && distance < (skating ? 3.9 : 2.9);

        if (!talking && !nearPlayer && !emoteClip) {
          if (rest > 0) rest = Math.max(0, rest - dt);
          else {
            position += (sign * dt * speed) / length;
            if (skating) position %= 1;
            else if (position >= 1 || position <= 0) {
              position = T.MathUtils.clamp(position, 0, 1);
              rest = 2.5 + 0.47 * (i % 5);
              sign *= -1;
            }
          }
          path.getPointAt(position, v);
        }

        const snap = !actor.root.visible;
        // Choose a nap on arrival so Baby Bond never teleports in plain sight.
        if (job === 'toys' && visible && snap) napping = Math.floor(rangeTime() / 30000) % 4 === 0;
        if (!visible || talking || emoteClip) napping = false;
        if (sleepMask) sleepMask.visible = napping;
        if (napping) {
          actor.setVisible(true);
          carry?.(true);
          actor.play('Idle');
          actor.step(dt, -7.26, -17.55, 0, 0, true, 4.42);
          recline(actor, rangeTime() / 1000);
          if (!actor.speaking) actor.setSpeechBubble('Zzz…', 3.4);
          actor.showName(p, ctx.camera);
          return;
        }
        actor.setVisible(visible);
        if (!visible) return;
        path.getTangentAt(position, tangent);
        const yaw = Math.atan2(sign * tangent.x, sign * tangent.z);
        if (snap) actor.step(0, v.x, v.z, yaw, 0, true);
        if (talking || nearPlayer || emoteClip) {
          const faceYaw = Math.atan2(p.x - v.x, p.z - v.z);
          actor.play(talking ? 'Idle' : (emoteClip ?? 'Idle'));
          actor.step(dt, v.x, v.z, faceYaw);
        } else if (rest > 0) {
          actor.play('Idle');
          actor.step(dt, v.x, v.z, yaw + Math.PI);
        } else actor.move(dt, v.x, v.z, yaw, speed, false, skating);
        carry?.(talking || (!!emoteClip && emoteClip !== 'Wave'));
        actor.showName(p, ctx.camera);
      };
      actor.setVisible(false);
      return {
        name,
        style,
        actor,
        job,
        skating,
        get napping() {
          return napping;
        },
        get busy() {
          return emoteTimer > 0;
        },
        emote(clip: string, duration = 1.8) {
          emoteClip = clip;
          emoteTimer = duration;
        },
        celebrate() {
          emoteClip = 'Cheer';
          emoteTimer = 2.0;
        },
        update,
      };
    }),
  );
  function near(p: T.Vector3, spot: { x: number; z: number }, d: number) {
    return Math.hypot(p.x - spot.x, p.z - spot.z) < d;
  }
  return {
    workers,
    playmates,
    swing,
    fishing,
    emoteWorker(name: string, clip: string, duration = 1.8) {
      workers.find((w) => w.name === name)?.emote(clip, duration);
    },
    celebrateWorker(name: string) {
      workers.find((w) => w.name === name)?.celebrate();
    },
    get status() {
      return {
        swing: swing.status,
        fishing: fishing.status,
        workers: workers.map(({ actor, job, style }) => [
          actor.name,
          style,
          job,
          actor.nameShown,
          actor.root.position.x,
          actor.root.position.z,
        ]),
      };
    },
    label(p: T.Vector3) {
      if (near(p, landmarks.fishing, 3.25)) return fishing.label();
      return null;
    },
    interact() {
      return fishing.interact();
    },
    update(
      dt: number,
      t: number,
      p: T.Vector3,
      inside: boolean,
      upper: boolean,
      paused: boolean,
      toast: (s: string) => void,
      talkingTo: string | null = null,
      squeeze: number | null,
      player: Actor,
      visitors: ReadonlySet<string>,
      snowPartner?: string,
    ) {
      swing.update(dt, t, p, inside, squeeze !== null, squeeze ?? 0);
      fishing.update(paused ? 0 : dt, t, p, toast, player);
      for (const w of workers)
        w.update(dt, p, inside, upper, talkingTo, visitors.has(w.name), snowPartner === w.name);
    },
  };
}
