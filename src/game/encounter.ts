import * as T from 'three';
import type { Actor } from './cast';
import { envelope, sides, smooth } from './pose';
import type { Swing } from './swing';

export const specials: Record<string, string> = {
  Dori: 'Push swing',
  Debs: 'Pet Debs',
  Owl: 'Hoot',
  Billu: 'Build snowman',
  'Baby Bond': 'Wind train',
  Machi: 'Ring bell',
  Barry: 'Warm hands',
  Chai: 'Warm hands',
  Piyush: 'Release lantern',
  Ananya: 'Release lantern',
  Yukii: 'Release lantern',
  Meet: 'Release lantern',
  Lemon: 'Release lantern',
  Scar: 'High five',
  Invuu: 'High five',
  Ghostie: 'High five',
  Ofey: 'High five',
  Cookie: 'Dance together',
  Kai: 'Dance together',
  Billoti: 'Dance together',
  Chiggy: 'Twirl',
  Luna: 'Twirl',
  Luca: 'Twirl',
  Maples: 'Twirl',
  Red: 'Twirl',
};
export type Interaction = 'hug' | 'pet' | 'push' | 'five' | 'dance' | 'twirl';
const contactTime = { hug: 0.66, pet: 0.56, push: 0.4, five: 0.57, dance: 0.45, twirl: 0.55 };
const endTime = { hug: 2.42, pet: 2.64, push: 1.24, five: 1.48, dance: 3.1, twirl: 2.4 };
const { sin, cos, PI } = Math;
const up = new T.Vector3(0, 1, 0);
const forward = (a: number) => new T.Vector3(sin(a), 0, cos(a));

// Lock one partner until release. NPCs keep their route position while the
// player walks the last steps. All distances and contacts are in world metres.
export class Encounter {
  private clock = 0;
  private contact = false;
  private route: T.Vector3[] = [];
  private waiting = false;
  private destination: T.Vector3;
  private facing: number;
  private queued = 0;
  private readonly origin: T.Vector3;
  done = false;

