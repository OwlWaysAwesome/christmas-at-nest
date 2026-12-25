import * as THREE from 'three';
import { WORLD_LAYOUT, type CottageExteriorModule, type CottageTextures, type WorldBuildContext } from './types';
import { getExtraTextures } from './textures';
import { applyWeathering, cloneRepeatTexture } from './pbrAssets';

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
 * Create a smooth-shaded, chunky pillowy river-cobble geometry (indexed SphereGeometry for smooth normals!).
 */
function createRiverCobbleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.5, 11, 8);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Superellipsoid pillow shaping: plump rounded masonry river stone (never thin flat ovals!)
    const sx = Math.sign(v.x) * Math.pow(Math.abs(v.x * 2), 0.78) * 0.5;
    const sy = Math.sign(v.y) * Math.pow(Math.abs(v.y * 2), 0.78) * 0.5;
    const sz = Math.sign(v.z) * Math.pow(Math.abs(v.z * 2), 0.82) * 0.5;
    v.set(sx * 1.02, sy * 0.88, sz * 0.78);
    // Subtle natural river-tumbled organic asymmetry
    const n =
      Math.sin(v.x * 5.2 + v.y * 3.7) * 0.04 +
      Math.cos(v.y * 6.4 - v.z * 4.8) * 0.032 +
      Math.sin(v.z * 7.1 + v.x * 4.3) * 0.022;
    v.multiplyScalar(1 + n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Normalize extruded wall UVs so the cobblestone texture scales consistently in world meters.
 */
function normalizeExtrudeUVs(geo: THREE.BufferGeometry, tileMeters = 2.6): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / tileMeters, uv.getY(i) / tileMeters);
  }
  uv.needsUpdate = true;
}

/**
 * Create a subdivided pillowy snow-blanket roof slab with soft organic surface undulation and thickened rolled eave.
 */
function createSnowRoofSlab(
  width: number,
  slopeLength: number,
  thickness: number,
  seed: number,
  segX = 24,
  segZ = 14
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, thickness, slopeLength, segX, 3, segZ);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;
  const halfL = slopeLength * 0.5;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / halfW; // -1..1
    const nz = z / halfL; // -1..1 (eave is at +1)
    const edgeX = Math.max(0, 1 - nx * nx);
    const edgeZ = Math.max(0, 1 - nz * nz);

    // Billowy pillow puff across the top face
    if (y > 0) {
      const puff =
        Math.sin(x * 1.45 + seed) * Math.cos(z * 1.65 - seed * 0.7) * 0.055 +
        Math.sin(x * 3.1 - z * 2.4 + seed) * 0.022;
      const dome = Math.pow(edgeX * edgeZ, 0.28);
      y += puff * (0.4 + 0.6 * dome) + dome * 0.065;
    } else {
      // Soft scalloped drip along the outer eave edge (nz > 0.75)
      if (nz > 0.75) {
        const drip = (Math.sin(x * 4.4 + seed) * 0.5 + 0.5) * 0.065 * ((nz - 0.75) / 0.25);
        y -= drip;
      }
    }

    // Round off outer corners softly
    const cornerTaper = Math.max(0, Math.abs(nx) - 0.85) / 0.15;
    const eaveTaper = Math.max(0, Math.abs(nz) - 0.85) / 0.15;
    const roundPull = (cornerTaper * cornerTaper + eaveTaper * eaveTaper) * 0.08;
    y *= 1 - Math.min(0.45, roundPull);

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  driftPhase: number;
  baseScale: number;
}

interface FairyBulbEntry {
  material: THREE.MeshStandardMaterial;
  phase: number;
  speed: number;
}

