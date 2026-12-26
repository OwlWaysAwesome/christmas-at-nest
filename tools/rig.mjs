// Build standard, editable glTF skins and animation clips from the seven Y-up turnarounds.
// All landmarks are measured in bind space. +Z faces the camera, feet near y=-0.5.
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, simplify, meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Quaternion, Euler } from 'three';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
await mkdir('public/cast', { recursive: true });
const editable = process.argv.includes('--editable');
if (editable) await mkdir('.world-check/rig-source', { recursive: true });
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const { PI, sin, cos, abs, max, min } = Math,
  tau = 2 * PI;
const smooth = (a, b, v) => {
  const r = max(0, min(1, (v - a) / (b - a)));
  return r * r * (3 - 2 * r);
};
const sides = [-1, 1];
for (const id of [
  'girl_pigtails',
  'boy_striped',
  'grandpa',
  'kitten',
  'fairy_autumn',
  'fairy_spring',
  'phoenix_chick',
]) {
  const doc = await io.read('trellis2_models/' + id + '_trellis2.glb');
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const cat = id === 'kitten',
    bird = id === 'phoenix_chick',
    fairy = id.startsWith('fairy'),
    old = id === 'grandpa',
    girl = id === 'girl_pigtails';
  const root = doc.getRoot(),
    mat = root.listMaterials()[0],
    tex = mat.getBaseColorTexture(),
    mrTex = mat.getMetallicRoughnessTexture();
  if (mrTex && mrTex.getImage()) {
    mrTex
      .setImage(
        await sharp(mrTex.getImage())
          .resize(fairy || bird ? 512 : 1024)
          .webp({ quality: 88 })
          .toBuffer(),
      )
      .setMimeType('image/webp');
    mat.setRoughnessFactor(0.96).setMetallicFactor(0.25);
  } else {
    mat.setMetallicFactor(0).setRoughnessFactor(0.75);
  }
  tex
    .setImage(
      await sharp(tex.getImage())
        .resize(fairy || bird ? 1024 : 1536)
        .webp({ quality: 91 })
        .toBuffer(),
    )
    .setMimeType('image/webp');
  doc.createExtension(EXTTextureWebP).setRequired(true);
  await doc.transform(
    prune(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: fairy || bird ? 0.22 : 0.36, error: 0.0024 }),
  );
  const prim = root.listMeshes()[0].listPrimitives()[0],
    pos = prim.getAttribute('POSITION'),
    count = pos.getCount();
  const actor = root.listNodes().find((n) => n.getMesh()),
    parent = actor.getParentNode();
  parent.setName(id);
  actor.setName('Body');
  const buf = root.listBuffers()[0];
  const access = (type, values) =>
    doc.createAccessor().setBuffer(buf).setType(type).setArray(values);
  const skin = doc.createSkin(id + ' Rig'),
    bones = {},
    ibm = [];
  function joint(name, base, x, y, z) {
    const p = [x, y, z],
      b = bones[base],
      node = doc.createNode(name).setTranslation(p.map((v, i) => v - (b?.p[i] || 0)));
    (b?.node || parent).addChild(node);
    bones[name] = { node, p, index: ibm.length / 16 };
    skin.addJoint(node);
    ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1);
  }
  const pelvis = old ? -0.093 : fairy ? -0.04 : -0.153,
    shoulder = old ? 0.185 : fairy ? 0.166 : 0.08,
    hip = old ? 0.081 : fairy ? 0.045 : 0.062,
    knee = (pelvis - 0.445) / 2;
  joint('Hips', null, 0, cat ? -0.105 : bird ? -0.214 : pelvis, 0);
  joint('Chest', 'Hips', 0, cat ? -0.096 : bird ? -0.09 : pelvis + 0.085, cat ? 0.177 : 0);
  joint(
    'Head',
    'Chest',
    0,
    cat ? 0 : bird ? -0.015 : old ? 0.24 : fairy ? 0.205 : 0.145,
    cat ? 0.29 : bird ? 0.05 : 0,
  );
  if (cat) {
    joint('Tail', 'Hips', 0, -0.044, -0.145);
    joint('TailEnd', 'Tail', 0, -0.176, -0.32);
  }
  for (const i of sides) {
    const s = i > 0 ? 'L' : 'R';
    if (cat) {
      joint('Ear' + s, 'Head', i * 0.103, 0.22, 0.292);
      for (const leg of ['Front', 'Back']) {
        const z = leg === 'Front' ? 0.245 : -0.078;
        joint(leg + s, leg === 'Front' ? 'Chest' : 'Hips', i * 0.069, -0.117, z);
        joint(leg + 'Knee' + s, leg + s, i * 0.071, -0.237, z - 0.028);
        joint(leg + 'Paw' + s, leg + 'Knee' + s, i * 0.071, -0.305, z);
      }
    } else if (bird) {
      joint('Wing' + s, 'Chest', i * 0.1, -0.058, 0.013);
      joint('Tip' + s, 'Wing' + s, i * 0.282, -0.057, 0);
      joint('Foot' + s, 'Hips', i * 0.077, -0.298, 0.016);
    } else {
      joint('Arm' + s, 'Chest', i * (old ? 0.145 : fairy ? 0.073 : 0.104), shoulder, 0);
      joint(
        'Elbow' + s,
        'Arm' + s,
        i * (old ? 0.25 : fairy ? 0.137 : 0.19),
        old ? 0.071 : fairy ? 0.055 : -0.019,
        0,
      );
      joint(
        'Hand' + s,
        'Elbow' + s,
        i * (old ? 0.335 : fairy ? 0.193 : 0.245),
        old ? -0.04 : fairy ? -0.026 : -0.099,
        0.025,
      );
      joint('Thigh' + s, 'Hips', i * hip, pelvis, 0);
      joint('Knee' + s, 'Thigh' + s, i * hip, knee, 0.008);
      joint('Foot' + s, 'Knee' + s, i * hip, -0.445, 0);
      if (fairy) joint('Wing' + s, 'Chest', i * 0.037, 0.133, -0.024);
      if (girl) joint('Braid' + s, 'Head', i * 0.117, 0.213, -0.054);
    }
  }
  skin.setSkeleton(bones.Hips.node).setInverseBindMatrices(access('MAT4', new Float32Array(ibm)));
  actor.setSkin(skin);
  // Split each anatomical region progressively at the hinge lines. Blend a narrow
  // shoulder band and keep the palms, face, toes and wing tips rigid.
  const weights = new Float32Array(count * 4),
    indices = new Uint8Array(count * 4);
  for (let k = 0; k < count; k++) {
    const [x, y, z] = pos.getElement(k, []),
      a = abs(x),
      s = x > 0 ? 'L' : 'R';
    const parts = [];
    let rest = 1;
    const give = (name, value) => {
      if (value > 0 && rest > 0) {
        parts.push([bones[name].index, value * rest]);
        rest *= 1 - value;
      }
    };
    if (cat) {
      give('Ear' + s, smooth(0.206, 0.284, y) * smooth(0.036, 0.096, a));
      give('Head', smooth(-0.07, 0.04, y) * smooth(0.172, 0.255, z));
      const tail = smooth(-0.13, -0.2, z) * smooth(-0.187, -0.139, y + max(0, -z - 0.188) * 0.97);
      give('TailEnd', tail * smooth(-0.244, -0.381, z));
      give('Tail', tail);
      const leg = z > 0.083 ? 'Front' : 'Back';
      const limb = smooth(-0.115, -0.215, y) * smooth(0.016, 0.065, abs(z - 0.08));
      give(leg + 'Paw' + s, limb * smooth(-0.28, -0.321, y));
      give(leg + 'Knee' + s, limb * smooth(-0.206, -0.257, y));
      give(leg + s, limb);
      give('Chest', smooth(-0.064, 0.194, z));
    } else if (bird) {
      const wing =
        a > 0.223
          ? 1
          : smooth(0.097, 0.172, a) *
            smooth(0.045, -0.007, y - 0.15 * max(0, a - 0.17)) *
            smooth(-0.24, -0.164, y);
      give('Tip' + s, wing * smooth(0.226, 0.338, a));
      give('Wing' + s, wing);
      give('Head', smooth(-0.05, 0.026, y));
      give('Foot' + s, smooth(-0.282, -0.34, y) * smooth(-0.15, -0.05, z));
      give('Chest', smooth(-0.22, -0.108, y));
    } else {
      if (fairy)
        give(
          'Wing' + s,
          smooth(-0.009, -0.045, z) * smooth(0.008, 0.05, a) * smooth(0.01, 0.055, y),
        );
      if (girl)
        give(
          'Braid' + s,
          smooth(0.06, 0.126, a) *
            smooth(-0.025, -0.079, z) *
            smooth(0.243, 0.175, y) *
            smooth(-0.01, 0.06, y),
        );
      give(
        'Head',
        smooth(old ? 0.204 : fairy ? 0.181 : 0.116, old ? 0.252 : fairy ? 0.225 : 0.168, y),
      );
      const u = old ? 0.147 : fairy ? 0.065 : 0.091;
      // Piecewise midpoint separator tracing the measured air gap between torso/hips and arm/hand
      // so 0% of overalls/shorts hip vertices get arm weight and 100% of fingers stay on HandL/R.
      const gapTable = old
        ? [
            [0.16, 0.148],
            [0.04, 0.164],
            [-0.02, 0.172],
            [-0.08, 0.21],
            [-0.16, 0.23],
          ]
        : fairy
          ? [
              [0.14, 0.07],
              [0.02, 0.102],
              [-0.04, 0.13],
              [-0.1, 0.16],
              [-0.16, 0.175],
            ]
          : girl
            ? [
                [0.06, 0.096],
                [-0.02, 0.108],
                [-0.08, 0.136],
                [-0.14, 0.165],
                [-0.22, 0.185],
              ]
            : [
                [0.06, 0.094],
                [-0.02, 0.108],
                [-0.08, 0.124],
                [-0.14, 0.15],
                [-0.22, 0.165],
              ];
      let edge = gapTable[gapTable.length - 1][1];
      if (y >= gapTable[0][0]) edge = gapTable[0][1];
      else {
        for (let gi = 0; gi < gapTable.length - 1; gi++) {
          const [y0, x0] = gapTable[gi],
            [y1, x1] = gapTable[gi + 1];
          if (y <= y0 && y >= y1) {
            edge = x0 + ((x1 - x0) * (y0 - y)) / (y0 - y1);
            break;
          }
        }
      }
      const band = y < (old ? 0.02 : fairy ? 0.04 : -0.02) ? 0.008 : 0.014;
      const arm =
        smooth(edge - band, edge + band, a) *
        (old ? smooth(-0.113, -0.071, z) : 1) *
        smooth(shoulder + 0.09, shoulder, y) *
        smooth(old ? -0.27 : fairy ? -0.18 : -0.28, old ? -0.22 : fairy ? -0.14 : -0.24, y);
      const reach = (a - u) * 0.72 + (shoulder - y) * 0.69;
      give(
        'Hand' + s,
        arm *
          smooth(old ? 0.245 : fairy ? 0.206 : 0.207, old ? 0.303 : fairy ? 0.249 : 0.246, reach),
      );
      give(
        'Elbow' + s,
        arm *
          smooth(old ? 0.118 : fairy ? 0.104 : 0.095, old ? 0.19 : fairy ? 0.162 : 0.163, reach),
      );
      give('Arm' + s, arm);
      const leg = smooth(pelvis + 0.04, pelvis - (fairy ? 0.085 : 0.062), y);
      give('Foot' + s, smooth(-0.407, -0.458, y));
      give('Knee' + s, smooth(knee + 0.043, knee - 0.05, y));
      give('Thigh' + s, leg);
      give('Chest', smooth(pelvis + 0.004, shoulder - 0.025, y));
    }
    give('Hips', 1);
    parts.sort((a, b) => b[1] - a[1]);
    parts.length = Math.min(parts.length, 4);
    const sum = parts.reduce((n, v) => n + v[1], 0);
    parts.forEach(([j, w], i) => {
      indices[k * 4 + i] = j;
      weights[k * 4 + i] = w / sum;
    });
  }
  prim
    .setAttribute('JOINTS_0', access('VEC4', indices))
    .setAttribute('WEIGHTS_0', access('VEC4', weights));
  const clips = cat
    ? ['Idle', 'Walk', 'Run', 'Pounce', 'Sit', 'WarmHands', 'Wish', 'Cheer', 'Wave']
    : bird || fairy
      ? ['Hover', 'Fly', 'Sit', 'WarmHands', 'Wish', 'Cheer', 'Wave']
      : ['Idle', 'Walk', 'Run', 'Wave', 'Jump', 'Sit', 'WarmHands', 'Wish', 'Cheer', 'Skate'];
  for (const name of clips) {
    const walk = name === 'Walk',
      run = name === 'Run',
      stride = walk || run,
      wave = name === 'Wave',
      jump = name === 'Jump' || name === 'Pounce',
      sit = name === 'Sit',
      warm = name === 'WarmHands',
      wish = name === 'Wish',
      cheer = name === 'Cheer',
      skate = name === 'Skate';
    const duration = {
      Idle: 5.2,
      Walk: old ? 1.18 : 0.88,
      Run: cat ? 0.56 : 0.62,
      Wave: 1.75,
      Jump: 0.78,
      Hover: 1.35,
      Fly: 0.72,
      Pounce: 0.68,
      Sit: 4.8,
      WarmHands: 2.6,
      Wish: 3.2,
      Cheer: 1.5,
      Skate: 1.7,
    }[name];
    const clip = doc.createAnimation(name),
      N = 56,
      tracks = {};
    const time = access(
      'SCALAR',
      Float32Array.from({ length: N + 1 }, (_, j) => (duration * j) / N),
    );
    function add(bone, values, path = 'rotation') {
      const t = (tracks[bone + path] ??= { bone, path, data: [] });
      t.data.push(...values);
    }
    const rot = (bone, x = 0, y = 0, z = 0) =>
      add(bone, new Quaternion().setFromEuler(new Euler(x, y, z, 'XYZ')).toArray());
    for (let j = 0; j <= N; j++) {
      const t = j / N,
        q = t * tau,
        beat = sin(q),
        breathe = sin(q * 2),
        slow = sin(q * 0.5 * 2), // 1 cycle gentle drift
        up = sin(t * PI),
        hello = wave ? smooth(0.04, 0.24, t) * smooth(0.96, 0.72, t) : 0,
        // Wish curve: gather to heart (0..0.38), pause & lift skyward (0.38..0.82), gentle settle (0.82..1)
        wishHeart = wish ? smooth(0, 0.22, t) * smooth(0.56, 0.34, t) : 0,
        wishLift = wish ? smooth(0.32, 0.64, t) * smooth(1.0, 0.82, t) : 0;
      let lift = 0;
      let swayX = 0;
      if (cat) {
        const gallop = run;
        const crouch = jump ? smooth(0, 0.22, t) * smooth(0.45, 0.25, t) : 0;
        const spring = jump ? smooth(0.22, 0.45, t) * smooth(0.95, 0.62, t) : 0;
        lift = gallop
          ? 0.035 * max(0, sin(q - 0.4))
          : walk
            ? 0.011 * abs(beat)
            : jump
              ? -0.025 * crouch + 0.068 * spring
              : sit
                ? -0.042
                : cheer
                  ? 0.032 * abs(sin(q * 2))
                  : 0;
        rot(
          'Hips',
          sit ? -0.22 : gallop ? 0.14 * cos(q) : wish ? -0.18 * wishLift : 0,
          stride ? -0.06 * beat : 0,
          walk ? 0.04 * cos(q) : 0,
        );
        rot(
          'Chest',
          (sit ? 0.16 : 0) + 0.036 * breathe + (gallop ? -0.18 * sin(q) : 0) - 0.14 * wishLift,
          stride ? 0.085 * beat : 0.04 * sin(q),
          sit ? 0.025 * sin(q) : 0,
        );
        rot(
          'Head',
          -0.06 +
            0.055 * breathe +
            (wish ? -0.34 * wishLift : warm ? 0.12 + 0.06 * sin(q * 2) : 0) +
            (sit ? 0.08 * sin(q) : 0),
          stride ? -0.045 * beat : 0.26 * sin(q) + 0.08 * sin(q * 2),
          0.085 * cos(q) + (wave ? 0.14 * hello : 0),
        );
        rot(
          'Tail',
          (sit ? 0.52 : 0.26) + 0.19 * sin(2 * q) + (cheer ? 0.25 : 0),
          (cheer ? 0.85 : sit ? 0.42 : 0.56) * sin(q * (cheer ? 3 : 1)),
        );
        rot('TailEnd', 0.32 * cos(q), 0.44 * sin(q * (cheer ? 3 : 1) - 0.94));
        for (const i of sides) {
          const s = i > 0 ? 'L' : 'R';
          const earTwitch = Math.pow(max(0, sin(3 * q + i * 1.4)), 14);
          rot('Ear' + s, wish ? -0.12 * wishLift : 0, 0, i * 0.26 * earTwitch);
          for (const leg of ['Front', 'Back']) {
            const isFront = leg === 'Front';
            const p = (isFront ? 1 : -1) * i;
            if (sit || warm) {
              const pawLift = warm && isFront ? 0.22 + 0.16 * sin(q * 2 + i) : 0;
              rot(leg + s, isFront ? -0.22 - pawLift : -0.78);
              rot(leg + 'Knee' + s, isFront ? 0.35 : 1.12);
              rot(leg + 'Paw' + s, isFront ? 0.15 : -0.28);
            } else if (wave && isFront && i > 0) {
              rot(leg + s, -1.05 * hello);
              rot(leg + 'Knee' + s, 0.55 * hello);
              rot(leg + 'Paw' + s, 0.35 * hello * sin(q * 4));
            } else if (gallop) {
              const gPhase = isFront ? q : q + PI * 0.72;
              const swing = 0.62 * sin(gPhase);
              const bend = 0.56 * max(0, cos(gPhase));
              rot(leg + s, -swing - bend * 0.35);
              rot(leg + 'Knee' + s, bend);
              rot(leg + 'Paw' + s, swing - bend * 0.45);
            } else {
              const swing = walk
                ? p * beat * 0.52
                : jump
                  ? isFront
                    ? -0.72 * spring + 0.35 * crouch
                    : 0.68 * spring - 0.4 * crouch
                  : cheer && isFront
                    ? -0.45 * abs(sin(q * 2 + i))
                    : 0;
              const bend = walk ? 0.52 * max(0, p * cos(q)) : jump ? 0.65 * crouch : 0;
              rot(leg + s, -swing - bend * 0.45);
              rot(leg + 'Knee' + s, bend);
              rot(leg + 'Paw' + s, swing - bend * 0.55);
            }
          }
        }
      } else {
        const hover = bird || fairy;
        // Organic anticipation & landing cushion for Jump
        const jumpCrouch = jump ? smooth(0, 0.14, t) * smooth(0.32, 0.16, t) : 0;
        const jumpAir = jump ? smooth(0.14, 0.38, t) * smooth(0.92, 0.74, t) : 0;
        const jumpLand = jump ? smooth(0.76, 0.88, t) * smooth(1.0, 0.88, t) : 0;

        if (!hover) {
          if (stride) {
            // Double-frequency vertical bob with smooth weight drop at heel-strike
            lift = (run ? -0.052 : old ? -0.014 : -0.032) * (0.5 - 0.5 * cos(2 * q));
            swayX = (run ? 0.018 : 0.015) * cos(q);
          } else if (skate) {
            lift = -0.022 * abs(sin(q));
            swayX = 0.048 * sin(q);
          } else if (jump) {
            lift = -0.042 * jumpCrouch + 0.018 * jumpAir - 0.036 * jumpLand;
          } else if (sit) {
            lift = old ? -0.15 : -0.165;
          } else if (cheer) {
            lift = 0.035 * max(0, sin(q * 2)) - 0.014 * max(0, -sin(q * 2));
          } else {
            lift = 0.005 * breathe;
            swayX = 0.007 * sin(q);
          }
        } else {
          // Ethereal organic hover drift
          lift = sit ? -0.06 + 0.012 * breathe : 0.018 * sin(q) + 0.007 * cos(q * 2);
          swayX = sit ? 0 : 0.01 * cos(q);
        }

        rot(
          'Hips',
          run
            ? 0.11 + 0.02 * cos(2 * q)
            : skate
              ? 0.085
              : sit
                ? -0.08
                : warm
                  ? 0.12
                  : jump
                    ? 0.16 * jumpCrouch + 0.07 * jumpAir + 0.12 * jumpLand
                    : wish
                      ? 0.07 * wishHeart - 0.05 * wishLift
                      : 0,
          stride ? -0.11 * beat : skate ? 0.18 * sin(q) : 0.025 * slow,
          stride ? 0.052 * cos(q) : skate ? -0.15 * sin(q) : cheer ? 0.06 * sin(q) : 0.014 * slow,
        );
        rot(
          'Chest',
          hover
            ? (sit ? 0.05 : 0.11) + 0.04 * breathe - 0.14 * wishLift
            : stride
              ? (run ? 0.09 : 0.045) + 0.018 * cos(2 * q)
              : sit
                ? 0.06 + 0.024 * breathe
                : warm
                  ? 0.18 + 0.028 * breathe
                  : wish
                    ? 0.11 * wishHeart - 0.16 * wishLift
                    : skate
                      ? 0.12
                      : 0.022 * breathe,
          stride ? 0.22 * beat : skate ? -0.14 * sin(q) : warm ? 0.04 * sin(q) : -0.042 * beat,
          stride ? -0.065 * cos(q) : skate ? -0.11 * sin(q) : cheer ? -0.08 * sin(q) : 0.02 * beat,
        );
        rot(
          'Head',
          hover
            ? 0.06 * breathe - 0.28 * wishLift
            : stride
              ? 0.025 * breathe - 0.04
              : wish
                ? 0.16 * wishHeart - 0.34 * wishLift
                : warm
                  ? 0.14 + 0.04 * sin(q * 2)
                  : sit
                    ? 0.04 * breathe + 0.05 * sin(q)
                    : 0.038 * breathe,
          stride
            ? -0.12 * beat
            : sit
              ? 0.24 * sin(q) + 0.09 * sin(q * 2)
              : warm
                ? 0.12 * sin(q)
                : 0.2 * sin(q) + 0.06 * cos(q * 2),
          hello * 0.13 + (cheer ? 0.1 * sin(q) : 0) + 0.04 * cos(q),
        );

        for (const i of sides) {
          const s = i > 0 ? 'L' : 'R',
            p = q + (i < 0 ? PI : 0),
            k = sin(p),
            swing = max(0, cos(p));

          if (hover) {
            const wingFreq = bird
              ? name === 'Fly' || cheer
                ? 4
                : 3
              : name === 'Fly' || cheer
                ? 5
                : 4;
            const flap = sin(q * wingFreq);
            const wingLift = wish ? wishLift * 0.45 : cheer ? 0.28 : 0;
            rot(
              'Wing' + s,
              0,
              i * (bird ? 0.14 + wingLift * 0.3 : 0.32 + 0.42 * flap),
              i * (bird ? 0.68 * flap + wingLift * 0.45 : 0.06 * breathe + wingLift * 0.2),
            );
            if (bird) {
              rot('Tip' + s, 0, 0, i * 0.42 * sin(q * wingFreq - 0.95));
              rot('Foot' + s, sit ? 0.72 : 0.34 + 0.18 * beat);
              continue;
            }
          }

          const greet = i > 0 ? hello : 0;
          const relax = old ? 0.54 : fairy ? 0.08 : 0.44;

          if (warm) {
            // Arms gently extended forward toward the bonfire, rubbing/warming hands
            const rub = sin(q * 2 + i * 0.8);
            rot('Arm' + s, -0.78 + 0.07 * rub, i * -0.26, i * (-0.18 + 0.05 * rub));
            rot('Elbow' + s, -0.62 - 0.12 * cos(q * 2), i * 0.18, i * 0.14);
            rot('Hand' + s, 0.12 * rub, 0, i * 0.18 * rub);
          } else if (wish) {
            // Clasped gently to heart, then gracefully sweeping skyward!
            const ax = -0.82 * wishHeart - 1.55 * wishLift - 0.07 * (1 - wishHeart - wishLift);
            const ay = i * (-0.36 * wishHeart + 0.16 * wishLift);
            const az = i * (-relax * (1 - wishLift) + 0.15 * wishHeart + 0.52 * wishLift);
            rot('Arm' + s, ax, ay, az);
            rot(
              'Elbow' + s,
              -1.15 * wishHeart - 0.22 * wishLift - 0.15 * (1 - wishHeart - wishLift),
              0,
              i * 0.15 * wishHeart,
            );
            rot('Hand' + s, 0.18 * wishLift, 0, i * 0.12 * wishLift);
          } else if (cheer) {
            const cheerWave = sin(q * 2 + i * 0.4);
            rot('Arm' + s, -0.32 + 0.14 * cheerWave, 0, i * (1.28 + 0.24 * cheerWave));
            rot('Elbow' + s, -0.38 - 0.16 * cheerWave, 0, i * (0.28 + 0.18 * cheerWave));
            rot('Hand' + s, 0.15, 0, i * 0.22 * cheerWave);
          } else if (sit) {
            rot('Arm' + s, -0.34 + 0.04 * breathe, i * -0.08, i * (-relax * 0.82 + 0.02 * slow));
            rot('Elbow' + s, -0.58 - 0.05 * breathe, 0, i * -0.05);
            rot('Hand' + s, 0.12, 0, 0);
          } else if (skate) {
            rot('Arm' + s, 0.28 * sin(p), 0, i * (0.34 + 0.14 * cos(p)));
            rot('Elbow' + s, -0.32 - 0.14 * max(0, sin(p)), 0, 0);
            rot('Hand' + s, 0.08, 0, 0);
          } else {
            // Natural walking/running/waving/jumping arm motion with delayed elbow & wrist follow-through
            const armSwing = stride ? sin(p) * (run ? 0.66 : 0.43) - (run ? 0.18 : 0) : 0;
            const elbowLag = stride ? -0.18 - (run ? 0.72 : 0.24) * max(0, sin(p - 0.55)) : -0.15;
            rot(
              'Arm' + s,
              stride
                ? armSwing
                : -0.06 + 0.045 * breathe - 0.56 * greet + 0.22 * jumpCrouch - 0.35 * jumpAir,
              0,
              i *
                (-relax +
                  0.038 * beat +
                  greet * 1.82 +
                  (jump ? 1.05 * jumpAir - 0.18 * jumpCrouch : 0)),
            );
            rot(
              'Elbow' + s,
              stride ? elbowLag : -0.16 - 0.24 * jumpCrouch,
              0,
              i * (greet * (0.9 + 0.35 * sin(4 * q)) - 0.06),
            );
            rot(
              'Hand' + s,
              stride ? 0.14 * sin(p - 0.9) : 0.12,
              0,
              greet * 0.38 * sin(4 * q - 0.48),
            );
          }

          if (girl) {
            rot(
              'Braid' + s,
              stride ? 0.26 * sin(p - 0.52) : cheer ? 0.22 * sin(q * 2) : 0.1 * breathe,
              0,
              i * (0.08 * breathe + (skate ? 0.14 * sin(q) : 0)),
            );
          }

          if (stride) {
            // Two-link sagittal IK with crisp heel-strike and toe-off roll
            const span = run ? 0.182 : old ? 0.095 : 0.134;
            const f = (p / tau) % 1;
            const advance = span * (f < 0.25 ? sin(p) : f < 0.75 ? 2 - 4 * f : sin(p));
            const L = 0.445 + pelvis;
            const height = L + lift - (run ? 0.082 : 0.046) * swing;
            const flex = 2 * Math.acos(min(1, Math.hypot(advance, height) / L));
            const thigh = -Math.atan2(advance, height) - flex / 2;
            rot('Thigh' + s, thigh, 0, -i * 0.042);
            rot('Knee' + s, flex);
            rot('Foot' + s, -thigh - flex + 0.34 * swing - (run ? 0.09 : 0));
          } else if (skate) {
            const push = max(0, sin(p));
            const glide = max(0, -sin(p));
            rot('Thigh' + s, 0.27 * push - 0.36 * glide, 0, i * (0.28 * push - 0.05));
            rot('Knee' + s, 0.5 * glide + 0.21 * push);
            rot('Foot' + s, -0.19 * glide - 0.23 * push, i * 0.24 * push);
          } else if (sit) {
            const footSwing = 0.08 * sin(q + i * 1.1);
            rot('Thigh' + s, -1.24, i * 0.08, -i * 0.06);
            rot('Knee' + s, 1.28 + footSwing);
            rot('Foot' + s, -0.14 - footSwing * 0.5);
          } else {
            const bend = jump
              ? 0.62 * jumpCrouch + (i > 0 ? 0.78 : 0.38) * jumpAir + 0.52 * jumpLand
              : fairy
                ? 0.2 + 0.11 * i * breathe
                : cheer
                  ? 0.22 * max(0, -sin(q * 2))
                  : 0.02 + 0.015 * sin(q + i);
            rot('Thigh' + s, -bend * 0.66, 0, -i * 0.036);
            rot('Knee' + s, bend * 1.24);
            rot('Foot' + s, fairy ? 0.58 : -0.52 * bend);
          }
        }
      }
      const [x, y, z] = bones.Hips.p;
      add('Hips', [x + swayX, y + lift, z], 'translation');
    }
    for (const { bone, path, data } of Object.values(tracks)) {
      const out = access(path === 'rotation' ? 'VEC4' : 'VEC3', new Float32Array(data));
      const sampler = doc
        .createAnimationSampler()
        .setInput(time)
        .setInterpolation('LINEAR')
        .setOutput(out);
      clip
        .addSampler(sampler)
        .addChannel(
          doc
            .createAnimationChannel()
            .setSampler(sampler)
            .setTargetNode(bones[bone].node)
            .setTargetPath(path),
        );
    }
  }
  if (editable) {
    const web = tex.getImage();
    tex.setMimeType('image/png').setImage(await sharp(web).png().toBuffer());
    doc.createExtension(EXTTextureWebP).dispose();
    await io.write('.world-check/rig-source/' + id + '.glb', doc);
    tex.setMimeType('image/webp').setImage(web);
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 15 }));
  await io.write('public/cast/' + id + '.glb', doc);
  console.log(id, count, 'vertices,', ibm.length / 16, 'bones,', clips.join(', '));
}
