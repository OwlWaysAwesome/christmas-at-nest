import * as T from 'three';
import { playground, type Ride, type RideKind } from '../../server/play.mjs';
import type { Palette } from '../world/timber';
import type { AudioModule } from '../world/types';
import type { Actor } from './cast';
import {
  buildPlayground,
  clearance,
  gripY,
  gripZ,
  laneX,
  slideHeight,
  sleighRadius,
} from './playgroundModels';

const { PI, sin, cos } = Math;
const { damp, smoothstep, clamp } = T.MathUtils;
const labels = {
  slide: 'Ride the slide',
  carousel: 'Ride merry-go-round',
  seesaw: 'Ride seesaw',
  reindeer: 'Rock on reindeer',
  trampoline: 'Bounce on trampoline',
};
export const slideDuration = 2.87;
const kinds = Object.keys(playground) as RideKind[];
type Visitors = ReadonlyMap<string, { target: { ride?: Ride } }>;
type Seat = Pick<Ride, 'kind' | 'seat'>;

export function makePlayground(
  parent: T.Group,
  m: Palette,
  halo: T.Texture,
  shadow: T.Texture,
  audio: AudioModule,
  burst: (x: number, y: number, z: number, n: number) => void,
) {
  const { root, fixed, blocks, slide, wheel, sleighs, beam, ends, deer, rider, mat } =
    buildPlayground(parent, m, halo, shadow);
  const point = new T.Vector3(),
    hand = new T.Vector3(),
    exit = new T.Vector3();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current: Ride | undefined;
  const guests = new Set<Ride>();
  const motor = () => ({
    phase: 0,
    drive: 0,
    lead: undefined as Ride | undefined,
    pump: false,
    guest: 0,
  });
  const motors = { carousel: motor(), seesaw: motor(), reindeer: motor(), trampoline: motor() };
  const moving = Object.keys(motors) as (keyof typeof motors)[];
  const seats = { carousel: sleighs, seesaw: ends, reindeer: [rider], trampoline: [mat] };

  function slidePoint(seat: number, z: number, side = 0) {
    return slide.localToWorld(new T.Vector3(laneX(seat) + side, 0, z));
  }

  // Measure from the seat or the nearest point along a slide. The other end of
  // the seesaw and the next empty sleigh remain available to a second visitor.
  function nearby(p: T.Vector3, visitors: Visitors) {
    if (Math.abs(p.x - 25) > 12 || p.z < 33.5 || p.z > 45) return;
    let best: Seat | undefined,
      distance = 1.24;
    for (const kind of kinds) {
      const site = playground[kind];
      for (let seat = 0; seat < site.seats; seat++) {
        if (kind === 'slide') {
          slide.worldToLocal(point.copy(p));
          slide.localToWorld(point.set(laneX(seat), 0, clamp(point.z, -1.25, 5.2)));
        } else if (kind === 'reindeer' || kind === 'trampoline') point.set(site.x, 0, site.z);
        else seats[kind][seat].getWorldPosition(point);
        // Compare the walkable edges. At the trampoline rim, the seesaw's
        // seat can be closer than the centre of the mat.
        const edge = clearance[kind] - (kind === 'carousel' ? sleighRadius : 0);
        const d = Math.hypot(point.x - p.x, point.z - p.z) - edge;
        if (d >= distance) continue;
        let taken = false;
        for (const { target } of visitors.values())
          if (target.ride?.kind === kind && target.ride.seat === seat) taken = true;
        if (!taken) {
          best = { kind, seat };
          distance = d;
        }
      }
    }
    if (!best) return;
    const { kind } = best;
    // Let players join a villager on a double ride. If no other seat is
    // available the villager yields, so a player never has to wait a turn.
    if (playground[kind].seats > 1 && guests.size) {
      const free = (seat: number) => {
        for (const r of guests) if (r.kind === kind && r.seat === seat) return false;
        for (const { target } of visitors.values())
          if (target.ride?.kind === kind && target.ride.seat === seat) return false;
        return true;
      };
      if (!free(best.seat)) {
        let closest = Infinity;
        for (let seat = 0; seat < playground[kind].seats; seat++) {
          if (!free(seat)) continue;
          const d =
            kind === 'slide' ? 0 : seats[kind][seat].getWorldPosition(point).distanceToSquared(p);
          if (d < closest) {
            best.seat = seat;
            closest = d;
          }
        }
      }
    }
    return { ...best, label: labels[kind] };
  }

  function enter({ kind, seat }: Seat, p: T.Vector3) {
    exit.copy(p);
    if (kind === 'trampoline') motors.trampoline.phase = 0;
    current = { kind, seat, phase: kind === 'slide' ? 0 : motors[kind].phase, pump: false };
    audio.cue(kind === 'slide' ? 'woodStep' : kind === 'trampoline' ? 'jump' : 'sit');
  }

  function leave(actor: Actor, landed = false) {
    if (!current) return;
    if (landed) {
      exit.copy(slidePoint(current.seat, 6.45));
      burst(exit.x, exit.y + 0.22, exit.z, 33);
      audio.cue('snowLand');
    }
    current = undefined;
    actor.play('Idle', 1, 0.13);
    actor.step(0, exit.x, exit.z, actor.root.rotation.y, 0, true);
  }

  function register(r: Ride) {
    if (r.kind === 'slide') return;
    const motor = motors[r.kind];
    if (!motor.lead || r.seat < motor.lead.seat) motor.lead = r;
    motor.pump ||= r.pump;
  }

  // Step each mechanism once. Everyone rides the same transform, with the
  // lowest occupied seat supplying the phase and either player able to pump.
  function tick(dt: number, p: T.Vector3, pump: boolean, visitors: Visitors) {
    root.visible = (p.x - 25) ** 2 + (p.z - 38) ** 2 < 50 ** 2;
    if (!root.visible) return;
    for (const kind of moving) {
      motors[kind].lead = undefined;
      motors[kind].pump = false;
      motors[kind].guest = 0;
    }
    if (current) {
      current.pump = pump;
      register(current);
      if (current.kind === 'slide') {
        current.phase += dt;
        if (current.phase >= 1.28 && current.phase - dt < 1.28) audio.cue('rush');
      }
    }
    for (const { target } of visitors.values()) if (target.ride) register(target.ride);
    // Guests power a ride until a player joins. Shared phases and boosts
    // always come from the real riders, even if a guest sits in seat zero.
    for (const ride of guests) {
      if (ride.kind === 'slide') continue;
      const motor = motors[ride.kind];
      motor.guest = Math.max(motor.guest, ride.pump && !reduced.matches ? 0.78 : 0.5);
    }
    for (const kind of moving) {
      const motor = motors[kind],
        { lead } = motor;
      const power = lead ? (motor.pump ? 1 : 0.58) : motor.guest;
      motor.drive = damp(motor.drive, power, lead ? 3.6 : 2.7, dt);
      if (!lead && motor.drive < 0.001) motor.drive = 0;
      const rate =
        kind === 'carousel'
          ? 2.05 * motor.drive
          : kind === 'seesaw'
            ? 2.64
            : kind === 'reindeer'
              ? 4.8
              : 5.24;
      const prev = motor.phase;
      if (motor.drive) motor.phase += rate * dt;
      if (lead && lead !== current) {
        const delta = lead.phase + 0.05 * rate - motor.phase;
        motor.phase += Math.atan2(sin(delta), cos(delta)) * (1 - Math.exp(-dt * 10));
      }
      motor.phase = T.MathUtils.euclideanModulo(motor.phase, 2 * PI);
      if (current?.kind === kind) {
        current.phase = motor.phase;
        if (prev > motor.phase && !reduced.matches) {
          audio.cue(kind === 'trampoline' ? 'jump' : kind === 'carousel' ? 'rush' : 'creak');
          if (motor.pump) burst(p.x, p.y, p.z, 8);
        }
      }
    }
    wheel.rotation.y = motors.carousel.phase;
    beam.rotation.z = 0.287 * sin(motors.seesaw.phase) * motors.seesaw.drive;
    deer.rotation.x = 0.31 * sin(motors.reindeer.phase) * motors.reindeer.drive;
    const t = motors.trampoline.phase / (2 * PI);
    mat.position.y = trampolineY - (t < 0.2 ? 0.19 * sin(5 * PI * t) * motors.trampoline.drive : 0);
  }
  const trampolineY = mat.position.y;
  const descent = new WeakMap<Actor, number>();
  function rideSlide(actor: Actor, ride: Ride, dt: number) {
    let t = ride.phase;
    if (ride !== current && !guests.has(ride)) {
      const last = descent.get(actor) ?? t;
      if (Math.abs(last - t) < 0.32) t = damp(last, t + 0.05, 22, dt);
      descent.set(actor, t);
    }
    const x = laneX(ride.seat);
    if (t < 1) {
      const up = smoothstep(t, 0, 1);
      slide.localToWorld(point.set(x, 2.56 * up, -1.81 + 1.73 * up));
      actor.play('Walk', 1.9, 0.09);
      actor.step(dt, point.x, point.z, slide.rotation.y, 0, true, point.y);
      actor.pose.tilt('Chest', 0.18);
      return;
    }
    // Ease off the platform, accelerate down the chute, then coast onto snow.
    const u = clamp((t - 1.22) / (slideDuration - 1.22), 0, 1);
    const z = 0.12 + 5.98 * u * u * (2.4 - 1.4 * u);
    const y = slideHeight(z) * (1 - smoothstep(z, 5.22, 6.1));
    slide.localToWorld(point.set(x, y, z));
    actor.play('Sit', 1, 0.12);
    actor.step(dt, point.x, point.z, slide.rotation.y, 0, true, point.y);
    actor.pose.tilt('Chest', -0.25 * sin(PI * u));
    for (const s of [-1, 1]) {
      const side = s > 0 ? 'L' : 'R';
      actor.pose.tilt('Thigh' + side, -0.22);
      actor.pose.tilt('Knee' + side, -1.09);
      actor.pose.tilt('Arm' + side, -0.56, 0, s * (0.63 + sin(PI * u)));
    }
  }

  function pose(actor: Actor, ride: Ride, dt: number) {
    const { kind, seat } = ride;
    if (kind === 'slide') return rideSlide(actor, ride, dt);
    if (kind === 'trampoline') {
      const { phase, drive } = motors.trampoline;
      const t = phase / (2 * PI),
        flight = clamp((t - 0.2) / 0.8, 0, 1);
      const arc = 4 * flight * (1 - flight);
      actor.play('Idle', 1, 0.12);
      actor.step(
        dt,
        mat.position.x,
        mat.position.z,
        mat.rotation.y,
        arc * (0.75 + drive * 1.9),
        true,
        mat.position.y,
      );
      actor.pose.crouch(t < 0.2 ? 0.18 * sin(5 * PI * t) : 0);
      for (const s of [-1, 1])
        actor.pose.tilt(s > 0 ? 'ArmL' : 'ArmR', -0.25 * arc, 0, s * arc * 1.78);
      return;
    }
    const anchor = seats[kind][seat];
    anchor.getWorldPosition(point);
    anchor.localToWorld(hand.set(0, 0, 1)).sub(point);
    actor.play('Sit', 1, 0.13);
    actor.step(dt, point.x, point.z, Math.atan2(hand.x, hand.z), 0, true, point.y);
    actor.pose.tilt('Chest', 0.11 - 0.85 * hand.y);
    for (const s of [-1, 1]) {
      actor.pose.reach(s, anchor.localToWorld(hand.set(s * 0.18, gripY, gripZ)), 1);
      if (kind !== 'carousel') actor.pose.tilt(s > 0 ? 'ThighL' : 'ThighR', -0.08, 0, s * 0.82);
    }
  }

  // Stay centred on the equipment instead of spinning or bouncing the camera.
  function focus(target: T.Vector3) {
    if (!current) return;
    const { kind } = current,
      site = playground[kind];
    if (kind === 'slide') slide.localToWorld(target.set(0, 1.98, 2.15));
    else target.set(site.x, kind === 'carousel' || kind === 'trampoline' ? 2.36 : 1.31, site.z);
  }

  return {
    fixed,
    blocks,
    boardGuest(ride: Ride) {
      if (ride.kind === 'trampoline') motors.trampoline.phase = 0;
      guests.add(ride);
    },
    releaseGuest: (ride: Ride) => guests.delete(ride),
    seats,
    slidePoint,
    get bouncePhase() {
      return motors.trampoline.phase / (2 * PI);
    },
    nearby,
    enter,
    leave,
    tick,
    pose,
    focus,
    get current() {
      return current;
    },
  };
}