export function createCottageExterior(
  ctx: WorldBuildContext,
  textures: CottageTextures
): CottageExteriorModule {
  const extra = getExtraTextures(textures);
  const { cottage } = WORLD_LAYOUT;

  const root = new THREE.Group();
  root.name = 'cottage-exterior';
  ctx.scene.add(root);

  // Separate cutaway front facade from permanent side/back/roof shell for clean dollhouse interior view
  const shellGroup = new THREE.Group();
  shellGroup.name = 'cottage-shell';
  root.add(shellGroup);

  const frontCutawayGroup = new THREE.Group();
  frontCutawayGroup.name = 'cottage-front-cutaway';
  root.add(frontCutawayGroup);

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

  // --- Shared Materials (Real CC0 Photogrammetry PBR + Stageblock Weathering) ---
  const cobbleNorm = cloneRepeatTexture(ctx.pbr.cobble.normalMap, 1.15, 1.15);
  const cobbleArm = cloneRepeatTexture(ctx.pbr.cobble.armMap, 1.15, 1.15);

  const cobbleWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.cobblestone.map,
      normalMap: cobbleNorm,
      normalScale: new THREE.Vector2(1.05, 1.05),
      aoMap: cobbleArm,
      aoMapIntensity: 0.65,
      roughnessMap: cobbleArm,
      roughness: 0.94,
      metalness: 0.02,
      color: new THREE.Color('#3e3530'), // deep recessed dark mortar so protruding 3D river cobbles pop dramatically!
    })
  );
  applyWeathering(cobbleWallMat, {
    groundContactAo: { groundY: 0, height: 0.52, strength: 0.44 },
    distanceDetail: { nearDist: 3.2, farDist: 16, scale: 3.6, albedoStrength: 0.14, normalStrength: 0.4 },
  });

  const riverStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: extra.riverStone.map,
      normalMap: ctx.pbr.cobble.normalMap,
      normalScale: new THREE.Vector2(1.22, 1.22),
      roughnessMap: ctx.pbr.cobble.armMap,
      roughness: 0.86,
      metalness: 0.02,
      color: new THREE.Color('#ffffff'), // per-instance tint carries warm grey-tan river stone variety
    })
  );
  applyWeathering(riverStoneMat, {
    groundContactAo: { groundY: 0, height: 0.45, strength: 0.36 },
    slopeBlend: {
      topColor: '#e0eaf6',
      topRoughness: 0.88,
      threshold: 0.72,
      sharpness: 6.5,
    },
    distanceDetail: { nearDist: 2.8, farDist: 14, scale: 3.4, albedoStrength: 0.12, normalStrength: 0.36 },
  });

  const oakDiff = cloneRepeatTexture(ctx.pbr.oak.map, 1.0, 1.15);
  const oakNorm = cloneRepeatTexture(ctx.pbr.oak.normalMap, 1.0, 1.15);
  const oakArm = cloneRepeatTexture(ctx.pbr.oak.armMap, 1.0, 1.15);

  const oakDoorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: oakDiff,
      normalMap: oakNorm,
      normalScale: new THREE.Vector2(0.95, 0.95),
      aoMap: oakArm,
      aoMapIntensity: 0.45,
      roughnessMap: oakArm,
      roughness: 0.72,
      metalness: 0.03,
      color: new THREE.Color('#e8be8e'),
    })
  );
  applyWeathering(oakDoorMat, {
    groundContactAo: { groundY: 0.04, height: 0.32, strength: 0.34 },
    edgeWear: { strength: 0.14, roughnessReduction: 0.1 },
    distanceDetail: { nearDist: 2.8, farDist: 12, scale: 3.8, albedoStrength: 0.14, normalStrength: 0.38 },
  });

  const timberFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: ctx.pbr.oak.map,
      normalMap: ctx.pbr.oak.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: ctx.pbr.oak.armMap,
      roughness: 0.78,
      metalness: 0.03,
      color: new THREE.Color('#c88b59'),
    })
  );

  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#23262c'),
      roughness: 0.4,
      metalness: 0.84,
    })
  );

  const roofShingleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: extra.roofShingles.map,
      bumpMap: extra.roofShingles.bumpMap,
      bumpScale: 0.04,
      roughnessMap: extra.roofShingles.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
      color: new THREE.Color('#6b5241'),
    })
  );

  const snowRoofNorm = cloneRepeatTexture(ctx.pbr.snow.normalMap, 4, 3);
  const snowRoofArm = cloneRepeatTexture(ctx.pbr.snow.armMap, 4, 3);

  const snowRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.snowRoof.map,
      normalMap: snowRoofNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: snowRoofArm,
      roughness: 0.86,
      metalness: 0.02,
      color: new THREE.Color('#e6eef8'),
    })
  );
  applyWeathering(snowRoofMat, {
    macroVariation: { scale: 0.35, strength: 0.09 },
  });

  const icicleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d2e8ff'),
      roughness: 0.1,
      metalness: 0.0,
      transmission: 0.65,
      thickness: 0.08,
      transparent: true,
      opacity: 0.78,
      ior: 1.31,
    })
  );

  const evergreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: extra.evergreen.map,
      bumpMap: extra.evergreen.bumpMap,
      bumpScale: 0.035,
      roughnessMap: extra.evergreen.roughnessMap,
      roughness: 0.84,
      metalness: 0.02,
      color: new THREE.Color('#b6d6b4'), // preserves rich pine green from texture without crushing black!
      emissive: new THREE.Color('#0c1e12'),
      emissiveIntensity: 0.25,
    })
  );

  const redRibbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d6242c'),
      roughness: 0.44,
      metalness: 0.05,
    })
  );

  const berryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e02430'),
      roughness: 0.22,
      metalness: 0.08,
    })
  );

  // Exterior warm frosted glowing glass pane
  const frontGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: extra.frostedGlass,
      color: new THREE.Color('#ffe8b6'),
      emissive: new THREE.Color('#ffbe66'),
      emissiveMap: extra.frostedGlass,
      emissiveIntensity: 1.18,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.94,
    })
  );

  // Exterior-facing glowing glass for side windows (hidden when inside!)
  const sideExteriorGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: extra.frostedGlass,
      color: new THREE.Color('#ffe8b6'),
      emissive: new THREE.Color('#ffbe66'),
      emissiveMap: extra.frostedGlass,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.06,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    })
  );

  // Interior-mode crystal-clear cool twilight glass for side windows (lets blue winter sky & falling snow shine in!)
  const sideInteriorGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9ec4eb'),
      emissive: new THREE.Color('#223c5c'),
      emissiveIntensity: 0.16,
      roughness: 0.08,
      metalness: 0.08,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const sideExteriorGlassMeshes: THREE.Mesh[] = [];
  const sideInteriorGlassMeshes: THREE.Mesh[] = [];

  // --- Geometry constants aligned strictly to WORLD_LAYOUT ---
  const xMin = cottage.xMin; // -3.7
  const xMax = cottage.xMax; // +3.7
  const zMin = cottage.zMin; // -5.3
  const zMax = cottage.zMax; // +0.3
  const wallH = cottage.wallHeight; // 3.2
  const ridgeY = cottage.roofRidgeY; // 5.5
  const frontGableHalfW = 2.65;
  const frontGablePeakY = 5.42;

  // =========================================================================
  // 1. TRUE CUTOUT MASONRY WALLS (Front + Front Gable, Left, Right, Back)
  // =========================================================================

  // 1A. Front Wall with TRUE airtight arched doorway contour + 2 front window cutouts + front gable peak
  {
    const wallThick = 0.23; // spans z = +0.07 .. +0.30 (clears interior zMax = +0.05)
    const doorHalfW = cottage.door.width * 0.5; // 0.675
    const archCenterY = cottage.door.height - doorHalfW; // 1.475

    // Route the outer wall contour cleanly UP and OVER the arched doorway so Earcut NEVER bridges across it!
    const shape = new THREE.Shape();
    shape.moveTo(xMin, 0);
    shape.lineTo(-doorHalfW, 0);
    shape.lineTo(-doorHalfW, archCenterY);
    shape.absarc(0, archCenterY, doorHalfW, Math.PI, 0, true);
    shape.lineTo(doorHalfW, 0);
    shape.lineTo(xMax, 0);
    shape.lineTo(xMax, wallH);
    shape.lineTo(frontGableHalfW, wallH);
    shape.lineTo(0, frontGablePeakY);
    shape.lineTo(-frontGableHalfW, wallH);
    shape.lineTo(xMin, wallH);
    shape.closePath();

    // True interior holes for the 2 front mullioned windows (strictly inside outer contour)
    for (const win of cottage.frontWindows) {
      const hw = win.width * 0.5;
      const hole = new THREE.Path();
      hole.moveTo(win.x - hw, win.yMin);
      hole.lineTo(win.x + hw, win.yMin);
      hole.lineTo(win.x + hw, win.yMax);
      hole.lineTo(win.x - hw, win.yMax);
      hole.closePath();
      shape.holes.push(hole);
    }

    const geo = trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth: wallThick,
        bevelEnabled: false,
        curveSegments: 28,
      })
    );
    normalizeExtrudeUVs(geo, 2.2);
    const mesh = new THREE.Mesh(geo, cobbleWallMat);
    mesh.position.set(0, 0, zMax - wallThick); // spans +0.07 to +0.30
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    frontCutawayGroup.add(mesh);
  }

  // 1B. Left (-X) & Right (+X) Side Walls with true window cutouts & gable peaks up to ridgeY
  const buildSideWall = (isRight: boolean) => {
    const wallThick = 0.32;
    const depthZ = zMax - zMin; // 5.6
    const halfD = depthZ * 0.5; // 2.8 (local x in shape maps to world z - centerZ)

    const shape = new THREE.Shape();
    shape.moveTo(-halfD, 0);
    shape.lineTo(halfD, 0);
    shape.lineTo(halfD, wallH);
    shape.lineTo(0, ridgeY - 0.08);
    shape.lineTo(-halfD, wallH);
    shape.closePath();

    // Side window centered at z = -2.5 -> local x = 0
    const win = cottage.sideWindows[isRight ? 1 : 0];
    const hw = win.width * 0.5;
    const hole = new THREE.Path();
    hole.moveTo(-hw, win.yMin);
    hole.lineTo(hw, win.yMin);
    hole.lineTo(hw, win.yMax);
    hole.lineTo(-hw, win.yMax);
    hole.closePath();
    shape.holes.push(hole);

    const geo = trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth: wallThick,
        bevelEnabled: false,
      })
    );
    normalizeExtrudeUVs(geo, 2.4);

    // Rotate so shape X runs along +Z and extrusion depth runs along +X
    const mesh = new THREE.Mesh(geo, cobbleWallMat);
    mesh.rotation.y = -Math.PI / 2;
    // After rotation.y = -PI/2: local (x, y, z) -> world (-z, y, x)
    // Wait: local z ∈ [0, wallThick] becomes world x ∈ [-wallThick, 0].
    // So placing mesh.position.x = xMax gives x ∈ [xMax - wallThick, xMax] = [3.38, 3.70]!
    // Placing mesh.position.x = xMin + wallThick gives x ∈ [xMin, xMin + wallThick] = [-3.70, -3.38]!
    mesh.position.set(isRight ? xMax : xMin + wallThick, 0, cottage.centerZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shellGroup.add(mesh);
  };
  buildSideWall(false);
  buildSideWall(true);

  // 1C. Back Wall (-Z, z ∈ [-5.30, -4.98])
  {
    const wallThick = 0.32;
    const geo = trackGeo(new THREE.BoxGeometry(cottage.width, wallH, wallThick));
    const mesh = new THREE.Mesh(geo, cobbleWallMat);
    mesh.position.set(0, wallH * 0.5, zMin + wallThick * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    shellGroup.add(mesh);
  }

  // Stone foundation plinth skirting around exterior perimeter (sunk slightly below y=0 so zero floating!)
  {
    const plinthH = 0.24;
    const plinthY = 0.06;
    const leftPlinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, plinthH, cottage.depth + 0.14)),
      cobbleWallMat
    );
    leftPlinth.position.set(xMin - 0.04, plinthY, cottage.centerZ);
    leftPlinth.receiveShadow = true;
    shellGroup.add(leftPlinth);

    const rightPlinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, plinthH, cottage.depth + 0.14)),
      cobbleWallMat
    );
    rightPlinth.position.set(xMax + 0.04, plinthY, cottage.centerZ);
    rightPlinth.receiveShadow = true;
    shellGroup.add(rightPlinth);

    const backPlinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(cottage.width + 0.24, plinthH, 0.18)),
      cobbleWallMat
    );
    backPlinth.position.set(0, plinthY, zMin - 0.04);
    backPlinth.receiveShadow = true;
    shellGroup.add(backPlinth);
  }

  // =========================================================================
  // 2. INSTANCED 3D PROTRUDING RIVER COBBLESTONES & ARCH VOUSSOIRS
  // =========================================================================
  const cobbleGeo = trackGeo(createRiverCobbleGeometry());
  // Natural weathered river-stone palette (contrasts crisply against dark mortar, matching 00-user-ref-cottage.jpg!)
  const stonePalette = [
    new THREE.Color('#c8bfb2'), // warm weathered limestone
    new THREE.Color('#b0a394'), // warm river taupe
    new THREE.Color('#988e83'), // weathered cool slate-grey
    new THREE.Color('#bdb09e'), // muted sandstone
    new THREE.Color('#847b73'), // deep river cobble
    new THREE.Color('#d2c8ba'), // highlight river cobble
    new THREE.Color('#a69684'), // warm muted umber
  ];

  interface CobbleInstance {
    pos: THREE.Vector3;
    rot: THREE.Euler;
    scale: THREE.Vector3;
    color: THREE.Color;
  }

  const frontCobbles: CobbleInstance[] = [];
  const shellCobbles: CobbleInstance[] = [];
  const randStone = mulberry32(20261224);

  const pickStoneColor = (y: number): THREE.Color => {
    const base = stonePalette[Math.floor(randStone() * stonePalette.length)].clone();
    const jitter = 0.92 + randStone() * 0.18;
    base.multiplyScalar(jitter);
    // Gentle vertical lift so lower stones keep grounding without crushing dark
    const heightLift = THREE.MathUtils.clamp(0.9 + y * 0.04, 0.9, 1.08);
    base.multiplyScalar(heightLift);
    return base;
  };

  // Helper to check if a point (x, y) on the front facade falls inside the doorway/arch or window cutouts
  const doorHalfW = cottage.door.width * 0.5; // 0.675
  const archCenterY = cottage.door.height - doorHalfW; // 1.475

  const isInsideFrontOpening = (x: number, y: number, pad = 0.14): boolean => {
    // Doorway + voussoir arch ring exclusion
    const dx = Math.abs(x - cottage.door.x);
    if (y <= archCenterY + 0.04 && dx < doorHalfW + pad + 0.15) return true;
    const distArch = Math.hypot(x - cottage.door.x, y - archCenterY);
    if (y >= archCenterY - 0.05 && distArch < doorHalfW + pad + 0.24) return true;

    // Front windows exclusion
    for (const win of cottage.frontWindows) {
      const hw = win.width * 0.5 + pad;
      if (Math.abs(x - win.x) < hw && y > win.yMin - pad && y < win.yMax + pad) {
        return true;
      }
    }
    return false;
  };

  // 2A. Front wall + front gable tightly packed chunky river cobblestones (natural varied sizes!)
  {
    const rowStep = 0.22;
    for (let row = 0; row < 24; row++) {
      const y = 0.13 + row * rowStep;
      if (y > frontGablePeakY - 0.14) break;

      let halfSpanX = xMax - 0.16;
      if (y > wallH - 0.04) {
        const t = (y - wallH) / (frontGablePeakY - wallH);
        halfSpanX = Math.max(0.14, frontGableHalfW * (1 - t) - 0.12);
      }

      let x = -halfSpanX + ((row % 3) * 0.09);
      while (x <= halfSpanX) {
        // Mix of chunky square, medium, and wide hand-laid river stones (never rigid uniform ovals!)
        const isSquare = randStone() < 0.38;
        const w = isSquare ? 0.21 + randStone() * 0.09 : 0.28 + randStone() * 0.16;
        const h = 0.19 + randStone() * 0.085;
        const d = 0.16 + randStone() * 0.09;
        const cx = x + w * 0.5;
        const cy = y + (randStone() - 0.5) * 0.048;
        x += w + 0.014 + randStone() * 0.022;

        if (cx > halfSpanX) break;
        if (isInsideFrontOpening(cx, cy, 0.11)) continue;

        frontCobbles.push({
          pos: new THREE.Vector3(cx, cy, zMax + 0.028 + randStone() * 0.036),
          rot: new THREE.Euler(
            (randStone() - 0.5) * 0.14,
            (randStone() - 0.5) * 0.16,
            (randStone() - 0.5) * 0.12
          ),
          scale: new THREE.Vector3(w, h, d),
          color: pickStoneColor(cy),
        });
      }
    }
  }

  // 2B. Sculpted Radial Arch Voussoir Cobblestones + Door Jamb Stones (Signature Hero Detail!)
  {
    const archRadius = doorHalfW + 0.15;
    const voussoirCount = 13;
    for (let i = 0; i < voussoirCount; i++) {
      const t = (i + 0.5) / voussoirCount;
      const ang = Math.PI - t * Math.PI;
      const vx = Math.cos(ang) * archRadius;
      const vy = archCenterY + Math.sin(ang) * archRadius;
      const isKeystone = i === Math.floor(voussoirCount / 2);

      frontCobbles.push({
        pos: new THREE.Vector3(vx, vy, zMax + (isKeystone ? 0.095 : 0.078)),
        rot: new THREE.Euler(0, (randStone() - 0.5) * 0.08, ang - Math.PI * 0.5),
        scale: new THREE.Vector3(
          isKeystone ? 0.28 : 0.25 + randStone() * 0.04,
          isKeystone ? 0.35 : 0.3 + randStone() * 0.04,
          0.24 + randStone() * 0.03
        ),
        color: pickStoneColor(vy + 0.45),
      });
    }

    // Vertical jamb stones flanking the arched door opening
    for (const side of [-1, 1]) {
      const jambX = side * (doorHalfW + 0.165);
      for (let j = 0; j < 6; j++) {
        const jy = 0.14 + j * 0.235;
        const w = 0.29 + (j % 2) * 0.07;
        frontCobbles.push({
          pos: new THREE.Vector3(jambX + side * (j % 2) * 0.02, jy, zMax + 0.068),
          rot: new THREE.Euler(0, side * 0.05, (randStone() - 0.5) * 0.07),
          scale: new THREE.Vector3(w, 0.23, 0.23),
          color: pickStoneColor(jy + 0.25),
        });
      }
    }
  }

  // 2C. Corner Quoin Stones wrapping front & back corners + Side & Back Wall Cobbles
  {
    // Front corners (in frontCutawayGroup so they hide cleanly on cutaway)
    for (const side of [-1, 1]) {
      for (let r = 0; r < 12; r++) {
        const y = 0.15 + r * 0.255;
        const longX = r % 2 === 0;
        frontCobbles.push({
          pos: new THREE.Vector3(side * (xMax + 0.02), y, zMax + 0.02),
          rot: new THREE.Euler(0, (randStone() - 0.5) * 0.08, (randStone() - 0.5) * 0.06),
          scale: new THREE.Vector3(longX ? 0.36 : 0.25, 0.23, longX ? 0.24 : 0.34),
          color: pickStoneColor(y),
        });
      }
    }

    // Left & Right side wall protruding stones (skipping side windows)
    for (const side of [-1, 1]) {
      const wallX = side * xMax;
      for (let row = 0; row < 12; row++) {
        const y = 0.15 + row * 0.255;
        let z = zMin + 0.28 + (row % 2) * 0.16;
        while (z < zMax - 0.35) {
          const w = 0.28 + randStone() * 0.24;
          const h = 0.18 + randStone() * 0.08;
          const cz = z + w * 0.5;
          z += w + 0.04 + randStone() * 0.05;
          if (cz > zMax - 0.32) break;

          // Exclude side window at z = -2.5
          if (Math.abs(cz - cottage.centerZ) < 0.78 && y > 0.92 && y < 2.52) continue;

          shellCobbles.push({
            pos: new THREE.Vector3(wallX + side * (0.025 + randStone() * 0.03), y, cz),
            rot: new THREE.Euler((randStone() - 0.5) * 0.14, Math.PI * 0.5, (randStone() - 0.5) * 0.12),
            scale: new THREE.Vector3(w, h, 0.15 + randStone() * 0.06),
            color: pickStoneColor(y),
          });
        }
      }

      // Back corners
      for (let r = 0; r < 12; r++) {
        const y = 0.15 + r * 0.255;
        shellCobbles.push({
          pos: new THREE.Vector3(side * (xMax + 0.02), y, zMin - 0.02),
          rot: new THREE.Euler(0, 0, (randStone() - 0.5) * 0.06),
          scale: new THREE.Vector3(0.32, 0.23, 0.28),
          color: pickStoneColor(y),
        });
      }
    }

    // Sparse decorative cobbles on back wall (visible in wide/lawn angles)
    for (let row = 0; row < 10; row++) {
      const y = 0.18 + row * 0.3;
      for (let x = xMin + 0.45; x < xMax - 0.45; x += 0.52) {
        if (randStone() < 0.22) continue;
        shellCobbles.push({
          pos: new THREE.Vector3(x + (row % 2) * 0.18, y, zMin - 0.025),
          rot: new THREE.Euler(0, 0, (randStone() - 0.5) * 0.1),
          scale: new THREE.Vector3(0.36 + randStone() * 0.12, 0.21, 0.15),
          color: pickStoneColor(y),
        });
      }
    }
  }

  const buildCobbleInstancedMesh = (items: CobbleInstance[], parent: THREE.Group, name: string) => {
    const inst = new THREE.InstancedMesh(cobbleGeo, riverStoneMat, items.length);
    inst.name = name;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      dummy.position.copy(item.pos);
      dummy.rotation.copy(item.rot);
      dummy.scale.copy(item.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, item.color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    parent.add(inst);
    return inst;
  };

  buildCobbleInstancedMesh(frontCobbles, frontCutawayGroup, 'front-cobblestones');
  buildCobbleInstancedMesh(shellCobbles, shellGroup, 'shell-cobblestones');

  // =========================================================================
  // 3. ARCHED OAK FRONT DOOR, FORGED IRON HARDWARE & 3D CHRISTMAS WREATH
  // =========================================================================
  const doorPivot = new THREE.Group();
  doorPivot.name = 'arched-door-pivot';
  // Hinge mounted at left side of unobstructed arched doorway recess
  doorPivot.position.set(-doorHalfW + 0.015, 0.02, zMax - 0.09);
  frontCutawayGroup.add(doorPivot);

  // Door leaf geometry: local x ∈ [0, doorWidth], y ∈ [0, 2.13]
  const doorW = cottage.door.width - 0.03; // 1.32
  const doorR = doorW * 0.5; // 0.66
  const doorStraightH = cottage.door.height - doorHalfW - 0.02; // 1.455
  const doorDepth = 0.085;

  const doorShape = new THREE.Shape();
  doorShape.moveTo(0, 0);
  doorShape.lineTo(doorW, 0);
  doorShape.lineTo(doorW, doorStraightH);
  doorShape.absarc(doorR, doorStraightH, doorR, 0, Math.PI, false);
  doorShape.closePath();

  const doorGeo = trackGeo(
    new THREE.ExtrudeGeometry(doorShape, {
      depth: doorDepth,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 24,
    })
  );
  // Normalize UVs across [0..doorW] -> [0..1] so vertical oak planks align cleanly!
  {
    const uv = doorGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) / doorW, uv.getY(i) / cottage.door.height);
    }
    uv.needsUpdate = true;
  }

  const doorInteractive = new THREE.Group();
  doorInteractive.name = 'front-door-interactive';
  doorPivot.add(doorInteractive);

  const doorMesh = new THREE.Mesh(doorGeo, oakDoorMat);
  doorMesh.castShadow = true;
  doorMesh.receiveShadow = true;
  doorMesh.name = 'arched-oak-door';
  doorInteractive.add(doorMesh);

  // Recessed timber inner door jamb surround
  {
    const jambGeo = trackGeo(new THREE.BoxGeometry(0.08, doorStraightH, 0.24));
    const leftJamb = new THREE.Mesh(jambGeo, timberFrameMat);
    leftJamb.position.set(-doorHalfW + 0.02, doorStraightH * 0.5, zMax - 0.11);
    frontCutawayGroup.add(leftJamb);

    const rightJamb = new THREE.Mesh(jambGeo, timberFrameMat);
    rightJamb.position.set(doorHalfW - 0.02, doorStraightH * 0.5, zMax - 0.11);
    frontCutawayGroup.add(rightJamb);

    // Timber threshold sill
    const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cottage.door.width + 0.16, 0.09, 0.32)), timberFrameMat);
    sill.position.set(0, 0.04, zMax - 0.06);
    sill.receiveShadow = true;
    frontCutawayGroup.add(sill);
  }

  // Forged black iron strap hinges (2 horizontal straps with tapered tips & rivets)
  const buildIronStrap = (yPos: number, strapLen: number) => {
    const strapGroup = new THREE.Group();
    strapGroup.position.set(0.02, yPos, doorDepth + 0.018);

    const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(strapLen, 0.075, 0.02)), darkIronMat);
    bar.position.x = strapLen * 0.5;
    bar.castShadow = true;
    strapGroup.add(bar);

    // Spear tip
    const tip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.052, 0.11, 4)), darkIronMat);
    tip.rotation.z = -Math.PI * 0.5;
    tip.scale.set(1, 1, 0.35);
    tip.position.x = strapLen + 0.045;
    strapGroup.add(tip);

    // Hinge barrel on left edge
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.11, 10)), darkIronMat);
    barrel.position.set(0.0, 0, 0.01);
    strapGroup.add(barrel);

    // Forged rivets
    const rivetGeo = trackGeo(new THREE.SphereGeometry(0.016, 8, 6));
    for (const rx of [0.14, 0.4, 0.68]) {
      if (rx >= strapLen - 0.04) continue;
      const rivet = new THREE.Mesh(rivetGeo, darkIronMat);
      rivet.position.set(rx, 0, 0.014);
      strapGroup.add(rivet);
    }

    doorInteractive.add(strapGroup);
  };
  buildIronStrap(1.24, 0.78);
  buildIronStrap(0.38, 0.84);

  // Round forged iron ring knocker on the right side
  {
    const knockerGroup = new THREE.Group();
    knockerGroup.position.set(doorW - 0.24, 0.95, doorDepth + 0.02);

    const plate = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.075, 0.024, 14)), darkIronMat);
    plate.rotation.x = Math.PI * 0.5;
    knockerGroup.add(plate);

    const boss = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 8)), darkIronMat);
    boss.position.set(0, 0.018, 0.022);
    knockerGroup.add(boss);

    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.078, 0.018, 10, 20)), darkIronMat);
    ring.position.set(0, -0.055, 0.032);
    ring.rotation.x = 0.12;
    ring.castShadow = true;
    knockerGroup.add(ring);

    doorInteractive.add(knockerGroup);
  }

  // Lush 3D Evergreen Christmas Wreath with bright red ribbon bow & glossy holly berries
  {
    const wreathGroup = new THREE.Group();
    wreathGroup.position.set(doorR, 1.38, doorDepth + 0.055);

    // Evergreen base ring
    const baseTorus = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.068, 12, 24)), evergreenMat);
    baseTorus.castShadow = true;
    wreathGroup.add(baseTorus);

    // 64 feathery alpha-cutout evergreen pine-needle sprig cards around the wreath
    const sprigMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: ctx.pbr.pineSprigMap,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.0,
        color: new THREE.Color('#b6ddb0'),
        emissive: new THREE.Color('#0f2614'),
        emissiveIntensity: 0.25,
      })
    );
    const sprigGeo = trackGeo(new THREE.PlaneGeometry(0.24, 0.24));
    const sprigInst = new THREE.InstancedMesh(sprigGeo, sprigMat, 64);
    const randW = mulberry32(1225);
    const dummy = new THREE.Object3D();
    const pineTones = [
      new THREE.Color('#8ec686'),
      new THREE.Color('#a4d998'),
      new THREE.Color('#74b06e'),
      new THREE.Color('#b6e4a8'),
    ];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const r = 0.235 + (randW() - 0.5) * 0.065;
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.035 + (randW() - 0.5) * 0.045);
      dummy.rotation.set(
        (randW() - 0.5) * 0.6,
        (randW() - 0.5) * 0.6,
        a + Math.PI * 0.5 + (randW() - 0.5) * 0.5
      );
      const s = 0.82 + randW() * 0.45;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      sprigInst.setMatrixAt(i, dummy.matrix);
      sprigInst.setColorAt(i, pineTones[Math.floor(randW() * pineTones.length)]);
    }
    sprigInst.instanceMatrix.needsUpdate = true;
    if (sprigInst.instanceColor) sprigInst.instanceColor.needsUpdate = true;
    sprigInst.castShadow = false;
    wreathGroup.add(sprigInst);

    // Glossy crimson holly berries nestled around the wreath
    const berryGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 6));
    const berryInst = new THREE.InstancedMesh(berryGeo, berryMat, 18);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.18;
      const r = 0.24 + (randW() - 0.5) * 0.06;
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.072);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.85 + randW() * 0.35);
      dummy.updateMatrix();
      berryInst.setMatrixAt(i, dummy.matrix);
    }
    berryInst.instanceMatrix.needsUpdate = true;
    wreathGroup.add(berryInst);

    // Bright red sculpted ribbon bow at the top of the wreath
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.21, 0.085);

    const knot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 10, 8)), redRibbonMat);
    knot.scale.set(1.15, 0.9, 0.85);
    bowGroup.add(knot);

    const loopGeo = trackGeo(new THREE.TorusGeometry(0.072, 0.024, 8, 16));
    const leftLoop = new THREE.Mesh(loopGeo, redRibbonMat);
    leftLoop.position.set(-0.085, 0.02, -0.01);
    leftLoop.rotation.set(0.2, 0.35, 0.32);
    leftLoop.scale.set(1.25, 0.72, 0.65);
    bowGroup.add(leftLoop);

    const rightLoop = new THREE.Mesh(loopGeo, redRibbonMat);
    rightLoop.position.set(0.085, 0.02, -0.01);
    rightLoop.rotation.set(0.2, -0.35, -0.32);
    rightLoop.scale.set(1.25, 0.72, 0.65);
    bowGroup.add(rightLoop);

    // Two fluttering trailing ribbon tails hanging across the wreath center
    const tailGeo = trackGeo(new THREE.BoxGeometry(0.052, 0.26, 0.014));
    const leftTail = new THREE.Mesh(tailGeo, redRibbonMat);
    leftTail.position.set(-0.045, -0.14, 0.005);
    leftTail.rotation.set(-0.08, 0.06, -0.2);
    bowGroup.add(leftTail);

    const rightTail = new THREE.Mesh(tailGeo, redRibbonMat);
    rightTail.position.set(0.048, -0.15, 0.008);
    rightTail.rotation.set(-0.06, -0.06, 0.18);
    bowGroup.add(rightTail);

    wreathGroup.add(bowGroup);
    doorInteractive.add(wreathGroup);
  }

  // =========================================================================
  // 4. RECESSED MULLIONED WINDOWS (2 Front + 2 Side) with Snowy Sills
  // =========================================================================
  const buildMullionedWindow = (
    width: number,
    height: number,
    glassMaterial: THREE.MeshStandardMaterial,
    parent: THREE.Group,
    pos: THREE.Vector3,
    rotY: number,
    interiorClearMat?: THREE.MeshStandardMaterial
  ) => {
    const winGroup = new THREE.Group();
    winGroup.position.copy(pos);
    winGroup.rotation.y = rotY;
    parent.add(winGroup);

    const frameT = 0.085;
    const frameD = 0.26;

    // Outer timber casing
    const topFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width + 0.12, frameT, frameD)), timberFrameMat);
    topFrame.position.set(0, height * 0.5 + frameT * 0.25, 0.01);
    topFrame.castShadow = true;
    topFrame.receiveShadow = true;
    winGroup.add(topFrame);

    const botFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width + 0.12, frameT, frameD)), timberFrameMat);
    botFrame.position.set(0, -height * 0.5 - frameT * 0.25, 0.01);
    botFrame.receiveShadow = true;
    winGroup.add(botFrame);

    const sideFrameGeo = trackGeo(new THREE.BoxGeometry(frameT, height + frameT, frameD));
    const leftFrame = new THREE.Mesh(sideFrameGeo, timberFrameMat);
    leftFrame.position.set(-width * 0.5 - frameT * 0.25, 0, 0.01);
    leftFrame.castShadow = true;
    winGroup.add(leftFrame);

    const rightFrame = new THREE.Mesh(sideFrameGeo, timberFrameMat);
    rightFrame.position.set(width * 0.5 + frameT * 0.25, 0, 0.01);
    rightFrame.castShadow = true;
    winGroup.add(rightFrame);

    // 2x3 mullion grid (1 vertical center bar + 2 horizontal bars — matching ref_5s.jpg!)
    const vMullion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, height, 0.06)), timberFrameMat);
    vMullion.position.set(0, 0, 0.03);
    winGroup.add(vMullion);

    const hMullionGeo = trackGeo(new THREE.BoxGeometry(width, 0.048, 0.06));
    for (const frac of [-0.165, 0.165]) {
      const hBar = new THREE.Mesh(hMullionGeo, timberFrameMat);
      hBar.position.set(0, height * frac, 0.03);
      winGroup.add(hBar);
    }

    // Glowing frosted exterior glass pane
    const glassGeo = trackGeo(new THREE.PlaneGeometry(width - 0.02, height - 0.02));
    const glass = new THREE.Mesh(glassGeo, glassMaterial);
    glass.position.set(0, 0, -0.01);
    winGroup.add(glass);

    // Optional crystal-clear cool-twilight interior pane (toggled cleanly on setInteriorView)
    if (interiorClearMat) {
      sideExteriorGlassMeshes.push(glass);
      const clearGlass = new THREE.Mesh(glassGeo, interiorClearMat);
      clearGlass.position.set(0, 0, -0.01);
      clearGlass.visible = false;
      winGroup.add(clearGlass);
      sideInteriorGlassMeshes.push(clearGlass);
    }

    // Thick stone/timber protruding window sill
    const sill = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.28, 0.11, 0.34)),
      cobbleWallMat
    );
    sill.position.set(0, -height * 0.5 - 0.09, 0.1);
    sill.castShadow = true;
    sill.receiveShadow = true;
    winGroup.add(sill);

    // Sculpted snow pillow resting atop the window sill
    const sillSnow = new THREE.Mesh(
      trackGeo(createSnowRoofSlab(width + 0.22, 0.24, 0.11, pos.x * 3.1 + pos.z, 10, 6)),
      snowRoofMat
    );
    sillSnow.position.set(0, -height * 0.5 - 0.01, 0.14);
    sillSnow.castShadow = true;
    sillSnow.receiveShadow = true;
    winGroup.add(sillSnow);

    // Subtle stone lintel beam tucked above the window (like ref_5s.jpg!)
    const lintel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.34, 0.13, 0.26)),
      cobbleWallMat
    );
    lintel.position.set(0, height * 0.5 + 0.11, 0.07);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    winGroup.add(lintel);

    const lintelSnow = new THREE.Mesh(
      trackGeo(createSnowRoofSlab(width + 0.26, 0.16, 0.07, pos.x * 5.7, 8, 4)),
      snowRoofMat
    );
    lintelSnow.position.set(0, height * 0.5 + 0.19, 0.1);
    winGroup.add(lintelSnow);
  };

  // Front windows (attached to frontCutawayGroup)
  for (const win of cottage.frontWindows) {
    const h = win.yMax - win.yMin;
    const cy = (win.yMin + win.yMax) * 0.5;
    buildMullionedWindow(win.width, h, frontGlassMat, frontCutawayGroup, new THREE.Vector3(win.x, cy, zMax - 0.05), 0);
  }

  // Side windows (attached to permanent shellGroup, with dual exterior-glow / interior-clear panes)
  {
    const leftWin = cottage.sideWindows[0];
    const h = leftWin.yMax - leftWin.yMin;
    const cy = (leftWin.yMin + leftWin.yMax) * 0.5;
    buildMullionedWindow(
      leftWin.width,
      h,
      sideExteriorGlassMat,
      shellGroup,
      new THREE.Vector3(xMin + 0.05, cy, leftWin.z),
      -Math.PI * 0.5,
      sideInteriorGlassMat
    );

    const rightWin = cottage.sideWindows[1];
    buildMullionedWindow(
      rightWin.width,
      h,
      sideExteriorGlassMat,
      shellGroup,
      new THREE.Vector3(xMax - 0.05, cy, rightWin.z),
      Math.PI * 0.5,
      sideInteriorGlassMat
    );
  }

  // =========================================================================
  // 5. THICK PUFFY SCULPTED SNOW-BLANKET ROOF, CROSS-GABLE & ICICLES
  // =========================================================================
  // Main roof runs along X (ridge at z = -2.5, y = 5.48, sloping down to z = +0.3 and z = -5.3 at y = 3.12)
  const mainRun = cottage.depth * 0.5 + 0.52; // 3.32 horizontal run per slope (includes generous eave overhang)
  const mainRise = ridgeY - wallH; // 2.3
  const mainPitch = Math.atan2(mainRise, cottage.depth * 0.5); // ~39.4 deg
  const mainSlopeLen = mainRun / Math.cos(mainPitch);
  const mainRoofWidth = cottage.width + 0.96; // overhangs side walls by 0.48 m each

  const buildRoofSlope = (
    parent: THREE.Group,
    width: number,
    slopeLen: number,
    pos: THREE.Vector3,
    rot: THREE.Euler,
    seed: number
  ) => {
    const slopeGroup = new THREE.Group();
    slopeGroup.position.copy(pos);
    slopeGroup.rotation.copy(rot);
    parent.add(slopeGroup);

    // Timber / shingle structural roof deck underneath
    const deck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width - 0.06, 0.14, slopeLen - 0.06)),
      roofShingleMat
    );
    deck.position.y = -0.06;
    deck.castShadow = true;
    deck.receiveShadow = true;
    slopeGroup.add(deck);

    // Thick billowy snow blanket on top
    const snowGeo = trackGeo(createSnowRoofSlab(width + 0.12, slopeLen + 0.14, 0.28, seed, 24, 14));
    const snowMesh = new THREE.Mesh(snowGeo, snowRoofMat);
    snowMesh.position.y = 0.12;
    snowMesh.castShadow = true;
    snowMesh.receiveShadow = true;
    slopeGroup.add(snowMesh);

    // Rounded thick snow roll overhanging the bottom eave edge
    const rollCurve = new THREE.CatmullRomCurve3(
      Array.from({ length: 13 }, (_, i) => {
        const u = i / 12;
        const rx = (u - 0.5) * (width + 0.08);
        const sag = Math.sin(u * Math.PI * 5 + seed) * 0.032;
        return new THREE.Vector3(rx, 0.05 + sag, slopeLen * 0.5 + 0.06);
      })
    );
    const rollGeo = trackGeo(new THREE.TubeGeometry(rollCurve, 28, 0.145, 10, false));
    const rollMesh = new THREE.Mesh(rollGeo, snowRoofMat);
    rollMesh.castShadow = true;
    rollMesh.receiveShadow = true;
    slopeGroup.add(rollMesh);
  };

  // Main Back Roof Slope (-Z) -> permanent shell
  {
    const midRun = (mainSlopeLen * 0.5) * Math.cos(mainPitch);
    const midRise = (mainSlopeLen * 0.5) * Math.sin(mainPitch);
    buildRoofSlope(
      shellGroup,
      mainRoofWidth,
      mainSlopeLen,
      new THREE.Vector3(0, ridgeY - midRise, cottage.centerZ - midRun),
      new THREE.Euler(-mainPitch, 0, 0),
      11.3
    );
  }

  // Main Front Roof Slope (+Z) SPLIT cleanly into Left & Right wings around the front cross-gable
  // so NO horizontal snow slab cuts across the front gable cobblestone masonry!
  {
    const midRun = (mainSlopeLen * 0.5) * Math.cos(mainPitch);
    const midRise = (mainSlopeLen * 0.5) * Math.sin(mainPitch);
    const wingOuterX = mainRoofWidth * 0.5; // 4.18
    const wingInnerX = 2.28; // tucks cleanly behind the front cross-gable slope
    const wingW = wingOuterX - wingInnerX;
    const wingCenterX = (wingOuterX + wingInnerX) * 0.5;

    buildRoofSlope(
      shellGroup,
      wingW,
      mainSlopeLen,
      new THREE.Vector3(-wingCenterX, ridgeY - midRise, cottage.centerZ + midRun),
      new THREE.Euler(mainPitch, 0, 0),
      23.7
    );
    buildRoofSlope(
      shellGroup,
      wingW,
      mainSlopeLen,
      new THREE.Vector3(wingCenterX, ridgeY - midRise, cottage.centerZ + midRun),
      new THREE.Euler(mainPitch, 0, 0),
      29.1
    );
  }

  // Soft snow pillow capping the main ridge line
  {
    const ridgeCap = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.24, mainRoofWidth - 0.15, 8, 16)),
      snowRoofMat
    );
    ridgeCap.rotation.z = Math.PI * 0.5;
    ridgeCap.position.set(0, ridgeY + 0.12, cottage.centerZ);
    ridgeCap.scale.set(1, 1, 0.85);
    ridgeCap.castShadow = true;
    ridgeCap.receiveShadow = true;
    shellGroup.add(ridgeCap);
  }

  // ICONIC FRONT-FACING CROSS-GABLE ROOF (+Z, matching ref_5s.jpg!)
  // Ridge runs from z = -2.5 forward to z = +0.82 at y = 5.46; eaves slope down to x = ±3.15 at y = 2.98!
  const gableZStart = cottage.centerZ; // -2.5
  const gableZEnd = zMax + 0.56; // +0.86 overhang over front door!
  const gableDepth = gableZEnd - gableZStart; // 3.36
  const gableCenterZ = (gableZStart + gableZEnd) * 0.5;
  const gablePitch = Math.atan2(frontGablePeakY - wallH, frontGableHalfW); // ~40 deg
  const gableRun = frontGableHalfW + 0.52; // generous 0.52m eave overhang
  const gableSlopeLen = gableRun / Math.cos(gablePitch);

  // Left & right slopes of the front gable (attached to frontCutawayGroup so dollhouse view opens cleanly!)
  for (const side of [-1, 1]) {
    const midRunX = (gableSlopeLen * 0.5) * Math.cos(gablePitch);
    const midRiseY = (gableSlopeLen * 0.5) * Math.sin(gablePitch);

    const gGroup = new THREE.Group();
    gGroup.position.set(side * midRunX, frontGablePeakY - midRiseY + 0.06, gableCenterZ);
    // Rotate around Z to slope down toward ±X
    gGroup.rotation.z = -side * gablePitch;
    frontCutawayGroup.add(gGroup);

    // Shingle & warm timber underside
    const deck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(gableSlopeLen - 0.04, 0.14, gableDepth - 0.04)),
      roofShingleMat
    );
    deck.position.y = -0.06;
    deck.castShadow = true;
    deck.receiveShadow = true;
    gGroup.add(deck);

    // Warm oak bargeboard / fascia edge facing +Z (matches wooden trim under snow in ref_5s.jpg!)
    const fascia = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(gableSlopeLen + 0.04, 0.17, 0.11)),
      timberFrameMat
    );
    fascia.position.set(0, -0.05, gableDepth * 0.5 - 0.03);
    fascia.castShadow = true;
    gGroup.add(fascia);

    // Thick billowy snow blanket
    const snowGeo = trackGeo(createSnowRoofSlab(gableSlopeLen + 0.14, gableDepth + 0.12, 0.3, 41.2 + side * 7, 16, 16));
    const snowMesh = new THREE.Mesh(snowGeo, snowRoofMat);
    snowMesh.position.y = 0.14;
    snowMesh.castShadow = true;
    snowMesh.receiveShadow = true;
    gGroup.add(snowMesh);

    // Rolled snow pillow along the front-facing +Z gable edge (super iconic in ref_5s.jpg!)
    const frontEdgeCurve = new THREE.CatmullRomCurve3(
      Array.from({ length: 11 }, (_, i) => {
        const u = i / 10;
        const rx = (u - 0.5) * (gableSlopeLen + 0.12);
        const sag = Math.sin(u * Math.PI * 4 + side) * 0.035;
        return new THREE.Vector3(rx, 0.1 + sag, gableDepth * 0.5 + 0.06);
      })
    );
    const frontRoll = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(frontEdgeCurve, 22, 0.165, 10, false)), snowRoofMat);
    frontRoll.castShadow = true;
    frontRoll.receiveShadow = true;
    gGroup.add(frontRoll);
  }

  // Snow ridge pillow atop front cross-gable ridge
  {
    const gRidgeCap = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.24, gableDepth - 0.05, 8, 16)),
      snowRoofMat
    );
    gRidgeCap.rotation.x = Math.PI * 0.5;
    gRidgeCap.position.set(0, frontGablePeakY + 0.22, gableCenterZ);
    gRidgeCap.castShadow = true;
    gRidgeCap.receiveShadow = true;
    frontCutawayGroup.add(gRidgeCap);
  }

  // Translucent hanging icicles along front gable eaves & front side eaves
  {
    const icicleGeo = trackGeo(new THREE.ConeGeometry(0.028, 1, 7));
    icicleGeo.translate(0, -0.5, 0); // pivot at top attachment
    const icicleTransforms: Array<{ pos: THREE.Vector3; sx: number; sy: number }> = [];
    const randIce = mulberry32(8842);

    // Along front gable slopes (z ≈ gableZEnd)
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 11; i++) {
        const t = i / 11;
        const ix = side * t * (frontGableHalfW + 0.42);
        const iy = frontGablePeakY - t * (frontGablePeakY - wallH + 0.4) + 0.02;
        const iz = gableZEnd - 0.02 + (randIce() - 0.5) * 0.05;
        icicleTransforms.push({
          pos: new THREE.Vector3(ix, iy, iz),
          sx: 0.65 + randIce() * 0.75,
          sy: 0.14 + randIce() * 0.26,
        });
      }
    }
    // Along left & right outer front main eaves
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const ix = side * (2.85 + i * 0.24);
        icicleTransforms.push({
          pos: new THREE.Vector3(ix, wallH - 0.18, zMax + 0.46),
          sx: 0.7 + randIce() * 0.65,
          sy: 0.16 + randIce() * 0.24,
        });
      }
    }

    const icicleInst = new THREE.InstancedMesh(icicleGeo, icicleMat, icicleTransforms.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < icicleTransforms.length; i++) {
      const it = icicleTransforms[i];
      dummy.position.copy(it.pos);
      dummy.rotation.set(0, randIce() * Math.PI, (randIce() - 0.5) * 0.05);
      dummy.scale.set(it.sx, it.sy, it.sx);
      dummy.updateMatrix();
      icicleInst.setMatrixAt(i, dummy.matrix);
    }
    icicleInst.instanceMatrix.needsUpdate = true;
    frontCutawayGroup.add(icicleInst);
  }

  // =========================================================================
  // 6. STONE CHIMNEY AT (-2.6, 5.2, -2.5) WITH GENTLE RISING SMOKE WISPS
  // =========================================================================
  const chimneyPos = new THREE.Vector3(-2.6, 5.2, -2.5);
  {
    const chimneyGroup = new THREE.Group();
    chimneyGroup.position.set(chimneyPos.x, 3.6, chimneyPos.z);
    shellGroup.add(chimneyGroup);

    // Tapered stone chimney body (rises from inside roof slope y=3.6 to y=5.55)
    const shaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.58, 2.0, 4)),
      cobbleWallMat
    );
    shaft.rotation.y = Math.PI * 0.25;
    shaft.position.y = 1.0;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    chimneyGroup.add(shaft);

    // Flared stone crown cornice
    const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.18, 0.88)), cobbleWallMat);
    crown.position.y = 2.02;
    crown.castShadow = true;
    crown.receiveShadow = true;
    chimneyGroup.add(crown);

    // Snow collar around the chimney rim
    const rimSnow = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.38, 0.11, 8, 16)),
      snowRoofMat
    );
    rimSnow.rotation.x = Math.PI * 0.5;
    rimSnow.position.y = 2.13;
    rimSnow.scale.set(1.08, 1.08, 0.72);
    chimneyGroup.add(rimSnow);

    // Dark flue opening & terracotta chimney pot
    const potMat = trackMat(new THREE.MeshStandardMaterial({ color: '#694032', roughness: 0.85 }));
    const pot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.19, 0.34, 12)), potMat);
    pot.position.y = 2.22;
    pot.castShadow = true;
    chimneyGroup.add(pot);

    // Protruding 3D stones wrapping the visible upper chimney shaft
    const randCh = mulberry32(9911);
    const chDummy = new THREE.Object3D();
    const chInst = new THREE.InstancedMesh(cobbleGeo, riverStoneMat, 28);
    let idx = 0;
    for (let ring = 0; ring < 7; ring++) {
      const cy = 0.78 + ring * 0.18;
      for (let face = 0; face < 4; face++) {
        const ang = face * Math.PI * 0.5;
        const r = 0.36;
        chDummy.position.set(Math.sin(ang) * r, cy, Math.cos(ang) * r);
        chDummy.rotation.set(0, ang, (randCh() - 0.5) * 0.1);
        chDummy.scale.set(0.32 + randCh() * 0.12, 0.16, 0.16);
        chDummy.updateMatrix();
        chInst.setMatrixAt(idx, chDummy.matrix);
        chInst.setColorAt(idx, pickStoneColor(cy + 3.6));
        idx++;
      }
    }
    chInst.instanceMatrix.needsUpdate = true;
    if (chInst.instanceColor) chInst.instanceColor.needsUpdate = true;
    chimneyGroup.add(chInst);
  }

  // Rising Chimney Smoke Wisps (14 feathered sprites drifting softly into the blue-hour sky)
  const smokeParticles: SmokeParticle[] = [];
  const smokeOrigin = new THREE.Vector3(chimneyPos.x, 5.95, chimneyPos.z);
  const randSmoke = mulberry32(5150);
  for (let i = 0; i < 14; i++) {
    const sMat = trackMat(
      new THREE.SpriteMaterial({
        map: extra.smokePuff,
        color: new THREE.Color('#c6d6ec'),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    const sprite = new THREE.Sprite(sMat);
    const life = 5.5 + randSmoke() * 2.2;
    const age = (i / 14) * life;
    sprite.position.copy(smokeOrigin);
    shellGroup.add(sprite);
    smokeParticles.push({
      sprite,
      age,
      life,
      driftPhase: randSmoke() * Math.PI * 2,
      baseScale: 0.42 + randSmoke() * 0.25,
    });
  }

  // =========================================================================
  // 7. DRAPED WARM ROOFLINE FAIRY LIGHTS (~24 glowing amber bulbs + 2 warm lights)
  // =========================================================================
  const wireMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.7, metalness: 0.3 }));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.068, 12, 10));
  const socketGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.028, 0.045, 8));
  const fairyBulbs: FairyBulbEntry[] = [];

  const addFairyRun = (points: THREE.Vector3[], bulbCount: number, parent: THREE.Group, sagAmount = 0.08) => {
    // Build catenary-like sagging curve between anchor points
    const subPoints: THREE.Vector3[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      subPoints.push(a);
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= sagAmount;
      subPoints.push(mid);
    }
    subPoints.push(points[points.length - 1]);

    const curve = new THREE.CatmullRomCurve3(subPoints);
    const wire = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 36, 0.012, 6, false)), wireMat);
    parent.add(wire);

    for (let i = 0; i < bulbCount; i++) {
      const t = (i + 0.5) / bulbCount;
      const pt = curve.getPoint(t);

      const socket = new THREE.Mesh(socketGeo, wireMat);
      socket.position.set(pt.x, pt.y - 0.02, pt.z);
      parent.add(socket);

      // Unique material per bulb so gentle organic twinkle never syncs unnaturally
      const bMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#fff2cc'),
          emissive: new THREE.Color('#ffcf78'),
          emissiveIntensity: 3.2,
          roughness: 0.18,
          metalness: 0.0,
        })
      );
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.set(pt.x, pt.y - 0.075, pt.z);
      parent.add(bulb);

      // Dreamy soft warm amber glow halo sprite around each roofline fairy bulb (matches 00-user-ref-cottage.jpg!)
      const haloMat = trackMat(
        new THREE.SpriteMaterial({
          map: ctx.pbr.warmHaloMap,
          color: new THREE.Color('#ffd07a'),
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(pt.x, pt.y - 0.075, pt.z + 0.04);
      halo.scale.set(0.56, 0.56, 1);
      parent.add(halo);

      fairyBulbs.push({
        material: bMat,
        phase: i * 1.37 + pt.x * 2.1,
        speed: 1.4 + (i % 5) * 0.32,
      });
    }
  };

  // Front gable eaves fairy light run (left eave -> peak -> right eave, 14 warm bulbs right under front gable!)
  const eaveZ = gableZEnd - 0.08;
  const eaveLowX = frontGableHalfW + 0.42;
  const eaveLowY = frontGablePeakY - (eaveLowX / frontGableHalfW) * (frontGablePeakY - wallH) - 0.06;
  addFairyRun(
    [
      new THREE.Vector3(-eaveLowX, eaveLowY, eaveZ),
      new THREE.Vector3(-eaveLowX * 0.5, (eaveLowY + frontGablePeakY - 0.08) * 0.5, eaveZ),
      new THREE.Vector3(0, frontGablePeakY - 0.06, eaveZ),
      new THREE.Vector3(eaveLowX * 0.5, (eaveLowY + frontGablePeakY - 0.08) * 0.5, eaveZ),
      new THREE.Vector3(eaveLowX, eaveLowY, eaveZ),
    ],
    14,
    frontCutawayGroup,
    0.055
  );

  // Left outer front eave fairy light run (5 bulbs)
  addFairyRun(
    [
      new THREE.Vector3(xMin - 0.38, wallH - 0.16, zMax + 0.42),
      new THREE.Vector3(-3.05, wallH - 0.16, zMax + 0.42),
    ],
    4,
    frontCutawayGroup,
    0.045
  );

  // Right outer front eave fairy light run (4 bulbs)
  addFairyRun(
    [
      new THREE.Vector3(3.05, wallH - 0.16, zMax + 0.42),
      new THREE.Vector3(xMax + 0.38, wallH - 0.16, zMax + 0.42),
    ],
    4,
    frontCutawayGroup,
    0.045
  );

  // Warm eave + doorway grazing lights washing golden fairy-light glow onto the cobblestones, oak door & wreath!
  const leftEaveLight = new THREE.PointLight('#ffbd6b', 2.8, 7.5, 1.75);
  leftEaveLight.position.set(-1.35, 3.65, zMax + 0.78);
  frontCutawayGroup.add(leftEaveLight);

  const rightEaveLight = new THREE.PointLight('#ffbd6b', 2.8, 7.5, 1.75);
  rightEaveLight.position.set(1.35, 3.65, zMax + 0.78);
  frontCutawayGroup.add(rightEaveLight);

  // Soft warm porch fill illuminating the arched honey-oak door, red wreath bow & radial cobblestones
  const porchWashLight = new THREE.PointLight('#ffcf84', 2.4, 5.2, 1.75);
  porchWashLight.position.set(0.0, 2.15, zMax + 1.05);
  frontCutawayGroup.add(porchWashLight);

  // =========================================================================
  // 8. INTERIOR CUTAWAY & DOOR SWING STATE MACHINE
  // =========================================================================
  let targetInteriorOpen = false;
  let openProgress = 0; // 0 = closed exterior, 1 = open interior view

  const applyViewProgress = (p: number) => {
    // 1. Arched door swings gracefully open outward during first half of transition
    const doorT = THREE.MathUtils.smoothstep(p, 0.0, 0.55);
    doorPivot.rotation.y = -doorT * 1.82;

    // 2. Front wall cutaway cleanly disappears so interior cameras have an unobstructed dollhouse view
    frontCutawayGroup.visible = p < 0.65;

    // 3. Side windows swap cleanly from warm frosted exterior glow to crystal-clear cool-twilight glass!
    const showInteriorGlass = p >= 0.45;
    for (const m of sideExteriorGlassMeshes) m.visible = !showInteriorGlass;
    for (const m of sideInteriorGlassMeshes) m.visible = showInteriorGlass;

    // 4. Exterior eave/porch lights dim when cutaway is open so they don't float over the interior shot
    const lightFade = 1 - THREE.MathUtils.smoothstep(p, 0.3, 0.7);
    leftEaveLight.intensity = 2.8 * lightFade;
    rightEaveLight.intensity = 2.8 * lightFade;
    porchWashLight.intensity = 2.4 * lightFade;
  };

  const setInteriorView = (open: boolean, instant = false) => {
    targetInteriorOpen = open;
    if (instant) {
      openProgress = open ? 1 : 0;
      applyViewProgress(openProgress);
    }
  };

  // Initialize cleanly in exterior state
  applyViewProgress(0);

  // =========================================================================
  // 9. ANIMATION UPDATE (Twinkle, Smoke Wisps, Smooth Door & Cutaway Easing)
  // =========================================================================
  const update = (dt: number, elapsed: number) => {
    const safeDt = Math.min(dt, 0.1);

    // Smooth cutaway + door swing transition
    const target = targetInteriorOpen ? 1 : 0;
    if (Math.abs(openProgress - target) > 0.0005) {
      const rate = 2.4;
      openProgress += (target - openProgress) * Math.min(1, safeDt * rate * 2.2);
      if (Math.abs(openProgress - target) < 0.002) openProgress = target;
      applyViewProgress(openProgress);
    }

    // Gentle warm fairy-light twinkle (keeps emissive cleanly above selective bloom threshold)
    for (let i = 0; i < fairyBulbs.length; i++) {
      const b = fairyBulbs[i];
      const wave = 0.88 + 0.16 * Math.sin(elapsed * b.speed + b.phase);
      b.material.emissiveIntensity = 3.2 * wave;
    }

    // Subtle warm breathing on eave/porch cobblestone wash lights when visible
    if (frontCutawayGroup.visible) {
      const baseFade = 1 - THREE.MathUtils.smoothstep(openProgress, 0.3, 0.7);
      leftEaveLight.intensity = (2.75 + Math.sin(elapsed * 2.1) * 0.16) * baseFade;
      rightEaveLight.intensity = (2.75 + Math.cos(elapsed * 1.9 + 1.1) * 0.16) * baseFade;
      porchWashLight.intensity = (2.35 + Math.sin(elapsed * 1.7 + 0.4) * 0.12) * baseFade;
    }

    // Rising chimney smoke wisps drifting gently with winter breeze
    for (let i = 0; i < smokeParticles.length; i++) {
      const sp = smokeParticles[i];
      sp.age += safeDt;
      if (sp.age >= sp.life) {
        sp.age -= sp.life;
      }
      const u = sp.age / sp.life; // 0..1
      const swayX = Math.sin(elapsed * 0.65 + sp.driftPhase) * 0.25 * u + u * 0.95;
      const swayZ = Math.cos(elapsed * 0.52 + sp.driftPhase) * 0.18 * u - u * 0.32;
      sp.sprite.position.set(
        smokeOrigin.x + swayX,
        smokeOrigin.y + u * 2.85,
        smokeOrigin.z + swayZ
      );
      const scale = sp.baseScale * (0.65 + u * 2.15);
      sp.sprite.scale.set(scale, scale, 1);

      // Soft fade-in from chimney pot, dissolve cleanly into twilight sky
      const fadeIn = THREE.MathUtils.smoothstep(u, 0.0, 0.14);
      const fadeOut = 1 - THREE.MathUtils.smoothstep(u, 0.45, 1.0);
      sp.sprite.material.opacity = fadeIn * fadeOut * 0.32;
    }
  };

  const dispose = () => {
    root.removeFromParent();
    for (const g of geometriesToDispose) g.dispose();
    for (const m of materialsToDispose) m.dispose();
  };

  return {
    root,
    doorInteractive,
    setInteriorView,
    isInteriorView: () => targetInteriorOpen,
    update,
    dispose,
  };
}
