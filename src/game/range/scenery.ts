import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, mesh, puff, box, bake, lamp, haze, festoon, type Palette } from '../../world/timber';
import { firLayer } from '../../world/fir';
import { createSculptedRockGeometry } from '../../stageblock/geo';
import { createMaterialRecipe } from '../../stageblock/materials';
import { applySurfaceWeathering } from '../../stageblock/weathering';
import { terrainHeightAt as floor } from '../../world/env';
import { holes, runX } from '../../../server/range.mjs';
import type { AdventureState } from '../../../server/adventures.mjs';
import { V, lerp, clamp, makeCanvasTexture } from '../games/worldKit';
import { sign, makeRail, type RailCollider } from './rail';

export const gates = Array.from({ length: 8 }, (_, i) => {
  const z = -56 + i * 13.5;
  return { z, x: runX(z) + [0, 2, -3, 1, 3, -2, 1, -2][i] };
});

export const ramps = [
  { z: -34, x: runX(-34) - 0.5 },
  { z: 6, x: runX(6) + 0.5 },
];

export type CatchSpecies = 'Aurora char' | 'Silver trout' | 'Arctic grayling' | 'Lake whitefish';

// Shared shoreline wobble matching FrozenFishingLake in env.ts so shore rocks, snowbanks and reeds align naturally.
export function fishingLakeWobble(a: number) {
  return 1 + 0.065 * Math.sin(2 * a - 0.4) + 0.048 * Math.cos(3 * a + 0.9) + 0.025 * Math.sin(5 * a);
}

