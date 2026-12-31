import * as T from 'three';
import { bake, box, part, puff, type Palette } from '../world/timber';
import { envelope } from '../world/shopfront';
import type { AudioModule } from '../world/types';
import { ground, type Actor } from './cast';
import { cottages, resolveWalls, type WestShop } from './layout';
import type { hearth } from './hearth';
import { makeRabbit } from '../world/rabbit';

const rounds = [
  {
    gift: 'a pair of mittens',
    thanks: 'Mittens! My fingers were freezing.',
    to: 'Billu',
    near: 'in front of the lodge',
    reply: 'My very first letter from Santa!',
  },
  {
    gift: 'a cocoa tin',
    thanks: 'You found the dark cocoa! Thank you.',
    to: 'Chai',
    near: 'by the bonfire',
    reply: 'Grandma sent her cocoa recipe!',
  },
  {
    gift: 'a new book',
    thanks: 'The last volume! I can finally finish the story.',
    to: 'Billoti',
    near: 'on the path south of the Bunny Hut',
    reply: 'A library card! And it has my name on it!',
  },
];

function rabbit(root: T.Group, m: Palette, shadow: T.Texture) {
  const { base, body } = makeRabbit(root, m, shadow);
  base.name = 'Pip';
  const hut = cottages.find((h) => h.activity === 'Bunny Hut')!;
  const u = 1.18,
    v = hut.d / 2 + 1.95;
  const x = hut.x + u * Math.cos(hut.angle) + v * Math.sin(hut.angle);
  const z = hut.z - u * Math.sin(hut.angle) + v * Math.cos(hut.angle);
  const home = new T.Vector3(x, ground(x, z), z);
  const path: T.Vector3[] = [];
  let phase = 0;
  return (
    dt: number,
    time: number,
    player: T.Vector3,
    following: boolean,
    outdoors: boolean,
    reduced: boolean,
  ) => {
    base.visible = outdoors;
    const pos = base.position;
    let travel = 0;
    if (!following || !outdoors) {
      pos.copy(home);
      base.rotation.y = hut.angle - 0.57;
      path.length = 0;
    } else {
      // Keep a few footsteps of delay around corners. Reset on map travel.
      const last = path.at(-1);
      if (pos.distanceToSquared(player) > 100 || (last && last.distanceToSquared(player) > 36)) {
        path.length = 0;
        [pos.x, pos.z] = resolveWalls(player.x + 0.85, player.z + 0.65);
      }
      if (!path.length || path.at(-1)!.distanceToSquared(player) > 0.11) path.push(player.clone());
      const target = path[0];
      const dx = target.x - pos.x,
        dz = target.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (path.length > 3 || d > 1.15) {
        travel = Math.min(d, dt * Math.min(13, 3.6 + path.length * 0.45));
        if (d > 0.001) {
          base.rotation.y = Math.atan2(dx, dz);
          pos.x += (dx * travel) / d;
          pos.z += (dz * travel) / d;
        }
        if (travel >= d) path.shift();
      }
      pos.y = ground(pos.x, pos.z);
    }
    phase += travel * 3.4;
    const hop = reduced || !travel ? 0 : Math.abs(Math.sin(phase));
    body.position.y = hop * 0.19;
    body.rotation.x = hop * Math.sin(phase * 2) * -0.26;
    body.scale.y = reduced ? 1 : 1 + Math.sin(time * 3) * 0.02 + hop * 0.07;
  };
}

