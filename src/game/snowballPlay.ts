import * as T from 'three';
import type { Actor } from './cast';
import type { AudioModule } from '../world/types';
import { blocksSegment } from './villageBreaks';
import { snowVolley } from './snowVolley';
import { villageBuildings } from './layout';

type Partner = { name: string; actor: Actor; id?: string };
type Aim = { x: number; y: number; z: number };
type Shot = {
  id: string;
  from: Actor;
  to: Actor;
  target: Aim;
  ball: ReturnType<typeof snowVolley>;
};
export function snowballPlay(
  parent: T.Group,
  audio: AudioModule,
  camera: T.PerspectiveCamera,
  villagers: Partner[],
  playing: (name: string) => boolean,
  obstacles: () => number[][],
  players: () => Partner[],
  send: (id: string) => void,
  landing: (p: T.Vector3, roll?: T.Vector2) => void,
) {
  const volley = snowVolley(parent, audio, true, landing);
  const shots: Shot[] = [];
  const spare: Shot['ball'][] = [];
  function recycle(index: number) {
    const [shot] = shots.splice(index, 1);
    shot.ball.hide();
    spare.push(shot.ball);
  }
  const people = villagers.filter(({ actor }) => actor.pose.arms && !actor.upstairs);
  const chest = new T.Vector3(),
    cap = new T.Vector3();
  let partner: Partner | undefined;
  let suggested: Partner | undefined;
  let delay = 0;
  let previousPreference: string | undefined;
  function choose(player: Actor, preferred?: string, ray?: T.Ray) {
    const p = player.root.position;
    let best: Partner | undefined,
      score = Infinity;
    let blocks: number[][] | undefined;
    for (const candidate of [...players(), ...people]) {
      const { actor, name } = candidate;
      if (actor === player || !actor.root.visible) continue;
      const q = actor.root.position;
      const d = p.distanceTo(q);
      if (d < 0.85 || d > 6.8 || Math.abs(q.y - p.y) > 1.1) continue;
      chest.copy(q);
      chest.y += actor.scale * 0.58;
      let cost = d;
      if (ray) {
        // A small upright capsule covers the hat and coat without picking the nameplate.
        cap.copy(chest);
        cap.y += actor.scale * 0.28;
        chest.y -= actor.scale * 0.36;
        const gap = ray.distanceSqToSegment(chest, cap);
        if (gap > 0.37 ** 2) continue;
        cost = gap + 0.007 * camera.position.distanceTo(q);
      } else {
        chest.project(camera);
        if (Math.abs(chest.x) > 1 || Math.abs(chest.y) > 1 || Math.abs(chest.z) > 1) continue;
        if ((candidate.id ?? name) === preferred) cost -= 12;
        else if (candidate.id) cost -= 9;
        else if (playing(name)) cost -= 7;
        if (actor === suggested?.actor) cost -= 0.35;
      }
      if (cost >= score) continue;
      blocks ??= obstacles();
      if (blocks.some(([x, z, r = 0.34]) => blocksSegment(p, q, x, z, r * 0.87))) continue;
      if (villageBuildings.some((b) => blocksSegment(p, q, b.x, b.z, Math.min(b.w, b.d) * 0.5)))
        continue;
      best = candidate;
      score = cost;
    }
    return best;
  }
  function cancel() {
    volley.hide();
    partner = undefined;
    suggested = undefined;
    delay = 0;
  }
  return {
    cancel,
    get partner() {
      return partner;
    },
    get windingUp() {
      return !!partner && volley.windingUp;
    },
    suggest(dt: number, player: Actor, preferred?: string) {
      delay -= dt;
      if (!partner && (delay <= 0 || preferred !== previousPreference)) {
        previousPreference = preferred;
        delay = 0.12;
        suggested = choose(player, preferred);
      }
      return suggested?.name;
    },
    begin(player: Actor, ray?: T.Ray) {
      if (partner) return;
      partner = choose(player, suggested?.id ?? suggested?.name, ray);
      if (!partner) return;
      suggested = undefined;
      volley.reset();
      return partner.actor.root.position;
    },
    update(dt: number, player: Actor) {
      const id = partner?.id;
      if (
        partner &&
        volley.update(
          dt,
          player,
          partner.actor,
          player.root.position,
          id ? { release: () => send(id) } : undefined,
        )
      )
        cancel();
      for (let i = shots.length - 1; i >= 0; i--) {
        const { from, to, target, ball } = shots[i];
        if (
          !from.root.visible ||
          !to.root.visible ||
          ball.update(dt, from, to, player.root.position, { target })
        )
          recycle(i);
      }
    },
    receive(id: string, from: Actor, to: Actor, target: Aim) {
      if (shots.length >= 8) recycle(0);
      const ball = spare.pop() ?? snowVolley(parent, audio, true, landing);
      ball.reset();
      shots.push({ id, from, to, target, ball });
    },
    leave(id: string) {
      if (partner?.id === id || suggested?.id === id) cancel();
      for (let i = shots.length - 1; i >= 0; i--)
        if (shots[i].id === id || !shots[i].to.root.parent) recycle(i);
    },
    get status() {
      return {
        incoming: shots.map((s) => s.ball.status),
        target: suggested?.name,
        partner: partner?.name,
        ...(partner ? volley.status : {}),
      };
    },
  };
}
