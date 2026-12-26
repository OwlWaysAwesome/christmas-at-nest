import * as T from 'three';
import type { Actor } from './cast';
import { envelope, sides, smooth } from './pose';

type Job =
  | 'snow'
  | 'scarf'
  | 'hat'
  | 'wind'
  | 'wrap'
  | 'gift'
  | 'bell'
  | 'lantern'
  | 'hoot'
  | 'cast'
  | 'reel';
const { sin, cos } = Math;
type Spot = { x: number; z: number };

// Carry a task from the last few footsteps into a specific two-handed pose.
// The callback commits the world change once, at the point of contact.
export class Handwork {
  private route: T.Vector3[] = [];
  private yaw: number;
  private time = 0;
  private committed = false;
  done = false;
  constructor(
    readonly job: Job,
    actor: Actor,
    private commit: (point: T.Vector3) => void,
    target?: Spot,
    distance?: number,
  ) {
    const p = actor.root.position;
    this.yaw = actor.root.rotation.y;
    if (!target) return;
    const dx = target.x - p.x,
      dz = target.z - p.z;
    this.yaw = Math.atan2(dx, dz);
    if (distance !== undefined) {
      if (job === 'bell') {
        // Approach between the arch posts, including from the side of the ridge.
        const side = p.z >= target.z ? 1 : -1;
        if (Math.abs(dx) > 0.51 && Math.abs(dz) < 0.68)
          this.route.push(new T.Vector3(p.x, p.y, target.z + 0.69 * side));
        if (Math.abs(dx) > 0.51)
          this.route.push(new T.Vector3(target.x, p.y, target.z + 0.69 * side));
        this.yaw = side > 0 ? Math.PI : 0;
      }
      this.route.push(
        new T.Vector3(
          target.x - sin(this.yaw) * distance,
          p.y,
          target.z - cos(this.yaw) * distance,
        ),
      );
    }
  }
  get walking() {
    return this.route.length > 0;
  }
  update(actor: Actor, dt: number, seated: boolean) {
    const p = actor.root.position;
    const stand = this.route[0];
    if (stand) {
      const dx = stand.x - p.x,
        dz = stand.z - p.z,
        d = Math.hypot(dx, dz);
      if (d > 0.016) {
        const speed = Math.min(d / Math.max(dt, 0.001), 1.32 + 2 * d, 3.45);
        const facing = d > 0.23 || this.route.length > 1 ? Math.atan2(dx, dz) : this.yaw;
        actor.move(
          dt,
          p.x + (dx * speed * dt) / d,
          p.z + (dz * speed * dt) / d,
          facing,
          speed,
          speed > 2.8,
        );
        return facing;
      }
      this.route.shift();
      if (this.walking) return actor.root.rotation.y;
    }
    const job = this.job;
    const t = (this.time += dt);
    const duration =
      job === 'lantern' ? 1.48 : job === 'hoot' ? 1.52 : job === 'wind' ? 1.32 : 1.03;
    const contact = job === 'lantern' ? 0.82 : job === 'bell' ? 0.49 : 0.38;
    const w = envelope(t, contact * 0.82, duration - 0.36, duration);
    actor.play(seated ? 'Sit' : 'Idle', 1, 0.16);
    actor.step(dt, p.x, p.z, this.yaw, 0, false, seated ? p.y : undefined);
    const pose = actor.pose;
    const y = seated ? -0.118 : 0;
    const lift = smooth(t, 0.24, 0.85);
    const stroke = sin(Math.PI * smooth(t, 0.2, 0.85));
    const low = job === 'snow' || job === 'gift';
    if (low) pose.crouch(0.191 * w);
    pose.tilt('Chest', (low ? 0.56 : job === 'hoot' ? -0.12 : 0.135) * w);
    pose.tilt(
      'Head',
      (job === 'lantern'
        ? -0.35 * lift
        : job === 'hoot'
          ? -0.26 + 0.09 * sin(t * 11)
          : low
            ? 0.17
            : 0.077) * w,
    );
    for (const side of sides) {
      let x = 0.148,
        height = 0.964,
        z = 0.365;
      switch (job) {
        case 'snow':
          x = 0.164 + 0.056 * sin(t * 14);
          height = 0.466 + 0.07 * cos(t * 14);
          break;
        case 'scarf':
          x = 0.25 - 0.145 * stroke;
          height = 0.84 + 0.12 * stroke;
          break;
        case 'hat':
          x = 0.193;
          height = 1.19 + 0.12 * (1 - stroke);
          z = 0.28;
          break;
        case 'wind':
          x += 0.076 * cos(t * 15);
          height += 0.073 * sin(t * 15);
          break;
        case 'wrap':
          x = 0.228 - 0.167 * stroke;
          height = 1.012 + 0.057 * sin(t * 13 + side);
          break;
        case 'gift':
          x = 0.21;
          height = 0.438 + 0.26 * (1 - stroke);
          break;
        case 'bell':
          x = 0.05;
          height = 1.26 - 0.33 * stroke;
          z = 0.341;
          break;
        case 'hoot':
          x = 0.093;
          height = 1.182;
          z = 0.294;
          break;
        case 'lantern':
          x = 0.157 + 0.19 * smooth(t, 0.83, 1.31);
          height = y + 0.782 + 0.305 * lift;
          z = 0.389;
          break;
        case 'cast':
          x = 0.1;
          height = 0.94 + 0.22 * (1 - stroke);
          z = 0.18 + 0.226 * stroke;
          break;
        case 'reel':
          x = 0.119;
          height = 0.876 + 0.237 * stroke + side * 0.045 * sin(14 * t);
          z = 0.371 - 0.148 * stroke;
          break;
      }
      pose.reach(side, pose.point(side * x, height, z), w, 0.98);
    }
    if (t >= contact && !this.committed) {
      this.committed = true;
      this.commit(pose.palm(-1).lerp(pose.palm(1), 0.5));
    }
    if (t >= duration) this.done = true;
    return this.yaw;
  }
}
