import { computeBowlingScore } from '../../../server/bowling.mjs';
import * as T from 'three';
import * as C from 'cannon-es';
import { at, bake, box, mesh, palette, part } from '../../world/timber';
import { lineup } from './matches';
import { lane } from '../../../server/park.mjs';
import { contact } from '../yard';
import type { Actor } from '../cast';
import type { Venue, VenueContext, VenueInput } from './events';
import { V, PI, sin, cos, clamp, lerp, smooth, makeCanvasTexture } from './worldKit';

const DECK = 0.12;
const FOUL_Z = -0.2;
const HEAD_PIN_Z = -16.6;
const BALL_R = 0.195;
const LANE_HALF_W = 1.24;
const TOTAL_ROUNDS = 5;

// Standard 10-pin equilateral triangle rack centered at x = 0
const PIN_RACK: Array<[number, number]> = Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, i): [number, number] => [
    (i - row / 2) * 0.48,
    HEAD_PIN_Z - row * 0.45,
  ]),
).flat();

const PIN_PROFILE: Array<[number, number]> = [
  [0, 0],
  [0.088, 0],
  [0.112, 0.02],
  [0.145, 0.13],
  [0.15, 0.2],
  [0.118, 0.31],
  [0.06, 0.46],
  [0.06, 0.53],
  [0.078, 0.57],
  [0.082, 0.63],
  [0.065, 0.67],
  [0.032, 0.7],
  [0, 0.705],
];

const pinGeo = new T.LatheGeometry(
  PIN_PROFILE.map(([x, y]) => new T.Vector2(x, y - 0.26)),
  20,
);
const stripeGeo = new T.CylinderGeometry(0.066, 0.066, 0.032, 16);

interface FrameState {
  rolls: number[];
}

