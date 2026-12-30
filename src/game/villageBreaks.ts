import * as T from 'three';
import type { AudioModule } from '../world/types';
import { face, snowVolley } from './snowVolley';
import type { createFriends } from './friends';
import type { winterPastimes } from './winterPastimes';
import { sites } from './winterPastimes';
import { cottages } from './layout';

type Worker = Awaited<ReturnType<typeof createFriends>>['workers'][number];
type Winter = ReturnType<typeof winterPastimes>;
type Spot = { x: number; z: number };
type Activity = 'cocoa' | 'robin' | 'fight';
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const bearing = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);
const point = (x: number, z: number) => ({ x, z });
const green = [point(-2.3, 2.6), point(2.3, 2.6)];
const stops = {
  robin: point(sites.robin.x + 1.04, sites.robin.z + 0.52),
  cocoa: point(sites.cocoa.x, sites.cocoa.z + 0.86),
};

// Short walking links around the lodge, swing and lanterns. Test whole segments
// against the current scenery, including any new homes, before leaving a route.
const corners = [
  [-22, -2],
  [-18, -2],
  [-16, -4.8],
  [-13, -5.6],
  [-11, -2.5],
  [-10, -5.1],
  [-9, -1],
  [-6.1, -5.5],
  [-5.8, -1],
  [-4.2, -2],
  [-2.4, -5.8],
  [-1.3, -1.9],
  [1.3, -5.2],
  [2, -2.1],
  [4.7, -5.7],
  [6, -3.6],
  [6.2, -1.4],
  [9.9, -2],
  [9.9, -6],
  [4.9, 0.95],
  [9, 0.7],
  [12, 1],
  [10, 3.6],
  [6, 4],
  [-20, 0],
  [-16, 0.5],
  [14, 1],
].map(([x, z]) => point(x, z));

export function blocksSegment(a: Spot, b: Spot, x: number, z: number, radius: number) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const u = T.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return (a.x + dx * u - x) ** 2 + (a.z + dz * u - z) ** 2 < radius * radius;
}
export function walkingRoute(from: Spot, to: Spot, blocks: number[][], links = corners) {
  const nodes = [from, ...links, to];
  const cost = nodes.map(() => Infinity),
    prev = nodes.map(() => -1);
  const done = new Set<number>();
  cost[0] = 0;
  function clear(a: Spot, b: Spot) {
    for (const [x, z, r = 0.35] of blocks) if (blocksSegment(a, b, x, z, r + 0.13)) return false;
    return true;
  }
  // Dijkstra with a small turn penalty to keep the walk smooth.
  const last = nodes.length - 1;
  while (true) {
    let i = -1;
    for (let k = 0; k < nodes.length; k++)
      if (!done.has(k) && cost[k] < (i < 0 ? Infinity : cost[i])) i = k;
    if (i < 0) return null;
    if (i === last) break;
    done.add(i);
    for (let j = 1; j < nodes.length; j++) {
      if (done.has(j)) continue;
      const next = cost[i] + distance(nodes[i], nodes[j]) + 0.32;
      if (next < cost[j] && clear(nodes[i], nodes[j])) {
        cost[j] = next;
        prev[j] = i;
      }
    }
  }
  const path: Spot[] = [];
  for (let k = last; k >= 0; k = prev[k]) path.unshift(nodes[k]);
  return path;
}

type Walker = { worker: Worker; path: Spot[]; index: number; speed: number };
type Outing = {
  job: Activity;
  walkers: Walker[];
  phase: 'approach' | 'playing' | 'return';
  visit?: ReturnType<Winter['visit']>;
};
function walk(w: Walker, dt: number, returning: boolean) {
  const actor = w.worker.actor,
    p = actor.root.position;
  const next = w.path[w.index];
  if (!next) return true;
  const d = distance(p, next);
  const u = Math.min(1, (dt * w.speed) / Math.max(0.001, d));
  actor.move(
    dt,
    p.x + (next.x - p.x) * u,
    p.z + (next.z - p.z) * u,
    bearing(p, next),
    w.speed,
    w.speed > 2.5,
  );
  if (u === 1) w.index += returning ? -1 : 1;
  return false;
}

