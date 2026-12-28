import * as T from 'three';
import { playground, swingX, swingZ, type Ride, type RideKind } from '../../server/play.mjs';
import type { bonfireSwings } from './bonfireSwings';
import { ground, type Actor } from './cast';
import type { createFriends } from './friends';
import { type makePlayground, slideDuration } from './playground';
import { walkingRoute } from './villageBreaks';

type Friends = Awaited<ReturnType<typeof createFriends>>;
type Worker = Friends['workers'][number];
type Point = { x: number; z: number };
type Stop = { kind: RideKind | 'swing'; seat: number; dock: Point; seconds: number };
type Visit = {
  actor: Actor;
  stops: Stop[];
  index: number;
  state: 'walk' | 'board' | 'ride' | 'leave' | 'rest' | 'return';
  elapsed: number;
  path: Point[];
  from: T.Vector3;
  landing?: Point;
  ride?: Ride;
  home?: Point;
  worker?: Worker;
};
const point = (x: number, z: number) => ({ x, z });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const stop = (kind: Stop['kind'], seat: number, dock: Point, seconds: number): Stop => ({
  kind,
  seat,
  dock,
  seconds,
});
const swings = [0, 1, 2, 3].map((i) => stop('swing', i, point(swingX(i), swingZ + 1.24), 11 + i));
const deer = stop('reindeer', 0, point(23.55, 39.02), 7.6);
const trampoline = stop('trampoline', 0, point(27.9, 39.4), 6.8);
const wheel = stop('carousel', 0, point(30.32, 40.45), 10.5);
const left = stop('seesaw', 0, point(24.05, 40.78), 9.7);
const right = stop('seesaw', 1, point(27.58, 40.1), 11.3);

// Corners around the fire, swing frame and chutes. The same pathfinder used by
// the other villagers checks straight links against the actual village props.
const links = [
  [20.2, 22],
  [20, 28.8],
  [23, 29.5],
  [28.9, 29.5],
  [31.6, 25],
  [31.6, 30],
  [19.7, 33.6],
  [22, 30.75],
  [28.8, 30.75],
  [31.1, 34.3],
  [25.5, 35.35],
  [16.3, 34.3],
  [15.8, 35.95],
  [18.7, 41.85],
  [20.3, 43.6],
  [22.9, 42.3],
  [21.9, 39.1],
  [21, 36.1],
  [24.95, 36.05],
  [25.53, 39.85],
  [29.42, 39.62],
  [29.7, 35.45],
  [32.4, 35.35],
  [35.47, 37.42],
  [35.45, 40.5],
  [32.2, 41.54],
].map(([x, z]) => point(x, z));