function createMapleLaneMaterial() {
  const mat = new T.MeshStandardMaterial({
    color: '#c9884c',
    roughness: 0.24,
    metalness: 0.04,
  });
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vLanePos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLanePos = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    s.fragmentShader =
      'varying vec3 vLanePos;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float board = vLanePos.x * 11.5;
        float id = floor(board);
        float n = fract(sin(id * 37.2) * 437.5);
        float grain = sin(board * 14.0 + sin(vLanePos.z * 1.4 + n * 4.0)) * 0.032;
        float seam = smoothstep(0.92, 0.99, fract(board)) * 0.16;
        float oilSheen = exp(-pow(vLanePos.x * 0.72, 2.0)) * 0.07;
        diffuseColor.rgb *= (0.86 + 0.18 * n + grain - seam + oilSheen);
        vec3 refl = reflect(normalize(vLanePos - cameraPosition), vec3(0.0, 1.0, 0.0));
        vec3 lampHit = vLanePos + refl * 3.8 / max(0.05, refl.y);
        float lampGlow = exp(-pow(lampHit.x * 0.45, 2.0)) * (0.5 + 0.5 * cos(lampHit.z * 1.15));
        diffuseColor.rgb += vec3(0.52, 0.34, 0.15) * lampGlow * 0.22;
        `,
      );
  };
  return mat;
}

export function createBowlingVenue(ctx: VenueContext): Venue {
  const root = new T.Group();
  root.name = 'Maple Lanes';
  const m = palette(ctx.world);
  const shadowTex = ctx.shadowMap;
  const shell = part(root);
  // Each maple lane has its own approach, ball return and raised pin deck.
  // Handcrafted oak ball return rack on right side of the foul line (clickable to start!)
  const ballRack = part(root, 2.2, 0, 0.5);
  box(ballRack, m.trim, 0, 0.42, 0, 0.66, 0.1, 1.85, 0.025);
  for (const rz of [-0.72, 0.72]) box(ballRack, m.oak, 0, 0.21, rz, 0.58, 0.42, 0.14);
  const rackColors = [0xeb4d29, 0x55bde7, 0x754838];
  rackColors.forEach((col, i) => {
    const b = mesh(
      ballRack,
      new T.SphereGeometry(BALL_R, 18, 14),
      new T.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.18 }),
      0,
      0.47 + BALL_R,
      -0.62 + i * 0.42,
    );
    b.userData.ball = i;
    b.castShadow = true;
  });

  // -------------------------------------------------------------------------
  // 2. Oiled Maple Lane, Recessed Timber Gutters & Pin Deck Pit
  // -------------------------------------------------------------------------
  const mapleMat = createMapleLaneMaterial();
  const laneLen = 21.8;
  const laneMidZ = -8.4;
  const laneMesh = mesh(
    shell,
    new T.BoxGeometry(LANE_HALF_W * 2, DECK, laneLen),
    mapleMat,
    0,
    DECK / 2,
    laneMidZ,
  );
  laneMesh.receiveShadow = true;

  // Recessed dark timber gutters & warm beveled oak lane curbs (ZERO neon strips!)
  for (const s of [-1, 1]) {
    // Gutter trough
    box(shell, m.trim, s * (LANE_HALF_W + 0.22), 0.025, laneMidZ, 0.44, 0.05, laneLen, 0.01);
    // Raised oak curb rail
    box(shell, m.oak, s * (LANE_HALF_W + 0.54), 0.18, laneMidZ, 0.22, 0.36, laneLen + 0.3, 0.04);
    box(shell, m.cedar, s * (LANE_HALF_W + 0.54), 0.37, laneMidZ, 0.26, 0.05, laneLen + 0.32, 0.02);
  }
  // Subtle dark walnut foul line & inlaid brass aiming chevrons flush with the maple deck
  box(shell, m.trim, 0, DECK + 0.004, FOUL_Z, LANE_HALF_W * 2, 0.01, 0.08, 0.002);
  for (let i = -3; i <= 3; i++) {
    const chev = box(
      shell,
      m.gold,
      i * 0.28,
      DECK + 0.004,
      -4.2 + Math.abs(i) * 0.28,
      0.065,
      0.008,
      0.16,
      0.002,
    );
    chev.rotation.y = 0;
  }

  // Timber pin-pit housing & warm pin spotlight at the far end
  box(shell, m.trim, 0, 1.65, -19.2, 4.2, 3.3, 0.38, 0.04);
  box(shell, m.oak, 0, 2.35, -17.9, 4.1, 0.24, 2.7, 0.04);
  for (const s of [-1, 1]) {
    box(shell, m.oak, s * 1.98, 1.2, -18.0, 0.24, 2.4, 2.6, 0.03);
  }
  const pinSpot = at(root, new T.PointLight('#ffe0a6', 18, 8, 1.4), 0, 2.1, -17.1);
  pinSpot.castShadow = false;

  // Dynamic wooden-framed Chalkboard Scoreboard hanging above the pin deck!
  const boardTex = makeCanvasTexture(1024, 256, () => {});
  const boardMat = new T.MeshStandardMaterial({ map: boardTex.tex, roughness: 0.82 });
  box(shell, m.trim, 0, 3.38, -17.7, 4.42, 1.18, 0.14, 0.03);
  mesh(root, new T.PlaneGeometry(4.2, 1.0), boardMat, 0, 3.38, -17.61);

  box(shell, m.snow, 0, 4.05, -17.7, 4.48, 0.18, 0.58);
  bake(shell);

  // -------------------------------------------------------------------------
  // 3. Chalk Aim Guide (subtle natural chalk marks on the wood lane, not neon!)
  // -------------------------------------------------------------------------
  const aimGroup = part(root);
  const chalkMat = new T.MeshBasicMaterial({
    color: '#f5e8cc',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const dots = new T.InstancedMesh(new T.CircleGeometry(0.045, 12).rotateX(-PI / 2), chalkMat, 23);
  dots.frustumCulled = false;
  aimGroup.add(dots);
  const stamp = new T.Matrix4();
  const rackUI = document.getElementById('vRack')!;
  const marker = rackUI.querySelector('i')!;
  const leftPins = rackUI.querySelector('b')!;
  const discs = PIN_RACK.map(([x, z]) => {
    const pin = document.createElement('span');
    pin.style.left = 50 + x * 39 + '%';
    pin.style.top = 12 + (z - HEAD_PIN_Z + 1.35) * 50 + '%';
    rackUI.firstElementChild!.append(pin);
    return pin;
  });
  let lastPreview = '';
  function preview() {
    const curl = hookStrength();
    const signature = stanceX + '|' + aimAngle + '|' + curl + '|' + standingBeforeRoll;
    if (lastPreview === signature) return;
    lastPreview = signature;
    const side = Math.tan(aimAngle);
    const predict = (d: number) => side * d + curl * (Math.max(0, d - 7.3) / 9.1) ** 2;
    const x = stanceX + predict(FOUL_Z - HEAD_PIN_Z);
    const danger = Math.abs(x) > LANE_HALF_W;
    const linedUp = standingBeforeRoll === 10 && pocket(x);
    marker.classList.toggle('pocket', linedUp);
    chalkMat.color.setHex(danger ? 0xff6659 : linedUp ? 0xffc12c : 0xb1faff);
    marker.style.left = 50 + clamp(x, -1.2, 1.2) * 39 + '%';
    marker.classList.toggle('danger', danger);
    for (let j = 0; j < dots.count; j++) {
      const d = (j + 1) * 0.69;
      dots.setMatrixAt(j, stamp.makeTranslation(predict(d), DECK + 0.015, -d));
    }
    dots.instanceMatrix.needsUpdate = true;
    arrow.position.x = side * 3.2;
    arrow.rotation.y = -aimAngle;
  }
  function updatePins() {
    let count = 0;
    pins.forEach((p, i) => {
      const standing = p.standing && p.body.quaternion.vmult(up).y > 0.78;
      discs[i].classList.toggle('down', !standing);
      if (standing) count++;
    });
    const text = count + ' left';
    if (leftPins.textContent !== text) leftPins.textContent = text;
  }
  const up = new C.Vec3(0, 1, 0);
  const arrow = mesh(
    aimGroup,
    new T.ConeGeometry(0.16, 0.46, 3).rotateX(-PI / 2),
    chalkMat,
    0,
    DECK + 0.019,
    -3.2,
  );
  arrow.scale.y = 0.06;
  aimGroup.visible = false;

  // -------------------------------------------------------------------------
  // 4. Cannon-ES Physics: 10 Turned Maple Pins + Heavy Hardwood Bowling Ball
  // -------------------------------------------------------------------------
  const world = new C.World({ gravity: new C.Vec3(0, -9.81, 0), allowSleep: true });
  world.defaultContactMaterial.friction = 0.2;
  world.defaultContactMaterial.restitution = 0.24;

  const groundBody = new C.Body({ shape: new C.Plane() });
  groundBody.quaternion.setFromEuler(-PI / 2, 0, 0);
  groundBody.position.y = DECK;
  world.addBody(groundBody);

  // Back wall stop behind the pin pit
  const backStop = new C.Body({ shape: new C.Box(new C.Vec3(3, 2, 0.2)) });
  backStop.position.set(0, 1, -19.0);
  world.addBody(backStop);

  const pinMat = new T.MeshStandardMaterial({ color: '#f7efe0', roughness: 0.32 });
  const pinStripeMat = new T.MeshStandardMaterial({ color: '#b52a38', roughness: 0.42 });

  const pins = PIN_RACK.map(([x, z]) => {
    const body = new C.Body({
      mass: 1.0,
      angularDamping: 0.22,
      linearDamping: 0.2,
      sleepTimeLimit: 0.35,
    });
    body.addShape(new C.Cylinder(0.115, 0.1, 0.18, 12), new C.Vec3(0, -0.17, 0));
    body.addShape(new C.Sphere(0.148), new C.Vec3(0, -0.055, 0));
    body.addShape(new C.Sphere(0.084), new C.Vec3(0, 0.125, 0));
    body.addShape(new C.Sphere(0.082), new C.Vec3(0, 0.35, 0));

    const model = mesh(root, pinGeo, pinMat, x, DECK + 0.26, z);
    model.castShadow = true;
    for (const h of [0.19, 0.255]) {
      const st = new T.Mesh(stripeGeo, pinStripeMat);
      st.position.y = h;
      model.add(st);
    }
    const shade = at(root, contact(shadowTex, 0.65, 0.65, 0.68), x, DECK + 0.01, z);
    return { body, model, shade, x, z, standing: true };
  });

  const ballMat = new T.MeshStandardMaterial({
    color: '#1b5a58',
    roughness: 0.16,
    metalness: 0.22,
  });
  const ballMesh = mesh(
    root,
    new T.SphereGeometry(BALL_R, 24, 18),
    ballMat,
    0,
    DECK + BALL_R,
    FOUL_Z,
  );
  ballMesh.castShadow = true;
  for (const [fx, fy] of [
    [-0.038, 0.048],
    [0.038, 0.048],
    [0, -0.04],
  ]) {
    mesh(
      ballMesh,
      new T.SphereGeometry(0.022, 10, 8),
      new T.MeshStandardMaterial({ color: '#09151c', roughness: 0.9 }),
      fx,
      fy,
      BALL_R - 0.014,
    );
  }
  const ballShade = at(root, contact(shadowTex, 0.78, 0.78, 0.72), 0, DECK + 0.012, FOUL_Z);

  const ballBody = new C.Body({
    shape: new C.Sphere(BALL_R),
    mass: 6.2,
    linearDamping: 0.035,
    angularDamping: 0.05,
  });
  ballBody.linearFactor.y = 0;

  const goldPin = new T.MeshStandardMaterial({
    color: 0xffb52d,
    metalness: 0.48,
    roughness: 0.23,
    emissive: 0x954700,
  });
  const names = ['Ember Fastball', 'Frost Spinner', 'Ironwood Crusher'];
  let beat = 0,
    selection = 0,
    hook = 0,
    perfect = false,
    impact = -1,
    settled = 0,
    tallyTime = 0,
    bonus = 0,
    golden = false,
    streak = 0,
    dragStart: number | undefined;
  // Hand-planed maple lanes pull differently on the dry back half.
  // Identical frame patterns for every competitor, with the net curve
  // visible on both the lane and the pin map before release.
  const drift = () => [0, 0.34, -0.46, 0.56, -0.64][roundIdx];
  const hookStrength = (index = selection) => drift() + [0.21, 1.22, 0.55][index] * hook;
  const pocket = (x: number) => Math.abs(Math.abs(x) - 0.15) < 0.115;
  const goldRound = () =>
    [2, 4].includes(roundIdx) && bonus < (roundIdx === 2 ? 15 : 30) && !golden;
  function choose(i: number) {
    selection = i;
    ballMat.color.setHex(rackColors[i]);
    document
      .querySelectorAll('#vBalls button')
      .forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  }
  let firstHit = false;
  ballBody.addEventListener('collide', (e: { body: C.Body }) => {
    if (!firstHit && e.body !== groundBody && e.body !== backStop) {
      firstHit = true;
      impact = rollTime;
      if (perfect) {
        e.body.velocity.z -= 3;
        e.body.angularVelocity.x -= 6;
      }
      const throughPocket = standingBeforeRoll === 10 && pocket(ballBody.position.x);
      if (throughPocket) ctx.note('Pocket hit!', 'mint');
      if ((perfect && throughPocket) || (selection === 2 && Math.abs(ballBody.position.x) < 0.36))
        for (const p of pins)
          if (p.standing && Math.abs(p.body.position.x - ballBody.position.x) < 0.77) {
            p.body.velocity.x += Math.sign(p.x || 0.1) * 1.56;
            p.body.velocity.z -= 2.15;
          }
      ctx.audio.cue('pinHit');
      ctx.burst(ballMesh.position, 0xffcc68, 42);
    }
  });

  // -------------------------------------------------------------------------
  // 5. Game State & Chalkboard Renderer
  // -------------------------------------------------------------------------
  let mode: 'roam' | 'play' = 'roam';
  let frames: FrameState[] = [];
  let roundIdx = 0; // 0..TOTAL_ROUNDS-1
  let rollInRound = 0;
  let standingBeforeRoll = 10;
  let stanceX = 0;
  let aimAngle = 0;
  let spinBias = 0;
  let charge = 0;
  let power = 0.25;
  let holding = false;
  let rollTime = -1;
  let tallied = false;
  let inGutter = false;
  const match = ctx.matches;
  function sendLane() {
    if (!match.playing) return;
    const data = [
      stanceX,
      aimAngle,
      charge,
      power,
      rollTime,
      ...ballMesh.position.toArray(),
      Number(ballMesh.visible),
    ];
    for (const p of pins)
      data.push(
        Number(p.model.visible),
        ...p.model.position.toArray(),
        ...p.model.quaternion.toArray(),
      );
    data.push(selection, hook, beat, Number(perfect), streak);
    match.sample(data);
  }
  // Only the owner simulates a rack. Render all of the other racks and balls
  // from their actual snapshots, relative to the local player's lane.
  const others = Array.from({ length: 3 }, () => {
    const group = part(root);
    group.add(shell.clone(), ballRack.clone());
    const ball = ballMesh.clone();
    ball.material = ballMat.clone();
    const shade = ballShade.clone();
    group.add(ball, shade);
    const rack = pins.map((p) => {
      const model = p.model.clone(),
        shadow = p.shade.clone();
      group.add(model, shadow);
      return { model, shadow };
    });
    const score = makeCanvasTexture(512, 120, () => {});
    mesh(
      group,
      new T.PlaneGeometry(4.18, 0.99),
      new T.MeshBasicMaterial({ map: score.tex }),
      0,
      3.38,
      -17.61,
    );
    return { group, ball, shade, rack, score, slot: 0, last: '', roll: -1 };
  });
  function layout(slot: number) {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      if (i === slot) continue;
      const r = others[n++];
      r.slot = i;
      r.group.position.x = lane('Bowling', i) - lane('Bowling', slot);
      r.ball.visible = r.shade.visible = false;
      r.last = '';
      r.roll = -1;
      r.rack.forEach(({ model, shadow }, j) => {
        model.visible = shadow.visible = true;
        model.position.set(pins[j].x, DECK + 0.26, pins[j].z);
        model.quaternion.identity();
        shadow.position.set(pins[j].x, DECK + 0.01, pins[j].z);
      });
    }
    displayRivals(0, false);
  }
  const point = V(),
    rotation = new T.Quaternion();
  function displayRivals(dt: number, playing = true) {
    for (const r of others) {
      const guest = playing ? match.rival(r.slot) : undefined;
      const title = guest
        ? guest.entry.name + '   ·   ' + guest.entry.score
        : 'LANE  0' + (r.slot + 1);
      if (title !== r.last) {
        r.last = title;
        const c = r.score.ctx;
        c.fillStyle = '#183747';
        c.fillRect(0, 0, 512, 120);
        c.fillStyle = '#ffe1a0';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '600 51px Fredoka, sans-serif';
        c.fillText(title, 256, 62, 485);
        r.score.tex.needsUpdate = true;
      }
      if (!guest) {
        r.ball.visible = r.shade.visible = false;
        continue;
      }
      const { actor, entry, data } = guest;
      const roll = data?.[4] ?? -1;
      const x = r.group.position.x;
      const weight = roll < r.roll ? 1 : 1 - Math.exp(-26 * dt);
      r.roll = roll;
      actor.setVisible(true);
      stance(actor, dt, x + (data?.[0] ?? 0), data?.[2] ?? 0, roll);
      actor.showName(ctx.player.root.position, ctx.camera, 7);
      if (!data) {
        r.ball.visible = r.shade.visible = !entry.done;
        r.ball.position.copy(actor.pose.palm(-1));
        r.ball.position.x -= x;
        r.ball.position.y -= 0.12;
        r.shade.position.set(r.ball.position.x, DECK + 0.01, r.ball.position.z);
        continue;
      }
      r.ball.visible = r.shade.visible = !!data[8] && !entry.done;
      (r.ball.material as T.MeshStandardMaterial).color.setHex(rackColors[data[89] ?? 0]);
      r.ball.position.lerp(point.fromArray(data, 5), weight);
      r.shade.position.set(r.ball.position.x, DECK + 0.01, r.ball.position.z);
      r.rack.forEach(({ model, shadow }, i) => {
        const j = 9 + i * 8;
        model.visible = shadow.visible = !!data[j];
        model.position.lerp(point.fromArray(data, j + 1), weight);
        model.quaternion.slerp(rotation.fromArray(data, j + 4).normalize(), weight);
        shadow.position.set(model.position.x, DECK + 0.012, model.position.z);
        model.material =
          i === 0 && [3, 5].includes(entry.frame) && !entry.goldFrames?.includes(entry.frame)
            ? goldPin
            : pinMat;
      });
    }
  }

  function drawChalkboard() {
    const { ctx: c, tex } = boardTex;
    c.fillStyle = '#1b2626';
    c.fillRect(0, 0, 1024, 256);
    c.strokeStyle = '#d2a665';
    c.lineWidth = 6;
    c.strokeRect(8, 8, 1008, 240);

    const { frameTotals, total } = computeBowlingScore(frames);

    // Header
    c.fillStyle = '#f2deb4';
    c.font = '600 28px Fredoka, Nunito, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('VILLAGE BOWLING  ·  5 ROUNDS', 30, 38);

    const best = ctx.getLeaderboards().Bowling[0];
    if (best) {
      c.textAlign = 'right';
      c.fillStyle = '#a8d6c2';
      c.font = '700 22px Nunito, sans-serif';
      c.fillText(`Record: ${best.name} (${best.score})`, 992, 38);
    }

    // 5 round boxes + Total box
    const colW = 148;
    const startX = 28;
    const topY = 72;
    const boxH = 158;

    for (let i = 0; i < TOTAL_ROUNDS; i++) {
      const bx = startX + i * colW;
      const isCurrent = mode === 'play' && i === roundIdx;
      c.fillStyle = isCurrent ? 'rgba(255, 214, 128, 0.14)' : 'rgba(255, 255, 255, 0.03)';
      c.fillRect(bx, topY, colW - 8, boxH);
      c.strokeStyle = isCurrent ? '#ffd57a' : 'rgba(240, 224, 190, 0.28)';
      c.lineWidth = isCurrent ? 3 : 2;
      c.strokeRect(bx, topY, colW - 8, boxH);

      c.fillStyle = '#c5d4d0';
      c.font = '700 20px Nunito, sans-serif';
      c.textAlign = 'center';
      c.fillText(`R${i + 1}`, bx + (colW - 8) / 2, topY + 22);

      const f = frames[i];
      if (f && f.rolls.length > 0) {
        const marks: string[] = [];
        if (i < TOTAL_ROUNDS - 1) {
          if (f.rolls[0] === 10) {
            marks.push('X');
          } else {
            marks.push(f.rolls[0] === 0 ? '-' : String(f.rolls[0]));
            if (f.rolls.length >= 2) {
              marks.push(
                f.rolls[0] + f.rolls[1] === 10 ? '/' : f.rolls[1] === 0 ? '-' : String(f.rolls[1]),
              );
            }
          }
        } else {
          for (let r = 0; r < f.rolls.length; r++) {
            const v = f.rolls[r];
            if (v === 10) marks.push('X');
            else if (r === 1 && f.rolls[0] < 10 && f.rolls[0] + v === 10) marks.push('/');
            else if (r === 2 && f.rolls[1] < 10 && f.rolls[1] + v === 10 && f.rolls[0] === 10)
              marks.push('/');
            else marks.push(v === 0 ? '-' : String(v));
          }
        }
        c.fillStyle = '#fff5dc';
        c.font = '700 32px Fredoka, sans-serif';
        c.fillText(marks.join('  '), bx + (colW - 8) / 2, topY + 72);
      }

      if (frameTotals[i] !== null) {
        c.fillStyle = '#ffd67c';
        c.font = '600 36px Fredoka, sans-serif';
        c.fillText(String(frameTotals[i]), bx + (colW - 8) / 2, topY + 126);
      }
    }

    // Total box
    const tx = startX + TOTAL_ROUNDS * colW;
    const tw = 228;
    c.fillStyle = 'rgba(255, 206, 110, 0.12)';
    c.fillRect(tx, topY, tw, boxH);
    c.strokeStyle = '#ffd57a';
    c.lineWidth = 3;
    c.strokeRect(tx, topY, tw, boxH);
    c.fillStyle = '#ffd57a';
    c.font = '700 22px Nunito, sans-serif';
    c.textAlign = 'center';
    c.fillText('TOTAL', tx + tw / 2, topY + 26);
    c.fillStyle = '#fff7e0';
    c.font = '600 66px Fredoka, sans-serif';
    c.fillText(String(total + bonus), tx + tw / 2, topY + 104);

    tex.needsUpdate = true;
  }

  function syncPins() {
    for (const p of pins) {
      const visible = p.standing && Math.abs(p.body.position.x) < 2.15 && p.body.position.z > -19.2;
      p.model.visible = p.shade.visible = visible;
      if (!visible) continue;
      p.model.position.copy(p.body.position as unknown as T.Vector3);
      p.model.quaternion.copy(p.body.quaternion as unknown as T.Quaternion);
      p.shade.position.set(p.body.position.x, DECK + 0.012, p.body.position.z);
    }
  }

  function resetRack(fresh: boolean) {
    world.removeBody(ballBody);
    beat = 0;
    hook = 0;
    aimAngle = 0;
    impact = -1;
    settled = 0;
    perfect = false;
    dragStart = undefined;
    if (fresh && rollInRound === 0) golden = false;
    pins[0].model.material = goldRound() ? goldPin : pinMat;
    discs[0].classList.toggle('gold', goldRound());
    firstHit = false;
    tallied = false;
    holding = false;
    inGutter = false;
    rollTime = -1;
    charge = 0;
    power = 0.25;

    let count = 0;
    for (const p of pins) {
      world.removeBody(p.body);
      if (fresh) {
        p.standing = true;
        p.body.position.set(p.x, DECK + 0.265, p.z);
        p.body.quaternion.set(0, 0, 0, 1);
      }
      if (!p.standing) continue;
      count++;
      p.body.velocity.setZero();
      p.body.angularVelocity.setZero();
      p.body.aabbNeedsUpdate = true;
      p.body.wakeUp();
      world.addBody(p.body);
    }
    standingBeforeRoll = count;
    updatePins();
    syncPins();
  }

  function launchBall() {
    world.addBody(ballBody);
    ballBody.position.set(stanceX, DECK + BALL_R, FOUL_Z);
    ballBody.quaternion.set(0, 0, 0, 1);
    ballBody.mass = [5.55, 6.2, 8][selection];
    ballBody.updateMassProperties();
    const speed = 9.6 + power * [10.5, 6.1, 7][selection];
    perfect = power >= 0.85 && power <= 0.95;
    if (perfect) ctx.note('Golden roll!');
    const vx = Math.sin(aimAngle) * speed;
    const vz = -Math.cos(aimAngle) * speed;
    ballBody.velocity.set(vx, 0, vz);
    ballBody.angularVelocity.set(-speed / BALL_R, 0, -vx / BALL_R);
    // Subtle realistic lane hook toward the pocket based on release aim
    spinBias = hookStrength() * 2 * (speed / 9.1) ** 2;
    ballBody.aabbNeedsUpdate = true;
    ballBody.wakeUp();
    ctx.audio.cue('roll');
  }

  function tallyRoll() {
    let left = 0;
    for (const p of pins) {
      if (!p.standing) continue;
      const upY = p.body.quaternion.vmult(new C.Vec3(0, 1, 0)).y;
      const stillUp =
        upY > 0.78 && Math.abs(p.body.position.x) < LANE_HALF_W + 0.15 && p.body.position.z > -18.8;
      p.standing = stillUp;
      if (stillUp) left++;
    }
    const knocked = Math.max(0, standingBeforeRoll - left);
    const f = frames[roundIdx];
    f.rolls.push(knocked);
    tallyTime = rollTime;
    if (goldRound() && !pins[0].standing) {
      bonus += 15;
      golden = true;
      ctx.burst(V(0, 0.55, HEAD_PIN_Z), 0xffb32c, 64);
    }
    streak = knocked === 10 ? streak + 1 : 0;
    if (streak) {
      ctx.audio.cue('pinHit');
      ctx.burst(V(0, 0.65, HEAD_PIN_Z), 0xffc548, 88);
    }

    if (inGutter && knocked === 0) {
      ctx.note('Gutter', 'rose');
    } else if (left === 0 && rollInRound === 0) {
      ctx.note(
        (streak >= 3 ? 'TURKEY!' : streak === 2 ? 'Double!' : 'Strike!') + (golden ? '  +15' : ''),
        'gold',
      );
      ctx.audio.cue('cheer');
    } else if (left === 0) {
      ctx.note('Spare!  /', 'mint');
      ctx.audio.cue('cheer');
    } else if (knocked === 0) {
      ctx.note('No pins', 'rose');
    } else {
      ctx.note(`${knocked} pin${knocked === 1 ? '' : 's'}`);
    }
    if (golden && rollInRound === 0 && left > 0)
      ctx.note(knocked + ' down · Golden pin +15', 'gold');
    drawChalkboard();
  }

  function advanceAfterRoll() {
    const f = frames[roundIdx];
    const isFinal = roundIdx === TOTAL_ROUNDS - 1;

    if (!isFinal) {
      const strike = f.rolls[0] === 10;
      if (strike || f.rolls.length >= 2) {
        roundIdx++;
        rollInRound = 0;
        frames.push({ rolls: [] });
        resetRack(true);
      } else {
        rollInRound = 1;
        resetRack(false);
      }
    } else {
      // Round 5 (final frame with bonus roll on Strike/Spare!)
      const r0 = f.rolls[0] ?? 0;
      const r1 = f.rolls[1] ?? 0;
      if (f.rolls.length === 1) {
        rollInRound = 1;
        resetRack(r0 === 10);
      } else if (f.rolls.length === 2) {
        const earnedBonus = r0 === 10 || r0 + r1 === 10;
        if (earnedBonus) {
          rollInRound = 2;
          const allDown = (r0 !== 10 && r0 + r1 === 10) || r1 === 10;
          resetRack(allDown);
          ctx.note('Bonus roll!', 'mint');
        } else {
          finishMatch();
        }
      } else {
        finishMatch();
      }
    }
    drawChalkboard();
  }

  const releaseAt = 0.62;
  let followBall = 0,
    approach = 0;
  function stance(a: Actor, dt: number, stanceX: number, charge: number, rollTime: number) {
    const pose = a.pose;
    const u = smooth(rollTime, 0.2, releaseAt);
    const follow = smooth(rollTime, releaseAt, 1.05);
    const wind = clamp(charge * 1.9, 0, 1) * (1 - u);
    const stepZ = FOUL_Z + 1.72 - u * 1.32;

    a.play('Idle');
    a.step(dt, stanceX - 0.3, stepZ, PI, 0, true, DECK);
    pose.crouch(0.05 * wind + 0.17 * u - 0.13 * follow);
    pose.tilt('Chest', 0.22 * wind + 0.62 * u - 0.55 * follow, 0, 0.1 * u);
    pose.tilt('ThighL', -0.45 * u + 0.3 * follow);
    pose.tilt('ThighR', 0.64 * u - 0.42 * follow);
    pose.reach(1, pose.point(0.5, 0.82, 0.18), 1);
    pose.reach(
      -1,
      pose.point(
        -0.32,
        0.68 + 0.14 * wind - 0.32 * u + 0.62 * follow,
        0.16 - 0.62 * wind + 0.24 * u,
      ),
      1,
    );

    return u;
  }
  function finishMatch() {
    if (match.playing) {
      rollTime = -1;
      return;
    }
    const { total } = computeBowlingScore(frames);
    mode = 'roam';
    rackUI.hidden = true;
    ballMesh.visible = ballShade.visible = aimGroup.visible = false;
    ctx.finish(
      total + bonus,
      String(total + bonus) + ' points',
      'Five frames · ' + bonus + ' golden pin points',
    );
  }

  function startActivity() {
    bonus = streak = 0;
    golden = false;
    choose(selection);
    ctx.player.setVisible(true);
    mode = 'play';
    layout(match.slot);
    followBall = approach = 0;
    frames = [{ rolls: [] }];
    roundIdx = 0;
    rollInRound = 0;
    stanceX = 0;
    aimAngle = 0;
    resetRack(true);
    ballMesh.visible = ballShade.visible = true;
    drawChalkboard();
    ctx.audio.cue('bell');
  }

  function stepBack() {
    ctx.player.setVisible(true);
    if (mode === 'roam') return;
    mode = 'roam';
    rackUI.hidden = true;
    holding = false;
    rollTime = -1;
    ballMesh.visible = ballShade.visible = aimGroup.visible = false;
    resetRack(true);
    layout(1);
    ctx.hud({
      badge: '',
      primary: '',
      hint: 'Walk to the lane to bowl.',
    });
  }

  function enter() {
    mode = 'roam';
    rackUI.hidden = true;
    resetRack(true);
    ballMesh.visible = ballShade.visible = aimGroup.visible = false;
    frames = [];
    drawChalkboard();
    layout(1);
  }
  function leave() {
    mode = 'roam';
    rackUI.hidden = true;
    holding = false;
    rollTime = -1;
    aimGroup.visible = false;
  }

  const touch = matchMedia('(pointer:coarse)').matches;
  const aimHint = touch
    ? 'Tap to aim · Drag to curl · Release in gold'
    : 'Aim · Q/E hook · Hold Space for power';

  return {
    sport: 'Bowling',
    title: 'Maple Lanes',
    root,
    enter,
    leave,
    isPlaying: () => mode === 'play',
    stepBack,
    startActivity,
    key(code) {
      if (rollTime >= 0) return;
      if (code === 'Backspace' && beat > 0) {
        beat = 0;
        holding = false;
        hook = aimAngle = charge = 0;
        return;
      }
      if (/^Digit[123]$/.test(code)) choose(Number(code.slice(-1)) - 1);
      if (beat === 1 && (code === 'KeyQ' || code === 'KeyE'))
        hook = clamp(hook + (code === 'KeyQ' ? -0.2 : 0.2), -1, 1);
    },
    press(point) {
      if (mode !== 'play' || rollTime >= 0) return;
      if (point && beat === 0) stanceX = clamp(point.x * 0.92, -0.82, 0.82);
      if (point && beat === 1) {
        aimAngle = clamp(point.x * 0.116, -0.145, 0.145);
        dragStart = point.x - hook / 2.7;
      }
      if (beat === 0) {
        beat = 1;
        ctx.audio.cue('woodStep');
        return;
      }
      if (beat === 1) {
        beat = 2;
        holding = true;
        charge = 0;
        ctx.audio.cue('creak');
        return;
      }
      holding = false;
      rollTime = 0;
    },
    release() {
      dragStart = undefined;
      if (mode === 'play' && holding && rollTime < 0 && charge > 0.19) {
        holding = false;
        rollTime = 0;
      }
    },
    jump() {
      // No jump while bowling
    },
    onClickWorld(ray: T.Raycaster) {
      const rack = ray
        .intersectObject(ballRack, true)
        .find((h) => h.object.userData.ball !== undefined);
      if (rack && rollTime < 0) {
        choose(rack.object.userData.ball);
        return 'start';
      }

      if (
        mode === 'roam' &&
        (ray.intersectObject(ballRack, true).length > 0 ||
          ray.intersectObject(laneMesh, true).length > 0)
      ) {
        return 'start';
      }
      return null;
    },
    update(dt: number, elapsed: number, input: VenueInput) {
      if (mode === 'roam') return;
      const a = ctx.player;
      displayRivals(dt);
      const waiting = !!match.self?.done || match.paused;
      if (!waiting && rollTime < 0) {
        if (beat === 0) {
          stanceX = clamp(
            input.pointer ? input.pointer.x * 0.92 : stanceX + input.axes.x * dt * 1.15,
            -0.82,
            0.82,
          );
        } else if (beat === 1) {
          if (!input.pointerDown)
            aimAngle = clamp(
              input.pointer ? input.pointer.x * 0.116 : aimAngle + input.axes.x * dt * 0.09,
              -0.145,
              0.145,
            );
        }
        if (holding) {
          if (input.pointerDown && input.pointer && dragStart !== undefined)
            hook = clamp((input.pointer.x - dragStart) * 2.7, -1, 1);
          charge += dt;
          // Smooth natural swing oscillation if held past peak so timing matters!
          power = 0.2 + 0.8 * (0.5 - 0.5 * cos(charge * 2.45));
        }
      }

      const u = stance(a, dt, stanceX, charge, rollTime);
      const pose = a.pose;
      if (rollTime < releaseAt) {
        ballMesh.visible = ballShade.visible = true;
        ballMesh.position.copy(pose.palm(-1));
        ballMesh.position.y -= 0.12;
        ballMesh.position.lerp(V(stanceX, DECK + BALL_R, FOUL_Z), smooth(u, 0.6, 1));
        if (!waiting && rollTime >= 0 && rollTime + dt >= releaseAt) launchBall();
      } else if (!waiting) {
        // Apply subtle realistic oil-to-dry lane hook on the back half of the lane
        if (!inGutter && ballBody.position.z < -7.5 && ballBody.position.z > -16.8) {
          ballBody.velocity.x += spinBias * dt;
        }
        const slow = impact >= 0 && rollTime - impact < 0.25;
        world.step(1 / 120, dt * (slow ? 0.39 : 1), 10);
        if (
          (perfect || streak) &&
          ballMesh.visible &&
          Math.floor(rollTime * 22) !== Math.floor((rollTime + dt) * 22)
        )
          ctx.burst(ballMesh.position, 0xffaa37, 4);
        syncPins();

        // Detect gutter drop cleanly
        if (Math.abs(ballBody.position.x) > LANE_HALF_W + 0.05) {
          inGutter = true;
          ballBody.velocity.x *= 0.72;
          ballBody.position.x =
            Math.sign(ballBody.position.x) *
            clamp(Math.abs(ballBody.position.x), LANE_HALF_W + 0.18, LANE_HALF_W + 0.26);
        }

        ballMesh.visible = ballBody.position.z > -19.0;
        ballShade.visible = ballMesh.visible;
        ballMesh.position.copy(ballBody.position as unknown as T.Vector3);
        ballMesh.quaternion.copy(ballBody.quaternion as unknown as T.Quaternion);
        if (inGutter) ballMesh.position.y = DECK - 0.05;

        const stable = pins.every(
          (p) =>
            !p.standing ||
            !p.model.visible ||
            (p.body.velocity.lengthSquared() < 0.044 &&
              p.body.angularVelocity.lengthSquared() < 0.59),
        );
        settled = stable ? settled + dt : 0;
        if (
          !tallied &&
          (rollTime > 3.65 ||
            (impact >= 0 &&
              (rollTime - impact > 1.67 || (rollTime - impact > 0.46 && settled > 0.14))) ||
            (!firstHit && ballBody.position.z < -18.65))
        ) {
          tallied = true;
          tallyRoll();
        }
      }

      ballShade.position.set(ballMesh.position.x, DECK + 0.015, ballMesh.position.z);
      if (match.self?.done) ballMesh.visible = ballShade.visible = false;
      aimGroup.visible = !waiting && rollTime < 0;
      aimGroup.position.set(stanceX, 0, FOUL_Z);
      rackUI.hidden = waiting || match.staging;
      marker.hidden = rollTime >= 0;
      if (aimGroup.visible) preview();
      if (impact >= 0) updatePins();
      goldPin.emissiveIntensity = 0.72 + 0.28 * sin(elapsed * 5);
      ballMat.color.setHex(rackColors[selection]);
      ballMat.emissive.setHex(perfect || streak ? 0xa74105 : 0);
      boardMat.emissive.setHex(streak >= 2 ? 0x9e5306 : 0);
      boardMat.emissiveIntensity = 0.36 + 0.18 * sin(elapsed * 6);
      chalkMat.opacity = 0.64 + 0.17 * sin(elapsed * 5);
      const narrow = ctx.camera.aspect < 0.85;

      const track = rollTime >= releaseAt ? smooth(FOUL_Z - ballMesh.position.z, 0, 15) : 0;
      followBall = T.MathUtils.damp(followBall, track, track > followBall ? 9 : 6, dt);
      const fov = narrow ? 66 : 49;
      const start = match.playing
        ? lineup(match, ctx.camera.aspect, fov)
        : { x: stanceX * 0.42 + 0.42, y: 3.15, z: 6.5 };
      approach = T.MathUtils.damp(
        approach,
        match.playing && match.table!.entries.length > 2 && beat > 0 && !waiting ? 1 : 0,
        7,
        dt,
      );
      const center = match.playing ? lerp(start.x, 0.26, approach) : 0;
      ctx.view(
        V(
          lerp(lerp(start.x, stanceX * 0.42 + 0.42, approach), 0.25, followBall),
          lerp(lerp(start.y, 3.15, approach), 1.38, followBall),
          lerp(lerp(start.z, 6.75, approach), -12.2, followBall),
        ),
        V(lerp(center, 0, followBall), 0.76, lerp(-6, -17.2, followBall)),
        lerp(fov, narrow ? 55 : 39, followBall),
      );
      const { total } = computeBowlingScore(frames);
      ctx.hud({
        badge: match.self?.done
          ? 'Finished'
          : 'Frame ' + (roundIdx + 1) + ' / 5 · Roll ' + (rollInRound + 1),
        primary: (match.self?.score ?? total + bonus) + ' pts',
        secondary: names[selection] + (goldRound() ? ' · Gold pin +15' : ''),
        hint:
          waiting || rollTime >= 0
            ? ''
            : beat === 0
              ? touch
                ? 'Tap to set position'
                : 'A/D to move · Space to set position'
              : beat === 1
                ? aimHint + ' · ' + Math.round(hook * 100) + '%'
                : power >= 0.85 && power <= 0.95
                  ? 'Release now!'
                  : 'Release in the gold',
        sweet: holding && power >= 0.85 && power <= 0.95,
        tactics:
          !waiting && rollTime < 0
            ? beat === 0 && roundIdx === 0
              ? 'Choose a ball · 1 fast / 2 curve / 3 heavy'
              : (drift() ? 'Lane pulls ' + (drift() > 0 ? 'right' : 'left') : 'Straight lane') +
                (standingBeforeRoll === 10 ? ' · Aim for a gold arrow' : ' · Pick up the spare')
            : undefined,
        power: rollTime < 0 && holding ? power : undefined,
      });
      if (waiting) return;
      sendLane();
      if (rollTime >= 0) rollTime += dt;
      if (tallied && rollTime - tallyTime > 0.34) {
        const scored = golden;
        const pins = frames[roundIdx].rolls.at(-1)!;
        advanceAfterRoll();
        if (match.playing) match.report({ pins, golden: scored });
      }
    },
    getStatus() {
      return {
        sport: 'Bowling',
        mode,
        round: roundIdx + 1,
        roll: rollInRound + 1,
        rollTime,
        score: computeBowlingScore(frames).total + bonus,
        beat,
        hook,
        drift: drift(),
        stanceX,
        aimAngle,
        selection,
        power,
        perfect,
        bonus,
        streak,
        standing: pins.filter((p) => p.standing).length,
        player: ctx.player.root.position.toArray(),
      };
    },
  };
}