  constructor(
    readonly name: string,
    readonly kind: Interaction,
    readonly player: Actor,
    readonly friend: Actor | undefined,
    readonly swing: Swing,
    private onContact: (point: T.Vector3) => void,
  ) {
    const p = player.root.position;
    this.origin = (friend?.root.position ?? swing.root.position).clone();
    this.facing = Math.atan2(this.origin.x - p.x, this.origin.z - p.z);
    const distance =
      kind === 'five'
        ? 0.643
        : kind === 'pet'
          ? 0.82
          : kind === 'hug'
            ? name === 'Debs'
              ? 1.02
              : name === 'Owl'
                ? 1.02
                : 0.87
            : 1.35;
    this.destination = this.origin.clone().addScaledVector(forward(this.facing), -distance);
    if (!friend) {
      const from = swing.root.worldToLocal(p.clone());
      const sign = kind === 'push' ? -1 : 1;
      this.facing = swing.root.rotation.y + (sign > 0 ? PI + 0.515 : 0);
      // Route around the nearest A-frame instead of crossing the ropes.
      const side = Math.sign(from.x) || 1;
      const far = Math.max(1.48, -swing.rearZ() + 0.52);
      const via = (x: number, z: number) =>
        this.route.push(swing.root.localToWorld(new T.Vector3(x, 0, z)));
      if ((sign * from.z < 1.27 && Math.abs(from.x) > 0.72) || sign * from.z < 0) {
        if (sign * from.z < 0 && Math.abs(from.x) < 1.62) via(1.83 * side, -far * sign);
        via(1.83 * side, far * sign);
        via(0.48 * side, far * sign);
      }
      this.destination = swing.root.localToWorld(
        new T.Vector3(sign > 0 ? 0.574 : 0, 0, sign > 0 ? 1.02 : swing.rearZ() - 0.37),
      );
    }
  }
  get progress() {
    return this.clock;
  }
  get pushes() {
    return this.queued;
  }
  enqueue() {
    this.queued = Math.min(3, this.queued + 1);
  }
  get focus() {
    return this.origin;
  }
  get heading() {
    return this.facing;
  }
  get squeeze() {
    return envelope(this.clock, 0.74, 1.74, 2.36);
  }
  move(dt: number) {
    const p = this.player.root.position;
    const push = this.kind === 'push';
    if (!this.clock) {
      if (push)
        this.destination.copy(
          this.swing.root.localToWorld(new T.Vector3(0, 0, this.swing.rearZ() - 0.36)),
        );
      const target = this.route[0] ?? this.destination;
      const dx = target.x - p.x,
        dz = target.z - p.z,
        d = Math.hypot(dx, dz);
      if (d > 0.026) {
        const speed = Math.min(d / dt, Math.min(3.35, 1.1 + 3 * d));
        const heading = d > 0.19 || this.route.length ? Math.atan2(dx, dz) : this.facing;
        this.player.move(
          dt,
          p.x + (dx / d) * speed * dt,
          p.z + (dz / d) * speed * dt,
          heading,
          speed,
          speed > 2.7,
        );
        return heading;
      }
      if (this.route.length) {
        this.route.shift();
        return this.player.root.rotation.y;
      }
      this.waiting = true;
    }
    // Wait for a returning seat even if the button was pressed mid-flight.
    if (!push || this.contact || this.clock < contactTime.push - 0.001 || this.swing.ready())
      this.clock += dt;
    if (push && this.clock >= contactTime.push && !this.contact && !this.swing.ready())
      this.clock = contactTime.push - 0.0005;
    const t = this.clock;
    const point = this.destination.clone();
    if (this.kind === 'hug') {
      const advance =
        this.name === 'Barry'
          ? 0.402
          : this.name === 'Debs'
            ? 0.358
            : this.name === 'Owl'
              ? 0.355
              : this.name === 'Dori'
                ? 0.681
                : this.friend?.isFlying
                  ? 0.486
                  : 0.468;
      point.addScaledVector(forward(this.facing), advance * this.squeeze);
    }
    if (push && !this.contact) {
      // Adjust for the energy lost while waiting through a swing cycle.
      this.destination.copy(
        this.swing.root.localToWorld(new T.Vector3(0, 0, this.swing.rearZ() - 0.33)),
      );
      point.copy(this.destination);
    }
    if (push && t > 0.5) {
      const retreat = Math.max(1.33, -this.swing.rearZ() + 0.39);
      point.lerp(
        this.swing.root.localToWorld(new T.Vector3(0, 0, -retreat)),
        smooth(t, 0.53, 1.21),
      );
    }
    const speed = Math.hypot(point.x - p.x, point.z - p.z) / Math.max(dt, 0.001);
    if (speed > 0.32 && (push || t < 0.48 || t > 1.9))
      this.player.move(dt, point.x, point.z, this.facing, speed);
    else {
      this.player.play('Idle', 1, 0.16);
      this.player.step(dt, point.x, point.z, this.facing);
    }
    return this.facing;
  }

