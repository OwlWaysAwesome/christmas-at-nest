import * as T from 'three';

export const sides = [-1, 1] as const;
export const smooth = T.MathUtils.smoothstep;
export const envelope = (t: number, up: number, release: number, end: number) =>
  smooth(t, 0, up) * (1 - smooth(t, release, end));
const { sin, cos, PI } = Math;
// Both winter wanderers share these joints. Send only procedural poses,
// keeping the ordinary clip-based movement packets small.
const joints = [
  'Hips',
  'Chest',
  'Head',
  'ArmL',
  'ElbowL',
  'HandL',
  'ArmR',
  'ElbowR',
  'HandR',
  'ThighL',
  'KneeL',
  'FootL',
  'ThighR',
  'KneeR',
  'FootR',
];
const v = () => new T.Vector3();
const goal = v(),
  pole = v(),
  rest = v(),
  hinge = v(),
  direction = v();
const turn = new T.Quaternion(),
  upper = new T.Quaternion(),
  lower = new T.Quaternion();

// Store only the bones changed after the mixer. A constant animation track may
// skip writing the next frame, so always restore its value before sampling.
export class Pose {
  readonly bones: Record<string, T.Bone> = {};
  private saved = new Map<
    T.Bone,
    { position: T.Vector3; rotation: T.Quaternion; dirty: boolean }
  >();
  private changed: T.Bone[] = [];
  constructor(
    readonly root: T.Group,
    readonly model: T.Object3D,
    readonly size: number,
  ) {
    model.traverse((b) => {
      if (!(b instanceof T.Bone)) return;
      this.bones[b.name] = b;
      this.saved.set(b, { position: v(), rotation: new T.Quaternion(), dirty: false });
    });
  }
  get arms() {
    return !!this.bones.ArmL;
  }
  private edit(b: T.Bone) {
    const saved = this.saved.get(b)!;
    if (!saved.dirty) {
      saved.position.copy(b.position);
      saved.rotation.copy(b.quaternion);
      saved.dirty = true;
      this.changed.push(b);
    }
    return b;
  }
  snapshot() {
    if (!this.arms) return;
    const values = this.bones.Hips.position.toArray();
    for (const name of joints) this.bones[name].quaternion.toArray(values, values.length);
    return values.map((n) => Math.round(n * 1000));
  }
  applySnapshot(values: number[]) {
    if (!this.arms || values.length !== 3 + 4 * joints.length) return;
    this.edit(this.bones.Hips).position.fromArray(values).multiplyScalar(0.001);
    joints.forEach((name, i) =>
      this.edit(this.bones[name])
        .quaternion.fromArray(values, 3 + 4 * i)
        .normalize(),
    );
  }
  clear() {
    for (const bone of this.changed) {
      const saved = this.saved.get(bone)!;
      bone.position.copy(saved.position);
      bone.quaternion.copy(saved.rotation);
      saved.dirty = false;
    }
    this.changed.length = 0;
  }
  tilt(name: string, x: number, y = 0, z = 0) {
    const b = this.bones[name];
    if (b) this.edit(b).quaternion.multiply(turn.setFromEuler(new T.Euler(x, y, z)));
  }
  shift(x: number, y: number, z: number) {
    const b = this.bones.Hips ?? this.bones.owl_root;
    if (b) this.edit(b).position.add(rest.set(x, y, z).divideScalar(this.size));
  }
  point(x: number, y: number, z: number) {
    return this.root.localToWorld(new T.Vector3(x, y, z));
  }
  // Flex both knees symmetrically while keeping the soles on the same plane.
  crouch(depth: number) {
    if (!this.arms || depth <= 0) return;
    const length =
      this.size * (Math.abs(this.bones.KneeL.position.y) + Math.abs(this.bones.FootL.position.y));
    const bend = Math.acos(Math.max(0.25, 1 - depth / length));
    this.shift(0, -depth, 0);
    for (const side of ['L', 'R']) {
      this.tilt('Thigh' + side, -bend);
      this.tilt('Knee' + side, bend * 2);
      this.tilt('Foot' + side, -bend);
    }
  }
  palm(side: number) {
    const hand = this.bones[side > 0 ? 'HandL' : 'HandR'];
    if (!hand) return this.point(0, 0.9, 0.26);
    return hand.localToWorld(hand.position.clone().normalize().multiplyScalar(0.032));
  }
  // Two-link IK in chest space. Include the wrist-to-palm offset in the
  // second link; a pole outside the ribs guides the elbow through the fold.
  reach(
    side: number,
    world: T.Vector3,
    weight: number,
    out = 0.68,
    down = 1,
    back = 0.25,
    upright = false,
  ) {
    if (!this.arms || weight <= 0) return;
    const s = side > 0 ? 'L' : 'R';
    const arm = this.bones['Arm' + s],
      elbow = this.bones['Elbow' + s],
      hand = this.bones['Hand' + s];
    arm.parent!.worldToLocal(goal.copy(world)).sub(arm.position);
    // In a high five the fingers point up. Solve to the wrist below the
    // contact instead of extending it along the forearm and rotating away.
    if (upright) goal.y -= 0.032;
    const a = elbow.position.length(),
      b = hand.position.length() + (upright ? 0 : 0.032);
    const d = T.MathUtils.clamp(goal.length(), Math.abs(a - b) + 0.001, a + b - 0.0003);
    direction.copy(goal).normalize();
    pole.set(side * out, -down, -back);
    pole.addScaledVector(direction, -pole.dot(direction)).normalize();
    const along = (a * a + d * d - b * b) / (2 * d);
    hinge
      .copy(direction)
      .multiplyScalar(along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    goal.copy(direction).multiplyScalar(d).sub(hinge);
    upper.setFromUnitVectors(rest.copy(elbow.position).normalize(), hinge.normalize());
    lower.setFromUnitVectors(rest.copy(hand.position).normalize(), goal.normalize());
    if (upright)
      turn
        .copy(lower)
        .invert()
        .multiply(
          new T.Quaternion().setFromUnitVectors(
            rest.copy(hand.position).normalize(),
            direction.set(0, 1, 0),
          ),
        );
    else turn.identity();
    this.edit(arm).quaternion.slerp(upper, weight);
    this.edit(elbow).quaternion.slerp(upper.invert().multiply(lower), weight);
    this.edit(hand).quaternion.slerp(turn, weight);
  }
  gesture(name: string, t: number, seated = false, warmWeight = 1) {
    if (!this.arms || !['Wave', 'WarmHands', 'Wish', 'Cheer'].includes(name)) return;
    const h = this.size;
    const shoulder = this.bones.ArmL.getWorldPosition(goal).y - this.root.position.y;
    const scale = h / 1.6;
    const hand = (side: number, x: number, y: number, z: number, w: number, pole = 0.85) => {
      this.reach(side, this.point(side * x * scale, shoulder + y * scale, z * scale), w, pole);
    };
    if (name === 'Wave') {
      const w = envelope(t, 0.32, 1.17, 1.54);
      const sweep = sin((t - 0.3) * 12);
      this.tilt('Head', -0.045 * w, 0, 0.105 * w);
      this.tilt('Chest', 0, -0.11 * w, 0.045 * w);
      // The other hand stays free for a basket or a lantern.
      hand(-1, 0.425 + 0.1 * sweep, 0.245 + 0.045 * cos(12 * t), 0.16, w, 1.9);
      this.tilt('HandR', -0.18 * w, 0, 0.32 * w * sin(12 * t - 0.36));
    } else if (name === 'WarmHands') {
      const w = smooth(warmWeight, 0, 1);
      this.tilt('Chest', 0.15 * w);
      this.tilt('Head', 0.19 * w);
      for (const side of sides)
        hand(
          side,
          0.076 + 0.028 * cos(t * 6),
          -0.12 + 0.046 * sin(t * 8 + side),
          0.315 + 0.04 * sin(t * 8 + side),
          w,
        );
    } else if (name === 'Wish') {
      const w = envelope(t, 0.44, 2.54, 3.16),
        lift = smooth(t, 0.92, 2.14);
      this.tilt('Head', (0.18 - 0.61 * lift) * w);
      this.tilt('Chest', (0.09 - 0.19 * lift) * w);
      for (const side of sides)
        hand(side, 0.064 + 0.24 * lift, -0.07 + 0.43 * lift, 0.21 + 0.095 * sin(PI * lift), w);
    } else if (name === 'Cheer') {
      const w = envelope(t, 0.32, 1.08, 1.46);
      const beat = sin(10 * t - 2.5);
      if (!seated) {
        this.crouch(0.045 * Math.max(0, -beat) * w);
        this.shift(0, 0.075 * Math.max(0, beat) * w, 0);
      }
      this.tilt('Head', -0.17 * w, 0, 0.08 * w * sin(5 * t));
      for (const side of sides)
        hand(side, 0.41 + 0.045 * sin(10 * t + side), 0.315 + 0.075 * beat, 0.12, w, 1.45);
    }
  }
}