export function buildRange(scene: T.Scene, m: Palette, warmHalo?: T.Texture) {
  const root = part(scene);
  root.name = 'East Valley';

  const { tex: fallbackHalo } = makeCanvasTexture(128, 128, (c) => {
    const radial = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    radial.addColorStop(0, 'rgba(255,255,255,0.72)');
    radial.addColorStop(0.32, 'rgba(255,255,255,0.22)');
    radial.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = radial;
    c.fillRect(0, 0, 128, 128);
  });
  const halo = warmHalo ?? fallbackHalo;
  const blocks: RailCollider[] = [];

  const railway = makeRail(part(root), m, halo);
  blocks.push(...railway.blocks);

  const blue = new T.MeshStandardMaterial({ color: '#2678b5', roughness: 0.48 });
  const warm = m.light;
  const waterMat = new T.MeshStandardMaterial({
    color: '#122e48',
    roughness: 0.12,
    metalness: 0.24,
  });
  const iceChipMat = new T.MeshStandardMaterial({
    color: '#cce7f7',
    roughness: 0.34,
    metalness: 0.08,
  });
  const reedMat = new T.MeshStandardMaterial({
    color: '#b49263',
    roughness: 0.88,
  });

  // Sculpted alpine granite rock material for boulders and shore outcrops.
  const graniteMat = createMaterialRecipe('weathered-concrete', {
    color: '#4e5d70',
    roughness: 0.84,
  });
  applySurfaceWeathering(graniteMat, {
    macroVariation: { strength: 0.24, scale: 0.9 },
    edgeWear: { strength: 0.16 },
    groundContactAo: { groundY: 1.9, height: 0.9 },
  });

  const rockGeos = [
    createSculptedRockGeometry({ style: 'boulder', radius: 1, scale: [1.15, 0.72, 1.02], detail: 2, cragginess: 0.42, seed: 41 }),
    createSculptedRockGeometry({ style: 'stratified', radius: 1, scale: [1.05, 0.88, 0.96], detail: 2, cragginess: 0.46, seed: 97 }),
    createSculptedRockGeometry({ style: 'boulder', radius: 1, scale: [0.95, 0.65, 1.12], detail: 2, cragginess: 0.38, seed: 163 }),
  ];

  function boulder(g: T.Group, x: number, z: number, h: number, r: number, y: number, snowCap = true) {
    const idx = Math.abs(Math.round(x * 7 + z * 13)) % rockGeos.length;
    const b = mesh(g, rockGeos[idx], graniteMat, x, y + h * 0.28, z);
    b.scale.set(r, h * 0.78, r);
    b.rotation.y = (x * 0.37 + z * 0.61) % (Math.PI * 2);
    if (snowCap) {
      puff(g, m.snow, x, y + h * 0.72, z, r * 0.82, h * 0.18, r * 0.78);
    }
    return b;
  }

  function flatRing(
    g: T.Group,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    inner: number,
    outer: number,
    segs = 44,
  ) {
    const geo = new T.RingGeometry(inner, outer, segs);
    geo.rotateX(-Math.PI / 2);
    return mesh(g, geo, mat, x, y, z);
  }

  // Instanced plush snow-draped firs matching Nest Village's exact tree craftsmanship.
  const firSkirts = [1.88, 1.62, 1.32, 1.02, 0.7].map((r, j) =>
    firLayer(r, 1.96 - 0.05 * j, 1.74 * j).translate(0, 1.35 + j * 0.98, 0),
  );
  const firCanopyGeo = mergeGeometries(firSkirts);
  for (const geo of firSkirts) geo.dispose();
  const firCanopyMat = new T.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.88,
    emissive: '#132638',
    emissiveIntensity: 0.28,
  });
  const firTrunkGeo = new T.CylinderGeometry(0.13, 0.24, 2.4, 7).translate(0, 1.1, 0);
  const firSites: Array<[number, number, number]> = [];
  function shorePine(x: number, z: number, scale: number) {
    firSites.push([x, z, scale]);
    blocks.push([x, z, 0.48 * scale]);
  }

  // Helper for dry winter shoreline sedge/cattail tufts tipped with frost.
  function reedClump(g: T.Group, x: number, y: number, z: number, seed: number) {
    const grp = part(g, x, y, z);
    for (let i = 0; i < 7; i++) {
      const a = seed + i * 0.92;
      const r = 0.08 + (i % 3) * 0.11;
      const h = 0.62 + ((i * 37) % 10) * 0.055;
      const stalk = box(grp, reedMat, Math.cos(a) * r, h * 0.5, Math.sin(a) * r, 0.032, h, 0.032, 0);
      stalk.rotation.z = Math.cos(a) * 0.16;
      stalk.rotation.x = Math.sin(a) * 0.16;
      if (i % 3 === 0) {
        puff(grp, m.trim, Math.cos(a) * (r + 0.08), h * 0.88, Math.sin(a) * (r + 0.08), 0.042, 0.11, 0.042);
      }
      if (i % 2 === 1) {
        puff(grp, m.snow, Math.cos(a) * (r + 0.07), h * 0.96, Math.sin(a) * (r + 0.07), 0.05, 0.035, 0.05);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Village-to-East-Valley Timber Threshold Gateways
  // ---------------------------------------------------------------------------
  const gateways = part(root);
  function buildGateway(gx: number, gz: number, yaw: number, titleA: string, titleB: string, spanW = 3.5) {
    const y = floor(gx, gz);
    const g = part(gateways, gx, y, gz, yaw);
    const frame = part(g);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    for (const s of [-1, 1]) {
      const px = s * spanW;
      box(frame, m.stone, px, 0.42, 0, 0.88, 1.02, 0.9, 0.08);
      box(frame, m.red, px, 2.52, 0, 0.42, 4.35, 0.42, 0.04);
      for (const gy of [1.02, 3.44, 4.38]) box(frame, m.gold, px, gy, 0, 0.54, 0.13, 0.56, 0.02);
      box(frame, m.trim, px * 0.78, 3.84, 0, 0.22, 1.98, 0.26, 0.02).rotation.z = s * 0.78;
      box(frame, m.red, px * 0.54, 5.18, 0, spanW * 1.24, 0.4, 0.86, 0.04).rotation.z = -s * 0.38;
      box(frame, m.snow, px * 0.54, 5.48, 0, spanW * 1.28, 0.26, 0.98, 0.11).rotation.z = -s * 0.38;
      for (let j = 0; j < 7; j++) {
        const fx = s * (0.5 + 0.46 * j);
        const fy = 5.62 - j * 0.18;
        puff(frame, m.pine, fx, fy, 0.42, 0.27, 0.15, 0.14);
        puff(frame, j % 2 ? m.light : m.red, fx, fy - 0.1, 0.53, 0.062);
      }
      lamp(frame, m, px, 3.72, 0.36, 1.32);
      haze(gateways, halo, gx + px * cosY + 0.45 * sinY, y + 3.72, gz - px * sinY + 0.45 * cosY, 3.1, 3.1, 0.55);
      puff(frame, m.snow, px, 0.06, 0, 1.22, 0.28, 0.82);
      blocks.push([gx + px * cosY, gz - px * sinY, 0.58]);
    }
    box(frame, m.oak, 0, 4.42, 0, spanW * 2.26, 0.32, 0.4, 0.03);
    box(frame, m.gold, 0, 5.6, 0.46, 0.48, 0.48, 0.12, 0.02).rotation.z = Math.PI / 4;
    festoon(frame, m, V(-spanW + 0.2, 3.85, 0), V(spanW - 0.2, 3.85, 0), 15);
    bake(frame);

    sign(g, m, titleA, 0, 4.42, 0.16, 4.6, 0);
    sign(g, m, titleB, 0, 4.42, -0.16, 4.6, Math.PI);
  }
  buildGateway(92, 67, -Math.PI / 2 + 0.22, 'Village', 'East Valley', 3.4);
  buildGateway(94, 0, -Math.PI / 2, 'Village', 'East Valley', 3.1);

  // ---------------------------------------------------------------------------
  // 2. Sled Hill: Summit Lift Terminal, Numbered Gates, Snow Ramps & Finish Arch
  // ---------------------------------------------------------------------------
  const slope = part(root);
  const slopeBaked = part(slope);

  function finishArch(x: number, z: number, text: string) {
    const y = floor(x, z);
    for (const k of [-1, 1]) {
      box(slopeBaked, m.stone, x + k * 4.2, y + 0.35, z, 0.86, 0.9, 0.86, 0.07);
      box(slopeBaked, m.oak, x + k * 4.2, y + 2.35, z, 0.4, 4.4, 0.4, 0.04);
      box(slopeBaked, m.red, x + k * 4.2, y + 1.12, z, 0.48, 1.56, 0.48, 0.04);
      box(slopeBaked, m.gold, x + k * 4.2, y + 3.7, z, 0.56, 0.16, 0.56, 0.02);
      puff(slopeBaked, m.snow, x + k * 4.2, y + 4.65, z, 0.42, 0.26, 0.42);
      lamp(slopeBaked, m, x + k * 4.2, y + 3.25, z + 0.42, 1.15);
      haze(slope, halo, x + k * 4.2, y + 3.28, z + 0.5, 2.8, 2.8, 0.54);
      blocks.push([x + k * 4.2, z, 0.55]);
    }
    box(slopeBaked, m.trim, x, y + 4.12, z, 8.8, 0.26, 0.3, 0.03);
    festoon(slopeBaked, m, V(x - 4.1, y + 3.88, z), V(x + 4.1, y + 3.88, z), 15);
    for (let i = -7; i <= 7; i++) {
      box(slopeBaked, i % 2 ? m.red : m.gold, x + i * 0.54, y + 0.02, z, 0.5, 0.04, 0.65, 0.01);
    }
    // Mount double-sided Finish sign cleanly ON TOP of the crossbeam so zero wood clips the text.
    sign(slope, m, text, x, y + 4.86, z, 5.2, Math.PI, true);
  }
  finishArch(282, 49, 'Finish');

  // Summit Lift Terminal positioned neatly to the west of the summit plateau so the spawn camera stays 100% open!
  const liftX = 272.2;
  const liftZ = -70.6;
  const summitY = floor(liftX, liftZ);
  const summitLift = part(slopeBaked, liftX, summitY, liftZ, Math.PI / 2 - 0.16);
  for (const k of [-1, 1]) {
    box(summitLift, m.stone, k * 2.5, 0.36, 0, 0.78, 0.88, 0.78, 0.07);
    box(summitLift, m.oak, k * 2.5, 2.15, 0, 0.34, 3.8, 0.34, 0.04);
    box(summitLift, m.trim, k * 2.0, 3.45, 0, 0.18, 1.5, 0.2, 0.02).rotation.z = k * 0.72;
    lamp(summitLift, m, k * 2.5, 2.8, 0.36, 1.0);
    blocks.push([liftX + k * 0.35, liftZ - k * 2.45, 0.52]);
  }
  haze(slope, halo, liftX + 0.5, summitY + 2.9, liftZ, 3.6, 3.6, 0.52);
  box(summitLift, m.oak, 0, 3.9, 0, 5.8, 0.28, 0.36, 0.03);
  for (const k of [-1, 1]) {
    const rf = part(summitLift, 0, 4.42, k * 0.65);
    rf.rotation.x = k * 0.42;
    box(rf, m.pine, 0, 0, 0, 6.4, 0.18, 1.6, 0.03);
    box(rf, m.snow, 0, 0.16, 0, 6.52, 0.2, 1.68, 0.09);
  }
  festoon(summitLift, m, V(-2.4, 3.64, 0.48), V(2.4, 3.64, 0.48), 9);
  for (let i = 0; i < 4; i++) {
    mesh(
      summitLift,
      new T.CylinderGeometry(0.12, 0.12, 1.05, 8),
      m.oak,
      -3.4,
      0.16 + (i > 2 ? 0.22 : 0),
      -0.15 + (i % 3) * 0.24,
    ).rotation.z = Math.PI / 2;
  }
  sign(slope, m, 'Sled Hill', liftX + 0.3, summitY + 4.02, liftZ, 3.8, Math.PI / 2 - 0.16, true);

  const bullwheel = part(slope, liftX - 0.75, summitY + 3.7, liftZ - 0.8);
  mesh(bullwheel, new T.TorusGeometry(1.02, 0.08, 8, 24), m.red, 0, 0, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    box(bullwheel, m.gold, 0, 0, 0, 1.96, 0.06, 0.06, 0.01).rotation.y = (i * Math.PI) / 4;
  }
  const baseLiftY = floor(280, -91);
  for (const side of [-1, 1]) {
    const a = V(liftX - 0.75 + side * 0.95, summitY + 3.7, liftZ - 0.8);
    const b = V(280 + side * 0.95, baseLiftY + 3.4, -91);
    const dir = b.clone().sub(a);
    const cable = box(
      slopeBaked,
      m.trim,
      (a.x + b.x) * 0.5,
      (a.y + b.y) * 0.5,
      (a.z + b.z) * 0.5,
      0.045,
      0.045,
      dir.length(),
      0,
    );
    cable.quaternion.setFromUnitVectors(V(0, 0, 1), dir.normalize());
  }

  const { tex: flagAtlas } = makeCanvasTexture(1024, 128, (c) => {
    for (let i = 0; i < 8; i++) {
      const ox = i * 128;
      c.fillStyle = i % 2 === 0 ? '#b63141' : '#185950';
      c.fillRect(ox, 0, 128, 128);
      c.strokeStyle = '#ffcf74';
      c.lineWidth = 8;
      c.strokeRect(ox + 6, 6, 116, 116);
      c.fillStyle = '#fff5db';
      c.font = '600 72px Fredoka, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(i + 1), ox + 64, 68);
    }
  });
  flagAtlas.anisotropy = 4;
  const flagMat = new T.MeshStandardMaterial({ map: flagAtlas, roughness: 0.62, side: T.DoubleSide });

  const flagPieces: T.BufferGeometry[] = [];
  gates.forEach(({ x, z }, i) => {
    const midY = floor(x, z);
    for (let d = -1.6; d <= 1.6; d += 0.8) {
      box(slopeBaked, m.gold, x + d, floor(x + d, z) + 0.03, z, 0.34, 0.05, 0.14, 0.01);
    }
    for (const k of [-1, 1]) {
      const px = x + k * 2.55;
      const y = floor(px, z);
      box(slopeBaked, m.red, px, y + 1.12, z, 0.17, 2.55, 0.17, 0.02);
      for (const h of [0.55, 1.1, 1.65]) {
        box(slopeBaked, m.snow, px, y + h, z, 0.19, 0.22, 0.19, 0.02);
      }
      puff(slopeBaked, warm, px, y + 2.48, z, 0.16);
      const bannerGeo = new T.PlaneGeometry(1.06, 0.72);
      const uv = bannerGeo.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / 8);
      // Face uphill (-Z) so approaching sledders read crisp forward numbers 1..8!
      bannerGeo.rotateY(Math.PI).translate(px + 0.56 * k, y + 2.02, z);
      flagPieces.push(bannerGeo);
    }
    haze(slope, halo, x, midY + 2.45, z, 4.2, 2.2, 0.22);
  });
  const mergedFlags = mergeGeometries(flagPieces);
  for (const g of flagPieces) g.dispose();
  mesh(slope, mergedFlags, flagMat, 0, 0, 0);

  for (const r of ramps) {
    const ry = floor(r.x, r.z);
    const rampGrp = part(slopeBaked, r.x, ry, r.z);
    const slopeAngle = Math.atan((floor(r.x, r.z - 2) - floor(r.x, r.z + 2)) * 0.25);
    rampGrp.rotation.x = slopeAngle;
    box(rampGrp, m.snow, 0, 0.34, 0, 3.6, 0.42, 4.1, 0.14).rotation.x = -0.22;
    for (const k of [-1, 1]) {
      box(rampGrp, m.red, k * 1.92, 0.45, 0.1, 0.16, 0.82, 3.9, 0.03).rotation.x = -0.18;
      box(rampGrp, m.gold, k * 1.92, 0.92, 1.85, 0.22, 0.22, 0.22, 0.03);
      puff(rampGrp, warm, k * 1.92, 1.15, 1.85, 0.14);
    }
  }

  for (let z = -69; z <= 52; z += 6) {
    for (const k of [-1, 1]) {
      const x = runX(z) + k * 9.8;
      const y = floor(x, z);
      box(slopeBaked, m.trim, x, y + 0.46, z, 0.18, 1.38, 0.18, 0.02);
      puff(slopeBaked, z % 6 === 0 ? warm : m.snow, x, y + 1.18, z, 0.16);
      if (z < 50) {
        const xx = runX(z + 6) + k * 9.8;
        const v = V(xx - x, floor(xx, z + 6) - y, 6);
        const rail = box(
          slopeBaked,
          m.cedar,
          x + v.x * 0.5,
          y + 0.78 + v.y * 0.5,
          z + 3,
          0.15,
          0.17,
          v.length(),
          0.02,
        );
        rail.quaternion.setFromUnitVectors(V(0, 0, 1), v.normalize());
      }
      if (z % 18 === 0) {
        boulder(slopeBaked, x + k * 2.8, z + 1.5, 1.85, 1.7, y - 0.35);
      }
    }
  }

  for (const [sx, sz, label, ang] of [
    [277.6, 54, 'Lift', 0],
    [277.6, -91, 'Lift', Math.PI],
  ] as const) {
    const y = floor(sx, sz);
    box(slopeBaked, m.trim, sx - 1.25, y + 0.72, sz, 0.18, 1.7, 0.18, 0.02);
    lamp(slopeBaked, m, sx - 1.25, y + 1.72, sz, 1.02);
    haze(slope, halo, sx - 1.25, y + 1.75, sz, 2.2, 2.2, 0.44);
    box(slopeBaked, m.oak, sx, y + 1.0, sz, 0.22, 2.35, 0.22, 0.02);
    sign(slope, m, label, sx, y + 2.04, sz, 2.8, ang, true);
    blocks.push([sx, sz, 0.4]);
  }
  bake(slopeBaked);

  function makeSled() {
    const b = new T.Group();
    for (const k of [-1, 1]) {
      box(b, m.red, 0.36 * k, 0.1, -0.04, 0.1, 0.14, 1.76, 0.02);
      box(b, m.gold, 0.36 * k, 0.24, 0.94, 0.1, 0.12, 0.46, 0.02).rotation.x = -0.68;
      box(b, m.gold, 0.36 * k, 0.46, 1.12, 0.09, 0.11, 0.32, 0.02).rotation.x = -1.35;
      box(b, m.oak, 0.44 * k, 0.56, -0.05, 0.08, 0.12, 1.56, 0.02);
      for (const j of [-1, 0, 1]) {
        box(b, m.red, 0.36 * k, 0.27, j * 0.56, 0.09, 0.36, 0.09, 0.015);
      }
    }
    for (let i = -3; i <= 3; i++) {
      box(b, m.cedar, 0, 0.44, i * 0.215, 0.92, 0.09, 0.18, 0.015);
    }
    box(b, m.red, 0, 0.51, -0.16, 0.72, 0.09, 0.88, 0.04);
    box(b, m.gold, 0, 0.62, 1.06, 0.84, 0.09, 0.09, 0.025);
    bake(b);
    return b;
  }
  const vehicle = makeSled();
  for (let i = 0; i < 3; i++) {
    const display = vehicle.clone();
    const dx = 285.2 + i * 1.28;
    const dz = -68.2;
    display.position.set(dx, floor(dx, dz), dz);
    display.rotation.y = -0.12 + i * 0.06;
    slope.add(display);
    blocks.push([dx, dz, 0.62]);
  }
  const sleds = new Map<string, T.Group>();
  function mount(id: string, x: number, y: number, z: number, a: number, bank = 0) {
    let s = sleds.get(id);
    if (!s) {
      s = vehicle.clone();
      sleds.set(id, s);
      root.add(s);
    }
    s.visible = true;
    s.position.set(x, y, z);
    const pitch = Math.atan((floor(x, z - 1) - floor(x, z + 1)) * 0.5);
    s.rotation.set(pitch, a, bank, 'YXZ');
    return pitch;
  }

  // ---------------------------------------------------------------------------
  // 3. Natural Fishing Lake: Organic Snowbanks, Granite Outcrops, Reeds, Pines,
  //    Rustic Timber Pier, Log Angler's Cabin, Beached Skiff & Hand-Augered Holes
  // ---------------------------------------------------------------------------
  const lake = part(root);
  const lakeBaked = part(lake);

  // Organic irregular shoreline: drifted snow mounds, scattered granite shore boulders & frosted reeds.
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + Math.sin(i * 4.1) * 0.08;
    // Leave clean natural walking entry on the south trail and around the north pier.
    if (Math.abs(Math.sin(a) - 1) < 0.06 || (Math.sin(a) < -0.92 && Math.abs(Math.cos(a)) < 0.28)) continue;
    const w = fishingLakeWobble(a);
    const rx = 22.8 * w;
    const rz = 19.6 * w;
    const x = 145 + Math.cos(a) * rx;
    const z = -46 + Math.sin(a) * rz;
    const moundW = 2.1 + Math.abs(Math.sin(i * 2.7)) * 2.4;
    const moundH = 0.24 + Math.abs(Math.cos(i * 1.9)) * 0.42;
    puff(lakeBaked, m.snow, x, 1.95, z, moundW, moundH, moundW * 0.82);

    if (i % 3 === 0) {
      const bx = 145 + Math.cos(a) * (rx + 0.6 + (i % 2) * 0.8);
      const bz = -46 + Math.sin(a) * (rz + 0.6 + ((i + 1) % 2) * 0.8);
      const scaleR = 1.05 + (i % 4) * 0.42;
      const scaleH = 0.72 + (i % 3) * 0.42;
      boulder(lakeBaked, bx, bz, scaleH, scaleR, floor(bx, bz) - 0.15);
      if (i % 6 === 0) {
        // Smaller companion rock beside the main boulder for natural scale contrast.
        boulder(lakeBaked, bx + Math.sin(a) * 1.1, bz - Math.cos(a) * 1.1, scaleH * 0.55, scaleR * 0.58, floor(bx, bz) - 0.1);
      }
    }
    if (i % 2 === 1 && Math.sin(a) < 0.78) {
      const rxPos = 145 + Math.cos(a) * (rx - 1.15);
      const rzPos = -46 + Math.sin(a) * (rz - 1.15);
      reedClump(lakeBaked, rxPos, 2.0, rzPos, i * 1.3);
    }
  }

  // Natural clusters of snow-laden pines cradling the Fishing Lake shoreline.
  for (const [px, pz, sc] of [
    [122, -55, 1.12],
    [124, -60, 0.88],
    [129, -64, 1.18],
    [136, -66, 0.92],
    [155, -66, 1.08],
    [162, -62, 1.2],
    [168, -56, 0.9],
    [170, -47, 1.08],
    [167, -36, 0.98],
    [121, -41, 1.02],
    [126, -32, 0.84],
  ] as const) {
    shorePine(px, pz, sc);
  }
  const lakeCanopies = new T.InstancedMesh(firCanopyGeo, firCanopyMat, firSites.length);
  const lakeTrunks = new T.InstancedMesh(firTrunkGeo, m.trim, firSites.length);
  const treePose = new T.Object3D();
  firSites.forEach(([x, z, sc], i) => {
    treePose.position.set(x, floor(x, z) - 0.1, z);
    treePose.rotation.set(0, x * 1.7 + z * 2.3, 0);
    treePose.scale.setScalar(sc);
    treePose.updateMatrix();
    lakeCanopies.setMatrixAt(i, treePose.matrix);
    lakeTrunks.setMatrixAt(i, treePose.matrix);
  });
  lakeCanopies.castShadow = lakeCanopies.receiveShadow = true;
  lakeCanopies.computeBoundingSphere();
  lakeTrunks.computeBoundingSphere();
  lake.add(lakeCanopies, lakeTrunks);

  // Three natural, individually dressed ice-fishing spots (zero neon glowing rings!).
  holes.forEach(([x, z], idx) => {
    // Deep dark-blue translucent ice hole flush with the glacial lake surface.
    mesh(lakeBaked, new T.CylinderGeometry(0.82, 0.82, 0.03, 28), waterMat, x, 2.022, z);

    // Subtle organic shaved-ice slush & scattered snow chunks around the augered edge.
    for (let j = 0; j < 18; j++) {
      const a = (j / 18) * Math.PI * 2 + Math.sin(j * 5.3 + idx) * 0.22;
      const rad = 0.86 + Math.abs(Math.sin(j * 3.1 + idx)) * 0.22;
      const cx = x + Math.cos(a) * rad;
      const cz = z + Math.sin(a) * rad;
      const isIce = j % 2 === 0;
      const sz = 0.09 + ((j * 17 + idx * 7) % 10) * 0.012;
      if (isIce) {
        const chunk = box(lakeBaked, iceChipMat, cx, 2.028, cz, sz * 1.2, sz * 0.45, sz, 0.02);
        chunk.rotation.set(0.12 * Math.sin(j), a, 0.1 * Math.cos(j));
      } else {
        puff(lakeBaked, m.snow, cx, 2.025, cz, sz * 1.4, sz * 0.34, sz * 1.15);
      }
    }

    // Subtle organic variation at each fishing spot so it feels lived-in, never copy-pasted.
    if (idx === 0) {
      // Center ice spot: carved cedar stump seat spaced cleanly from low wooden lantern crate.
      mesh(lakeBaked, new T.CylinderGeometry(0.34, 0.4, 0.44, 10), m.oak, x - 1.55, 2.23, z - 0.92);
      mesh(lakeBaked, new T.CylinderGeometry(0.32, 0.32, 0.05, 10), m.cedar, x - 1.55, 2.46, z - 0.92);
      box(lakeBaked, m.trim, x - 2.02, 2.24, z + 0.42, 0.56, 0.42, 0.42, 0.025);
      lamp(lakeBaked, m, x - 2.02, 2.68, z + 0.42, 0.8);
      haze(lake, halo, x - 2.02, 2.74, z + 0.42, 2.4, 2.4, 0.45);
      blocks.push([x - 1.55, z - 0.92, 0.44], [x - 2.02, z + 0.42, 0.42]);
    } else if (idx === 1) {
      // West cove spot: small wooden gear sled, red thermos pail, and lantern perched on the sled!
      const sledSpot = part(lakeBaked, x - 1.75, 2.02, z - 0.15, 0.38);
      for (const k of [-1, 1]) {
        box(sledSpot, m.trim, k * 0.28, 0.08, 0, 0.06, 0.1, 1.15, 0.01);
      }
      box(sledSpot, m.cedar, 0, 0.2, 0, 0.7, 0.06, 1.08, 0.015);
      mesh(sledSpot, new T.CylinderGeometry(0.24, 0.2, 0.44, 10), m.red, 0, 0.45, -0.22);
      lamp(sledSpot, m, 0.05, 0.45, 0.26, 0.78);
      haze(lake, halo, x - 1.75, 2.55, z + 0.05, 2.4, 2.4, 0.46);
      blocks.push([x - 1.75, z - 0.15, 0.58]);
    } else {
      // East pine cove spot: wooden tripod holding a warm brass lantern + cedar bucket & log stool.
      const tx = x + 1.72;
      const tz = z - 0.45;
      for (let leg = 0; leg < 3; leg++) {
        const a = (leg * Math.PI * 2) / 3 + 0.4;
        const p = box(lakeBaked, m.trim, tx + Math.cos(a) * 0.24, 2.72, tz + Math.sin(a) * 0.24, 0.07, 1.5, 0.07, 0.01);
        p.rotation.z = Math.cos(a) * 0.26;
        p.rotation.x = -Math.sin(a) * 0.26;
      }
      lamp(lakeBaked, m, tx, 2.98, tz, 0.84);
      haze(lake, halo, tx, 3.02, tz, 2.6, 2.6, 0.48);
      mesh(lakeBaked, new T.CylinderGeometry(0.32, 0.36, 0.42, 10), m.oak, x + 1.45, 2.22, z + 0.55);
      blocks.push([tx, tz, 0.48]);
    }
  });

  // Rustic weathered timber fishing dock jutting organically onto the north ice from the angler's cabin.
  const pier = part(lakeBaked, 145, 2.0, -56.2);
  for (let i = 0; i < 11; i++) {
    const jitter = Math.sin(i * 2.1) * 0.04;
    box(pier, i % 3 === 0 ? m.trim : i % 2 ? m.cedar : m.oak, jitter, 0.16, -2.5 + i * 0.5, 2.75, 0.09, 0.43, 0.015);
  }
  for (const pz of [-1.8, 0.4, 2.5]) {
    for (const side of [-1, 1]) {
      mesh(pier, new T.CylinderGeometry(0.13, 0.15, 0.92, 8), m.trim, side * 1.24, 0.34, pz);
      puff(pier, m.snow, side * 1.24, 0.84, pz, 0.15, 0.07, 0.15);
    }
  }
  // Single warm fisherman's lantern hanging from a timber crook at the pier end.
  box(pier, m.trim, 1.24, 1.38, 2.5, 0.14, 2.2, 0.14, 0.02);
  box(pier, m.trim, 0.88, 2.38, 2.5, 0.85, 0.11, 0.11, 0.015);
  lamp(pier, m, 0.56, 2.02, 2.5, 0.95);
  haze(lake, halo, 145.56, 4.05, -53.7, 3.0, 3.0, 0.56);
  blocks.push([146.24, -53.7, 0.38]);

  // Upside-down wooden rowboat pulled onto the snowy bank beside the boathouse!
  const skiff = part(lakeBaked, 139.2, 2.05, -58.6, 0.42);
  const hull = mesh(
    skiff,
    new T.CylinderGeometry(0.65, 0.78, 3.1, 10, 1, false, 0, Math.PI),
    m.oak,
    0,
    0.1,
    0,
  );
  hull.rotation.z = Math.PI / 2;
  hull.rotation.y = Math.PI / 2;
  hull.scale.set(0.85, 1, 0.56);
  puff(skiff, m.snow, 0, 0.52, 0, 0.68, 0.16, 1.25);
  box(skiff, m.cedar, 0.52, 0.2, 0.3, 0.08, 0.05, 2.1, 0.01).rotation.y = 0.2;
  blocks.push([139.2, -58.6, 1.15]);

  // Cozy natural log angler's cabin tucked under the north shore pines.
  const hut = part(lakeBaked, 145, 2.0, -61.8);
  // Horizontal notched timber logs instead of stark red vertical boxes.
  for (let row = 0; row < 8; row++) {
    const ly = 0.25 + row * 0.37;
    box(hut, row % 2 ? m.oak : m.cedar, 0, ly, 0, 5.4, 0.35, 3.85, 0.08);
    for (const k of [-1, 1]) {
      box(hut, m.trim, k * 2.78, ly, 1.85, 0.34, 0.32, 0.32, 0.06);
      box(hut, m.trim, k * 2.78, ly, -1.85, 0.34, 0.32, 0.32, 0.06);
    }
  }
  // Gable infill logs + deep snow-blanketed timber eaves.
  for (let row = 0; row < 5; row++) {
    const w = Math.max(0.8, 4.9 - row * 1.05);
    box(hut, row % 2 ? m.oak : m.cedar, 0, 3.22 + row * 0.34, 0, w, 0.32, 3.82, 0.06);
  }
  for (const k of [-1, 1]) {
    const roof = part(hut, 1.62 * k, 3.92, 0);
    roof.rotation.z = -k * 0.56;
    box(roof, m.trim, 0, 0, 0, 3.95, 0.22, 5.2, 0.03);
    box(roof, m.snow, 0, 0.24, 0, 4.05, 0.3, 5.35, 0.14);
    // Warm cottage windows with timber shutters & snow sills.
    box(hut, m.trim, k * 1.72, 1.66, 1.94, 1.24, 1.24, 0.14, 0.02);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        box(hut, m.glass, k * 1.72 + a * 0.26, 1.66 + b * 0.26, 2.02, 0.44, 0.44, 0.04, 0.005);
      }
    }
    puff(hut, m.snow, k * 1.72, 1.04, 2.04, 0.65, 0.1, 0.16);
    haze(lake, halo, 145 + k * 1.72, 3.66, -59.5, 2.5, 2.5, 0.38);
    // Porch posts + deep snowbanks tucked against cabin corners.
    box(hut, m.trim, k * 2.48, 1.4, 3.05, 0.18, 2.75, 0.18, 0.02);
    puff(hut, m.snow, k * 3.05, 0.26, 0.9, 1.15, 0.52, 1.95);
  }
  const porchRoof = box(hut, m.trim, 0, 2.86, 2.62, 5.7, 0.16, 1.55, 0.03);
  porchRoof.rotation.x = 0.26;
  const porchSnow = box(hut, m.snow, 0, 3.06, 2.62, 5.85, 0.2, 1.68, 0.08);
  porchSnow.rotation.x = 0.26;

  // Pine cabin door with transom glow, stone chimney & stacked firewood.
  box(hut, m.pine, 0, 1.18, 1.96, 1.48, 2.32, 0.22, 0.03);
  box(hut, m.glass, 0, 1.88, 2.09, 0.88, 0.44, 0.04, 0.01);
  puff(hut, m.gold, 0.46, 1.1, 2.11, 0.07);
  box(hut, m.stone, -1.85, 4.4, -1.0, 0.98, 2.45, 0.98, 0.08);
  box(hut, m.snow, -1.85, 5.65, -1.0, 1.08, 0.18, 1.08, 0.06);
  for (let i = 0; i < 6; i++) {
    mesh(
      hut,
      new T.CylinderGeometry(0.11, 0.11, 0.88, 7),
      m.oak,
      2.1,
      0.16 + Math.floor(i / 3) * 0.2,
      2.22 + (i % 3) * 0.21,
    ).rotation.z = Math.PI / 2;
  }
  sign(lake, m, 'Fishing Lake', 145, 5.56, -59.0, 3.6, 0);
  bake(lakeBaked);

  // Soft curling chimney smoke rising into the cold alpine air.
  const { tex: wispTex } = makeCanvasTexture(64, 64, (c) => {
    const grd = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(248,244,238,0.52)');
    grd.addColorStop(1, 'rgba(230,238,248,0)');
    c.fillStyle = grd;
    c.fillRect(0, 0, 64, 64);
  });
  const hutSmoke = Array.from({ length: 5 }, () => {
    const sp = new T.Sprite(
      new T.SpriteMaterial({ map: wispTex, transparent: true, depthWrite: false, opacity: 0.38 }),
    );
    lake.add(sp);
    return sp;
  });

  // Tapered flexing fishing rod, natural water bobber, subtle ripples & leaping 3D catch!
  const rodSegGeo = new T.CylinderGeometry(0.016, 0.024, 0.68, 7);
  rodSegGeo.translate(0, 0.34, 0);
  const rodTipGeo = new T.CylinderGeometry(0.008, 0.016, 0.72, 6);
  rodTipGeo.translate(0, 0.36, 0);
  const handleGeo = new T.CylinderGeometry(0.028, 0.03, 0.34, 8);
  handleGeo.translate(0, 0.14, 0);
  const reelGeo = new T.CylinderGeometry(0.052, 0.052, 0.06, 10);
  reelGeo.rotateZ(Math.PI / 2);

  function makeTackle() {
    const bob = part(root);
    const rod = part(root);
    mesh(rod, handleGeo, m.cedar, 0, 0, 0);
    mesh(rod, reelGeo, m.gold, 0.045, 0.25, 0.03);
    const seg1 = part(rod, 0, 0.31, 0);
    mesh(seg1, rodSegGeo, m.trim, 0, 0, 0);
    const seg2 = part(seg1, 0, 0.66, 0);
    mesh(seg2, rodSegGeo, m.trim, 0, 0, 0);
    const seg3 = part(seg2, 0, 0.66, 0);
    mesh(seg3, rodTipGeo, m.oak, 0, 0, 0);
    const tipAnchor = part(seg3, 0, 0.72, 0);

    puff(bob, m.red, 0, 0.02, 0, 0.1, 0.12, 0.1);
    puff(bob, m.honey, 0, 0.1, 0, 0.08, 0.08, 0.08);
    const rippleMat = new T.MeshBasicMaterial({
      color: '#d8f4ff',
      transparent: true,
      opacity: 0.55,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const ripple = flatRing(bob, rippleMat, 0, 0.005, 0, 0.14, 0.2, 28);
    const lineGeo = new T.CylinderGeometry(0.008, 0.008, 1, 5);
    const line = mesh(root, lineGeo, m.honey, 0, 0, 0);
    return { bob, rod, seg1, seg2, seg3, tipAnchor, line, ripple, rippleMat };
  }
  const tackle = new Map<string, ReturnType<typeof makeTackle>>();
  const tmpTip = new T.Vector3();
  const tmpDelta = new T.Vector3();

  function cast(
    key: string,
    handWorld: T.Vector3,
    yaw: number,
    holeIndex: number,
    bite: boolean,
    pullBend: number,
    time: number,
  ) {
    if (!tackle.has(key)) tackle.set(key, makeTackle());
    const kit = tackle.get(key)!;
    const { rod, bob, seg1, seg2, seg3, tipAnchor, line, ripple, rippleMat } = kit;
    const [bx, bz] = holes[holeIndex];
    rod.visible = bob.visible = line.visible = true;

    rod.position.copy(handWorld);
    rod.rotation.set(0.84 - pullBend * 0.28, yaw, 0, 'YXZ');

    const flex = (bite ? 0.16 + 0.12 * Math.sin(time * 0.03) : 0.03) + pullBend * 0.34;
    seg1.rotation.x = flex * 0.45;
    seg2.rotation.x = flex * 0.78;
    seg3.rotation.x = flex * 1.15;
    rod.updateMatrixWorld(true);
    tipAnchor.getWorldPosition(tmpTip);

    const bobY = bite
      ? 1.94 + 0.08 * Math.sin(time * 0.032)
      : 2.042 + 0.02 * Math.sin(time * 0.005);
    bob.position.set(bx, bobY, bz);

    const rPhase = (time * (bite ? 0.0022 : 0.00075)) % 1;
    const rScale = 0.6 + rPhase * (bite ? 3.1 : 1.5);
    ripple.position.y = 2.044 - bobY;
    ripple.scale.setScalar(rScale);
    rippleMat.opacity = (1 - rPhase) * (bite ? 0.78 : 0.34);
    rippleMat.color.set(bite ? '#ffe599' : '#d8f4ff');

    tmpDelta.set(bx, bobY + 0.13, bz).sub(tmpTip);
    const len = Math.max(0.05, tmpDelta.length());
    line.position.copy(tmpTip).addScaledVector(tmpDelta, 0.5);
    line.scale.set(1, len, 1);
    line.quaternion.setFromUnitVectors(V(0, 1), tmpDelta.divideScalar(len));
  }

  // Celebratory 3D leaping fish when landing a catch.
  const fishGroup = part(root);
  fishGroup.visible = false;
  const fishMat = new T.MeshStandardMaterial({
    color: '#7efce2',
    emissive: '#2bb5a0',
    emissiveIntensity: 0.36,
    roughness: 0.24,
    metalness: 0.45,
  });
  const fishBody = puff(fishGroup, fishMat, 0, 0, 0, 0.14, 0.2, 0.44);
  const fishTail = mesh(fishGroup, new T.ConeGeometry(0.17, 0.26, 4), fishMat, 0, 0, -0.45);
  fishTail.rotation.x = Math.PI / 2;
  fishTail.scale.set(0.35, 1, 1);
  mesh(fishGroup, new T.ConeGeometry(0.11, 0.22, 4), fishMat, 0, 0.18, -0.02).rotation.x = -0.35;
  let leap: null | { x: number; z: number; start: number } = null;

  function splashFish(holeIndex: number, species: CatchSpecies, ms: number) {
    const [hx, hz] = holes[holeIndex];
    const tints: Record<CatchSpecies, [string, string]> = {
      'Aurora char': ['#72ffe2', '#5240d4'],
      'Silver trout': ['#b8dcf5', '#326ea8'],
      'Arctic grayling': ['#97d8e0', '#b88f44'],
      'Lake whitefish': ['#eff6fc', '#5d86a8'],
    };
    const [col, em] = tints[species];
    fishMat.color.set(col);
    fishMat.emissive.set(em);
    fishMat.emissiveIntensity = species === 'Aurora char' ? 0.65 : 0.24;
    leap = { x: hx, z: hz, start: ms };
  }

  // ---------------------------------------------------------------------------
  // 4. Snow Fort Arena (Flush Markings, Tower Braziers, Pennants & Animated Snowman)
  // ---------------------------------------------------------------------------
  const arena = part(root);
  const arenaBaked = part(arena);
  const teams = [m.red, blue];

  function banner(b: T.Group, k: number, x: number, y: number, z: number) {
    box(b, m.trim, x, y + 2, z, 0.14, 4, 0.14, 0.02);
    puff(b, m.gold, x, y + 4.02, z, 0.18);
    box(b, k === 1 ? blue : m.red, x + k * 0.85, y + 3.44, z, 1.68, 0.91, 0.065, 0.01);
    box(b, m.honey, x + k * 0.75, y + 3.44, z, 0.4, 0.4, 0.08, 0.01).rotation.z = 0.785;
  }

  for (const k of [-1, 1]) {
    for (const j of [-1, 1]) {
      const tx = 229 + k * 18;
      const tz = 27 + j * 14;
      blocks.push([tx, tz, 2.35]);
      for (let i = 0; i < 5; i++) {
        mesh(
          arenaBaked,
          new T.CylinderGeometry(2.12, 2.22, 0.78, 14),
          i === 3 ? teams[+(k > 0)] : m.snow,
          tx,
          2.74 + i * 0.8,
          tz,
        );
      }
      mesh(arenaBaked, new T.CylinderGeometry(2.05, 2.05, 0.16, 14), m.oak, tx, 6.32, tz);
      for (let i = 0; i < 8; i++) {
        box(
          arenaBaked,
          m.snow,
          tx + 1.85 * Math.sin(i * 0.785),
          6.68,
          tz + 1.85 * Math.cos(i * 0.785),
          0.78,
          0.72,
          0.76,
          0.09,
        );
      }
      mesh(arenaBaked, new T.CylinderGeometry(0.45, 0.3, 0.44, 8), m.trim, tx - k * 0.7, 6.6, tz - j * 0.7);
      puff(arenaBaked, warm, tx - k * 0.7, 6.94, tz - j * 0.7, 0.28, 0.34, 0.28);
      haze(arena, halo, tx - k * 0.7, 7.05, tz - j * 0.7, 3.6, 3.6, 0.56);
      banner(arenaBaked, k, tx, 6.22, tz);

      for (let i = 0; i < 6; i++) {
        const a = 229 + k * (4 + i * 2.3);
        const b = 27 + j * 14;
        box(arenaBaked, m.snow, a, 3.35, b, 2.28, 2, 1.12, 0.16);
        box(arenaBaked, m.snow, a, 4.61, b, 1.18, 0.65, 1.1, 0.12);
        box(arenaBaked, teams[+(k > 0)], a, 3.85, b - j * 0.57, 2.29, 0.28, 0.05, 0.01);
      }
      for (let i = 0; i < 4; i++) {
        box(arenaBaked, m.snow, tx, 3.59, 27 + j * (4 + i * 2.35), 1.25, 2.5, 2.34, 0.17);
      }
    }
    // Festive overhead string lights framing the NORTH and SOUTH walls (clear of Red/Blue cameras!).
    festoon(arenaBaked, m, V(211, 7.35, 27 + k * 14), V(247, 7.35, 27 + k * 14), 19);

    const px = 229 + k * 15.2;
    const pz = 27 - 10.6;
    box(arenaBaked, m.oak, px, 2.56, pz, 1.5, 0.3, 1.5, 0.03);
    for (let u = -1; u <= 1; u++) {
      for (let v = -1; v <= 1; v++) {
        puff(arenaBaked, m.snow, px + u * 0.34, 2.86, pz + v * 0.34, 0.19);
      }
    }
    puff(arenaBaked, m.snow, px, 3.16, pz, 0.21);

    for (let i = 0; i < 10; i++) {
      box(arenaBaked, teams[+(k > 0)], 229 + k * 0.22, 2.415, 15 + i * 2.6, 0.36, 0.03, 1.62, 0.008);
    }
  }
  flatRing(arenaBaked, m.gold, 229, 2.425, 27, 3.72, 4.02, 56);
  flatRing(arenaBaked, m.snow, 229, 2.42, 27, 3.45, 3.72, 56);
  bake(arenaBaked);

  // Practice Snowman with animated twig arms, knitted hat, scarf & hit wobble.
  const guard = part(root, 240, 2.4, 27);
  const guardBody = part(guard);
  puff(guardBody, m.snow, 0, 0.72, 0, 0.8);
  puff(guardBody, m.snow, 0, 1.72, 0, 0.58);
  puff(guardBody, blue, 0, 1.3, 0, 0.62, 0.19, 0.62);
  box(guardBody, blue, -0.35, 1.06, 0.42, 0.22, 0.56, 0.12, 0.03).rotation.z = 0.25;
  for (const k of [-1, 1]) puff(guardBody, graniteMat, -0.55, 1.82, 0.18 * k, 0.062);
  for (let i = 0; i < 3; i++) puff(guardBody, graniteMat, -0.75, 0.58 + i * 0.24, 0, 0.055);
  mesh(guardBody, new T.ConeGeometry(0.085, 0.34, 8), m.cedar, -0.74, 1.68, 0).rotation.z = Math.PI / 2;
  puff(guardBody, blue, 0, 2.16, 0, 0.56, 0.4, 0.56);
  puff(guardBody, m.red, 0, 2.55, 0, 0.17);
  bake(guardBody);

  const guardArmL = part(guardBody, 0, 1.38, -0.58);
  box(guardArmL, m.trim, -0.34, 0.06, -0.22, 0.72, 0.08, 0.08, 0.015).rotation.y = 0.55;
  const guardArmR = part(guardBody, 0, 1.38, 0.58);
  box(guardArmR, m.trim, -0.34, 0.06, 0.22, 0.72, 0.08, 0.08, 0.015).rotation.y = -0.55;

  const blocksPool = Array.from({ length: 30 }, () => {
    const w = part(root);
    box(w, m.snow, 0, 0.92, 0, 0.88, 1.84, 3.55, 0.15);
    for (const dz of [-1.1, 0, 1.1]) {
      box(w, m.snow, 0, 1.98, dz, 0.78, 0.34, 0.82, 0.08);
    }
    const trim = box(w, m.red, 0, 1.44, 0, 0.92, 0.16, 3.56, 0.02);
    w.visible = false;
    return { w, trim };
  });

  const streakGeo = new T.ConeGeometry(0.18, 0.92, 8);
  streakGeo.rotateX(Math.PI / 2);
  streakGeo.translate(0, 0, -0.5);
  const balls = Array.from({ length: 22 }, () => {
    const b = part(root);
    puff(b, m.snow, 0, 0, 0, 0.25);
    const tailMat = new T.MeshBasicMaterial({
      color: '#ff6e75',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const tail = mesh(b, streakGeo, tailMat, 0, 0, 0);
    b.visible = false;
    return { b, tail, tailMat };
  });

  const ringGeo = new T.RingGeometry(0.76, 0.94, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const marks = new Map<string, T.Mesh>();
  function mark(id: string, v: T.Vector3, s: AdventureState, ms: number) {
    const f = s.fighters.find((a) => a.id === id);
    if (!f) return;
    let circle = marks.get(id);
    if (!circle) {
      circle = new T.Mesh(ringGeo, m.red);
      circle.receiveShadow = false;
      root.add(circle);
      marks.set(id, circle);
    }
    circle.visible = true;
    circle.position.set(v.x, 2.435, v.z);
    const invuln = f.safe > ms;
    circle.material = invuln ? warm : teams[f.side];
    circle.scale.setScalar(invuln ? 1.08 + 0.08 * Math.sin(ms * 0.024) : 1);
  }

  function tick(dt: number, ms: number, p: T.Vector3, s: AdventureState) {
    root.visible = p.x > 10;
    if (!root.visible) return;
    railway.update(ms, p, dt);

    // Distance-cull distant East Valley sub-zones well beyond fog range (zero pop-in).
    gateways.visible = p.x < 220;
    const lakeDistSq = (p.x - 145) ** 2 + (p.z + 46) ** 2;
    lake.visible = lakeDistSq < 165 ** 2;
    arena.visible = (p.x - 229) ** 2 + (p.z - 27) ** 2 < 165 ** 2;
    slope.visible = p.x > 125;

    if (slope.visible) bullwheel.rotation.y = ms * 0.0009;

    const nearLake = lakeDistSq < 95 ** 2;
    if (lake.visible) {
      for (let i = 0; i < hutSmoke.length; i++) {
        const sp = hutSmoke[i];
        sp.visible = nearLake;
        if (!nearLake) continue;
        const u = (ms / 3400 + i / hutSmoke.length) % 1;
        sp.position.set(143.15 + Math.sin(u * 3 + i) * 0.4 + u * 1.1, 7.75 + u * 3.8, -62.8 - u * 0.6);
        sp.scale.setScalar(0.55 + u * 1.55);
        sp.material.opacity = Math.sin(Math.PI * u) * 0.4;
      }
    }

    if (leap) {
      const u = (ms - leap.start) / 1450;
      if (u >= 1) {
        leap = null;
        fishGroup.visible = false;
      } else {
        fishGroup.visible = true;
        const arcY = 2.02 + Math.sin(Math.PI * u) * 2.15;
        fishGroup.position.set(leap.x, arcY, leap.z + (u - 0.5) * 0.9);
        fishGroup.rotation.set(-Math.cos(Math.PI * u) * 1.15, u * Math.PI * 1.6, 0, 'YXZ');
        fishTail.rotation.y = Math.sin(ms * 0.04) * 0.45;
        fishBody.rotation.y = Math.sin(ms * 0.04) * 0.1;
      }
    }

    for (const item of sleds.values()) item.visible = false;
    for (const item of marks.values()) item.visible = false;
    for (const { bob, rod, line } of tackle.values()) {
      rod.visible = bob.visible = line.visible = false;
    }

    const bot = s.fighters.find((f) => f.bot);
    guard.visible = !!bot;
    if (bot) {
      guard.position.x = bot.x ?? 240;
      guard.rotation.y = bot.side ? 0 : Math.PI;
      const botShot = s.shots.find((v) => v.by === bot.id && ms - v.at < 420);
      const throwPhase = botShot ? clamp((ms - botShot.at) / 420, 0, 1) : 0;
      guardArmR.rotation.z = botShot ? -Math.sin(throwPhase * Math.PI) * 1.25 : Math.sin(ms * 0.003) * 0.08;
      guardArmL.rotation.z = botShot ? Math.sin(throwPhase * Math.PI) * 0.55 : -Math.sin(ms * 0.003) * 0.08;
      const hitRecoil = bot.safe > ms ? Math.sin((bot.safe - ms) * 0.03) * 0.24 : 0;
      guardBody.rotation.z = hitRecoil;
      mark(bot.id, guard.position, s, ms);
    }

    blocksPool.forEach(({ w, trim }, i) => {
      const wall = s.walls[i];
      w.visible = !!wall;
      if (wall) {
        const sc = wall.hp / 2;
        w.position.set(wall.x, 2.4, wall.z);
        w.scale.set(1, sc, 1);
        trim.material = teams[wall.side];
      }
    });

    balls.forEach(({ b, tail, tailMat }, i) => {
      const a = s.shots[i];
      b.visible = !!a;
      if (!a) return;
      const dur = Math.max(1, a.hit - a.at);
      const u = clamp((ms - a.at) / dur, 0, 1);
      const bx = lerp(a.x, a.tx, u);
      const by = 3.55 + 2.85 * Math.sin(Math.PI * u);
      const bz = lerp(a.z, a.tz, u);
      b.position.set(bx, by, bz);
      const nextU = Math.min(1, u + 0.05);
      b.lookAt(
        lerp(a.x, a.tx, nextU),
        3.55 + 2.85 * Math.sin(Math.PI * nextU),
        lerp(a.z, a.tz, nextU),
      );
      tailMat.color.set(a.side ? '#48a4f2' : '#ff6670');
      tail.visible = u > 0.03 && u < 0.97;
    });
  }

  function drop(key: string) {
    sleds.get(key)?.removeFromParent();
    sleds.delete(key);
    const circle = marks.get(key);
    circle?.removeFromParent();
    marks.delete(key);
    const kit = tackle.get(key);
    if (kit) {
      kit.bob.removeFromParent();
      kit.rod.removeFromParent();
      kit.line.removeFromParent();
      kit.line.geometry.dispose();
      kit.ripple.geometry.dispose();
      kit.rippleMat.dispose();
      tackle.delete(key);
    }
  }

  return {
    tick,
    mount,
    cast,
    splashFish,
    mark,
    drop,
    blocks,
    trainHits: railway.trainHits,
  };
}