  pose(reduced: boolean) {
    if (!this.waiting) return;
    const a = this.player.pose,
      b = this.friend?.pose,
      t = this.clock;
    const center = this.origin.clone().lerp(this.player.root.position, 0.5);
    center.y = this.player.root.position.y + 1.72;
    if (this.kind === 'hug') {
      const w = this.squeeze,
        open = envelope(t, 0.38, 1.88, 2.37);
      const cat = this.name === 'Debs',
        dori = this.name === 'Dori',
        owl = this.name === 'Owl',
        tall = this.name === 'Barry';
      if (cat) a.crouch(0.202 * w);
      if (dori) a.shift(0, 0.047 * w, 0);
      // Turn before stepping in and wait until the shoulders part to look back.
      const turn = envelope(t, 0.37, 1.99, 2.38);
      if (b?.arms) {
        // Both lean to their own right so their chins pass opposite shoulders.
        if (tall) b.crouch(0.124 * w);
        a.tilt('Chest', 0.17 * w, -0.045 * turn, 0.365 * w);
        a.tilt('Head', 0.15 * w, -0.8 * turn, -0.15 * w);
        b.tilt('Chest', (tall ? 0.245 : 0.17) * w, -0.045 * turn, (tall ? 0.29 : 0.365) * w);
        b.tilt('Head', 0.17 * w, -0.8 * turn, -0.15 * w);
      } else if (dori) {
        a.tilt('Chest', 0.015 * w, 0.105 * w, 0.215 * w);
        a.tilt('Head', 0.062 * w, 0.32 * w, 0.205 * w);
      } else {
        a.tilt('Chest', (cat ? 0.52 : 0.1) * w, 0, (cat ? 0.28 : 0.4) * w);
        a.tilt('Head', (cat ? -0.18 : 0.1) * w, (cat ? -0.41 : -0.74) * turn, -0.07 * w);
      }
      if (b && cat) {
        b.tilt('Head', -0.29 * w, 0.1 * w, 0.23 * w);
        b.tilt('Tail', 0.46 * w, 0.34 * sin(t * 6) * w);
      } else if (b && !b.arms) {
        b.tilt(owl ? 'owl_head' : 'Head', 0.18 * w, -0.45 * turn, 0.18 * w);
        for (const side of sides)
          b.tilt(
            owl ? 'owl_wing_' + (side > 0 ? 'R' : 'L') + '_upper' : side > 0 ? 'WingL' : 'WingR',
            0,
            -side * 0.68 * w,
            side * 0.2 * w,
          );
      }
      for (const side of sides) {
        const depth = cat ? 0.335 : owl ? 0.397 : dori ? 0.376 : 0.389;
        const y = cat ? 0.49 : dori ? 1.208 : owl ? 1.071 : tall ? 1.013 : 0.907;
        const x = owl ? 0.365 : tall ? 0.258 : cat ? 0.169 : dori ? 0.186 : 0.181;
        a.reach(
          side,
          a.point(
            side * T.MathUtils.lerp(0.51, x, w) + (b?.arms ? 0.03 * w : 0),
            y + side * 0.023 + 0.021 * sin(t * 6),
            0.16 + (depth - 0.16) * w,
          ),
          open,
          1.85,
          0.28,
        );
        a.tilt(side > 0 ? 'HandL' : 'HandR', 0, -side * 0.58 * w);
        if (b?.arms) {
          const height = this.player.root.position.y - this.origin.y + (tall ? 1.075 : 0.794);
          b.reach(
            side,
            b.point(
              side * (0.49 - 0.31 * w) + 0.02 * w,
              height + 0.02 * cos(6 * t),
              0.145 + (tall ? 0.324 : 0.24) * w,
            ),
            open,
            1.8,
            0.48,
          );
          b.tilt(side > 0 ? 'HandL' : 'HandR', 0, -side * 0.63 * w);
        }
      }
      if (cat) center.y -= 0.32;
      if (dori) center.y += 0.63;
    } else if (this.kind === 'pet' && b) {
      const w = envelope(t, 0.53, 2.05, 2.64);
      const stroke = 0.5 - 0.5 * cos(Math.max(0, t - 0.51) * 8.05);
      a.crouch(0.158 * w);
      a.tilt('Chest', 0.52 * w, -0.21 * w, -0.05 * w);
      a.tilt('Head', 0.16 * w);
      b.tilt('Head', (-0.15 + 0.125 * stroke) * w, 0, 0.16 * w * sin(t * 4.1));
      b.tilt('Tail', 0.4 * w, 0.36 * w * sin(t * 5));
      b.tilt('EarL', 0.18 * stroke * w);
      b.tilt('EarR', 0.18 * stroke * w);
      const top = b.bones.Head.localToWorld(
        new T.Vector3(0.034, 0.263 - 0.034 * stroke, 0.111 - 0.137 * stroke),
      );
      a.reach(-1, top, w, 1.28, 0.85);
      a.reach(1, a.point(0.21, 0.48, 0.181), w);
      center.copy(top).y += 0.58;
    } else if (this.kind === 'five' && b) {
      const w = envelope(t, 0.56, 0.674, 1.23),
        lift = envelope(t, 0.33, 0.92, 1.4);
      const spot = this.player.root.position
        .clone()
        .lerp(this.origin, 0.5)
        .addScaledVector(forward(this.facing + PI / 2), -0.163);
      spot.y += 1.095;
      for (const [pose, side] of [
        [a, -1],
        [b, 1],
      ] as const) {
        pose.tilt('Chest', 0.113 * w, 0, -0.057 * side * lift);
        pose.tilt('Head', -0.097 * lift);
        pose.reach(
          side,
          pose.point(side * 0.395, 1.18, 0.075).lerp(spot, w),
          lift,
          1.24,
          1,
          0.25,
          true,
        );
      }
      center.copy(spot);
    } else if (this.kind === 'push') {
      const incoming = this.contact
        ? 1
        : 1 -
          smooth(
            this.swing.root.worldToLocal(this.swing.handle(0)).z - this.swing.rearZ(),
            0.025,
            0.64,
          );
      const w = envelope(t, 0.39, 0.59, 0.94) * (0.31 + 0.69 * incoming);
      const rise = Math.max(
        0,
        this.swing.handle(0).y - this.player.root.position.y - this.player.scale * 0.576 - 0.177,
      );
      a.shift(0, rise * w, 0);
      a.crouch(0.055 * envelope(t, 0.14, 0.19, 0.31));
      a.tilt('Chest', (0.19 + 0.076 * sin(t * 6)) * w);
      a.tilt('Head', -0.26 * w);
      for (const side of sides)
        a.reach(
          side,
          this.swing.handle(side).lerp(a.point(side * 0.198, 0.973, 0.45), smooth(t, 0.47, 0.72)),
          w,
        );
      center.copy(this.swing.handle(0));
      center.y += 0.14;
    } else if (this.kind === 'dance' || this.kind === 'twirl') {
      const spin = this.kind === 'twirl',
        w = envelope(t, 0.38, spin ? 1.83 : 2.56, spin ? 2.4 : 3.1);
      const beat = t * 7.25;
      for (const [i, pose] of [a, b].entries()) {
        if (!pose) continue;
        const dir = i ? -1 : 1;
        const sway = sin(beat) * w;
        if (spin && !reduced) pose.tilt('Hips', 0, dir * 2 * PI * smooth(t, 0.29, 2.11));
        pose.shift(0.091 * sway, (spin ? 0.044 : 0.086) * w * Math.abs(cos(beat)), 0);
        pose.tilt('Chest', 0, 0.22 * sway, -0.15 * sway);
        pose.tilt('Head', -0.11 * w, 0, 0.18 * sway);
        for (const side of sides) {
          const tap = Math.max(0, side * sway);
          pose.tilt(side > 0 ? 'ThighL' : 'ThighR', -0.39 * tap, 0, 0.16 * sway);
          pose.tilt(side > 0 ? 'KneeL' : 'KneeR', 0.69 * tap);
          const point = pose.point(
            side * (spin ? 0.51 : 0.402),
            0.973 + (spin ? 0.12 : 0.218) * sway * side,
            0.142,
          );
          if (spin && !reduced)
            point
              .sub(pose.root.position)
              .applyAxisAngle(up, dir * 2 * PI * smooth(t, 0.29, 2.11))
              .add(pose.root.position);
          pose.reach(side, point, w, 1.35);
        }
      }
    }
    if (!this.contact && t >= contactTime[this.kind]) {
      this.contact = true;
      if (this.kind === 'push') this.swing.push(reduced);
      this.onContact(center);
    }
    if (t >= endTime[this.kind]) {
      if (this.queued > 0) {
        this.queued--;
        this.clock = 0;
        this.contact = false;
        this.waiting = false;
      } else this.done = true;
    }
  }
}