export function villageBreaks(
  workers: Worker[],
  winter: Winter,
  parent: T.Group,
  audio: AudioModule,
  obstacles: () => number[][],
) {
  const residents = workers.filter((w) =>
    ['Invuu', 'Scar', 'Ananya', 'Cookie', 'Piyush'].includes(w.name),
  );
  const group = new T.Group();
  parent.add(group);
  const fight = snowVolley(group, audio);
  const visitors = new Set<string>();
  const trips = new Set<Outing>();
  const rest = new Map<string, number>();
  const due = { fight: 1.2, cocoa: 2.6, robin: 4.7 };
  const opening = { fight: ['Scar', 'Invuu'], cocoa: ['Ananya'], robin: ['Cookie'] };
  let clock = 0;

  function invite(job: Activity, p: T.Vector3, talking: string | null, snowPartner?: string) {
    const blocks = [
      ...obstacles(),
      ...[-17, -14, -11, -8].map((x) => [x, 4.8, 3.2]),
      ...cottages.map((c) => [c.x, c.z, Math.max(c.w, c.d) * 0.52]),
      [p.x, p.z, 0.69],
    ].filter(([x, z]) => x >= -29 && x < 20 && z >= -14 && z <= 10);
    const choices = residents.filter(
      (w) =>
        !visitors.has(w.name) &&
        !w.busy &&
        w.name !== talking &&
        w.name !== snowPartner &&
        clock >= (rest.get(w.name) ?? 0) &&
        distance(w.actor.root.position, p) > 3.25,
    );
    const walkers: Walker[] = [];
    for (const target of job === 'fight' ? green : [stops[job]]) {
      const preferred = clock < 10 ? opening[job][walkers.length] : null;
      // Slight variation allows a different neighbor to join on the next round.
      const options = choices.map((worker) => ({
        worker,
        priority:
          worker.name === preferred
            ? -1
            : distance(worker.actor.root.position, target) + Math.random() * 8,
      }));
      options.sort((a, b) => a.priority - b.priority);
      let joined = false;
      for (const { worker } of options) {
        const at = worker.actor.root.position;
        const path = walkingRoute(point(at.x, at.z), target, blocks);
        if (!path) continue;
        walkers.push({
          worker,
          path,
          index: 1,
          speed: job === 'fight' ? 3.12 : 1.96 + Math.random() * 0.32,
        });
        choices.splice(choices.indexOf(worker), 1);
        joined = true;
        break;
      }
      if (!joined) return false;
    }
    for (const { worker } of walkers) visitors.add(worker.name);
    if (job === 'fight') fight.reset();
    trips.add({ job, walkers, phase: 'approach' });
    return true;
  }
  function headHome(trip: Outing) {
    if (trip.job === 'fight') fight.reset();
    for (const walker of trip.walkers) {
      walker.index = Math.min(walker.index - 1, walker.path.length - 2);
      walker.speed = 2.05 + Math.random() * 0.3;
    }
    trip.phase = 'return';
    trip.visit = undefined;
  }
  function update(
    dt: number,
    p: T.Vector3,
    inside: boolean,
    talking: string | null,
    playerJob?: string,
    snowPartner?: string,
  ) {
    group.visible = !inside;
    if (inside) {
      // Release shared props while the outside scene is hidden. Resume the walk on exit.
      for (const trip of trips) if (trip.phase === 'playing') headHome(trip);
      return visitors;
    }
    clock += dt;
    const clear = (job: Activity) =>
      job === 'fight'
        ? !blocksSegment(green[0], green[1], p.x, p.z, 0.72)
        : playerJob !== job && distance(p, sites[job]) > 2.5;
    if (Math.abs(p.x) < 27 && Math.abs(p.z) < 20) {
      for (const job of ['fight', 'cocoa', 'robin'] as const) {
        if (clock < due[job] || !clear(job)) continue;
        due[job] = invite(job, p, talking, snowPartner) ? Infinity : clock + 2.3;
      }
    }
    for (const trip of trips) {
      const { walkers, job } = trip;
      const interrupted = ({ worker }: Walker) =>
        worker.busy || talking === worker.name || snowPartner === worker.name;
      // Keep both players on the green while a visitor joins their game.
      if (
        job === 'fight' &&
        trip.phase === 'playing' &&
        walkers.some((w) => w.worker.name === snowPartner)
      ) {
        fight.yieldTurn(dt);
        const other = walkers.find((w) => w.worker.name !== snowPartner)!;
        face(other.worker.actor, p, dt, 'Cheer');
        continue;
      }
      if (trip.phase !== 'return' && (!clear(job) || walkers.some(interrupted))) headHome(trip);
      if (trip.phase === 'return') {
        for (let i = walkers.length - 1; i >= 0; i--) {
          const w = walkers[i];
          if (interrupted(w) || !walk(w, dt, true)) continue;
          visitors.delete(w.worker.name);
          rest.set(w.worker.name, clock + 7 + Math.random() * 9);
          walkers.splice(i, 1);
        }
        if (!walkers.length) {
          trips.delete(trip);
          due[job] = clock + (job === 'fight' ? 10 : 5) + Math.random() * 7;
        }
        continue;
      }
      if (trip.phase === 'approach') {
        let ready = true;
        for (const w of walkers) {
          if (!walk(w, dt, false)) ready = false;
          else if (job === 'fight') {
            const other = walkers[0] === w ? walkers[1] : walkers[0];
            face(w.worker.actor, other.worker.actor.root.position, dt, 'Wave');
          }
        }
        if (!ready) continue;
        trip.phase = 'playing';
        if (job !== 'fight') trip.visit = winter.visit(job, walkers[0].worker.actor, p);
      }
      if (trip.visit) {
        trip.visit.update(walkers[0].worker.actor, dt);
        if (trip.visit.done) headHome(trip);
      } else if (fight.update(dt, walkers[0].worker.actor, walkers[1].worker.actor, p))
        headHome(trip);
    }
    return visitors;
  }
  return {
    update,
    playing(name: string) {
      for (const t of trips)
        if (
          t.job === 'fight' &&
          t.phase === 'playing' &&
          t.walkers.some((w) => w.worker.name === name)
        )
          return true;
      return false;
    },
    get status() {
      return {
        clock,
        fight: fight.status,
        trips: [...trips].map(({ job, phase, walkers }) => ({
          job,
          phase,
          names: walkers.map((w) => w.worker.name),
        })),
      };
    },
  };
}