export function playgroundFriends(
  friends: Friends,
  park: ReturnType<typeof makePlayground>,
  frame: ReturnType<typeof bonfireSwings>,
  obstacles: () => number[][],
  burst: (x: number, y: number, z: number, n: number) => void,
) {
  const [red, mint] = [0, 1].map((i) => stop('slide', i, park.slidePoint(i, -2.04), slideDuration));
  const circuits = [
    [swings[0], red, deer, mint],
    [mint, deer, swings[1], red],
    [wheel, swings[3], trampoline],
    [left, red, swings[0], left, deer],
    [right, trampoline, swings[2], right, wheel],
  ];
  const campers = friends.workers
    .filter((w) => w.name === 'Chai' || w.name === 'Ofey')
    .map((worker, i) => ({
      worker,
      next: 2.4 + i * 5,
      index: 0,
      stops: i === 0 ? [swings[1], mint, deer, left] : [swings[3], wheel, trampoline, right],
    }));
  const visiting = new Set<string>();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const seat = new T.Vector3();
  const visits = new Set<Visit>();
  let time = 0;
  function makeVisit(actor: Actor, stops: Stop[]): Visit {
    return { actor, stops, index: 0, state: 'walk', elapsed: 0, path: [], from: new T.Vector3() };
  }
  function change(v: Visit, state: Visit['state']) {
    v.state = state;
    v.elapsed = 0;
    v.from.copy(v.actor.root.position);
  }
  function board(v: Visit, initial = false) {
    const { kind, seat: index } = v.stops[v.index];
    if (kind !== 'swing') {
      const ride = { kind, seat: index, phase: 0, pump: false };
      if (kind === 'carousel' && !initial) {
        // Catch the nearest passing sleigh, regardless of how far it coasted.
        let best = Infinity;
        park.seats.carousel.forEach((s, i) => {
          const d = s.getWorldPosition(seat).distanceToSquared(v.actor.root.position);
          if (d < best) {
            best = d;
            ride.seat = i;
          }
        });
      }
      v.ride = ride;
      if (initial || kind === 'slide') park.boardGuest(ride);
    }
    change(v, initial || kind === 'slide' ? 'ride' : 'board');
  }
  friends.playmates.forEach((actor, i) => {
    const v = makeVisit(actor, circuits[i]);
    board(v, true);
    visits.add(v);
  });

  function path(from: Point, to: Point) {
    const blocks = obstacles().filter(([x, z]) => x > 13 && x < 38 && z > 18 && z < 46);
    return walkingRoute(point(from.x, from.z), to, blocks, links)?.slice(1);
  }
  function walk(v: Visit, dt: number) {
    const next = v.path[0];
    if (!next) return true;
    const p = v.actor.root.position;
    const speed = v.worker ? 2.31 : 3.23;
    const u = Math.min(1, (speed * dt) / Math.max(0.001, distance(p, next)));
    v.actor.move(
      dt,
      p.x + (next.x - p.x) * u,
      p.z + (next.z - p.z) * u,
      Math.atan2(next.x - p.x, next.z - p.z),
      speed,
      !v.worker,
    );
    if (u === 1) v.path.shift();
    return false;
  }
  function hop(v: Visit, to: Point, height: number, dt: number) {
    const u = Math.min(1, v.elapsed / 0.38);
    const { from, actor } = v;
    const dx = to.x - from.x,
      dz = to.z - from.z;
    actor.play('Jump', 1, 0.1);
    actor.step(
      dt,
      from.x + dx * u,
      from.z + dz * u,
      Math.atan2(dx, dz),
      1.45 * u * (1 - u),
      false,
      T.MathUtils.lerp(from.y, height, u),
    );
    return u >= 1;
  }
  function release(v: Visit, landed = false) {
    if (v.ride) park.releaseGuest(v.ride);
    v.ride = undefined;
    if (landed) {
      const q = park.slidePoint(v.stops[v.index].seat, 6.45);
      v.actor.play('Cheer');
      v.actor.step(0, q.x, q.z, playground.slide.yaw, 0, true);
      if (!reduced.matches) burst(q.x, q.y + 0.14, q.z, 12);
      change(v, 'rest');
    } else {
      change(v, 'leave');
      const { kind, dock, seat } = v.stops[v.index];
      v.landing = dock;
      // A player can claim a ride half way through a turn. Step off on
      // the nearest side instead of flying back through the equipment.
      if (kind === 'swing' && distance(v.from, dock) > 1.7) {
        v.landing = point(dock.x + (seat < 2 ? 0.86 : -0.86), v.from.z);
      } else if (kind === 'carousel' && distance(v.from, dock) > 1.6) {
        const c = playground.carousel;
        const a = Math.atan2(v.from.x - c.x, v.from.z - c.z);
        v.landing = point(c.x + 2.82 * Math.sin(a), c.z + 2.82 * Math.cos(a));
      } else if (kind === 'slide') {
        const c = playground.slide;
        const z = (v.from.x - c.x) * Math.sin(c.yaw) + (v.from.z - c.z) * Math.cos(c.yaw);
        if (z > -0.7) v.landing = park.slidePoint(seat, z, seat ? 1.44 : -1.44);
      }
    }
  }
  function update(
    dt: number,
    p: T.Vector3,
    indoors: boolean,
    taken: Set<number>,
    peers: ReadonlyMap<string, { target: { ride?: Ride } }>,
    talking?: string,
    snowPartner?: string,
  ) {
    const awake = !indoors && (p.x - 25) ** 2 + (p.z - 38) ** 2 < 42 ** 2;
    for (const actor of friends.playmates) actor.setVisible(awake);
    if (!awake) return visiting;
    time += dt;
    const interrupted = (w: Worker) => w.busy || w.name === talking || w.name === snowPartner;
    function occupied(s: Stop, rider?: Ride) {
      if (s.kind === 'swing') return taken.has(s.seat);
      const same = (r?: Ride) => r?.kind === s.kind && r.seat === (rider?.seat ?? s.seat);
      if (same(park.current)) return true;
      for (const { target } of peers.values()) if (same(target.ride)) return true;
      return false;
    }
    function available(s: Stop) {
      if (occupied(s) || distance(p, s.dock) < 1.5) return false;
      for (const v of visits)
        if (v.state !== 'rest' && v.state !== 'return' && v.stops[v.index] === s) return false;
      return true;
    }

    for (const c of campers) {
      const { worker: w, stops } = c;
      if (time < c.next || visiting.has(w.name) || !w.actor.root.visible || interrupted(w))
        continue;
      const pos = w.actor.root.position;
      if (distance(p, pos) < 3.25) continue;
      c.next = time + 2;
      const s = stops[c.index++ % stops.length];
      if (!available(s)) continue;
      const way = path(pos, s.dock);
      if (!way) continue;
      const v = makeVisit(w.actor, [s]);
      v.home = point(pos.x, pos.z);
      v.worker = w;
      v.path = way;
      visits.add(v);
      visiting.add(w.name);
      c.next = time + 36 + Math.random() * 12;
    }
    for (const v of visits) {
      const { actor, worker } = v;
      const s = v.stops[v.index];
      const at = actor.root.position;
      if (worker && interrupted(worker)) {
        if (v.ride || v.state === 'ride' || v.state === 'board') release(v);
        continue;
      }
      v.elapsed += dt;
      if (v.state === 'return') {
        if (walk(v, dt)) {
          visits.delete(v);
          visiting.delete(worker!.name);
        }
        continue;
      }
      if (v.state === 'rest') {
        actor.play(v.elapsed < 0.94 ? 'Cheer' : 'Idle');
        actor.step(dt, at.x, at.z, actor.root.rotation.y);
        if (v.elapsed < (s.kind === 'slide' ? 1.02 : 0.34)) continue;
        if (v.home) {
          const way = path(at, v.home);
          if (way) {
            v.path = way;
            change(v, 'return');
          }
        } else {
          for (let i = 1; i <= v.stops.length; i++) {
            const index = (v.index + i) % v.stops.length;
            const next = v.stops[index];
            if (!available(next)) continue;
            const way = path(at, next.dock);
            if (!way) continue;
            v.index = index;
            v.path = way;
            change(v, 'walk');
            break;
          }
        }
        if (v.state === 'rest') v.elapsed = 0;
        continue;
      }
      if (v.state === 'walk') {
        if (walk(v, dt)) {
          if (occupied(s) || distance(p, at) < 1.12) change(v, 'rest');
          else board(v);
        }
        continue;
      }
      // Clear the selected swing or the nearer end of a full seesaw
      // while the player approaches, before the sit animation starts.
      if (v.state !== 'leave') {
        const approach =
          s.kind === 'swing'
            ? Math.abs(p.x - s.dock.x) < 0.83 && Math.abs(p.z - swingZ) < 1.9
            : s.kind === 'seesaw' &&
              !park.current &&
              distance(p, at) < 1.55 &&
              [...visits].some((other) => other !== v && other.ride?.kind === 'seesaw');
        if (approach || occupied(s, v.ride)) release(v);
      }
      if (v.state === 'leave') {
        const q = v.landing!;
        if (hop(v, q, ground(q.x, q.z), dt)) change(v, 'rest');
        continue;
      }
      if (s.kind === 'swing') taken.add(s.seat);
      if (v.state === 'board') {
        if (s.kind === 'swing') seat.set(s.dock.x, ground(s.dock.x, swingZ) + 0.66, swingZ);
        else if (s.kind !== 'slide') park.seats[s.kind][v.ride!.seat].getWorldPosition(seat);
        if (hop(v, seat, seat.y, dt)) {
          if (v.ride) park.boardGuest(v.ride);
          change(v, 'ride');
        }
        continue;
      }
      const done = v.elapsed >= s.seconds;
      if (s.kind === 'swing') {
        const b = frame.bays[s.seat];
        const brake = v.elapsed > s.seconds - 1.6;
        const pump = Math.hypot(b.a, b.v / 1.76) < (reduced.matches ? 0.3 : 0.72);
        frame.ride(s.seat, actor, dt, pump, brake, 'guest');
        if (done) release(v);
      } else {
        const ride = v.ride!;
        ride.phase = v.elapsed;
        ride.pump = v.elapsed % 4.5 < 2.4;
        park.pose(actor, ride, dt);
        if (!done) continue;
        if (s.kind === 'seesaw' && park.current?.kind === 'seesaw') continue;
        if (s.kind === 'trampoline' && park.bouncePhase > 0.17) continue;
        if (s.kind === 'carousel' && distance(at, s.dock) > 1.54) continue;
        release(v, s.kind === 'slide');
      }
    }
    for (const actor of friends.playmates) actor.updateShadow(p);
    return visiting;
  }
  return {
    update,
    riding(name: string) {
      for (const v of visits)
        if (
          v.worker?.name === name &&
          (v.state === 'ride' || v.state === 'board' || v.state === 'leave')
        )
          return true;
      return false;
    },
    get status() {
      return [...visits].map(({ actor, stops, index, state, ride }) => ({
        name: actor.name,
        state,
        kind: stops[index].kind,
        seat: ride?.seat ?? stops[index].seat,
        // The root stays on the trampoline mat while the model is in flight.
        position: actor.model.getWorldPosition(new T.Vector3()).toArray(),
      }));
    },
  };
}
