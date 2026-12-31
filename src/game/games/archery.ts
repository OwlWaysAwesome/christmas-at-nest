import { lane } from '../../../server/park.mjs';
import { colors, lineup } from './matches';
import * as T from 'three';
import { at, bake, box, haze, lamp, mesh, palette, part, puff } from '../../world/timber';
import type { Actor } from '../cast';
import type { Venue, VenueContext, VenueInput } from './events';
import { V, PI, sin, cos, clamp, lerp, smooth, makeCanvasTexture } from './worldKit';

const DECK_Y = 0.08;
const SHOOT_Z = 0.35;
const TARGET_Y = 1.92;
const TARGET_RADIUS = 1.05;

interface RoundConfig {
  name: string;
  distance: number;
  windMin: number;
  windMax: number;
  pendulumAmp: number;
  pendulumFreq: number;
}

const ROUNDS: RoundConfig[] = [
  {
    name: 'Lantern warmup · 16m',
    distance: 16,
    windMin: 0.0,
    windMax: 0.35,
    pendulumAmp: 0,
    pendulumFreq: 0,
  },
  {
    name: 'Woodland crossing · 22m',
    distance: 22,
    windMin: 1.4,
    windMax: 2.5,
    pendulumAmp: 0,
    pendulumFreq: 0,
  },
  {
    name: 'Blizzard finale · 28m',
    distance: 28,
    windMin: 2.2,
    windMax: 3.6,
    pendulumAmp: 0.24,
    pendulumFreq: 1.15,
  },
];
const ARROWS_PER_ROUND = 3;

function linkRod(obj: T.Object3D, a: T.Vector3, b: T.Vector3, r: number) {
  const len = Math.max(0.001, a.distanceTo(b));
  obj.position.lerpVectors(a, b, 0.5);
  obj.scale.set(r, len, r);
  obj.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
}

function createArrowMesh(
  woodMat: T.Material,
  ironMat: T.Material,
  fletchMat: T.Material,
  creamMat: T.Material,
) {
  const g = new T.Group();
  const shaft = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.92, 8).rotateX(PI / 2), woodMat);
  shaft.position.z = -0.46;
  shaft.castShadow = true;
  g.add(shaft);

  const tip = new T.Mesh(new T.ConeGeometry(0.028, 0.11, 7).rotateX(PI / 2), ironMat);
  tip.position.z = 0.04;
  g.add(tip);

  for (let i = 0; i < 3; i++) {
    const f = new T.Mesh(new T.BoxGeometry(0.007, 0.072, 0.14), i === 0 ? creamMat : fletchMat);
    f.position.set(0, 0, -0.82);
    f.rotation.z = (i * PI * 2) / 3;
    g.add(f);
  }
  return g;
}

function createLinenTargetFace() {
  return makeCanvasTexture(512, 512, (c) => {
    c.fillStyle = '#c8a165';
    c.fillRect(0, 0, 512, 512);
    // Subtle woven straw/linen texture
    for (let i = 0; i < 650; i++) {
      c.strokeStyle = i % 2 ? 'rgba(90, 62, 32, 0.14)' : 'rgba(255, 240, 200, 0.12)';
      c.lineWidth = 1.5;
      const a = (i * 1.618) % (PI * 2);
      const r0 = 20 + ((i * 73) % 230);
      c.beginPath();
      c.arc(256, 256, r0, a, a + 0.35);
      c.stroke();
    }
    // Classic heritage archery rings (cream, slate, spruce, crimson, warm gold)
    const rings: Array<[number, string]> = [
      [246, '#ede2cc'],
      [221, '#dfd1b6'],
      [196, '#273545'],
      [172, '#1f2b38'],
      [147, '#28687a'],
      [123, '#1f5566'],
      [98, '#b82c3a'],
      [74, '#9c2230'],
      [49, '#e8ae38'],
      [25, '#f7cb56'],
    ];
    for (const [r, col] of rings) {
      c.beginPath();
      c.arc(256, 256, r, 0, PI * 2);
      c.fillStyle = col;
      c.fill();
      c.strokeStyle = 'rgba(32, 24, 18, 0.28)';
      c.lineWidth = 1.5;
      c.stroke();
    }
  }).tex;
}

