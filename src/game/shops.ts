import * as T from 'three';
import { makeShopRoom, type ShopState } from '../world/shopRooms';
import type { buildLodge } from '../world/lodge';
import type { Palette } from '../world/timber';
import type { AudioModule } from '../world/types';
import type { Actor } from './cast';
import type { hearth } from './hearth';
import type { westLane } from './westLane';
import { cottages, cottageDoorPose, type WestShop } from './layout';

type Shop = (typeof cottages)[number];
type Station = 'left' | 'back' | 'right' | 'door';
type Action = { label: string; run?: () => void };
type Visit = {
  h: Shop;
  shell: T.Group;
  model: ReturnType<typeof makeShopRoom>;
  stops: Record<Station, T.Vector2>;
};

export function shops(
  lodge: Awaited<ReturnType<typeof buildLodge>>,
  m: Palette,
  shadow: T.Texture,
  halo: T.Texture,
  audio: AudioModule,
  cabin: ReturnType<typeof hearth>,
  lane: ReturnType<typeof westLane>,
  actor: () => Actor,
  toast: (text: string, ms?: number) => void,
  reset: (h: Shop, entering: boolean) => void,
  reduced: MediaQueryList,
) {
  const cache = new Map<WestShop, Visit>();
  const state: ShopState = {
    dough: 'empty',
    mail: 'empty',
    wrapped: false,
    carrots: false,
    pet: 0,
    feed: 0,
    pulse: 0,
  };
  const hud = document.getElementById('hud')!;
  const position = new T.Vector2(),
    target = new T.Vector3(),
    cameraOffset = new T.Vector3();
  const clamp = T.MathUtils.clamp;
  let wrappedFor: string | undefined;
  let current: Visit | undefined;
  let walking: Station | undefined;
  let oven = 0, stride = 0, reach = 0;
  function enter(h: Shop) {
    if (current) return;
    let visit = cache.get(h.activity);
    if (!visit) {
      const shell = lodge.cottageDoors.find((door) => door.activity === h.activity)!.shell;
      const x = h.w / 2 - 1.39;
      visit = {
        h,
        shell,
        model: makeShopRoom(h, shell, m, shadow, halo),
        stops: {
          left: new T.Vector2(-x, 0.1),
          right: new T.Vector2(x, 0.1),
          back: new T.Vector2(
            0.59 * h.doorSide,
            -h.d / 2 + (h.activity === 'Bunny Hut' ? 2.03 : 1.79),
          ),
          door: new T.Vector2(h.doorSide * 1.31, h.d / 2 - 0.4),
        },
      };
      cache.set(h.activity, visit);
    }
    current = visit;
    visit.shell.visible = false;
    visit.model.room.visible = true;
    hud.dataset.shop = h.activity;
    position.set(h.doorSide * 0.72, 0.81);
    actor().step(
      0,
      h.x + Math.sin(h.angle) * position.y + Math.cos(h.angle) * position.x,
      h.z + Math.cos(h.angle) * position.y - Math.sin(h.angle) * position.x,
      h.angle + Math.PI,
      0,
      true,
      visit.model.room.position.y,
    );
    reset(h, true);
    audio.cue('doorbell');
    toast(
      h.activity === 'Bakery'
        ? 'Mix at the left counter, then bake in the brick oven.'
        : h.activity === 'Post Office'
          ? 'Sort the mail, stamp a letter and take it out for delivery.'
          : 'Pet Maple, feed Pip or take him for a walk.',
      3800,
    );
  }
  function leave() {
    if (!current) return;
    const { h, shell, model } = current;
    current = walking = undefined;
    reach = 0;
    shell.visible = true;
    model.room.visible = false;
    delete hud.dataset.shop;
    const { porchX, porchZ } = cottageDoorPose(h);
    actor().step(0, porchX, porchZ, h.angle, 0, true);
    reset(h, false);
    audio.cue('doorbell');
  }
  const exit = { label: 'Step outside', run: leave };
  function action(h: Shop, station: Station): Action {
    if (station === 'door') return exit;
    const service = lane.shop(h.activity, h.doorLabel);
    const act = (label: string, run: () => void) => ({ label, run });
    if (h.activity === 'Bakery') {
      if (station === 'right') return service;
      if (station === 'left' && state.dough !== 'empty' && state.dough !== 'mixed')
        return act('Check recipe', () =>
          toast('Bake for five seconds. Take the tray out as soon as the oven bell rings.'),
        );
      if (station === 'left' && state.dough === 'empty')
        return act('Mix cookie dough', () => {
          state.dough = 'mixed';
          state.pulse = 1;
          audio.cue('woodStep');
          toast('Dough ready! Take it to the brick oven.');
        });
      if (state.dough === 'empty')
        return act('Check recipe', () =>
          toast('Mix the dough on your left. Bake for five seconds, then take out the tray.', 4100),
        );
      if (state.dough === 'mixed')
        return act('Bake cookies', () => {
          oven = 0;
          state.dough = 'baking';
          audio.cue('doorbell');
          toast('Listen for the oven bell.');
        });
      if (state.dough === 'baking')
        return { label: 'Baking · ' + Math.ceil(5 - oven) + 's' };
      if (state.dough === 'burnt')
        return act('Clear burnt tray', () => {
          state.dough = 'empty';
          audio.cue('woodStep');
          toast('Tray cleared. Try a fresh batch.');
        });
      if (cabin.carrying) return service;
      return act('Take out cookies', () => {
        state.dough = 'empty';
        service.run();
      });
    }
    if (h.activity === 'Post Office') {
      if (station === 'right') {
        if (lane.status.gift) return service;
        const { to, gift } = lane.recipient;
        if (state.wrapped)
          return act('Take parcel for ' + to, () => {
            state.wrapped = false;
            lane.takeParcel();
          });
        return act('Wrap ' + gift + ' for ' + to, () => {
          state.wrapped = true;
          wrappedFor = to;
          audio.cue('gift');
          toast('Ready to go with ' + to + '’s letter.');
        });
      }
      if (lane.status.letter) return service;
      if (state.mail === 'stamped')
        return act('Take letter for delivery', () => {
          state.mail = 'empty';
          service.run();
        });
      if (station === 'left' || state.mail === 'sorted') {
        if (state.mail === 'empty')
          return act('Get a letter to stamp', () => {
            walking = 'back';
          });
        return act('Stamp letter', () => {
          state.pulse = 1;
          state.mail = 'stamped';
          audio.cue('woodStep');
          toast('Stamped and ready for delivery!');
        });
      }
      return act('Sort the letters', () => {
        state.mail = 'sorted';
        audio.cue('gift');
        toast(
          'For ' + lane.recipient.to + ' ' + lane.recipient.near + '. Stamp it at the left desk.',
          4300,
        );
      });
    }
    if (station === 'left')
      return act('Pet Maple', () => {
        state.pet = 1;
        audio.cue('pet');
      });
    if (station === 'right' && state.feed > 0) return { label: 'Pip is eating' };
    if (station === 'right')
      return act('Feed Pip', () => {
        state.feed = 1;
        state.carrots = true;
        audio.cue('pet');
      });
    return service;
  }
  function choose(v: Visit): Station {
    const { h, stops } = v;
    if (position.distanceTo(stops.door) < 0.82) return 'door';
    if (Math.abs(position.x) > 0.79 && position.y < 1.39) return position.x < 0 ? 'left' : 'right';
    if (position.y < -0.22) return 'back';
    if (h.activity === 'Bakery' && state.dough === 'empty') return 'left';
    if (h.activity === 'Post Office' && state.mail !== 'empty') return 'left';
    return 'back';
  }
  // The key and direct object taps must lead to the same physical workstation.
  function nextStation(h: Shop, point: Station): Station {
    if (h.activity === 'Bakery' && point === 'left' && state.dough === 'mixed') return 'back';
    if (h.activity === 'Post Office' && point === 'back' && state.mail === 'sorted') return 'left';
    return point;
  }
  function option() {
    if (!current) return;
    let point = walking ?? choose(current);
    point = nextStation(current.h, point);
    const use = action(current.h, point);
    return {
      label: use.label,
      waiting: !use.run,
      run: () => {
        walking = point;
      },
      alt: point === 'door' ? undefined : exit,
    };
  }
  function move(dt: number, dir: T.Vector2) {
    const v = current!;
    const { h, model, stops } = v;
    const a = actor(),
      c = Math.cos(h.angle),
      s = Math.sin(h.angle);
    const previous = position.clone();
    if (dir.lengthSq() > 0.01) {
      walking = undefined;
      reach = 0;
      position.addScaledVector(dir, dt * 2.91);
    }
    if (walking)
      position.lerp(
        stops[walking],
        Math.min(1, (dt * 3.5) / Math.max(0.001, position.distanceTo(stops[walking]))),
      );
    position.x = clamp(position.x, stops.left.x, stops.right.x);
    position.y = clamp(position.y, stops.back.y, h.d / 2 - 0.31);
    const dist = position.distanceTo(previous),
      moving = dist > 0.001;
    let yaw = moving
      ? h.angle + Math.atan2(position.x - previous.x, position.y - previous.y)
      : a.root.rotation.y;
    if (walking && position.distanceTo(stops[walking]) < 0.006) {
      const stop = walking;
      walking = undefined;
      if (stop === 'door') {
        leave();
        return 'idle';
      }
      yaw =
        h.angle +
        (stop === 'left'
          ? -Math.PI / 2
          : stop === 'right'
            ? Math.PI / 2
            : Math.PI + h.doorSide * 0.64);
      action(h, stop).run?.();
      reach = 0.52;
    }
    const x = h.x + c * position.x + s * position.y,
      z = h.z - s * position.x + c * position.y;
    if (moving && !reach) {
      a.move(dt, x, z, yaw, dist / dt, false);
      a.root.position.y = model.room.position.y;
      stride += dist;
      if (stride > 0.71) {
        stride = 0;
        audio.cue('woodStep');
      }
    } else {
      a.play('Idle');
      a.step(dt, x, z, yaw, 0, reach === 0.52, model.room.position.y);
      if (reach > 0) {
        reach = Math.max(0, reach - dt);
        a.pose.reach(1, a.pose.point(0.19, 1.06, 0.58), Math.sin((reach * Math.PI) / 0.52));
      }
    }
    return moving ? 'walk' : 'idle';
  }
  function frame(camera: T.PerspectiveCamera) {
    if (!current) return;
    const { h, model } = current,
      narrow = camera.aspect < 0.95;
    const focus = narrow ? 0.72 : 0.14;
    target
      .set(position.x * focus, 1.17, position.y * (narrow ? 0.31 : 0.13) - 0.21)
      .applyQuaternion(model.room.quaternion)
      .add(model.room.position);
    cameraOffset.set(0, 3.37, narrow ? 4.85 : 5.77).applyQuaternion(model.room.quaternion);
    camera.position.copy(target).add(cameraOffset);
    camera.lookAt(target);
    camera.fov = narrow
      ? 65
      : Math.max(47, (Math.atan((h.w + 0.6) / (12 * camera.aspect)) * 360) / Math.PI);
    camera.updateProjectionMatrix();
    actor().cameraFade(1);
  }
  function pick(ray: T.Ray, go = false) {
    if (!current) return false;
    const { h, model, stops } = current;
    const local = ray.clone().applyMatrix4(model.room.matrixWorld.clone().invert());
    let best = Infinity,
      found: Station | undefined;
    for (const key of Object.keys(stops) as Station[]) {
      const side = key === 'left' || key === 'right';
      const center = side
        ? new T.Vector3(Math.sign(stops[key].x) * (h.w / 2 - 0.55), 0.82, 0)
        : key === 'door'
          ? new T.Vector3(stops.door.x, 0.05, h.d / 2 - 0.3)
          : new T.Vector3(0, 1.24, -h.d / 2 + 0.72);
      const size = side
        ? new T.Vector3(1.11, 1.64, 2.72)
        : key === 'door'
          ? new T.Vector3(1.55, 0.22, 0.78)
          : new T.Vector3(2.19, 2.48, 1.46);
      const hit = local.intersectBox(
        new T.Box3().setFromCenterAndSize(center, size),
        new T.Vector3(),
      );
      if (hit && local.origin.distanceTo(hit) < best) {
        best = local.origin.distanceTo(hit);
        found = key;
      }
    }
    if (go && found) {
      const next = nextStation(h, found);
      if (action(h, next).run) walking = next;
    }
    return !!found;
  }
  function tick(dt: number, time: number) {
    if (state.dough === 'baking' || state.dough === 'ready') {
      oven += dt;
      if (oven >= 14 && state.dough === 'ready') {
        state.dough = 'burnt';
        audio.cue('bonk');
        toast('The bakery cookies burnt. Clear the tray to try again.');
      } else if (oven >= 5 && state.dough === 'baking') {
        state.dough = 'ready';
        audio.cue('bell');
        toast('Cookies ready! Take them out of the bakery oven.');
      }
    }
    if (lane.status.letter) state.mail = 'empty';
    if (state.wrapped && lane.recipient.to !== wrappedFor) state.wrapped = false;
    state.pulse = Math.max(0, state.pulse - dt);
    state.pet = Math.max(0, state.pet - dt);
    state.feed = Math.max(0, state.feed - dt * 0.41);
    if (!state.feed) state.carrots = false;
    if (current)
      current.model.update(
        reduced.matches ? { ...state, pet: 0, feed: 0, pulse: 0 } : state,
        reduced.matches ? 0 : time,
      );
  }
  return {
    enter,
    leave,
    move,
    frame,
    option,
    tick,
    pick,
    get active() {
      return current?.h.activity;
    },
    get status() {
      return { room: current?.h.activity, position: position.toArray(), ...state };
    },
  };
}
