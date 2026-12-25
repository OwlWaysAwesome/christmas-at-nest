import * as THREE from 'three';
import type { CottageTextures, WorldBuildContext, YardPropsModule } from './types';
import { getExtraTextures } from './textures';
import { applyWeathering, cloneRepeatTexture, loadGltfAsset } from './pbrAssets';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Create a tapered organic tube geometry along a 3D CatmullRomCurve3 with bark fluting ridges.
 */
function createTaperedGnarledBranch(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegments = 22,
  radialSegments = 12,
  fluteStrength = 0.14,
  twistTurns = 0.65,
  seed = 1.0
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Smooth root flare near base + gentle organic taper toward tip
    const flare = Math.pow(Math.max(0, 1 - u * 3.5), 2.2) * 0.28 * rStart;
    const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.85)) + flare;

    for (let j = 0; j <= radialSegments; j++) {
      const vFrac = j / radialSegments;
      const theta = vFrac * Math.PI * 2;
      const helicalTheta = theta + u * Math.PI * 2 * twistTurns;

      // Deep storybook bark fluting & organic knots
      const flute =
        Math.sin(helicalTheta * 5 + seed) * 0.55 +
        Math.cos(helicalTheta * 8 - u * 6.0 + seed * 1.7) * 0.3 +
        Math.sin(helicalTheta * 3 + u * 4.0) * 0.15;
      const r = Math.max(0.015, baseR * (1 + flute * fluteStrength));

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      v.copy(pt)
        .addScaledVector(N, cosT * r)
        .addScaledVector(B, sinT * r);
      positions.push(v.x, v.y, v.z);
      uvs.push(vFrac * 2.0, u * 3.2);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth-shaded organic lump geometry (indexed SphereGeometry for silky smooth normals — zero faceted polygons!).
 */
function createOrganicLumpGeometry(
  rx: number,
  ry: number,
  rz: number,
  lumpiness: number,
  seed: number,
  detail = 2
): THREE.BufferGeometry {
  const segW = detail >= 2 ? 22 : 14;
  const segH = detail >= 2 ? 14 : 10;
  const geo = new THREE.SphereGeometry(1, segW, segH);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 3.2 + seed) * Math.cos(v.y * 3.6 - seed) * 0.55 +
      Math.sin(v.z * 4.1 + v.x * 2.8 + seed * 1.4) * 0.45;
    const scale = 1 + n * lumpiness * 0.82;
    v.set(v.x * rx * scale, v.y * ry * scale, v.z * rz * scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rounded irregular flat river flagstone geometry for steps & stepping path.
 */
function createFlagstoneGeometry(width: number, height: number, depth: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.5, 0.54, height, 18, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const edgeRipple =
      1 + Math.sin(ang * 3 + seed) * 0.08 + Math.cos(ang * 5 - seed * 1.3) * 0.05;
    x *= width * edgeRipple;
    z *= depth * edgeRipple;
    // Slight dome rounding on top edge
    if (y > 0) {
      const rNorm = Math.hypot(x / (width * 0.5), z / (depth * 0.5));
      y -= Math.max(0, rNorm - 0.72) * 0.05;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

interface TreeFairyBulb {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  phase: number;
  speed: number;
}

export async function createYardProps(
  ctx: WorldBuildContext,
  textures: CottageTextures,
  heightAt: (x: number, z: number) => number
): Promise<YardPropsModule> {
  const extra = getExtraTextures(textures);

  const root = new THREE.Group();
  root.name = 'yard-props';
  ctx.scene.add(root);

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToDispose.push(m);
    return m;
  };

  // --- Shared PBR Materials (Real CC0 Photogrammetry + Stageblock Weathering) ---
  const stoneStepMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: extra.riverStone.map,
      normalMap: ctx.pbr.cobble.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: ctx.pbr.cobble.armMap,
      roughness: 0.84,
      metalness: 0.03,
      color: new THREE.Color('#b0a496'),
    })
  );
  applyWeathering(stoneStepMat, {
    groundContactAo: { groundY: 0, height: 0.25, strength: 0.35 },
  });

  const snowPillowNorm = cloneRepeatTexture(ctx.pbr.snow.normalMap, 2.5, 2.5);
  const snowPillowArm = cloneRepeatTexture(ctx.pbr.snow.armMap, 2.5, 2.5);
  const snowPillowMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.snowRoof.map,
      normalMap: snowPillowNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: snowPillowArm,
      roughness: 0.86,
      metalness: 0.02,
      color: new THREE.Color('#e6eef8'),
    })
  );

  const wroughtIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1d2026'),
      roughness: 0.36,
      metalness: 0.86,
    })
  );

  const barkDiff = cloneRepeatTexture(ctx.pbr.bark.map, 1.8, 2.8);
  const barkNorm = cloneRepeatTexture(ctx.pbr.bark.normalMap, 1.8, 2.8);
  const barkArm = cloneRepeatTexture(ctx.pbr.bark.armMap, 1.8, 2.8);
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: barkDiff,
      normalMap: barkNorm,
      normalScale: new THREE.Vector2(1.35, 1.35),
      aoMap: barkArm,
      aoMapIntensity: 0.65,
      roughnessMap: barkArm,
      roughness: 0.86,
      metalness: 0.02,
      color: new THREE.Color('#ebb888'), // warm golden chestnut matching 00-user-ref-tree.jpg
    })
  );
  applyWeathering(barkMat, {
    groundContactAo: { groundY: 0, height: 0.65, strength: 0.48 },
    slopeBlend: {
      topColor: '#dfe9f6',
      topRoughness: 0.88,
      threshold: 0.68,
      sharpness: 6.0,
    },
    distanceDetail: { nearDist: 3.5, farDist: 16, scale: 3.6, albedoStrength: 0.14, normalStrength: 0.45 },
  });

  const evergreenCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: extra.evergreen.map,
      bumpMap: extra.evergreen.bumpMap,
      bumpScale: 0.045,
      roughnessMap: extra.evergreen.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
      color: new THREE.Color('#355639'),
      emissive: new THREE.Color('#0c1e12'),
      emissiveIntensity: 0.32,
    })
  );

  const pineSprigCardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: ctx.pbr.pineSprigMap,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
      color: new THREE.Color('#c8e2c4'),
      emissive: new THREE.Color('#142a1a'),
      emissiveIntensity: 0.3,
    })
  );

  const haloSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: ctx.pbr.warmHaloMap,
      color: new THREE.Color('#ffd37e'),
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const lampHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: ctx.pbr.warmHaloMap,
      color: new THREE.Color('#ffcf78'),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const lanternGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fff4d4'),
      emissive: new THREE.Color('#ffd480'),
      emissiveIntensity: 3.15,
      roughness: 0.16,
      metalness: 0.02,
    })
  );

  const wireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1c1e22'),
      roughness: 0.72,
      metalness: 0.25,
    })
  );

  // =========================================================================
  // 1. SNOWY STONE FRONT STEPS (z = +0.4 .. +1.5) & STEPPING STONES (z = +1.8 .. +4.2)
  // =========================================================================
  {
    const stepsGroup = new THREE.Group();
    stepsGroup.name = 'front-stone-steps';
    root.add(stepsGroup);

    const stepSpecs = [
      { z: 0.56, width: 1.56, depth: 0.44, topY: 0.25, seed: 1.1 },
      { z: 0.96, width: 1.72, depth: 0.44, topY: 0.165, seed: 2.3 },
      { z: 1.36, width: 1.88, depth: 0.44, topY: 0.085, seed: 3.7 },
    ];

    for (const st of stepSpecs) {
      const groundY = heightAt(0, st.z);
      const stepH = st.topY - groundY + 0.08; // extends 8cm below snow so never floats
      const stepGeo = trackGeo(new THREE.BoxGeometry(st.width, stepH, st.depth, 8, 2, 4));
      // Softly bevel & organic-round the carved stone step edges
      const p = stepGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const jitter = Math.sin(x * 7.5 + st.seed) * 0.012 + Math.cos(z * 9.0 + st.seed) * 0.008;
        p.setXYZ(i, x + jitter, y + (y > 0 ? jitter * 0.4 : 0), z + jitter);
      }
      stepGeo.computeVertexNormals();

      const stepMesh = new THREE.Mesh(stepGeo, stoneStepMat);
      stepMesh.position.set(0, groundY + stepH * 0.5 - 0.08, st.z);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      stepsGroup.add(stepMesh);

      // Puffy snow pillows resting on both outer ends of each step (leaving cozy stone path in center, matching ref_5s.jpg!)
      for (const side of [-1, 1]) {
        const puffW = 0.26 + (st.seed % 0.12);
        const snowCap = new THREE.Mesh(
          trackGeo(createOrganicLumpGeometry(puffW, 0.068, 0.19, 0.16, st.seed * 3.1 + side, 2)),
          snowPillowMat
        );
        snowCap.position.set(side * (st.width * 0.5 - puffW * 0.72), st.topY + 0.025, st.z + 0.02);
        snowCap.castShadow = true;
        snowCap.receiveShadow = true;
        stepsGroup.add(snowCap);
      }
    }

    // 4 Organic Snow-Dusted Flagstones curving gracefully toward the foreground pond (z = 1.9 .. 4.1)
    const flagSpecs = [
      { x: -0.18, z: 1.94, w: 0.78, d: 0.54, rot: 0.14, seed: 11.2 },
      { x: -0.44, z: 2.58, w: 0.74, d: 0.52, rot: -0.22, seed: 15.6 },
      { x: -0.52, z: 3.26, w: 0.76, d: 0.56, rot: 0.16, seed: 19.4 },
      { x: -0.34, z: 3.94, w: 0.7, d: 0.5, rot: -0.14, seed: 24.8 },
    ];

    for (const fl of flagSpecs) {
      const gy = heightAt(fl.x, fl.z);
      const flagMesh = new THREE.Mesh(
        trackGeo(createFlagstoneGeometry(fl.w, 0.11, fl.d, fl.seed)),
        stoneStepMat
      );
      flagMesh.position.set(fl.x, gy + 0.015, fl.z);
      flagMesh.rotation.y = fl.rot;
      flagMesh.castShadow = true;
      flagMesh.receiveShadow = true;
      stepsGroup.add(flagMesh);

      // Soft snow rim hugging one shoulder of each flagstone
      const rimSnow = new THREE.Mesh(
        trackGeo(createOrganicLumpGeometry(fl.w * 0.34, 0.048, fl.d * 0.28, 0.18, fl.seed * 2.1, 2)),
        snowPillowMat
      );
      rimSnow.position.set(fl.x + fl.w * 0.24, gy + 0.055, fl.z - fl.d * 0.14);
      rimSnow.rotation.y = fl.rot;
      rimSnow.receiveShadow = true;
      stepsGroup.add(rimSnow);
    }
  }

  // Real CC0 Poly Haven antique brass hurricane lantern perched on left front stone step
  const porchLanternModel = await loadGltfAsset(ctx.gltfLoader, './assets/lantern_01.glb');
  if (porchLanternModel) {
    porchLanternModel.name = 'porch-hurricane-lantern';
    porchLanternModel.position.set(-0.74, 0.165, 0.96);
    porchLanternModel.rotation.y = 0.42;
    porchLanternModel.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    const flameCore = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.032, 8, 8)),
      lanternGlassMat
    );
    flameCore.position.set(0, 0.14, 0);
    porchLanternModel.add(flameCore);
    const porchHalo = new THREE.Sprite(haloSpriteMat);
    porchHalo.position.set(0, 0.15, 0);
    porchHalo.scale.set(0.42, 0.42, 1);
    porchLanternModel.add(porchHalo);
    root.add(porchLanternModel);

    const stepLanternLight = new THREE.PointLight('#ffbe66', 1.35, 3.6, 1.8);
    stepLanternLight.position.set(-0.74, 0.34, 0.98);
    root.add(stepLanternLight);
  }

  // =========================================================================
  // 2. VICTORIAN WROUGHT-IRON STREETLAMP AT (2.25, ground, 2.35), height 2.85 m
  // =========================================================================
  const lampX = 2.25;
  const lampZ = 2.35;
  const lampGroundY = heightAt(lampX, lampZ);

  const lampGroup = new THREE.Group();
  lampGroup.name = 'victorian-streetlamp';
  lampGroup.position.set(lampX, lampGroundY, lampZ);
  root.add(lampGroup);

  {
    // Flared Victorian cast-iron pedestal base (LatheGeometry for smooth classical moldings!)
    const baseProfile = [
      new THREE.Vector2(0.18, -0.08),
      new THREE.Vector2(0.175, 0.05),
      new THREE.Vector2(0.14, 0.16),
      new THREE.Vector2(0.11, 0.32),
      new THREE.Vector2(0.125, 0.37),
      new THREE.Vector2(0.088, 0.44),
      new THREE.Vector2(0.072, 0.78),
      new THREE.Vector2(0.088, 0.82),
      new THREE.Vector2(0.062, 0.88),
      new THREE.Vector2(0.048, 2.08),
      new THREE.Vector2(0.076, 2.14),
      new THREE.Vector2(0.055, 2.18),
    ];
    const postGeo = trackGeo(new THREE.LatheGeometry(baseProfile, 16));
    const postMesh = new THREE.Mesh(postGeo, wroughtIronMat);
    postMesh.castShadow = true;
    postMesh.receiveShadow = true;
    lampGroup.add(postMesh);

    // Subtle snow mound hugging the cast-iron foot
    const footSnow = new THREE.Mesh(
      trackGeo(createOrganicLumpGeometry(0.24, 0.075, 0.24, 0.18, 44.1, 2)),
      snowPillowMat
    );
    footSnow.position.set(0.02, 0.01, 0.01);
    footSnow.receiveShadow = true;
    lampGroup.add(footSnow);

    // Classic Victorian ladder crossbar just below the lantern
    const crossbar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8)), wroughtIronMat);
    crossbar.rotation.z = Math.PI * 0.5;
    crossbar.position.y = 2.04;
    crossbar.castShadow = true;
    lampGroup.add(crossbar);

    const ballGeo = trackGeo(new THREE.SphereGeometry(0.026, 8, 6));
    for (const sx of [-0.21, 0.21]) {
      const ball = new THREE.Mesh(ballGeo, wroughtIronMat);
      ball.position.set(sx, 2.04, 0);
      lampGroup.add(ball);
    }

    // Tapered 4-sided Victorian Glass Lantern Head (y = 2.18 .. 2.66)
    const glassHead = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.195, 0.125, 0.44, 4)),
      lanternGlassMat
    );
    glassHead.rotation.y = Math.PI * 0.25;
    glassHead.position.y = 2.41;
    lampGroup.add(glassHead);

    // Lantern base & top iron frame collars
    const lowerCollar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.045, 0.21)), wroughtIronMat);
    lowerCollar.position.y = 2.19;
    lampGroup.add(lowerCollar);

    const upperCollar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.04, 0.32)), wroughtIronMat);
    upperCollar.position.y = 2.63;
    lampGroup.add(upperCollar);

    // 4 Slanted Wrought-Iron Corner Struts framing the glowing glass panes
    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.47, 6));
    for (let i = 0; i < 4; i++) {
      const ang = i * Math.PI * 0.5 + Math.PI * 0.25;
      const sx = Math.cos(ang);
      const sz = Math.sin(ang);
      const strut = new THREE.Mesh(strutGeo, wroughtIronMat);
      strut.position.set(sx * 0.165, 2.41, sz * 0.165);
      // Tilt slightly outward toward top collar
      strut.rotation.z = -sx * 0.15;
      strut.rotation.x = sz * 0.15;
      lampGroup.add(strut);
    }

    // Sloped Pyramidal Iron Cap + Finial reaching total height ~2.85 m
    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.25, 0.18, 4)), wroughtIronMat);
    cap.rotation.y = Math.PI * 0.25;
    cap.position.y = 2.73;
    cap.castShadow = true;
    lampGroup.add(cap);

    const finial = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.025, 0.09, 8)), wroughtIronMat);
    finial.position.y = 2.84;
    lampGroup.add(finial);

    // Cute miniature puff of snow resting on the Victorian lantern roof!
    const capSnow = new THREE.Mesh(
      trackGeo(createOrganicLumpGeometry(0.16, 0.045, 0.16, 0.14, 71.2, 2)),
      snowPillowMat
    );
    capSnow.position.set(0, 2.75, 0);
    lampGroup.add(capSnow);

    // Dreamy soft radial warm winter-mist halo radiating from the Victorian lantern glass (matches 00-user-ref-cottage.jpg!)
    const lanternHalo = new THREE.Sprite(lampHaloMat);
    lanternHalo.position.set(0, 2.42, 0);
    lanternHalo.scale.set(1.95, 1.95, 1);
    lampGroup.add(lanternHalo);
  }

  // Warm golden Victorian streetlamp PointLight casting cozy halo onto snow & cottage cobblestones
  const streetlampLight = new THREE.PointLight('#ffc36e', 6.2, 13.5, 1.7);
  streetlampLight.position.set(lampX, lampGroundY + 2.46, lampZ);
  streetlampLight.castShadow = false; // Primary shadows belong to the one twilight key directional light!
  root.add(streetlampLight);

  // =========================================================================
  // 3. GNARLED STORYBOOK FAIRY-LIT WINTER TREE AT (5.25, ground, 1.85)
  //    Deeply fluted CC0 bark trunk, feathery pine-needle sprigs, snow pillows & golden star topper!
  // =========================================================================
  const treeX = 5.25;
  const treeZ = 1.85;
  const treeGroundY = heightAt(treeX, treeZ);
  const treeGroup = new THREE.Group();
  treeGroup.name = 'gnarled-fairy-tree';
  treeGroup.position.set(treeX, treeGroundY, treeZ);
  root.add(treeGroup);

  const treeFairyBulbs: TreeFairyBulb[] = [];
  const treeFairyBulbGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 8));

  const addTreeFairyBulb = (pos: THREE.Vector3, phase: number, speed: number, scale = 1.0) => {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#fff3cc'),
        emissive: new THREE.Color('#ffcf78'),
        emissiveIntensity: 3.1,
        roughness: 0.2,
        metalness: 0.0,
      })
    );
    const bulb = new THREE.Mesh(treeFairyBulbGeo, mat);
    bulb.position.copy(pos);
    bulb.scale.setScalar(scale);
    treeGroup.add(bulb);
    treeFairyBulbs.push({ mesh: bulb, material: mat, phase, speed });

    // Soft dreamy amber glow halo around each tree fairy bulb (matches 00-user-ref-tree.jpg!)
    const halo = new THREE.Sprite(haloSpriteMat);
    halo.position.copy(pos);
    halo.scale.setScalar(0.46 * scale);
    treeGroup.add(halo);
  };

  // Shared instanced collector for feathery pine-needle sprig cards across the gnarled tree & yard bushes
  const sprigTransforms: Array<{ pos: THREE.Vector3; rot: THREE.Euler; scale: number; color: THREE.Color; targetGroup: THREE.Group }> = [];
  const pineLeafPalette = [
    new THREE.Color('#70a66b'),
    new THREE.Color('#5a8f58'),
    new THREE.Color('#86bc7d'),
    new THREE.Color('#4a7b4d'),
    new THREE.Color('#9ac594'),
  ];

  {
    const randT = mulberry32(314159);

    // 3A. Main twisting fluted storybook trunk (thick grounded base curving gracefully upward!)
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -0.25, 0.0),
      new THREE.Vector3(-0.08, 0.85, 0.06),
      new THREE.Vector3(-0.22, 2.05, -0.04),
      new THREE.Vector3(-0.14, 3.25, -0.1),
      new THREE.Vector3(-0.04, 4.35, -0.05),
    ]);
    const trunkMesh = new THREE.Mesh(
      trackGeo(createTaperedGnarledBranch(trunkCurve, 0.72, 0.22, 30, 22, 0.22, 0.85, 1.4)),
      barkMat
    );
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    treeGroup.add(trunkMesh);

    // 5 Smooth Sculpted Organic Buttress Roots gripping softly into the snow (no angular facets!)
    const rootAngles = [0.25, 1.55, 2.75, 4.05, 5.25];
    for (let i = 0; i < rootAngles.length; i++) {
      const a = rootAngles[i];
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const len = 0.72 + randT() * 0.28;
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(dx * 0.24, 0.92, dz * 0.24),
        new THREE.Vector3(dx * (len * 0.56), 0.36, dz * (len * 0.56)),
        new THREE.Vector3(dx * (len * 0.88), 0.04, dz * (len * 0.88)),
        new THREE.Vector3(dx * len, -0.18, dz * len),
      ]);
      const rootMesh = new THREE.Mesh(
        trackGeo(createTaperedGnarledBranch(rCurve, 0.24, 0.09, 16, 12, 0.07, 0.18, 10 + i)),
        barkMat
      );
      rootMesh.castShadow = true;
      rootMesh.receiveShadow = true;
      treeGroup.add(rootMesh);
    }

    // Soft smooth snow drift pillows tucked naturally around the tree base
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const drift = new THREE.Mesh(
        trackGeo(createOrganicLumpGeometry(0.48, 0.16, 0.4, 0.14, 81 + i * 7, 2)),
        snowPillowMat
      );
      drift.position.set(Math.cos(a) * 0.58, 0.04, Math.sin(a) * 0.58);
      drift.receiveShadow = true;
      treeGroup.add(drift);
    }

    // 3B. Spreading Gnarled Branches arching gracefully over the right frame (high & clear of the streetlamp!)
    interface BranchSpec {
      pts: Array<[number, number, number]>;
      r0: number;
      r1: number;
      foliageRadius: number;
      hasFairyWrap: boolean;
    }

    const branches: BranchSpec[] = [
      // Graceful upper-left framing branch rising well above the streetlamp head (world y ≈ 4.05, x ≈ 3.95!)
      {
        pts: [
          [-0.16, 2.72, 0.0],
          [-0.78, 3.35, 0.12],
          [-1.38, 3.82, 0.18],
          [-1.85, 4.02, 0.14],
        ],
        r0: 0.21,
        r1: 0.045,
        foliageRadius: 0.88,
        hasFairyWrap: true,
      },
      // High-left sweeping bough framing upper-right sky
      {
        pts: [
          [-0.14, 3.32, -0.08],
          [-0.72, 3.98, -0.26],
          [-1.35, 4.48, -0.35],
          [-1.92, 4.72, -0.25],
        ],
        r0: 0.19,
        r1: 0.042,
        foliageRadius: 1.0,
        hasFairyWrap: true,
      },
      // Front-right sweeping branch
      {
        pts: [
          [-0.08, 2.65, 0.06],
          [0.62, 3.18, 0.45],
          [1.28, 3.45, 0.82],
          [1.82, 3.42, 0.92],
        ],
        r0: 0.2,
        r1: 0.042,
        foliageRadius: 0.96,
        hasFairyWrap: true,
      },
      // Upper-right crown branch
      {
        pts: [
          [-0.06, 3.45, -0.06],
          [0.64, 4.05, -0.18],
          [1.38, 4.42, -0.35],
          [1.92, 4.48, -0.45],
        ],
        r0: 0.18,
        r1: 0.038,
        foliageRadius: 1.02,
        hasFairyWrap: true,
      },
      // Back-left balancing branch
      {
        pts: [
          [-0.14, 3.25, -0.08],
          [-0.55, 3.82, -0.78],
          [-1.08, 4.18, -1.32],
        ],
        r0: 0.16,
        r1: 0.038,
        foliageRadius: 0.88,
        hasFairyWrap: false,
      },
      // High crown apex branch
      {
        pts: [
          [-0.06, 4.08, -0.05],
          [-0.15, 4.78, 0.1],
          [-0.25, 5.26, 0.14],
        ],
        r0: 0.16,
        r1: 0.04,
        foliageRadius: 1.08,
        hasFairyWrap: true,
      },
      // Mid-front right character branch (keeps streetlamp completely unobstructed!)
      {
        pts: [
          [-0.08, 2.45, 0.12],
          [0.35, 2.88, 0.78],
          [0.72, 3.08, 1.25],
        ],
        r0: 0.14,
        r1: 0.034,
        foliageRadius: 0.74,
        hasFairyWrap: true,
      },
    ];

    const addFoliageCloud = (center: THREE.Vector3, radius: number, seed: number) => {
      // Soft dark evergreen core volume so canopy reads dense from every angle (never hollow!)
      const coreMesh = new THREE.Mesh(
        trackGeo(createOrganicLumpGeometry(radius * 0.72, radius * 0.44, radius * 0.7, 0.22, seed, 2)),
        evergreenCoreMat
      );
      coreMesh.position.copy(center);
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      treeGroup.add(coreMesh);

      // 44 feathery angled pine-needle sprig alpha cards surrounding the core (matches 00-user-ref-tree.jpg!)
      const cardCount = 44;
      for (let k = 0; k < cardCount; k++) {
        const theta = (k / cardCount) * Math.PI * 2 * 3.1 + seed;
        const phi = Math.acos(1 - 2 * ((k + 0.5) / cardCount));
        const rSpread = radius * (0.42 + randT() * 0.56);
        const sx = Math.sin(phi) * Math.cos(theta) * rSpread;
        const sy = Math.cos(phi) * rSpread * 0.58;
        const sz = Math.sin(phi) * Math.sin(theta) * rSpread;
        sprigTransforms.push({
          pos: new THREE.Vector3(center.x + sx, center.y + sy, center.z + sz),
          rot: new THREE.Euler(
            (randT() - 0.5) * 1.4,
            theta + randT() * Math.PI,
            (randT() - 0.5) * 1.4
          ),
          scale: radius * (0.64 + randT() * 0.44),
          color: pineLeafPalette[Math.floor(randT() * pineLeafPalette.length)],
          targetGroup: treeGroup,
        });
      }

      // Thick sculpted snow pillow draped right across the top of the evergreen cluster (like 00-user-ref-tree.jpg!)
      const snowPillow = new THREE.Mesh(
        trackGeo(createOrganicLumpGeometry(radius * 0.82, radius * 0.24, radius * 0.76, 0.22, seed * 2.3, 2)),
        snowPillowMat
      );
      snowPillow.position.set(center.x, center.y + radius * 0.39, center.z);
      snowPillow.castShadow = true;
      snowPillow.receiveShadow = true;
      treeGroup.add(snowPillow);

      // Secondary snow puff accent
      const snowPuff2 = new THREE.Mesh(
        trackGeo(createOrganicLumpGeometry(radius * 0.46, radius * 0.16, radius * 0.42, 0.2, seed * 4.1, 2)),
        snowPillowMat
      );
      snowPuff2.position.set(center.x - radius * 0.34, center.y + radius * 0.29, center.z + radius * 0.22);
      snowPuff2.receiveShadow = true;
      treeGroup.add(snowPuff2);

      // Warm fairy light bulbs nestled lovingly inside the feathery evergreen canopy cluster!
      const canopyBulbs = 7;
      for (let b = 0; b < canopyBulbs; b++) {
        const theta = (b / canopyBulbs) * Math.PI * 2 + seed * 0.7;
        const rOut = radius * (0.64 + randT() * 0.22);
        const bp = new THREE.Vector3(
          center.x + Math.cos(theta) * rOut,
          center.y + (randT() - 0.5) * radius * 0.36,
          center.z + Math.sin(theta) * rOut
        );
        addTreeFairyBulb(bp, seed + b * 1.4, 1.3 + randT() * 1.5, 0.85 + randT() * 0.38);
      }
    };

    branches.forEach((b, bIdx) => {
      const curve = new THREE.CatmullRomCurve3(b.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const branchMesh = new THREE.Mesh(
        trackGeo(createTaperedGnarledBranch(curve, b.r0, b.r1, 18, 10, 0.14, 0.45, 20 + bIdx * 5)),
        barkMat
      );
      branchMesh.castShadow = true;
      branchMesh.receiveShadow = true;
      treeGroup.add(branchMesh);

      // Place lush snow-topped foliage cluster near outer 78%..100% of each branch
      const tipPos = curve.getPointAt(0.92);
      addFoliageCloud(tipPos, b.foliageRadius, 100 + bIdx * 17.3);

      // Wrap dark fairy-light wire & warm glowing bulbs helically along the twisting bark branches!
      if (b.hasFairyWrap) {
        const frames = curve.computeFrenetFrames(24, false);
        const wirePts: THREE.Vector3[] = [];
        const pt = new THREE.Vector3();
        for (let s = 0; s <= 24; s++) {
          const u = 0.08 + (s / 24) * 0.72;
          curve.getPointAt(u, pt);
          const fIdx = Math.min(24, Math.floor(u * 24));
          const rWire = THREE.MathUtils.lerp(b.r0, b.r1, u) * 1.18 + 0.025;
          const wrapAng = u * Math.PI * 6.0 + bIdx * 1.3;
          const wp = pt
            .clone()
            .addScaledVector(frames.normals[fIdx], Math.cos(wrapAng) * rWire)
            .addScaledVector(frames.binormals[fIdx], Math.sin(wrapAng) * rWire);
          wirePts.push(wp);
        }
        const wireCurve = new THREE.CatmullRomCurve3(wirePts);
        const wireMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(wireCurve, 28, 0.009, 5, false)), wireMat);
        treeGroup.add(wireMesh);

        // Attach 5 warm glowing bulbs along this branch's wrapped wire
        for (let k = 0; k < 5; k++) {
          const u = (k + 0.5) / 5;
          const bp = wireCurve.getPointAt(u);
          addTreeFairyBulb(bp, bIdx * 2.1 + k * 1.3, 1.4 + (k % 3) * 0.5, 0.92);
        }
      }
    });

    // Warm golden glow tucked inside the gnarled tree fork illuminating the chestnut bark & pine clusters
    const treeGlowLight = new THREE.PointLight('#ffc470', 5.2, 9.2, 1.7);
    treeGlowLight.position.set(-0.65, 3.35, 0.55);
    treeGroup.add(treeGlowLight);

    // Iconic glowing golden 3D star topper crowning the gnarled winter tree apex (matches rough reference video frame_01!)
    {
      const starShape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.32 : 0.13;
        const a = (i * Math.PI) / 5 + Math.PI / 2;
        if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      starShape.closePath();
      const starGeo = trackGeo(
        new THREE.ExtrudeGeometry(starShape, {
          depth: 0.08,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.025,
          bevelSegments: 2,
        })
      );
      starGeo.center();
      const starMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffea9a',
          emissive: '#ffcb56',
          emissiveIntensity: 3.1,
          metalness: 0.55,
          roughness: 0.18,
        })
      );
      const starMesh = new THREE.Mesh(starGeo, starMat);
      starMesh.position.set(-0.24, 6.08, 0.14);
      starMesh.rotation.y = -0.35;
      treeGroup.add(starMesh);

      const starHalo = new THREE.Sprite(lampHaloMat);
      starHalo.position.set(-0.24, 6.08, 0.14);
      starHalo.scale.set(1.55, 1.55, 1);
      treeGroup.add(starHalo);
    }

    // Build single instanced feathery pine-needle sprig mesh for the entire gnarled tree canopy!
    const treeSprigs = sprigTransforms.filter((s) => s.targetGroup === treeGroup);
    if (treeSprigs.length > 0) {
      const cardGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
      const inst = new THREE.InstancedMesh(cardGeo, pineSprigCardMat, treeSprigs.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < treeSprigs.length; i++) {
        const st = treeSprigs[i];
        dummy.position.copy(st.pos);
        dummy.rotation.copy(st.rot);
        dummy.scale.setScalar(st.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, st.color);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.castShadow = false;
      inst.receiveShadow = true;
      treeGroup.add(inst);
    }
  }

  // =========================================================================
  // 4. 3 COZY SNOW-CAPPED BUSHES TUCKED SNUGLY BESIDE THE COTTAGE FOUNDATION
  //    Positions strictly from contract: (-2.6, 0, 0.95), (1.65, 0, 0.85), (-3.9, 0, -0.8)
  // =========================================================================
  const bushSpecs = [
    { x: -2.6, z: 0.95, scale: 0.92, seed: 301 },
    { x: 1.65, z: 0.85, scale: 0.86, seed: 409 },
    { x: -3.9, z: -0.8, scale: 0.95, seed: 523 },
  ];

  for (const bs of bushSpecs) {
    const randB = mulberry32(bs.seed);
    const by = heightAt(bs.x, bs.z);
    const bGroup = new THREE.Group();
    bGroup.name = `snow-bush-${bs.seed}`;
    bGroup.position.set(bs.x, by, bs.z);
    root.add(bGroup);

    // Dark evergreen core volume + 36 feathery pine-needle sprig alpha cards (no smooth green balls!)
    const core = new THREE.Mesh(
      trackGeo(createOrganicLumpGeometry(0.46 * bs.scale, 0.36 * bs.scale, 0.44 * bs.scale, 0.22, bs.seed, 2)),
      evergreenCoreMat
    );
    core.position.set(0, 0.32 * bs.scale, 0);
    core.castShadow = true;
    core.receiveShadow = true;
    bGroup.add(core);

    const bushCardGeo = trackGeo(new THREE.PlaneGeometry(0.48 * bs.scale, 0.48 * bs.scale));
    const bushInst = new THREE.InstancedMesh(bushCardGeo, pineSprigCardMat, 36);
    const dummyB = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      const theta = (i / 36) * Math.PI * 2 * 2.7 + bs.seed;
      const phi = Math.acos(1 - 2 * ((i + 0.5) / 36));
      const r = (0.28 + randB() * 0.24) * bs.scale;
      dummyB.position.set(
        Math.sin(phi) * Math.cos(theta) * r,
        (0.32 + Math.cos(phi) * r * 0.72) * bs.scale,
        Math.sin(phi) * Math.sin(theta) * r
      );
      dummyB.rotation.set(
        (randB() - 0.5) * 1.3,
        theta + randB() * Math.PI,
        (randB() - 0.5) * 1.3
      );
      dummyB.scale.setScalar(0.75 + randB() * 0.5);
      dummyB.updateMatrix();
      bushInst.setMatrixAt(i, dummyB.matrix);
      bushInst.setColorAt(i, pineLeafPalette[Math.floor(randB() * pineLeafPalette.length)]);
    }
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    bushInst.castShadow = false;
    bushInst.receiveShadow = true;
    bGroup.add(bushInst);

    // Thick cozy sculpted snow cap pillow resting on the upper crown of the bush (matching ref_5s.jpg!)
    const mainSnow = new THREE.Mesh(
      trackGeo(createOrganicLumpGeometry(0.48 * bs.scale, 0.19 * bs.scale, 0.44 * bs.scale, 0.22, bs.seed * 1.9, 2)),
      snowPillowMat
    );
    mainSnow.position.set(0, 0.62 * bs.scale, 0.02 * bs.scale);
    mainSnow.castShadow = true;
    mainSnow.receiveShadow = true;
    bGroup.add(mainSnow);

    // 2 smaller rounded snow side-puffs nestled on lower shoulders of the bush
    for (const side of [-1, 1]) {
      const sideSnow = new THREE.Mesh(
        trackGeo(createOrganicLumpGeometry(0.24 * bs.scale, 0.11 * bs.scale, 0.22 * bs.scale, 0.2, bs.seed + side * 13, 2)),
        snowPillowMat
      );
      sideSnow.position.set(side * 0.32 * bs.scale, 0.42 * bs.scale, 0.2 * bs.scale);
      sideSnow.receiveShadow = true;
      bGroup.add(sideSnow);
    }
  }

  // =========================================================================
  // 5. ANIMATION UPDATE (Gentle Streetlamp Warmth + Twinkling Tree Fairy Lights)
  // =========================================================================
  const update = (_dt: number, elapsed: number) => {
    // Subtle warm gas/filament breathing on Victorian streetlamp
    const lampBreath =
      1.0 + Math.sin(elapsed * 2.4) * 0.035 + Math.sin(elapsed * 5.7 + 1.3) * 0.018;
    streetlampLight.intensity = 5.6 * lampBreath;
    lanternGlassMat.emissiveIntensity = 3.15 * lampBreath;

    // Gentle organic fairy-light sparkle across the gnarled winter tree branches & canopy
    for (let i = 0; i < treeFairyBulbs.length; i++) {
      const b = treeFairyBulbs[i];
      const twinkle = 0.82 + 0.24 * Math.sin(elapsed * b.speed + b.phase);
      b.material.emissiveIntensity = 3.1 * twinkle;
    }

    // Ultra-subtle winter breeze sway on the tree crown (never stiff frozen!)
    treeGroup.rotation.z = Math.sin(elapsed * 0.55) * 0.008;
    treeGroup.rotation.x = Math.cos(elapsed * 0.42 + 0.8) * 0.005;
  };

  const dispose = () => {
    root.removeFromParent();
    for (const g of geometriesToDispose) g.dispose();
    for (const m of materialsToDispose) m.dispose();
  };

  return {
    root,
    streetlampLight,
    update,
    dispose,
  };
}
