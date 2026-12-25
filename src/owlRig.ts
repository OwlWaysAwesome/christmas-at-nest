import * as THREE from 'three';

export type OwlAnimationName = 'idle' | 'happyFlap' | 'hop' | 'waddle' | 'lookAround';

export const OWL_ANIMATION_NAMES: OwlAnimationName[] = [
  'idle',
  'happyFlap',
  'hop',
  'waddle',
  'lookAround',
];

export const BONE_IDX = {
  ROOT: 0,
  BODY: 1,
  HEAD: 2,
  TUFT_L: 3,
  TUFT_R: 4,
  WING_L_UPPER: 5,
  WING_L_TIP: 6,
  WING_R_UPPER: 7,
  WING_R_TIP: 8,
  TAIL: 9,
  LEG_L: 10,
  LEG_R: 11,
} as const;

const BONE_COUNT = 12;

export interface OwlSkeletonBundle {
  rootBone: THREE.Bone;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
}

/**
 * Builds the 12-bone anatomical hierarchy matched to the normalized owl_mesh.glb
 * coordinates (X in [-0.745, +0.745], Y in [0.0, 1.80], Z in [-0.633, +0.633]).
 */
export function createOwlSkeleton(): OwlSkeletonBundle {
  const root = new THREE.Bone();
  root.name = 'owl_root';
  root.position.set(0, 0, 0);

  const body = new THREE.Bone();
  body.name = 'owl_body';
  body.position.set(0, 0.56, 0);
  root.add(body);

  const head = new THREE.Bone();
  head.name = 'owl_head';
  head.position.set(0, 0.42, 0.02); // world (0, 0.98, 0.02)
  body.add(head);

  const tuftL = new THREE.Bone();
  tuftL.name = 'owl_tuft_L';
  tuftL.position.set(-0.36, 0.56, 0.02); // world (-0.36, 1.54, 0.04)
  head.add(tuftL);

  const tuftR = new THREE.Bone();
  tuftR.name = 'owl_tuft_R';
  tuftR.position.set(0.36, 0.56, 0.02); // world (+0.36, 1.54, 0.04)
  head.add(tuftR);

  const wingLUpper = new THREE.Bone();
  wingLUpper.name = 'owl_wing_L_upper';
  wingLUpper.position.set(-0.37, 0.25, -0.02); // world (-0.37, 0.81, -0.02)
  body.add(wingLUpper);

  const wingLTip = new THREE.Bone();
  wingLTip.name = 'owl_wing_L_tip';
  wingLTip.position.set(-0.22, -0.24, -0.02); // world (-0.59, 0.57, -0.04)
  wingLUpper.add(wingLTip);

  const wingRUpper = new THREE.Bone();
  wingRUpper.name = 'owl_wing_R_upper';
  wingRUpper.position.set(0.37, 0.25, -0.02); // world (+0.37, 0.81, -0.02)
  body.add(wingRUpper);

  const wingRTip = new THREE.Bone();
  wingRTip.name = 'owl_wing_R_tip';
  wingRTip.position.set(0.22, -0.24, -0.02); // world (+0.59, 0.57, -0.04)
  wingRUpper.add(wingRTip);

  const tail = new THREE.Bone();
  tail.name = 'owl_tail';
  tail.position.set(0, -0.26, -0.24); // world (0, 0.30, -0.24)
  body.add(tail);

  const legL = new THREE.Bone();
  legL.name = 'owl_leg_L';
  legL.position.set(-0.19, -0.34, 0.01); // world (-0.19, 0.22, 0.01)
  body.add(legL);

  const legR = new THREE.Bone();
  legR.name = 'owl_leg_R';
  legR.position.set(0.19, -0.34, 0.01); // world (+0.19, 0.22, 0.01)
  body.add(legR);

  const bones: THREE.Bone[] = [
    root,
    body,
    head,
    tuftL,
    tuftR,
    wingLUpper,
    wingLTip,
    wingRUpper,
    wingRTip,
    tail,
    legL,
    legR,
  ];

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  return { rootBone: root, bones, skeleton };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes anatomical bone weights for the welded owl BufferGeometry, then runs
 * mesh-connectivity Laplacian weight smoothing (never smoothing across empty air
 * between wings and belly!) before packing top-4 normalized skinIndex / skinWeight.
 */
export function computeOwlSkinWeights(geometry: THREE.BufferGeometry): void {
  const posAttr = geometry.getAttribute('position');
  const idxAttr = geometry.getIndex();
  const vertCount = posAttr.count;

  const weights = new Float32Array(vertCount * BONE_COUNT);

  for (let i = 0; i < vertCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const absX = Math.abs(x);
    const base = i * BONE_COUNT;

    // 1) Head vs Body blend across neck collar (y in [0.88, 1.03])
    const headT = smoothstep(0.88, 1.03, y);

    // 2) Ear tufts on top corners of head (y > 1.44, |x| > 0.27)
    const tuftMask = smoothstep(1.42, 1.58, y) * smoothstep(0.25, 0.42, absX) * headT;

    // 3) Wings outside plump torso oval profile (y in [0.22, 0.90])
    // Keep belly completely round and untouched when wings flap high!
    const torsoFrac = THREE.MathUtils.clamp((y - 0.22) / 0.68, 0, 1);
    const torsoRx = 0.342 + 0.078 * Math.sin(torsoFrac * Math.PI);
    const wingYMask = smoothstep(0.2, 0.3, y) * (1.0 - smoothstep(0.84, 0.94, y));
    // Also exclude back tail region from wing assignment
    const notTail = smoothstep(-0.34, -0.18, z) + smoothstep(0.4, 0.48, absX);
    const wingTotal =
      smoothstep(torsoRx, torsoRx + 0.06, absX) *
      wingYMask *
      Math.min(1.0, notTail) *
      (1.0 - headT);

    // Upper wing vs flexible outer primary tips (further out & lower -> tip bone!)
    const wingReach = Math.hypot(Math.max(0, absX - 0.36), Math.max(0, 0.81 - y));
    const wingTipFrac = smoothstep(0.24, 0.48, wingReach);

    // 4) Fanned rear tail feathers (z < -0.22, y < 0.48)
    const tailMask =
      smoothstep(-0.2, -0.34, z) *
      (1.0 - smoothstep(0.36, 0.5, y)) *
      (1.0 - wingTotal) *
      (1.0 - headT);

    // 5) Legs & feet (y < 0.27, front/mid Z)
    const legMask =
      (1.0 - smoothstep(0.16, 0.28, y)) *
      smoothstep(-0.26, -0.1, z) *
      (1.0 - tailMask);

    // Assign clean raw weights
    let wBody = 1.0;

    // Head & ear tufts
    const wHeadTotal = headT;
    wBody *= 1.0 - wHeadTotal;
    const wTuft = wHeadTotal * tuftMask * 0.92;
    const wHead = wHeadTotal - wTuft;

    // Wings
    const wWing = wBody * wingTotal;
    wBody -= wWing;
    const wWingTip = wWing * wingTipFrac;
    const wWingUpper = wWing - wWingTip;

    // Tail
    const wTail = wBody * tailMask;
    wBody -= wTail;

    // Legs
    const wLeg = wBody * legMask;
    wBody -= wLeg;

    weights[base + BONE_IDX.BODY] = wBody;
    weights[base + BONE_IDX.HEAD] = wHead;

    if (x < 0) {
      weights[base + BONE_IDX.TUFT_L] = wTuft;
      weights[base + BONE_IDX.WING_L_UPPER] = wWingUpper;
      weights[base + BONE_IDX.WING_L_TIP] = wWingTip;
      weights[base + BONE_IDX.LEG_L] = wLeg;
    } else {
      weights[base + BONE_IDX.TUFT_R] = wTuft;
      weights[base + BONE_IDX.WING_R_UPPER] = wWingUpper;
      weights[base + BONE_IDX.WING_R_TIP] = wWingTip;
      weights[base + BONE_IDX.LEG_R] = wLeg;
    }
    weights[base + BONE_IDX.TAIL] = wTail;
  }

  // Build mesh-connectivity adjacency list for topology-aware Laplacian smoothing
  if (idxAttr) {
    const neighbors: Array<Set<number>> = Array.from({ length: vertCount }, () => new Set<number>());
    const triCount = Math.floor(idxAttr.count / 3);
    for (let t = 0; t < triCount; t++) {
      const a = idxAttr.getX(t * 3);
      const b = idxAttr.getX(t * 3 + 1);
      const c = idxAttr.getX(t * 3 + 2);
      neighbors[a].add(b);
      neighbors[a].add(c);
      neighbors[b].add(a);
      neighbors[b].add(c);
      neighbors[c].add(a);
      neighbors[c].add(b);
    }

    const tmp = new Float32Array(weights.length);
    const smoothIterations = 4;
    const alpha = 0.42;

    for (let iter = 0; iter < smoothIterations; iter++) {
      for (let i = 0; i < vertCount; i++) {
        const nbrs = neighbors[i];
        const base = i * BONE_COUNT;
        if (nbrs.size === 0) {
          for (let b = 0; b < BONE_COUNT; b++) tmp[base + b] = weights[base + b];
          continue;
        }
        const invDeg = 1.0 / nbrs.size;
        for (let b = 0; b < BONE_COUNT; b++) {
          let sum = 0;
          for (const n of nbrs) {
            sum += weights[n * BONE_COUNT + b];
          }
          tmp[base + b] = weights[base + b] * (1.0 - alpha) + sum * invDeg * alpha;
        }
      }
      weights.set(tmp);
    }
  }

  // Pack top-4 bone influences per vertex into skinIndex / skinWeight
  const skinIndices = new Uint16Array(vertCount * 4);
  const skinWeights = new Float32Array(vertCount * 4);

  for (let i = 0; i < vertCount; i++) {
    const base = i * BONE_COUNT;
    const topIdx = [0, 0, 0, 0];
    const topW = [0, 0, 0, 0];

    for (let b = 0; b < BONE_COUNT; b++) {
      const w = weights[base + b];
      if (w <= 1e-5) continue;
      // Insert into sorted top-4
      for (let k = 0; k < 4; k++) {
        if (w > topW[k]) {
          for (let m = 3; m > k; m--) {
            topW[m] = topW[m - 1];
            topIdx[m] = topIdx[m - 1];
          }
          topW[k] = w;
          topIdx[k] = b;
          break;
        }
      }
    }

    let sum = topW[0] + topW[1] + topW[2] + topW[3];
    if (sum <= 1e-5) {
      topIdx[0] = BONE_IDX.BODY;
      topW[0] = 1.0;
      sum = 1.0;
    }
    const invSum = 1.0 / sum;
    for (let k = 0; k < 4; k++) {
      skinIndices[i * 4 + k] = topIdx[k];
      skinWeights[i * 4 + k] = topW[k] * invSum;
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

// ============================================================================
// Procedural Keyframe Helpers & 5 Expressive Miniature-World AnimationClips
// ============================================================================

function quatTrack(
  boneName: string,
  times: number[],
  eulersXYZ: Array<[number, number, number]>,
): THREE.QuaternionKeyframeTrack {
  const vals: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const [rx, ry, rz] of eulersXYZ) {
    e.set(rx, ry, rz, 'YXZ');
    q.setFromEuler(e);
    vals.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, vals);
}

function posTrack(
  boneName: string,
  times: number[],
  positions: Array<[number, number, number]>,
): THREE.VectorKeyframeTrack {
  const vals: number[] = [];
  for (const [x, y, z] of positions) vals.push(x, y, z);
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, vals);
}

function scaleTrack(
  boneName: string,
  times: number[],
  scales: Array<[number, number, number]>,
): THREE.VectorKeyframeTrack {
  const vals: number[] = [];
  for (const [x, y, z] of scales) vals.push(x, y, z);
  return new THREE.VectorKeyframeTrack(`${boneName}.scale`, times, vals);
}

/**
 * Generates 5 smooth, looping AnimationClips ready for THREE.AnimationMixer:
 * - `idle`       (4.8s): gentle breathing, curious micro-head tilt, ear twitch, wing settle
 * - `happyFlap`  (1.4s): joyful flapping wings with flexible overlapping wingtip lag & bounce
 * - `hop`        (1.2s): anticipation squash -> airborne hop with flaring balance wings -> landing
 * - `waddle`     (1.1s): cute side-to-side owl waddle with alternating feet & stabilized head
 * - `lookAround` (3.6s): classic curious owl head swivel left/right with expressive tilts
 */
export function createOwlAnimationClips(): Record<OwlAnimationName, THREE.AnimationClip> {
  // 1) IDLE (4.8s loop — exact neutral pose at t=0 for crisp reference inspection!)
  const idleT = [0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8];
  const idle = new THREE.AnimationClip('idle', 4.8, [
    posTrack('owl_root', [0, 4.8], [[0, 0, 0], [0, 0, 0]]),
    scaleTrack('owl_body', idleT, [
      [1.0, 1.0, 1.0],
      [1.012, 1.015, 1.012],
      [0.996, 0.994, 0.996],
      [1.012, 1.016, 1.012],
      [0.995, 0.994, 0.995],
      [1.01, 1.014, 1.01],
      [1.0, 1.0, 1.0],
    ]),
    quatTrack('owl_head', idleT, [
      [0, 0, 0],
      [0.025, 0.08, 0.04],
      [0.01, 0.04, 0.02],
      [-0.02, -0.09, -0.045],
      [0.015, -0.05, -0.02],
      [0.02, 0.04, 0.02],
      [0, 0, 0],
    ]),
    quatTrack('owl_tuft_L', idleT, [
      [0, 0, 0],
      [0, 0, -0.05],
      [0, 0, 0.02],
      [0, 0, -0.06],
      [0, 0, 0.01],
      [0, 0, -0.03],
      [0, 0, 0],
    ]),
    quatTrack('owl_tuft_R', idleT, [
      [0, 0, 0],
      [0, 0, 0.05],
      [0, 0, -0.02],
      [0, 0, 0.06],
      [0, 0, -0.01],
      [0, 0, 0.03],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_L_upper', idleT, [
      [0, 0, 0],
      [0, 0, -0.045],
      [0, 0, 0.01],
      [0, 0, -0.05],
      [0, 0, 0.01],
      [0, 0, -0.04],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_R_upper', idleT, [
      [0, 0, 0],
      [0, 0, 0.045],
      [0, 0, -0.01],
      [0, 0, 0.05],
      [0, 0, -0.01],
      [0, 0, 0.04],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_L_tip', idleT, [
      [0, 0, 0],
      [0, 0, -0.03],
      [0, 0, 0.02],
      [0, 0, -0.035],
      [0, 0, 0.015],
      [0, 0, -0.025],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_R_tip', idleT, [
      [0, 0, 0],
      [0, 0, 0.03],
      [0, 0, -0.02],
      [0, 0, 0.035],
      [0, 0, -0.015],
      [0, 0, 0.025],
      [0, 0, 0],
    ]),
    quatTrack('owl_tail', idleT, [
      [0, 0, 0],
      [0.04, 0.03, 0],
      [-0.02, 0, 0],
      [0.05, -0.03, 0],
      [-0.02, 0, 0],
      [0.03, 0.02, 0],
      [0, 0, 0],
    ]),
  ]);

  // 2) HAPPY FLAP (1.4s loop — joyful energetic wing flap with flexible wingtip lag!)
  const fT = [0, 0.175, 0.35, 0.525, 0.7, 0.875, 1.05, 1.225, 1.4];
  const happyFlap = new THREE.AnimationClip('happyFlap', 1.4, [
    posTrack('owl_root', fT, [
      [0, 0, 0],
      [0, 0.04, 0],
      [0, 0.09, 0],
      [0, 0.02, 0],
      [0, 0.0, 0],
      [0, 0.04, 0],
      [0, 0.09, 0],
      [0, 0.02, 0],
      [0, 0, 0],
    ]),
    scaleTrack('owl_body', fT, [
      [1.02, 0.97, 1.02],
      [0.98, 1.03, 0.98],
      [0.97, 1.04, 0.97],
      [1.01, 0.98, 1.01],
      [1.03, 0.96, 1.03],
      [0.98, 1.03, 0.98],
      [0.97, 1.04, 0.97],
      [1.01, 0.98, 1.01],
      [1.02, 0.97, 1.02],
    ]),
    quatTrack('owl_body', fT, [
      [0.04, 0, 0],
      [-0.03, 0, 0.025],
      [-0.05, 0, 0.03],
      [0.02, 0, 0],
      [0.04, 0, 0],
      [-0.03, 0, -0.025],
      [-0.05, 0, -0.03],
      [0.02, 0, 0],
      [0.04, 0, 0],
    ]),
    // Wing Z: negative raises Left wing outward/up, positive raises Right wing outward/up!
    quatTrack('owl_wing_L_upper', fT, [
      [0.04, 0.06, 0.06],
      [-0.08, -0.1, -0.42],
      [-0.12, -0.14, -0.58],
      [0.08, 0.08, 0.02],
      [0.05, 0.06, 0.08],
      [-0.08, -0.1, -0.42],
      [-0.12, -0.14, -0.58],
      [0.08, 0.08, 0.02],
      [0.04, 0.06, 0.06],
    ]),
    quatTrack('owl_wing_R_upper', fT, [
      [0.04, -0.06, -0.06],
      [-0.08, 0.1, 0.42],
      [-0.12, 0.14, 0.58],
      [0.08, -0.08, -0.02],
      [0.05, -0.06, -0.08],
      [-0.08, 0.1, 0.42],
      [-0.12, 0.14, 0.58],
      [0.08, -0.08, -0.02],
      [0.04, -0.06, -0.06],
    ]),
    // Flexible secondary tip lag trails slightly behind upper wing stroke!
    quatTrack('owl_wing_L_tip', fT, [
      [0, 0, -0.14],
      [0, 0, 0.16],
      [0, 0, -0.18],
      [0, 0, -0.22],
      [0, 0, -0.12],
      [0, 0, 0.16],
      [0, 0, -0.18],
      [0, 0, -0.22],
      [0, 0, -0.14],
    ]),
    quatTrack('owl_wing_R_tip', fT, [
      [0, 0, 0.14],
      [0, 0, -0.16],
      [0, 0, 0.18],
      [0, 0, 0.22],
      [0, 0, 0.12],
      [0, 0, -0.16],
      [0, 0, 0.18],
      [0, 0, 0.22],
      [0, 0, 0.14],
    ]),
    quatTrack('owl_head', fT, [
      [0.03, 0, 0],
      [-0.04, 0.04, 0.05],
      [-0.06, 0.06, 0.07],
      [0.02, 0.02, 0.02],
      [0.03, 0, 0],
      [-0.04, -0.04, -0.05],
      [-0.06, -0.06, -0.07],
      [0.02, -0.02, -0.02],
      [0.03, 0, 0],
    ]),
    quatTrack('owl_tuft_L', fT, [
      [0, 0, 0.08],
      [0, 0, -0.14],
      [0, 0, -0.18],
      [0, 0, 0.08],
      [0, 0, 0.1],
      [0, 0, -0.14],
      [0, 0, -0.18],
      [0, 0, 0.08],
      [0, 0, 0.08],
    ]),
    quatTrack('owl_tuft_R', fT, [
      [0, 0, -0.08],
      [0, 0, 0.14],
      [0, 0, 0.18],
      [0, 0, -0.08],
      [0, 0, -0.1],
      [0, 0, 0.14],
      [0, 0, 0.18],
      [0, 0, -0.08],
      [0, 0, -0.08],
    ]),
    quatTrack('owl_tail', fT, [
      [-0.06, 0, 0],
      [0.14, 0.08, 0],
      [0.2, 0.12, 0],
      [-0.05, 0, 0],
      [-0.08, 0, 0],
      [0.14, -0.08, 0],
      [0.2, -0.12, 0],
      [-0.05, 0, 0],
      [-0.06, 0, 0],
    ]),
  ]);

  // 3) HOP (1.2s loop — anticipation squash -> springy hop -> wing flare -> soft landing!)
  const hT = [0, 0.2, 0.35, 0.6, 0.85, 1.0, 1.2];
  const hop = new THREE.AnimationClip('hop', 1.2, [
    posTrack('owl_root', hT, [
      [0, 0, 0],
      [0, -0.02, 0],
      [0, 0.12, 0],
      [0, 0.3, 0],
      [0, 0.1, 0],
      [0, -0.02, 0],
      [0, 0, 0],
    ]),
    scaleTrack('owl_body', hT, [
      [1.0, 1.0, 1.0],
      [1.07, 0.9, 1.07],
      [0.94, 1.09, 0.94],
      [0.97, 1.04, 0.97],
      [0.95, 1.06, 0.95],
      [1.08, 0.89, 1.08],
      [1.0, 1.0, 1.0],
    ]),
    quatTrack('owl_body', hT, [
      [0, 0, 0],
      [0.12, 0, 0],
      [-0.08, 0, 0],
      [-0.04, 0, 0],
      [0.06, 0, 0],
      [0.1, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_L_upper', hT, [
      [0, 0, 0],
      [0.08, 0.08, 0.08],
      [-0.08, -0.12, -0.48],
      [-0.12, -0.14, -0.62],
      [-0.06, -0.08, -0.34],
      [0.06, 0.06, 0.06],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_R_upper', hT, [
      [0, 0, 0],
      [0.08, -0.08, -0.08],
      [-0.08, 0.12, 0.48],
      [-0.12, 0.14, 0.62],
      [-0.06, 0.08, 0.34],
      [0.06, -0.06, -0.06],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_L_tip', hT, [
      [0, 0, 0],
      [0, 0, -0.06],
      [0, 0, 0.18],
      [0, 0, -0.14],
      [0, 0, -0.22],
      [0, 0, -0.08],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_R_tip', hT, [
      [0, 0, 0],
      [0, 0, 0.06],
      [0, 0, -0.18],
      [0, 0, 0.14],
      [0, 0, 0.22],
      [0, 0, 0.08],
      [0, 0, 0],
    ]),
    quatTrack('owl_leg_L', hT, [
      [0, 0, 0],
      [0.04, 0, 0],
      [0.32, 0, 0.08],
      [0.42, 0, 0.1],
      [0.18, 0, 0.04],
      [0, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('owl_leg_R', hT, [
      [0, 0, 0],
      [0.04, 0, 0],
      [0.32, 0, -0.08],
      [0.42, 0, -0.1],
      [0.18, 0, -0.04],
      [0, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('owl_head', hT, [
      [0, 0, 0],
      [0.08, 0, 0],
      [-0.08, 0, 0],
      [-0.05, 0.04, 0.04],
      [0.04, 0, 0],
      [0.08, 0, 0],
      [0, 0, 0],
    ]),
    quatTrack('owl_tuft_L', hT, [
      [0, 0, 0],
      [0, 0, 0.12],
      [0, 0, -0.14],
      [0, 0, -0.18],
      [0, 0, -0.06],
      [0, 0, 0.16],
      [0, 0, 0],
    ]),
    quatTrack('owl_tuft_R', hT, [
      [0, 0, 0],
      [0, 0, -0.12],
      [0, 0, 0.14],
      [0, 0, 0.18],
      [0, 0, 0.06],
      [0, 0, -0.16],
      [0, 0, 0],
    ]),
    quatTrack('owl_tail', hT, [
      [0, 0, 0],
      [-0.12, 0, 0],
      [0.24, 0, 0],
      [0.28, 0, 0],
      [0.1, 0, 0],
      [-0.14, 0, 0],
      [0, 0, 0],
    ]),
  ]);

  // 4) WADDLE (1.1s loop — charming side-to-side waddle walk with stabilized owl head!)
  const wT = [0, 0.275, 0.55, 0.825, 1.1];
  const waddle = new THREE.AnimationClip('waddle', 1.1, [
    posTrack('owl_root', wT, [
      [0, 0, 0],
      [0.045, 0.025, 0],
      [0, 0, 0],
      [-0.045, 0.025, 0],
      [0, 0, 0],
    ]),
    quatTrack('owl_body', wT, [
      [0.04, 0, 0],
      [0.06, -0.08, -0.1],
      [0.04, 0, 0],
      [0.06, 0.08, 0.1],
      [0.04, 0, 0],
    ]),
    // Real owls stabilize their head counter to body roll!
    quatTrack('owl_head', wT, [
      [-0.02, 0, 0],
      [-0.03, 0.06, 0.085],
      [-0.02, 0, 0],
      [-0.03, -0.06, -0.085],
      [-0.02, 0, 0],
    ]),
    quatTrack('owl_leg_L', wT, [
      [0, 0, 0],
      [-0.32, 0, 0.06],
      [0.08, 0, 0],
      [0.16, 0, -0.04],
      [0, 0, 0],
    ]),
    quatTrack('owl_leg_R', wT, [
      [0, 0, 0],
      [0.16, 0, 0.04],
      [0.08, 0, 0],
      [-0.32, 0, -0.06],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_L_upper', wT, [
      [0, 0, -0.08],
      [-0.04, -0.08, -0.22],
      [0, 0, -0.08],
      [0.04, 0.06, -0.04],
      [0, 0, -0.08],
    ]),
    quatTrack('owl_wing_R_upper', wT, [
      [0, 0, 0.08],
      [0.04, -0.06, 0.04],
      [0, 0, 0.08],
      [-0.04, 0.08, 0.22],
      [0, 0, 0.08],
    ]),
    quatTrack('owl_tail', wT, [
      [0, 0, 0],
      [0.08, 0.16, 0],
      [0, 0, 0],
      [0.08, -0.16, 0],
      [0, 0, 0],
    ]),
  ]);

  // 5) LOOK AROUND (3.6s loop — signature curious owl head swivel & head-tilt!)
  const lT = [0, 0.45, 1.15, 1.8, 2.25, 2.95, 3.6];
  const lookAround = new THREE.AnimationClip('lookAround', 3.6, [
    posTrack('owl_root', [0, 3.6], [[0, 0, 0], [0, 0, 0]]),
    quatTrack('owl_body', lT, [
      [0, 0, 0],
      [0.02, 0.07, 0.02],
      [0.02, 0.08, 0.02],
      [0, 0, 0],
      [0.02, -0.07, -0.02],
      [0.02, -0.08, -0.02],
      [0, 0, 0],
    ]),
    quatTrack('owl_head', lT, [
      [0, 0, 0],
      [-0.05, 0.56, 0.22],
      [-0.03, 0.6, 0.26],
      [0.02, 0, 0],
      [-0.05, -0.56, -0.22],
      [-0.03, -0.6, -0.26],
      [0, 0, 0],
    ]),
    quatTrack('owl_tuft_L', lT, [
      [0, 0, 0],
      [0, 0, -0.12],
      [0, 0, -0.08],
      [0, 0, 0.04],
      [0, 0, 0.08],
      [0, 0, 0.06],
      [0, 0, 0],
    ]),
    quatTrack('owl_tuft_R', lT, [
      [0, 0, 0],
      [0, 0, -0.08],
      [0, 0, -0.06],
      [0, 0, -0.04],
      [0, 0, 0.12],
      [0, 0, 0.08],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_L_upper', lT, [
      [0, 0, 0],
      [0, 0, -0.06],
      [0, 0, -0.04],
      [0, 0, -0.14],
      [0, 0, -0.04],
      [0, 0, -0.03],
      [0, 0, 0],
    ]),
    quatTrack('owl_wing_R_upper', lT, [
      [0, 0, 0],
      [0, 0, 0.04],
      [0, 0, 0.03],
      [0, 0, 0.14],
      [0, 0, 0.06],
      [0, 0, 0.04],
      [0, 0, 0],
    ]),
    quatTrack('owl_tail', lT, [
      [0, 0, 0],
      [0.05, -0.1, 0],
      [0.06, -0.12, 0],
      [0, 0, 0],
      [0.05, 0.1, 0],
      [0.06, 0.12, 0],
      [0, 0, 0],
    ]),
  ]);

  return {
    idle,
    happyFlap,
    hop,
    waddle,
    lookAround,
  };
}
