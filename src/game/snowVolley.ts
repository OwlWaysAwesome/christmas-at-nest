import * as T from 'three';
import type { AudioModule } from '../world/types';
import { terrainHeightAt } from '../world/env';
import { puff } from '../world/timber';
import type { Actor } from './cast';
import { packAndThrow, releaseTime } from './winterPastimes';
import { envelope } from './pose';

type Spot = { x: number; z: number };
export function face(actor: Actor, to: Spot, dt: number, clip = 'Idle') {
  const p = actor.root.position;
  actor.play(clip, 1, 0.16);
  actor.step(dt, p.x, p.z, Math.atan2(to.x - p.x, to.z - p.z));
}

// A separate projectile and a small pool of snow flecks keep friendly fire
// independent of the player's target, score and audio cues.
export function snowVolley(
  parent: T.Group,
  audio: AudioModule,
  interactive = false,
  landing?: (p: T.Vector3, roll?: T.Vector2) => void,
) {
  const powder = new T.MeshBasicMaterial({ color: 0xf5fbff });
  const ball = puff(parent, powder, 0, 0, 0, 0.139);
  ball.visible = false;
  const spray = new T.InstancedMesh(new T.OctahedronGeometry(1), powder, 18);
  spray.visible = false;
  spray.frustumCulled = false;
  parent.add(spray);
  const launch = new T.Vector3(),
    land = new T.Vector3(),
    fleck = new T.Object3D();
  let turn = 0,
    t = 0,
    count = 0,
    released = false,
    landed = false,
    dodge = false,
    landedAt = 0,
    flight = 0;
  function reset() {
    ball.visible = spray.visible = false;
    turn = 0;
    missed = false;
    t = interactive ? -0.12 : -0.55;
    count = interactive ? 2 : 3 + Math.floor(Math.random() * 3);
    released = landed = false;
    dodge = false;
  }
  const aim = new T.Vector3();
  let missed = false;
  function projectile(audible: boolean) {
    const since = t - releaseTime;
    if (!landed) {
      const wide = missed || dodge;
      const u = Math.min(wide ? 2.2 : 1, since / flight);
      ball.position.lerpVectors(launch, land, u);
      ball.position.y += 4.905 * flight * flight * u * (1 - u);
      // Loose powder trails the ball on the same arc, then scatters on impact.
      spray.visible = true;
      spray.count = 6;
      for (let i = 0; i < spray.count; i++) {
        const v = Math.max(0, u - 0.028 * (1 + i));
        fleck.position.lerpVectors(launch, land, v);
        fleck.position.y += 4.905 * flight * flight * v * (1 - v) - 0.025 * i;
        fleck.position.z += Math.sin(i * 4) * 0.06;
        fleck.scale.setScalar(0.049 - 0.006 * i);
        fleck.updateMatrix();
        spray.setMatrixAt(i, fleck.matrix);
      }
      spray.instanceMatrix.needsUpdate = true;
      if (
        u >= 1 &&
        (!wide ||
          ball.position.y <= terrainHeightAt(ball.position.x, ball.position.z) + 0.12 ||
          u >= 2.2)
      ) {
        if (wide) ball.position.y = terrainHeightAt(ball.position.x, ball.position.z) + 0.1;
        ball.visible = false;
        landed = true;
        landedAt = t;
        if (audible) audio.cue('snowLand');
        landing?.(
          wide ? ball.position : land,
          wide ? new T.Vector2(land.x - launch.x, land.z - launch.z).setLength(1.17) : undefined,
        );
      }
    }
    if (landed) {
      const age = t - landedAt;
      spray.count = spray.instanceMatrix.count;
      spray.visible = age < 0.48;
      for (let i = 0; i < spray.count && spray.visible; i++) {
        const angle = i * 2.4,
          r = age * (0.74 + 0.37 * (i % 4));
        fleck.position
          .set(r * Math.cos(angle), age * (0.9 + (i % 5) * 0.51 - 4.9 * age), r * Math.sin(angle))
          .add(ball.position);
        fleck.scale.setScalar(0.054 * (1 - age / 0.48));
        fleck.updateMatrix();
        spray.setMatrixAt(i, fleck.matrix);
      }
      spray.instanceMatrix.needsUpdate = true;
    }
  }
  // A ball in flight finishes its arc when a third player joins the game.
  function yieldTurn(dt: number) {
    if (released) {
      t += dt;
      projectile(true);
      if (!landed || t - landedAt < 0.5) return;
      released = landed = false;
      turn++;
    } else if (ball.visible) {
      ball.scale.multiplyScalar(Math.exp(-dt * 18));
      if (ball.scale.x < 0.006) ball.visible = false;
    }
    t = -0.28;
    dodge = false;
  }
  type LiveShot = { release?: () => void; target?: Spot & { y: number } };
  function update(dt: number, first: Actor, second: Actor, listener: T.Vector3, live?: LiveShot) {
    t += dt;
    const sender = turn % 2 ? second : first,
      receiver = turn % 2 ? first : second;
    const incoming = interactive && turn === 1;
    const from = sender.root.position,
      to = receiver.root.position;
    const audible = listener.distanceToSquared(to) < 11 * 11;

    if (turn === count) {
      if (interactive) return true;
      face(sender, to, dt, 'Cheer');
      face(receiver, from, dt, 'Wave');
      return t > 1.45;
    }
    // The player keeps their movement, jumping and camera controls during the reply.
    if (!interactive || incoming) face(sender, to, dt);
    if (!incoming && !live) face(receiver, from, dt);
    if (live?.target && !released) {
      // A network throw arrives at release. The other player's rig is already
      // animated by snapshots, so only simulate the free flight and impact.
      t = releaseTime;
      ball.visible = true;
      ball.scale.setScalar(0.139);
      ball.position.copy(sender.pose.palm(-1));
    } else if (!live?.target) packAndThrow(sender, ball, t, released);
    if (t >= releaseTime && !released) {
      released = true;
      launch.copy(ball.position);
      aim.copy(to);
      land.copy(receiver.pose.point(0, dodge ? 1.42 : receiver.scale * 0.635, 0.17));
      if (live) {
        count = 1;
        if (live.target) aim.set(live.target.x, live.target.y, live.target.z);
        land.copy(aim);
        land.y += receiver.scale * 0.635;
        live.release?.();
      }
      flight = interactive
        ? T.MathUtils.clamp(
            0.32 + 0.087 * Math.hypot(land.x - launch.x, land.z - launch.z),
            0.45,
            0.89,
          )
        : 0.6 + Math.hypot(land.x - launch.x, land.z - launch.z) * 0.024;
      missed = false;
      if (audible) audio.cue('snowThrow');
    }
    if (!released) {
      if (incoming || live) return false;
      const brace = envelope(t - 0.18, 0.52, 0.88, 1.12);
      receiver.pose.crouch(0.074 * brace);
      receiver.pose.tilt('Chest', 0.18 * brace);
      return false;
    }
    const since = t - releaseTime;
    const impact = since - flight;
    const pose = receiver.pose;
    if ((incoming || live) && !landed && !missed && impact >= 0) {
      missed =
        Math.hypot(to.x - aim.x, to.z - aim.z) > 0.52 ||
        receiver.model.position.y - receiver.scale * 0.5 > 0.46;
    }
    if (dodge) {
      const tuck = envelope(impact + 0.4, 0.3, 0.62, 0.97);
      pose.crouch(0.365 * tuck);
      pose.tilt('Chest', 0.82 * tuck);
      pose.tilt('Head', 0.32 * tuck);
      for (const side of [-1, 1]) pose.reach(side, pose.point(side * 0.27, 0.83, 0.33), tuck);
    } else if (!missed && impact >= 0) {
      const flinch = envelope(impact, 0.112, 0.2, 0.56);
      pose.tilt('Chest', -0.44 * flinch, 0.18 * flinch);
      pose.tilt('Head', -0.23 * flinch);
      pose.crouch(0.118 * flinch);
      for (const side of [-1, 1]) pose.reach(side, pose.point(side * 0.46, 1.2, 0.21), flinch);
    }
    projectile(audible);
    if (landed) {
      const age = t - landedAt;
      const laugh = live?.target ? 0 : envelope(age, 0.24, 0.44, 0.66);
      sender.pose.tilt('Chest', (0.13 + 0.057 * Math.sin(age * 25)) * laugh);
      sender.pose.tilt('Head', -0.19 * laugh, 0, 0.13 * laugh);
      if (age > 0.67) {
        turn++;
        t = 0;
        landed = released = false;
        dodge = !interactive && (turn === 1 || (turn > 2 && Math.random() < 0.25));
      }
    }
    return false;
  }
  return {
    reset,
    yieldTurn,
    update,
    get windingUp() {
      return turn === 0 && !released;
    },
    hide() {
      ball.visible = spray.visible = false;
    },

    get status() {
      return {
        turn,
        missed,
        dodge,
        airborne: released && !landed,
        splash: landed && spray.visible,
        visible: ball.visible,
      };
    },
  };
}