export function westLane(
  root: T.Group,
  m: Palette,
  shadow: T.Texture,
  audio: AudioModule,
  cabin: ReturnType<typeof hearth>,
  residents: Map<string, Actor>,
  toast: (text: string, duration?: number) => void,
  cheer: (name: string, clip: string) => void,
  reduced: MediaQueryList,
  deliveredTo: (name: string, gift: boolean) => void,
) {
  const pip = rabbit(root, m, shadow);
  const marker = envelope(root, m);
  marker.visible = false;
  bake(marker);
  const parcel = part(root);
  box(parcel, m.pine, 0, 0, 0, 0.44, 0.31, 0.38);
  box(parcel, m.red, 0, 0, 0, 0.083, 0.326, 0.393);
  box(parcel, m.red, 0, 0, 0, 0.451, 0.328, 0.081);
  for (const side of [-1, 1])
    puff(parcel, m.red, side * 0.066, 0.19, 0, 0.086, 0.053, 0.046).rotation.z = side * 0.51;
  bake(parcel);
  parcel.visible = false;
  let gift = false;
  let following = false,
    delivered = 0,
    carrying = false;
  const letter = () => rounds[delivered % rounds.length];
  function shop(use: WestShop, label: string) {
    if (use === 'Bakery') {
      const snack = cabin.snack();
      if (snack) return snack;
      return {
        label,
        run() {
          cabin.takeCookies();
          audio.cue('bell');
          toast('Warm cookies! Take them to a friend to share.', 4000);
        },
      };
    }
    if (use === 'Post Office') {
      const { to, near } = letter();
      return {
        label: carrying ? 'Find ' + to : label,
        run() {
          carrying = true;
          audio.cue('bell');
          toast('Look for ' + to + ' ' + near + '.', 5400);
        },
      };
    }
    return {
      label: following ? 'Bring Pip home' : label,
      run() {
        following = !following;
        audio.cue('bell');
        toast(
          following
            ? 'Pip will follow you outside. Come back here to say goodbye.'
            : 'Pip is back home!',
          4100,
        );
      },
    };
  }
  function delivery(p: T.Vector3) {
    if (!carrying) return;
    const { to, reply, thanks } = letter();
    const recipient = residents.get(to);
    if (!recipient || recipient.root.position.distanceToSquared(p) > 6.25) return;
    return {
      label: (gift ? 'Give gift and letter to ' : 'Give letter to ') + to,
      run() {
        carrying = false;
        delivered++;
        deliveredTo(to, gift);
        recipient.setSpeechBubble(gift ? thanks : reply, 3.5);
        gift = false;
        cheer(to, 'Cheer');
        audio.cue('bell');
        toast(
          delivered % rounds.length
            ? 'Delivered to ' + to + '!'
            : 'Mail round complete! All three letters delivered.',
        );
      },
    };
  }
  return {
    shop,
    delivery,
    get recipient() {
      return letter();
    },
    takeParcel() {
      const { to, near } = letter();
      gift = carrying = true;
      audio.cue('gift');
      toast('Bring the parcel and letter to ' + to + ' ' + near + '.', 5300);
    },
    tick(dt: number, time: number, a: Actor, outdoors: boolean, camera: T.Camera, free: boolean) {
      const player = a.root.position;
      parcel.visible = gift && free;
      if (parcel.visible) {
        a.pose.reach(-1, a.pose.point(-0.35, 0.88, 0.43), 1);
        parcel.position.copy(a.pose.arms ? a.pose.palm(-1) : a.pose.point(-0.31, 0.73, 0.49));
        parcel.position.y += 0.18;
        parcel.rotation.y = a.root.rotation.y;
      }
      pip(dt, time, player, following, outdoors, reduced.matches);
      const pos = carrying && outdoors && residents.get(letter().to)?.root.position;
      marker.visible = !!pos && player.distanceToSquared(pos) < 22 ** 2;
      if (pos && marker.visible) {
        marker.position.copy(pos);
        marker.position.y += 2.79 + (reduced.matches ? 0 : Math.sin(time * 3) * 0.084);
        marker.quaternion.copy(camera.quaternion);
        marker.scale.setScalar(Math.max(1, player.distanceTo(pos) * 0.1));
      }
    },
    get status() {
      return { following, delivered, gift, letter: carrying ? letter().to : null };
    },
  };
}