export function createArcheryVenue(ctx: VenueContext): Venue {
  const root = new T.Group();
  root.name = 'PinewoodArcheryRange';
  const m = palette(ctx.world);
  const halo = ctx.world.pbr.warmHaloMap;
  const fixtures = part(root);
  for (const x of [-11.6, 11.6]) {
    for (const d of [8, 16, 22, 28]) {
      const post = part(fixtures, x, 0, -d);
      box(post, m.trim, 0, 1.34, 0, 0.15, 2.68, 0.15);
      lamp(post, m, 0, 3, 0, 1.21);
      box(post, m.pine, 0, 1.73, 0.1, 1.42, 0.73, 0.15);
      const { tex } = makeCanvasTexture(256, 128, (c) => {
        c.font = '600 82px Fredoka, sans-serif';
        c.textAlign = 'center';
        c.fillStyle = '#ffedbe';
        c.fillText(d + 'm', 128, 93);
      });
      mesh(
        post,
        new T.PlaneGeometry(1.36, 0.68),
        new T.MeshBasicMaterial({ map: tex, transparent: true }),
        0,
        1.74,
        0.2,
      );
    }
  }
  bake(fixtures);
  const bowStand = part(root, 2.55, DECK_Y, 0.45);
  mesh(bowStand, new T.CylinderGeometry(0.24, 0.21, 0.72, 14), m.oak, 0, 0.36, 0);
  mesh(bowStand, new T.TorusGeometry(0.24, 0.025, 6, 20).rotateX(PI / 2), m.trim, 0, 0.62, 0);
  const ironMat = new T.MeshStandardMaterial({
    color: '#2b3240',
    metalness: 0.68,
    roughness: 0.36,
  });
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * PI * 2;
    const ar = createArrowMesh(m.cedar, ironMat, m.red, m.snow);
    ar.position.set(cos(ang) * 0.1, 0.39, sin(ang) * 0.1);
    ar.rotation.set(PI / 2 + 0.12 * cos(ang), 0, 0.12 * sin(ang));
    bowStand.add(ar);
  }
  bake(bowStand);
  const targetAnchor = part(root, 0, 0, SHOOT_Z - ROUNDS[0].distance);
  at(targetAnchor, new T.PointLight('#ffd694', 14, 9, 1.45), 0, 3.2, 2.2);

  // Ground easel stand (visible in R1 & R2)
  const easelStand = part(targetAnchor);
  for (const s of [-1, 1]) {
    box(easelStand, m.oak, s * 0.64, 1.25, -0.18, 0.14, 2.85, 0.14).rotation.z = s * 0.22;
  }
  box(easelStand, m.oak, 0, 1.25, -0.78, 0.14, 2.8, 0.14).rotation.x = 0.28;
  bake(easelStand);

  // Rope-suspended timber gantry (visible in R3 for authentic swaying target!)
  const gantry = part(targetAnchor);
  for (const s of [-1, 1]) {
    box(gantry, m.trim, s * 2.25, 2.1, 0, 0.2, 4.2, 0.2);
    box(gantry, m.oak, s * 1.85, 3.65, 0, 0.14, 0.9, 0.14).rotation.z = -s * 0.78;
  }
  box(gantry, m.trim, 0, 4.15, 0, 4.9, 0.22, 0.24);
  box(gantry, m.snow, 0, 4.3, 0, 4.95, 0.14, 0.28, 0.05);
  bake(gantry);
  gantry.visible = false;

  // Pendulum pivot at top crossbar (y = 4.05); target hangs down to y = TARGET_Y
  const pendulumPivot = part(targetAnchor, 0, 4.05, 0);
  const targetBoard = part(pendulumPivot, 0, TARGET_Y - 4.05, 0);

  const track = part(targetAnchor);
  const deer = part(easelStand, 0, 0, -0.48);
  for (const side of [-1, 1]) {
    box(track, m.oak, 0, 0.12, side * 0.38, 7, 0.13, 0.14);
    puff(deer, m.oak, side * 0.78, 1.47, 0, 0.68, 0.52, 0.32);
    box(deer, m.trim, side * 0.91, 0.78, 0, 0.18, 1.32, 0.2).rotation.z = side * 0.14;
    box(deer, m.gold, 1.61 + side * 0.16, 3.04, 0, 0.07, 0.65, 0.08).rotation.z = -side * 0.49;
    box(deer, m.gold, 1.61 + side * 0.31, 3.13, 0, 0.25, 0.07, 0.08);
  }
  box(deer, m.oak, 1.26, 2, 0, 0.45, 1.5, 0.52, 0.12).rotation.z = -0.43;
  puff(deer, m.oak, 1.65, 2.63, 0, 0.51, 0.36, 0.34);
  puff(deer, m.red, 2.09, 2.62, 0, 0.14);
  puff(deer, m.trim, 1.69, 2.71, 0.33, 0.05);
  box(deer, m.red, 1.45, 2.29, 0, 0.62, 0.21, 0.6, 0.06).rotation.z = -0.43;
  deer.name = 'deer';
  bake(deer);
  bake(track);
  const extras = [-1, 1].flatMap((side) => {
    const lantern = part(targetAnchor, side * 1.95, 1, 0);
    lamp(lantern, m, 0, 0, 0, 1.48);
    bake(lantern);
    haze(lantern, halo, 0, 0, 0.14, 2.3, 2.3, 0.85);
    const cone = part(targetAnchor, side * 2.76, 0, 0);
    for (let i = 0; i < 4; i++)
      puff(
        cone,
        i === 3 ? m.gold : m.oak,
        0,
        i * 0.136 - 0.18,
        0,
        0.31 - i * 0.04,
        0.16,
        0.28 - i * 0.04,
      );
    bake(cone);
    return [
      { obj: lantern, side, stage: 0, base: 12 },
      { obj: cone, side, stage: 1, base: 15 },
    ];
  });
  const jewel = part(targetBoard, 0, 1.43, 0);
  puff(
    jewel,
    new T.MeshStandardMaterial({ color: 0xffbf37, emissive: 0xa85f04, metalness: 0.35 }),
    0,
    0,
    0,
    0.32,
  );
  box(jewel, m.gold, 0, 0.33, 0, 0.14, 0.14, 0.14);
  haze(jewel, halo, 0, 0, 0.2, 2.1, 2.1, 0.7);
  extras.push({ obj: jewel, side: 0, stage: 2, base: 25 });
  const ribbon = mesh(
    root,
    new T.CylinderGeometry(0.012, 0.036, 1, 7),
    new T.MeshBasicMaterial({ color: 0xffda69 }),
    0,
    0,
    0,
  );
  ribbon.visible = false;
  let perfect = false,
    combo = 0,
    shatter = false;

  // Woven straw bale backing + stitched linen target face
  const strawMat = new T.MeshStandardMaterial({ color: '#c49b57', roughness: 0.94 });
  const bale = mesh(
    targetBoard,
    new T.CylinderGeometry(TARGET_RADIUS + 0.08, TARGET_RADIUS + 0.08, 0.34, 40).rotateX(PI / 2),
    strawMat,
    0,
    0,
    -0.18,
  );
  bale.castShadow = true;
  const faceMat = new T.MeshStandardMaterial({
    map: createLinenTargetFace(),
    roughness: 0.85,
  });
  mesh(targetBoard, new T.CircleGeometry(TARGET_RADIUS, 44), faceMat, 0, 0, -0.005);
  // Subtle hemp ropes connecting pendulum pivot to target in Round 3
  const ropeMat = new T.MeshStandardMaterial({ color: '#a88c62', roughness: 0.95 });
  const ropeL = mesh(
    pendulumPivot,
    new T.CylinderGeometry(0.02, 0.02, 1.35, 6),
    ropeMat,
    -0.58,
    -0.72,
    -0.15,
  );
  const ropeR = mesh(
    pendulumPivot,
    new T.CylinderGeometry(0.02, 0.02, 1.35, 6),
    ropeMat,
    0.58,
    -0.72,
    -0.15,
  );
  ropeL.rotation.z = -0.18;
  ropeR.rotation.z = 0.18;
  ropeL.visible = ropeR.visible = false;

  // Fluttering Linen Wind Pennant beside the target so players read wind visually!
  const pennantGroup = part(targetAnchor, 3.91, 0, 0.5);
  box(pennantGroup, m.oak, 0, 1.6, 0, 0.1, 3.2, 0.1);
  puff(pennantGroup, m.gold, 0, 3.24, 0, 0.08);
  const flagGeo = new T.PlaneGeometry(1.15, 0.36, 12, 2);
  flagGeo.translate(0.575, 0, 0);
  const flagMat = new T.MeshStandardMaterial({
    color: '#c43b46',
    roughness: 0.88,
    side: T.DoubleSide,
  });
  const flagMesh = new T.Mesh(flagGeo, flagMat);
  flagMesh.position.set(0.05, 2.95, 0);
  pennantGroup.add(flagMesh);
  const flagBasePos = (flagGeo.attributes.position.array as Float32Array).slice();

  // -------------------------------------------------------------------------
  // 4. Handcrafted Wooden Recurve Bow, Bowstring, Arrows & Brass Sight Pin
  // -------------------------------------------------------------------------
  const bow = new T.Group();
  for (const s of [-1, 1]) {
    const pts = [
      V(0, 0, 0),
      V(0, 0.2 * s, 0.04),
      V(0, 0.4 * s, 0.022),
      V(0, 0.62 * s, -0.135),
      V(0, 0.71 * s, -0.132),
    ];
    mesh(bow, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 22, 0.024, 8, false), m.oak, 0, 0, 0);
    const tipCap = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 8), m.gold);
    linkRod(tipCap, pts[3], pts[4], 0.028);
    bow.add(tipCap);
  }
  const gripWrap = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, 0.24, 10), m.trim);
  bow.add(gripWrap);
  bow.visible = false;
  root.add(bow);

  const stringMat = new T.MeshStandardMaterial({ color: '#ede3cf', roughness: 0.9 });
  const strings = [0, 1].map(() => {
    const r = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6), stringMat);
    r.visible = false;
    root.add(r);
    return r;
  });

  const arrows = Array.from({ length: ROUNDS.length * ARROWS_PER_ROUND }, () => {
    const ar = createArrowMesh(m.cedar, ironMat, m.red, m.snow);
    ar.visible = false;
    root.add(ar);
    return ar;
  });

  // Subtle warm brass sight ring (diegetic, low-key — NOT neon cyan!)
  const sightGroup = new T.Group();
  const brassSightMat = new T.MeshBasicMaterial({
    color: '#ffe099',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: T.DoubleSide,
  });
  sightGroup.add(new T.Mesh(new T.RingGeometry(0.11, 0.135, 36), brassSightMat));
  sightGroup.add(new T.Mesh(new T.CircleGeometry(0.025, 16), brassSightMat));
  sightGroup.visible = false;
  root.add(sightGroup);
  // A second, hollow sight follows the trajectory. It predicts where the arrow
  // will cross the board plane, leaving moving targets for the player to lead.
  const landing = part(sightGroup);
  const pip = new T.MeshBasicMaterial({
    color: 0x42ffeb,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const rim = new T.MeshBasicMaterial({
    color: 0x0e3042,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const outer = new T.Mesh(new T.RingGeometry(0.044, 0.099, 4), rim);
  const inner = new T.Mesh(new T.RingGeometry(0.054, 0.085, 4), pip);
  outer.renderOrder = 11;
  inner.renderOrder = 12;
  landing.add(outer, inner);
  const previewVelocity = V();
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const ledger: string[] = [];
  const sweetSpot = () => drawPower >= 0.85 && holdDuration <= 1;
  function launchVelocity(out: T.Vector3) {
    const ideal = sweetSpot();
    const speed = ideal ? 50 : lerp(24, 44, smooth(drawPower, 0.08, 1));
    const time = ROUNDS[roundIdx].distance / (ideal ? 50 : 44);
    out.copy(sightGroup.position).sub(bow.position);
    out.y += 0.5 * (ideal ? 6.2 : 9.81) * time * time * (ideal ? 1 : 0.82);
    return out.normalize().multiplyScalar(speed);
  }
  function predictShot() {
    landing.visible = holding && drawPower > 0.16;
    if (!landing.visible) return;
    const v = launchVelocity(previewVelocity);
    const time = (targetAnchor.position.z - bow.position.z) / v.z;
    const half = 0.5 * time * time;
    landing.position.copy(bow.position).addScaledVector(v, time).sub(sightGroup.position);
    landing.position.x += wind * 0.95 * half;
    landing.position.y -= (sweetSpot() ? 6.2 : 9.81) * half;
    landing.position.z = 0;
    landing.position.divideScalar(sightGroup.scale.x);
    pip.color.setHex(sweetSpot() ? 0xffda45 : 0x42ffeb);
  }

  // -------------------------------------------------------------------------
  // 5. State & Real Ballistic Arrow Flight (Gravity + Crosswind!)
  // -------------------------------------------------------------------------
  let mode: 'roam' | 'play' = 'roam';
  let roundIdx = 0;
  let arrowInRound = 0;
  let totalArrowsShot = 0;
  let score = 0;
  let wind = 0; // m/s lateral (+X right, -X left)
  let pendulumPhase = 0;

  const aim = V(0, TARGET_Y, SHOOT_Z - ROUNDS[0].distance);
  const ray = new T.Raycaster();
  const aimPlane = new T.Plane(V(0, 0, 1), -(SHOOT_Z - ROUNDS[0].distance));

  let holding = false;
  let drawPower = 0;
  let holdDuration = 0;

  let flying = false;
  let flightTime = 0;
  let postHitTimer = -1;
  const arrowPos = V();
  const arrowVel = V();
  let lastImpactPos = V();

  const match = ctx.matches;
  let zoom = 0;
  const rivals = Array.from({ length: 3 }, (_, i) => {
    const stand = part(root);
    const support = easelStand.clone();
    const arm = pendulumPivot.clone();
    const board = arm.children[0];
    const ropes = arm.children.slice(1);
    const beam = gantry.clone();
    stand.add(support, arm, beam);
    const otherBow = bow.clone(),
      cords = strings.map((st) => st.clone());
    const fletch = new T.MeshBasicMaterial({ color: colors[i + 1] });
    const tip = createArrowMesh(m.cedar, ironMat, fletch, m.snow);
    root.add(otherBow, ...cords, tip);
    const marks = Array.from({ length: 3 }, () => {
      const a = tip.clone();
      board.add(a);
      a.rotation.y = PI;
      return a;
    });
    return {
      stand,
      support,
      arm,
      board,
      ropes,
      beam,
      otherBow,
      cords,
      tip,
      marks,
      fletch,
      slot: 0,
      draw: 0,
      flight: false,
    };
  });
  function layout(slot: number) {
    let n = 0;
    fixtures.position.x = -lane('Archery', slot);
    for (let i = 0; i < 4; i++) {
      if (i === slot) continue;
      const r = rivals[n++];
      r.slot = i;
      r.fletch.color.set(colors[match.table?.entries.length === 2 ? i - 1 : i] ?? colors[0]);
      r.stand.position.set(lane('Archery', i) - lane('Archery', slot), 0, SHOOT_Z - 16);
      r.support.position.x = r.arm.position.x = r.arm.rotation.z = 0;
      r.draw = 0;
      r.otherBow.visible = r.tip.visible = r.beam.visible = r.flight = false;
      r.support.visible = true;
      r.support.children.forEach((o) => (o.visible = o.name !== 'deer'));
      r.board.children[0].visible = false;
      for (const o of [...r.cords, ...r.ropes, ...r.marks]) o.visible = false;
    }
  }
  function showRivals(dt: number) {
    for (const r of rivals) {
      const guest = match.rival(r.slot);
      if (!guest) {
        r.otherBow.visible = r.tip.visible = false;
        r.cords.forEach((o) => (o.visible = false));
        continue;
      }
      const { actor, entry, data } = guest;
      const [stage, x, y, power, flight, ax, ay, az] = data ?? [0, 0, TARGET_Y, 0, 0, 0, 0, 0];
      const offset = r.stand.position.x,
        t = match.time;
      const config = ROUNDS[stage];
      const z = (r.stand.position.z = SHOOT_Z - config.distance);
      r.arm.position.x = r.support.position.x =
        stage === 1 ? 1.36 * sin(1.28 * t + 0.48 * sin(t * 1.9)) : 0;
      r.arm.rotation.z = sin(t * config.pendulumFreq) * config.pendulumAmp;
      r.beam.visible = r.board.children[0].visible = stage === 2;
      r.ropes.forEach((o) => (o.visible = stage === 2));
      r.support.visible = stage !== 2;
      r.support.children.forEach((o) => {
        if (o.name === 'deer') o.visible = stage === 1;
      });
      actor.setVisible(true);
      r.draw = T.MathUtils.damp(r.draw, flight || entry.done ? 0 : power, 18, dt);
      const tail = stance(actor, dt, offset, V(offset + x, y, z), r.draw, r.otherBow, r.cords);
      actor.showName(ctx.player.root.position, ctx.camera, 8);
      r.otherBow.visible = true;
      r.cords.forEach((o) => (o.visible = true));
      r.tip.visible = !entry.done;
      if (flight) {
        const next = V(offset + ax, ay, az);
        if (r.flight) r.tip.position.lerp(next, 1 - Math.exp(-dt * 32));
        else r.tip.position.copy(next);
        r.tip.lookAt(V(offset + x, y, z));
      } else {
        const dir = r.otherBow.position.clone().sub(tail).normalize();
        r.tip.position.copy(tail).addScaledVector(dir, 0.92);
        r.tip.lookAt(r.tip.position.clone().add(dir));
      }
      r.flight = !!flight;
      r.marks.forEach((a, j) => {
        const hit = entry.hits[stage * 3 + j];
        a.visible = !!hit && Math.hypot(...hit) <= 1;
        if (a.visible) a.position.set(hit[0] * TARGET_RADIUS, hit[1] * TARGET_RADIUS, 0.015);
      });
    }
  }
  function stance(
    a: Actor,
    dt: number,
    offset: number,
    aim: T.Vector3,
    drawAmt: number,
    bow: T.Group,
    strings: T.Mesh[],
  ) {
    const pose = a.pose;
    a.play('Idle');
    a.step(dt, offset - 0.34, SHOOT_Z, PI - 0.98, 0, true, DECK_Y);
    pose.tilt('Chest', 0, -0.05, 0);
    pose.tilt('Head', -0.06, 0.82, 0);

    const grip = V(offset - 0.16, DECK_Y + 0.95, SHOOT_Z - 0.36);
    const dir = aim.clone().sub(grip).normalize();
    const nock = grip.clone().addScaledVector(dir, -(0.22 + drawAmt * 0.34));
    nock.y += 0.025;
    pose.reach(1, grip, 1);
    pose.reach(-1, nock, 1);

    bow.position.copy(pose.palm(1));
    bow.lookAt(bow.position.clone().add(dir));
    const tail = pose.palm(-1);

    strings.forEach((st, i) =>
      linkRod(st, tail, bow.localToWorld(V(0, i ? 0.71 : -0.71, -0.132)), 0.0045),
    );

    return tail;
  }
  function setupRound(idx: number) {
    roundIdx = idx;
    for (const e of extras) e.obj.visible = e.stage === idx;
    track.visible = deer.visible = idx === 1;
    arrowInRound = 0;
    const cfg = ROUNDS[idx];
    const targetZ = SHOOT_Z - cfg.distance;
    targetAnchor.position.set(0, 0, targetZ);
    aimPlane.constant = -targetZ;
    aim.set(0, TARGET_Y + 0.25, targetZ);

    // Clear previous round's arrows stuck in the target
    for (const ar of arrows) {
      if (ar.parent === targetBoard) root.add(ar);
      ar.visible = false;
    }

    // Roll natural alpine crosswind for this round
    const mag = lerp(cfg.windMin, cfg.windMax, Math.random());
    wind = match.table?.wind[idx] ?? mag * (Math.random() < 0.5 ? -1 : 1);
    if (idx === 0) wind = 0;

    const isPendulum = cfg.pendulumAmp > 0;
    easelStand.visible = !isPendulum;
    gantry.visible = isPendulum;
    ropeL.visible = ropeR.visible = isPendulum;
    pendulumPivot.rotation.z = 0;
    pendulumPhase = 0;

    ctx.note(cfg.name, 'gold');
  }

  function shootArrow() {
    if (!holding || flying || postHitTimer >= 0) return;
    holding = false;
    flying = true;
    flightTime = 0;

    const activeArrow = arrows[totalArrowsShot];
    perfect = sweetSpot();
    arrowPos.copy(bow.position);
    launchVelocity(arrowVel);
    landing.visible = false;
    activeArrow.position.copy(arrowPos);
    activeArrow.visible = true;
    ctx.audio.cue('bowshot');
  }

  function resolveHit(hitPos: T.Vector3, missedGround = false) {
    flying = false;
    postHitTimer = 0;
    lastImpactPos.copy(hitPos);
    const activeArrow = arrows[totalArrowsShot];

    ribbon.visible = false;
    if (missedGround) {
      combo = 0;
      ledger.push('×');
      if (match.playing) match.report({ x: 2, y: 2 });
      ctx.note('Short · Snowbank', 'rose');
      ctx.audio.cue('step');
      ctx.burst(hitPos, 0xdcecff, 26);
      return;
    }

    targetBoard.updateMatrixWorld(true);
    const boardWorldCenter = targetBoard.getWorldPosition(V());
    const dx = hitPos.x - boardWorldCenter.x;
    const dy = hitPos.y - boardWorldCenter.y;
    const r = Math.hypot(dx, dy);

    const extra = extras.find(
      (e) => e.obj.visible && e.obj.getWorldPosition(V()).distanceTo(hitPos) < 0.42,
    );
    const onFace = r <= TARGET_RADIUS && !extra;
    const base =
      extra?.base ?? (onFace ? clamp(10 - Math.floor((r / TARGET_RADIUS) * 10), 1, 10) : 0);
    combo = base >= 7 ? Math.min(4, combo + 1) : 0;
    const pts = Math.round(base * Math.max(1, combo) * (perfect ? 1.2 : 1));
    score += pts;
    ledger.push(!pts ? '×' : extra ? '★' : String(base));
    if (match.playing) {
      const local = targetBoard.worldToLocal(hitPos.clone());
      match.report({
        x: onFace ? local.x / TARGET_RADIUS : 2,
        y: onFace ? local.y / TARGET_RADIUS : 2,
        bonus: extra?.base,
        perfect,
      });
    }
    if (extra) {
      extra.obj.visible = activeArrow.visible = false;
      shatter = extra.obj === jewel;
      ctx.audio.cue('bell');
    }
    if (pts) {
      const name = extra
        ? ['Lantern!', 'Pine cone!', 'Golden ornament!'][roundIdx]
        : base === 10
          ? 'Bullseye!'
          : perfect
            ? 'Starlight!'
            : 'Ring ' + base;
      ctx.note(name + (combo > 1 ? ' ×' + combo : '') + '  +' + pts, base >= 7 ? 'gold' : 'mint');
      ctx.audio.cue(base >= 10 ? 'cheer' : 'targetHit');
      ctx.burst(hitPos, base >= 7 ? 0xffcb57 : 0xe3c382, base >= 10 ? 68 : 28);
      if (onFace) targetBoard.attach(activeArrow);
    } else {
      ctx.note('Wide · Miss', 'rose');
      ctx.audio.cue('step');
      ctx.burst(hitPos, 0xdcecff, 22);
    }
  }

  function startActivity() {
    mode = 'play';
    zoom = 0;
    layout(match.slot);
    score = combo = 0;
    ledger.length = 0;
    perfect = shatter = ribbon.visible = false;
    totalArrowsShot = 0;
    holding = false;
    drawPower = 0;
    holdDuration = 0;
    flying = false;
    postHitTimer = -1;
    bow.visible = sightGroup.visible = true;
    strings.forEach((s) => (s.visible = true));
    setupRound(0);
    ctx.audio.cue('bell');
  }

  function stepBack() {
    if (mode === 'roam') return;
    mode = 'roam';
    ribbon.visible = false;
    holding = false;
    flying = false;
    postHitTimer = -1;
    bow.visible = sightGroup.visible = false;
    strings.forEach((s) => (s.visible = false));
    layout(1);
    ctx.hud({ wind: null, hint: 'Step up to the rail to shoot.' });
  }

  function enter() {
    mode = 'roam';
    ribbon.visible = false;
    layout(1);
    holding = false;
    flying = false;
    postHitTimer = -1;
    bow.visible = sightGroup.visible = false;
    strings.forEach((s) => (s.visible = false));
    for (const ar of arrows) {
      if (ar.parent === targetBoard) root.add(ar);
      ar.visible = false;
    }
    roundIdx = 0;
    track.visible = deer.visible = false;
    for (const e of extras) e.obj.visible = e.stage === 0;
    targetAnchor.position.set(0, 0, SHOOT_Z - ROUNDS[0].distance);
    easelStand.visible = true;
    gantry.visible = ropeL.visible = ropeR.visible = false;
    pendulumPivot.rotation.z = 0;
    wind = 0.6;

    pendulumPivot.position.x = easelStand.position.x = 0;
  }
  function leave() {
    mode = 'roam';
    ribbon.visible = false;
    holding = false;
    flying = false;
    bow.visible = sightGroup.visible = false;
    strings.forEach((s) => (s.visible = false));
  }

  const touch = matchMedia('(pointer:coarse)').matches;
  const aimHint = touch
    ? 'Drag to aim · Hold to draw'
    : 'Mouse or arrows to aim · Hold click or Space to draw';

  return {
    sport: 'Archery',
    title: 'Pinewood Archery',
    root,
    enter,
    leave,
    isPlaying: () => mode === 'play',
    stepBack,
    startActivity,
    press() {
      if (mode === 'play' && !flying && postHitTimer < 0) {
        if (holding || match.self?.done) return;
        ctx.audio.cue('creak');
        holding = true;
        holdDuration = 0;
      }
    },
    release() {
      if (mode === 'play' && holding) shootArrow();
    },
    jump() {
      // No jump on archery rail
    },
    onClickWorld(raycaster: T.Raycaster) {
      if (mode === 'roam' && raycaster.intersectObject(bowStand, true).length > 0) return 'start';
      return null;
    },
    update(dt: number, elapsed: number, input: VenueInput) {
      const a = ctx.player;
      // Animate cloth wind pennant in the live alpine wind!
      const windMag = Math.abs(wind);
      const windSign = wind >= 0 ? 1 : -1;
      flagMesh.rotation.y = windSign > 0 ? 0 : PI;
      const fp = flagGeo.attributes.position;
      for (let i = 0; i < fp.count; i++) {
        const bx = flagBasePos[i * 3];
        const by = flagBasePos[i * 3 + 1];
        const u = bx / 1.15;
        const droop = (1 - clamp(windMag / 2.2, 0, 1)) * 0.36 * u * u;
        const wave = sin(elapsed * (4.5 + windMag * 3.1) - u * 5.2) * (0.04 + windMag * 0.035) * u;
        fp.setXYZ(i, bx * (0.65 + 0.35 * clamp(windMag / 1.5, 0, 1)), by - droop, wave);
      }
      fp.needsUpdate = true;
      flagGeo.computeVertexNormals();

      showRivals(dt);
      // Update Round 3 physical rope-pendulum sway
      const cfg = ROUNDS[roundIdx];
      const t = match.playing ? match.time : elapsed;
      const drift = roundIdx === 1 ? 1.36 * sin(1.28 * t + 0.48 * sin(t * 1.9)) : 0;
      pendulumPivot.position.x = easelStand.position.x = drift;
      for (const { obj, side, stage } of extras) {
        if (!obj.visible) continue;
        if (stage === 0) {
          obj.position.y = 0.55 + ((t * 0.62 + (side + 1) * 0.83) % 3.3);
          obj.position.x = side * 1.98 + 0.18 * sin(t * 1.7);
        } else if (stage === 1)
          obj.position.y = -0.52 + 1.41 * smooth(sin(t * 2 + side * 1.6), -0.65, 0.29);
      }
      if (mode === 'play' && cfg.pendulumAmp > 0) {
        pendulumPhase = match.playing
          ? match.time * cfg.pendulumFreq
          : pendulumPhase + dt * cfg.pendulumFreq;
        pendulumPivot.rotation.z = sin(pendulumPhase) * cfg.pendulumAmp;
      } else {
        pendulumPivot.rotation.z = 0;
      }

      if (mode === 'roam') return;
      // Active 3-Round Forest Archery
      const targetZ = SHOOT_Z - cfg.distance;
      const narrow = ctx.camera.aspect < 0.85;

      // Keep the shooting line in view until the draw, then settle behind the bow.
      const fov = narrow ? 65 : 51;
      const row = match.playing ? lineup(match, ctx.camera.aspect, fov) : { x: 0, y: 0, z: 0 };
      const line = match.self?.done ? 1 : match.playing ? 1 - smooth(drawPower, 0, 0.88) : 0;
      const blend = match.self?.done
        ? 0
        : flying
          ? smooth(flightTime / (cfg.distance / 45), 0.25, 1)
          : postHitTimer >= 0
            ? 1
            : 0;
      zoom = T.MathUtils.damp(zoom, blend, blend > zoom ? 15 : 10, dt);
      const zoomBlend = reduced.matches ? 0 : zoom;
      const restEye = V(lerp(0.82, row.x, line), lerp(1.92, row.y, line), lerp(3.45, row.z, line));
      const restFocus = V(row.x * line, 1.78, lerp(targetZ, -8, line));
      const hitEye = V(
        clamp(lastImpactPos.x * 0.35 + 1.55, -2.5, 3.2),
        TARGET_Y + 0.38,
        targetZ + 5.6,
      );
      const hitFocus = V(
        clamp(lastImpactPos.x, -2.8, 2.8),
        clamp(lastImpactPos.y, 0.7, 3.5),
        targetZ,
      );

      ctx.view(
        restEye.clone().lerp(hitEye, zoomBlend),
        restFocus.clone().lerp(hitFocus, zoomBlend),
        lerp(lerp((narrow ? 45 : 34) - drawPower * 9, fov, line), shatter ? 19 : 30, zoomBlend),
      );

      if (match.playing)
        match.sample([
          roundIdx,
          aim.x,
          aim.y,
          drawPower,
          Number(flying),
          arrowPos.x,
          arrowPos.y,
          arrowPos.z,
        ]);
      if (match.self?.done) {
        sightGroup.visible = false;
        ctx.hud({ badge: '9 arrows', primary: match.self.score + ' pts' });
        return;
      }
      if (!flying && postHitTimer < 0) {
        if (holding) {
          drawPower = Math.min(1, drawPower + dt * 1.15);
          holdDuration += dt;
        } else {
          drawPower = Math.max(0, drawPower - dt * 3.5);
        }

        if (input.pointer) {
          ray.setFromCamera(input.pointer, ctx.camera);
          ray.ray.intersectPlane(aimPlane, aim);
        }
        const finesse = holding ? lerp(1, 0.38, drawPower) : 1;
        aim.x = clamp(aim.x + input.axes.x * dt * 3.8 * finesse, -3.4, 3.4);
        aim.y = clamp(aim.y - input.axes.y * dt * 3.2 * finesse, 0.35, 4.4);
        aim.z = targetZ;

        // Subtle organic breath/muscle sway (steadies near full draw, gently trembles if over-held > 1s)
        const sweet = drawPower >= 0.85 && holdDuration <= 1;
        brassSightMat.color.setHex(sweet ? 0xffc21f : 0xfff8df);
        brassSightMat.opacity = sweet ? 1 : 0.76;
        const fatigue = Math.min(0.34, Math.max(0, holdDuration - 1) * 0.16);
        const breath = (0.025 + fatigue) * (1 - drawPower * 0.45);
        sightGroup.position.set(
          aim.x + sin(elapsed * 2.1) * breath + sin(elapsed * 22) * fatigue * 0.44,
          aim.y + cos(elapsed * 1.65) * breath,
          targetZ + 0.14,
        );
        sightGroup.scale.setScalar(lerp(1.2, 0.85, drawPower) * (cfg.distance / 18));
      }

      const drawAmt =
        !flying && postHitTimer < 0 ? drawPower : drawPower * (1 - smooth(flightTime, 0, 0.12));
      const tail = stance(a, dt, 0, aim, drawAmt, bow, strings);
      predictShot();
      const shaftDir = bow.position.clone().sub(tail).normalize();
      const activeArrow = arrows[totalArrowsShot];
      if (!flying && postHitTimer < 0 && activeArrow) {
        activeArrow.visible = true;
        activeArrow.position.copy(tail).addScaledVector(shaftDir, 0.92);
        activeArrow.lookAt(activeArrow.position.clone().add(shaftDir));
      } else if (flying && activeArrow) {
        const finale = roundIdx === 2 && arrowPos.distanceTo(jewel.getWorldPosition(V())) < 1.7;
        const flightDt = dt * (finale ? 0.21 : 1);
        flightTime += flightDt;
        // Real 3D arrow ballistic integration with alpine crosswind!
        const substeps = 4;
        const sdt = flightDt / substeps;
        for (let s = 0; s < substeps; s++) {
          const prevZ = arrowPos.z;
          arrowVel.x += wind * 0.95 * sdt;
          arrowVel.y -= (perfect ? 6.2 : 9.81) * sdt;
          arrowPos.addScaledVector(arrowVel, sdt);
          if (arrowPos.y <= 0.04) {
            arrowPos.y = 0.04;
            activeArrow.position.copy(arrowPos);
            activeArrow.lookAt(arrowPos.clone().add(arrowVel));
            resolveHit(arrowPos, true);
            break;
          }
          if (prevZ >= targetZ && arrowPos.z <= targetZ) {
            const frac = (prevZ - targetZ) / Math.max(0.0001, prevZ - arrowPos.z);
            const hitPt = V(
              lerp(arrowPos.x - arrowVel.x * sdt, arrowPos.x, frac),
              lerp(arrowPos.y - arrowVel.y * sdt, arrowPos.y, frac),
              targetZ,
            );
            activeArrow.position.copy(hitPt);
            activeArrow.lookAt(hitPt.clone().add(arrowVel));
            resolveHit(hitPt, false);
            break;
          }
        }
        if (flying) {
          activeArrow.position.copy(arrowPos);
          activeArrow.lookAt(arrowPos.clone().add(arrowVel));
          lastImpactPos.copy(arrowPos);
          ribbon.visible = perfect;
          if (perfect)
            linkRod(
              ribbon,
              arrowPos,
              arrowPos.clone().addScaledVector(arrowVel, -Math.min(0.075, flightTime)),
              1,
            );
        }
      } else if (postHitTimer >= 0) {
        postHitTimer += dt;
        if (postHitTimer > (shatter ? 0.87 : 0.55) && !match.paused) {
          postHitTimer = -1;
          shatter = false;
          drawPower = 0;
          holdDuration = 0;
          arrowInRound++;
          totalArrowsShot++;
          if (arrowInRound >= ARROWS_PER_ROUND) {
            if (roundIdx + 1 < ROUNDS.length) {
              setupRound(roundIdx + 1);
            } else {
              // All 3 rounds completed!
              mode = 'roam';
              ribbon.visible = false;
              bow.visible = sightGroup.visible = false;
              strings.forEach((s) => (s.visible = false));

              ctx.finish(score, `${score} points`, '3 stages · 9 arrows');
              return;
            }
          }
        }
      }

      sightGroup.visible = !flying && postHitTimer < 0;
      ctx.hud({
        badge: `Round ${roundIdx + 1}/3 · Arrow ${arrowInRound + 1}/${ARROWS_PER_ROUND}`,
        primary: `${score} pts`,
        secondary: combo > 1 ? 'Combo ×' + combo : cfg.name,
        tactics: holding
          ? '◇ Landing point · Lead moving targets'
          : ledger.length
            ? ledger.join('  ·  ') + (combo > 0 ? '   ×' + combo : '')
            : 'Hit 7 or higher to chain shots',
        sweet: holding && sweetSpot(),
        wind: { speed: Math.abs(wind), dir: wind >= 0 ? 1 : -1 },
        hint:
          flying || postHitTimer >= 0
            ? ''
            : holding
              ? drawPower >= 0.85
                ? holdDuration <= 1
                  ? 'Release · Starlight!'
                  : 'Release to shoot'
                : 'Drawing bow…'
              : aimHint,
        power: !flying && postHitTimer < 0 ? drawPower : undefined,
      });
    },
    getStatus() {
      return {
        sport: 'Archery',
        mode,
        combo,
        perfect,
        round: roundIdx + 1,
        arrow: arrowInRound + 1,
        ledger,
        canShoot: !flying && postHitTimer < 0,
        drawPower,
        score,
        wind: Number(wind.toFixed(2)),
        player: ctx.player.root.position.toArray(),
      };
    },
  };
}
