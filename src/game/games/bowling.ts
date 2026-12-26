import { computeBowlingScore } from '../../../server/bowling.mjs';
import * as T from 'three';
import * as C from 'cannon-es';
import {
  at,
  bake,
  box,
  haze,
  lamp,
  mesh,
  palette,
  part,
} from '../../world/timber';
import { createBonfireFlameMesh } from '../../world/flame';
import { contact } from '../yard';
import type { Actor } from '../cast';
import type { Venue, VenueContext, VenueInput } from './events';
import {
  V,
  PI,
  sin,
  cos,
  clamp,
  lerp,
  smooth,
  buildExitDoor,
  buildGarland,
  createNestVenueAtmosphere,
  makeCanvasTexture,
} from './worldKit';

const DECK = 0.12;
const FOUL_Z = -0.2;
const HEAD_PIN_Z = -16.6;
const BALL_R = 0.195;
const LANE_HALF_W = 1.24;
const TOTAL_ROUNDS = 5;

// Standard 10-pin equilateral triangle rack centered at x = 0
const PIN_RACK: Array<[number, number]> = Array.from({ length: 4 }, (_, row) =>
  Array.from(
    { length: row + 1 },
    (_, i): [number, number] => [(i - row / 2) * 0.48, HEAD_PIN_Z - row * 0.45],
  ),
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
  root.name = 'VillageBowlingParlor';
  const m = palette(ctx.world);
  const halo = ctx.world.pbr.warmHaloMap;
  const shadowTex = ctx.shadowMap;
  const atmo = createNestVenueAtmosphere(root, true);

  // -------------------------------------------------------------------------
  // 1. Cozy Alpine Timber Bowling Hall Architecture (matching Grand Nest Lodge)
  // -------------------------------------------------------------------------
  const shell = part(root);
  const hallW = 11.2;
  const wallH = 4.6;
  const backZ = 6.4;
  const frontZ = -19.8;
  const midZ = (backZ + frontZ) * 0.5;
  const hallD = backZ - frontZ;

  // Warm planked timber parlor floor + raised oiled maple bowling lane
  box(shell, m.oak, 0, -0.06, midZ, hallW, 0.12, hallD, 0.02);
  // Subtle braided crimson parlor rug in the lounge area near the Exit Door
  const rug = mesh(shell, new T.CylinderGeometry(1, 1, 0.02, 40), m.red, -2.55, 0.015, 2.5);
  rug.scale.set(1.9, 1, 2.3);

  // Timber walls with vertical trim posts, sealed gable peaks & warm beams
  box(shell, m.cedar, 0, wallH / 2, frontZ, hallW, wallH, 0.34);
  const gableShape = new T.Shape();
  gableShape.moveTo(-hallW / 2, 0);
  gableShape.lineTo(hallW / 2, 0);
  gableShape.lineTo(0, 2.25);
  gableShape.closePath();
  const gableGeo = new T.ExtrudeGeometry(gableShape, { depth: 0.3, bevelEnabled: false });
  mesh(shell, gableGeo, m.cedar, 0, wallH - 0.05, frontZ - 0.15);
  mesh(shell, gableGeo, m.cedar, 0, wallH - 0.05, backZ - 0.15);
  // Back wall split cleanly around the Exit Door opening
  box(shell, m.cedar, -3.3, wallH / 2, backZ, 4.6, wallH, 0.34);
  box(shell, m.cedar, 3.3, wallH / 2, backZ, 4.6, wallH, 0.34);
  box(shell, m.cedar, 0, 3.55, backZ, 2.2, 2.1, 0.34);

  for (const s of [-1, 1]) {
    box(shell, m.cedar, s * (hallW / 2), wallH / 2, midZ, 0.32, wallH, hallD);
    // Horizontal wainscoting & crown trim
    for (const y of [0.22, 1.35, wallH - 0.16]) {
      box(shell, m.trim, s * (hallW / 2 - 0.18), y, midZ, 0.16, 0.18, hallD);
    }
    // Pitched roof rafters & wooden ceiling planks
    const roofSlope = part(shell, s * 2.95, wallH + 1.05, midZ);
    roofSlope.rotation.z = -s * 0.36;
    box(roofSlope, m.trim, 0, 0, 0, 6.4, 0.24, hallD + 0.6);

    // Wall pilasters & frosted twilight windows looking out to snowy village
    for (let z = 4.2; z >= -18; z -= 4.2) {
      box(shell, m.trim, s * (hallW / 2 - 0.16), wallH / 2, z, 0.24, wallH, 0.26);
    }
    for (const wz of [-2.1, -6.3, -10.5, -14.7]) {
      const win = part(shell, s * (hallW / 2 - 0.16), 2.55, wz, (-s * PI) / 2);
      box(win, m.trim, 0, 0, 0, 1.56, 1.72, 0.16, 0.04);
      // Cool moonlit blue-hour winter glass outside!
      mesh(
        win,
        new T.PlaneGeometry(1.32, 1.48),
        new T.MeshBasicMaterial({ color: new T.Color(0.32, 0.48, 0.72) }),
        0,
        0,
        0.09,
      );
      box(win, m.oak, 0, 0, 0.11, 0.07, 1.5, 0.05);
      box(win, m.oak, 0, 0, 0.11, 1.36, 0.07, 0.05);
      box(win, m.oak, 0, -0.84, 0.14, 1.66, 0.12, 0.24);
    }
  }

  // Exposed overhead timber tie-beams + warm hanging brass lanterns + pine garlands
  const lanternLights: T.PointLight[] = [];
  for (let z = 3.2; z >= -16.5; z -= 4.8) {
    box(shell, m.trim, 0, wallH - 0.15, z, hallW - 0.3, 0.24, 0.26);
    if (z === 3.2 || z === -6.4 || z === -16) {
      buildGarland(shell, m, 0, wallH - 0.32, z + 0.14, hallW - 1.2);
    }
    for (const lx of [-2.4, 2.4]) {
      box(shell, m.trim, lx, wallH - 0.56, z, 0.05, 0.78, 0.05);
      lamp(shell, m, lx, wallH - 1.04, z, 0.92);
      haze(shell, halo, lx, wallH - 1.04, z, 2.6, 2.6, 0.58);
    }
    if (z === 3.2 || z === -6.4 || z === -16) {
      const pl = at(root, new T.PointLight('#ffbb6e', 18, 13, 1.55), 0, wallH - 1.15, z);
      lanternLights.push(pl);
    }
  }

  // Stone fireplace on the left parlor wall (real Nest lodge warmth!)
  const hearth = part(shell, -hallW / 2 + 0.55, 0, 1.9, PI / 2);
  box(hearth, m.trim, 0, 1.1, -0.1, 2.8, 2.2, 0.56);
  for (let j = 0; j < 6; j++) {
    for (const s of [-1, 1]) {
      box(hearth, m.stone, s * 1.1, j * 0.34 + 0.17, 0.18, 0.62, 0.34, 0.72, 0.06);
    }
  }
  box(hearth, m.oak, 0, 2.18, 0.1, 3.15, 0.24, 1.02, 0.06);
  box(hearth, m.stone, 0, 0.1, 0.36, 3.1, 0.2, 1.1, 0.05);
  buildGarland(hearth, m, 0, 2.15, 0.68, 2.65);
  for (let i = 0; i < 4; i++) {
    mesh(
      hearth,
      new T.CylinderGeometry(0.1, 0.11, 0.92, 9),
      m.oak,
      (i - 1.5) * 0.24,
      0.28,
      0.34,
    ).rotation.x = 1.44;
  }
  const fire = createBonfireFlameMesh();
  fire.mesh.position.set(-hallW / 2 + 0.9, 0.22, 1.9);
  fire.mesh.scale.setScalar(0.55);
  root.add(fire.mesh);
  const fireLight = at(root, new T.PointLight('#ff8b3d', 16, 10, 1.5), -hallW / 2 + 1.55, 1.25, 1.9);

  // Cozy wooden spectator benches & vintage hardwood ball rack beside the approach
  for (const bx of [-3.75, 3.75]) {
    const bench = part(shell, bx, 0, 2.2, bx < 0 ? 0.35 : -0.35);
    box(bench, m.oak, 0, 0.48, 0, 0.58, 0.1, 2.35, 0.03);
    box(bench, m.trim, 0, 0.88, bx < 0 ? -0.26 : 0.26, 0.08, 0.44, 2.32, 0.02);
    for (const bz of [-0.92, 0.92]) box(bench, m.trim, 0, 0.24, bz, 0.5, 0.48, 0.12);
  }

  // Handcrafted oak ball return rack on right side of the foul line (clickable to start!)
  const ballRack = part(root, 2.35, 0, 0.5);
  box(ballRack, m.trim, 0, 0.42, 0, 0.66, 0.1, 1.85, 0.025);
  for (const rz of [-0.72, 0.72]) box(ballRack, m.oak, 0, 0.21, rz, 0.58, 0.42, 0.14);
  const rackColors = [0x9c2838, 0x1e5c52, 0x264366, 0x8f5629];
  rackColors.forEach((col, i) => {
    const b = mesh(
      ballRack,
      new T.SphereGeometry(BALL_R, 18, 14),
      new T.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.18 }),
      0,
      0.47 + BALL_R,
      -0.62 + i * 0.42,
    );
    b.castShadow = true;
  });

  // -------------------------------------------------------------------------
  // 2. Oiled Maple Lane, Recessed Timber Gutters & Pin Deck Pit
  // -------------------------------------------------------------------------
  const mapleMat = createMapleLaneMaterial();
  const laneLen = 21.8;
  const laneMidZ = -8.4;
  const laneMesh = mesh(
    root,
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

  bake(shell);

  // Physical Exit Door on the back wall (z = 6.22, facing -Z into the bowling hall)
  const exitDoor = buildExitDoor(
    root,
    m,
    halo,
    shadowTex,
    0,
    0,
    backZ - 0.18,
    PI,
    m.red,
    'Exit to Village',
  );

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
  for (let i = 1; i <= 11; i++) {
    const mDot = new T.Mesh(new T.CircleGeometry(0.038, 14).rotateX(-PI / 2), chalkMat);
    mDot.position.set(0, DECK + 0.008, -i * 0.95);
    aimGroup.add(mDot);
  }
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
  const ballMesh = mesh(root, new T.SphereGeometry(BALL_R, 24, 18), ballMat, 0, DECK + BALL_R, FOUL_Z);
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

  let firstHit = false;
  ballBody.addEventListener('collide', (e: { body: C.Body }) => {
    if (!firstHit && e.body !== groundBody && e.body !== backStop) {
      firstHit = true;
      ctx.audio.cue('pinHit');
      ctx.burst(ballMesh.position, 0xffcc68, 42);
    }
  });

  // -------------------------------------------------------------------------
  // 5. Game State & Chalkboard Renderer
  // -------------------------------------------------------------------------
  let mode: 'roam' | 'play' = 'roam';
  let playerX = 0;
  let playerZ = 4.1;
  let playerYaw = PI;
  let stepTimer = 0;
  let orbitYaw = 0;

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
  let lastBowler = '';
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
    match.sample(data);
  }
  function watchLane(data: number[], dt: number) {
    const previous = rollTime;
    [stanceX, aimAngle, charge, power, rollTime] = data;
    if (previous < 0.62 && rollTime >= 0.62) ctx.audio.cue('roll');
    const weight = previous > rollTime ? 1 : 1 - Math.exp(-dt * 28);
    const point = V().fromArray(data, 5);
    if (ballMesh.position.z > -14 && point.z <= -14) ctx.audio.cue('pinHit');
    ballMesh.position.lerp(point, weight);
    ballMesh.visible = ballShade.visible = !!data[8];
    const rotation = new T.Quaternion();
    pins.forEach((p, i) => {
      const j = 9 + i * 8;
      p.model.visible = p.shade.visible = !!data[j];
      p.model.position.lerp(point.fromArray(data, j + 1), weight);
      p.model.quaternion.slerp(rotation.fromArray(data, j + 4).normalize(), weight);
      p.shade.position.set(p.model.position.x, DECK + 0.012, p.model.position.z);
    });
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
              marks.push(f.rolls[0] + f.rolls[1] === 10 ? '/' : f.rolls[1] === 0 ? '-' : String(f.rolls[1]));
            }
          }
        } else {
          for (let r = 0; r < f.rolls.length; r++) {
            const v = f.rolls[r];
            if (v === 10) marks.push('X');
            else if (r === 1 && f.rolls[0] < 10 && f.rolls[0] + v === 10) marks.push('/');
            else if (r === 2 && f.rolls[1] < 10 && f.rolls[1] + v === 10 && f.rolls[0] === 10) marks.push('/');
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
    c.fillText(String(total), tx + tw / 2, topY + 104);

    tex.needsUpdate = true;
  }

  function syncPins() {
    for (const p of pins) {
      const visible =
        p.standing && Math.abs(p.body.position.x) < 2.15 && p.body.position.z > -19.2;
      p.model.visible = p.shade.visible = visible;
      if (!visible) continue;
      p.model.position.copy(p.body.position as unknown as T.Vector3);
      p.model.quaternion.copy(p.body.quaternion as unknown as T.Quaternion);
      p.shade.position.set(p.body.position.x, DECK + 0.012, p.body.position.z);
    }
  }

  function resetRack(fresh: boolean) {
    world.removeBody(ballBody);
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
    syncPins();
  }

  function launchBall() {
    world.addBody(ballBody);
    ballBody.position.set(stanceX, DECK + BALL_R, FOUL_Z);
    ballBody.quaternion.set(0, 0, 0, 1);
    const speed = 8.4 + power * 6.8;
    const vx = Math.sin(aimAngle) * speed;
    const vz = -Math.cos(aimAngle) * speed;
    ballBody.velocity.set(vx, 0, vz);
    ballBody.angularVelocity.set(-speed / BALL_R, 0, -vx / BALL_R);
    // Subtle realistic lane hook toward the pocket based on release aim
    spinBias = -clamp(aimAngle * 2.1, -0.42, 0.42) * (0.4 + power * 0.6);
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

    if (inGutter && knocked === 0) {
      ctx.note('Gutter', 'rose');
    } else if (left === 0 && rollInRound === 0) {
      ctx.note('Strike!  X', 'gold');
      ctx.audio.cue('cheer');
    } else if (left === 0) {
      ctx.note('Spare!  /', 'mint');
      ctx.audio.cue('cheer');
    } else if (knocked === 0) {
      ctx.note('No pins', 'rose');
    } else {
      ctx.note(`${knocked} pin${knocked === 1 ? '' : 's'}`);
    }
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

  function finishMatch() {
    if (match.playing) {
      rollTime = -1;
      return;
    }
    const { total } = computeBowlingScore(frames);
    mode = 'roam';
    ballMesh.visible = ballShade.visible = aimGroup.visible = false;
    playerX = 0;
    playerZ = 2.6;
    playerYaw = PI;
    ctx.finish(total, `${total} points`, '5 Rounds · Authentic Ten-Pin Scoring');
  }

  function startActivity() {
    lastBowler = '';
    ctx.player.setVisible(true);
    mode = 'play';
    frames = [{ rolls: [] }];
    roundIdx = 0;
    rollInRound = 0;
    stanceX = 0;
    aimAngle = 0;
    resetRack(true);
    ballMesh.visible = ballShade.visible = true;
    drawChalkboard();
    ctx.note('Round 1 of 5', 'gold');
    ctx.audio.cue('bell');
  }

  function stepBack() {
    ctx.player.setVisible(true);
    if (mode === 'roam') return;
    mode = 'roam';
    holding = false;
    rollTime = -1;
    ballMesh.visible = ballShade.visible = aimGroup.visible = false;
    resetRack(true);
    playerX = 0;
    playerZ = 2.7;
    playerYaw = 0; // face toward the Exit Door so leaving feels effortless
    ctx.hud({
      badge: '',
      primary: '',
      hint: 'Walk to the lane to bowl, or step out the Exit Door',
    });
  }

  function enter(player: Actor) {
    mode = 'roam';
    playerX = 0;
    playerZ = 3.1;
    playerYaw = PI;
    orbitYaw = 0;
    resetRack(true);
    ballMesh.visible = ballShade.visible = aimGroup.visible = false;
    frames = [];
    drawChalkboard();
    player.floorHeight = 0.02;
    player.play('Idle');
    player.step(0, playerX, playerZ, playerYaw, 0, true, 0.02);
    exitDoor.update(0, player.root.position, true);
  }

  function leave() {
    mode = 'roam';
    holding = false;
    rollTime = -1;
    aimGroup.visible = false;
  }

  const touch = matchMedia('(pointer:coarse)').matches;
  const aimHint = touch
    ? 'Drag to position & aim · Hold to swing, release to bowl'
    : 'A/D or Mouse to aim · Hold Click or Space to swing & release';

  return {
    sport: 'Bowling',
    title: 'Bowling Parlor',
    root,
    indoors: true,
    exitDoor,
    enter,
    leave,
    isPlaying: () => mode === 'play',
    stepBack,
    startActivity,
    press() {
      if (mode === 'play' && rollTime < 0) holding = true;
    },
    release() {
      if (mode === 'play' && holding && rollTime < 0) {
        holding = false;
        rollTime = 0;
      }
    },
    jump() {
      // No jump while bowling
    },
    onClickWorld(ray: T.Raycaster) {
      if (ray.intersectObject(exitDoor.interactive, true).length > 0) return 'exit';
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
      let a = ctx.player;
      fire.material.uniforms.uTime.value = elapsed;
      fireLight.intensity = 15 + sin(elapsed * 6.5) * 1.8 + cos(elapsed * 11.2) * 1.1;
      atmo.update(elapsed, ctx.camera);

      if (mode === 'roam') {
        const move = input.axes;
        const moving = move.lengthSq() > 0.01;
        if (moving) {
          const speed = input.sprint ? 4.4 : 2.9;
          // Screen forward = -Z (facing down the lane)
          const dx = move.x * cos(orbitYaw) + move.y * sin(orbitYaw);
          const dz = move.y * cos(orbitYaw) - move.x * sin(orbitYaw);
          playerX = clamp(playerX + dx * speed * dt, -3.4, 3.4);
          playerZ = clamp(playerZ + dz * speed * dt, 0.35, backZ - 0.55);
          // Avoid clipping into the ball rack on right
          if (playerX > 1.55 && playerZ < 1.75 && playerZ > -0.6) playerX = 1.55;
          playerYaw = Math.atan2(dx, dz);
          a.move(dt, playerX, playerZ, playerYaw, speed * move.length(), input.sprint);
          if ((stepTimer -= dt) <= 0) {
            ctx.audio.cue('woodStep');
            stepTimer = 0.3;
          }
        } else {
          a.play('Idle');
          a.step(dt, playerX, playerZ, playerYaw, 0, false, 0.02);
        }

        const doorState = exitDoor.update(dt, a.root.position);
        if (doorState.crossed) {
          ctx.requestExit();
          return;
        }

        const nearLane = playerZ < 1.95 && Math.abs(playerX) < 2.65;
        const prompt = doorState.near
          ? touch
            ? 'Step out to Village'
            : 'Exit to Village · F'
          : nearLane
            ? touch
              ? 'Bowl 5 Rounds'
              : 'Step up to Lane (5 Rounds) · F'
            : null;

        // Cozy third-person room view showing both the lane ahead and the warm hall;
        // swings smoothly aside when walking back toward the Exit Door so you see the open doorway!
        const backing = smooth(playerZ, 3.6, backZ - 0.7);
        const camEye = V(
          lerp(playerX * 0.48, playerX * 0.4 + 2.35, backing),
          2.25,
          clamp(lerp(playerZ + 3.05, playerZ - 2.6, backing), -1.0, backZ - 0.65),
        );
        const camFocus = V(playerX * 0.3, 1.25, lerp(playerZ - 5.5, backZ - 0.2, backing));
        ctx.view(camEye, camFocus, ctx.camera.aspect < 0.85 ? 60 : 48);

        ctx.hud({
          prompt,
          hint: doorState.near
            ? 'Walk through the open door or press F to return to West Lane'
            : 'Walk up to the maple lane to bowl · Turn back for the Exit Door',
        });
        return;
      }

      const turn = match.table?.turn ?? '';
      const watching = match.playing && turn !== match.self?.id;
      if (lastBowler !== turn) {
        lastBowler = turn;
        resetRack(true);
        for (const [id, actor] of match.guests) actor.setVisible(id === turn);
        ctx.player.setVisible(!watching);
      }
      const bowler = match.table?.entries.find((e) => e.id === turn);
      if (watching) {
        a = match.guests.get(turn) ?? a;
        const sample = match.samples.get(turn);
        if (sample) watchLane(sample.data, dt);
      }
      const pose = a.pose;
      if (!watching && rollTime < 0) {
        if (input.pointer) {
          stanceX = clamp(input.pointer.x * 0.92, -0.82, 0.82);
          aimAngle = clamp(input.pointer.x * 0.135, -0.145, 0.145);
        } else {
          stanceX = clamp(stanceX + input.axes.x * dt * 1.15, -0.82, 0.82);
          aimAngle = clamp(stanceX * 0.125, -0.145, 0.145);
        }
        if (holding) {
          charge += dt;
          // Smooth natural swing oscillation if held past peak so timing matters!
          power = 0.2 + 0.8 * (0.5 - 0.5 * cos(charge * 2.45));
        }
      }

      const releaseAt = 0.62;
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

      if (rollTime < releaseAt) {
        ballMesh.visible = ballShade.visible = true;
        ballMesh.position.copy(pose.palm(-1));
        ballMesh.position.y -= 0.12;
        ballMesh.position.lerp(V(stanceX, DECK + BALL_R, FOUL_Z), smooth(u, 0.6, 1));
        if (!watching && rollTime >= 0 && rollTime + dt >= releaseAt) launchBall();
      } else if (!watching) {
        // Apply subtle realistic oil-to-dry lane hook on the back half of the lane
        if (!inGutter && ballBody.position.z < -7.5 && ballBody.position.z > -16.8) {
          ballBody.velocity.x += spinBias * dt * 2.1;
        }
        world.step(1 / 120, dt, 10);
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

        if (!tallied && (rollTime >= 3.55 || ballBody.position.z < -18.7)) {
          tallied = true;
          tallyRoll();
        }
      }

      ballShade.position.set(ballMesh.position.x, DECK + 0.015, ballMesh.position.z);
      aimGroup.visible = rollTime < 0;
      aimGroup.position.set(stanceX, 0, FOUL_Z);
      aimGroup.rotation.y = -aimAngle;

      const camFollow = smooth(FOUL_Z - ballMesh.position.z, 0, 14.5);
      const narrow = ctx.camera.aspect < 0.85;
      ctx.view(
        V(
          lerp(stanceX * 0.55 + (narrow ? 0.12 : 0.42), 0.15, camFollow),
          lerp(1.92, 1.02, camFollow),
          lerp(narrow ? 3.8 : 3.25, -12.6, camFollow),
        ),
        V(lerp(stanceX * 0.25, 0, camFollow), 0.52, lerp(-5.5, -17.2, camFollow)),
        narrow ? 56 : 42,
      );

      const { total } = computeBowlingScore(frames);
      ctx.hud({
        badge: watching
          ? `Frame ${bowler?.frame} / 5`
          : `Round ${roundIdx + 1} / ${TOTAL_ROUNDS} · Roll ${rollInRound + 1}`,
        primary: `${watching ? bowler?.score : total} pts`,
        hint: rollTime < 0 ? (holding ? 'Release at peak power to bowl' : aimHint) : '',
        power: rollTime < 0 ? power : undefined,
      });

      if (watching || match.paused) return;
      sendLane();
      if (rollTime >= 0) rollTime += dt;
      if (rollTime > 4.25) {
        const pins = frames[roundIdx].rolls.at(-1)!;
        advanceAfterRoll();
        if (match.playing) match.report({ pins });
      }
    },
    getStatus() {
      return {
        sport: 'Bowling',
        mode,
        round: roundIdx + 1,
        roll: rollInRound + 1,
        rollTime,
        score: computeBowlingScore(frames).total,
        player: [playerX, playerZ],
      };
    },
  };
}
