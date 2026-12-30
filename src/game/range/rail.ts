import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { part, mesh, puff, box, bake, lamp, haze, festoon, type Palette } from '../../world/timber';
import { circuit, railPoint, trainAt, stations } from '../../../server/range.mjs';
import { makeCanvasTexture, V } from '../games/worldKit';

export function sign(
  g: T.Group,
  m: Palette,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  angle = 0,
  doubleSided = false,
) {
  const b = part(g, x, y, z, angle);
  const h = w * 0.21;
  box(b, m.trim, 0, 0, 0, w + 0.24, h + 0.24, 0.2, 0.06);
  box(b, m.gold, 0, 0, 0, w + 0.1, h + 0.1, 0.22, 0.02);
  box(b, m.snow, 0, h / 2 + 0.15, 0, w + 0.3, 0.14, 0.36, 0.06);
  const { tex } = makeCanvasTexture(768, 160, (c) => {
    c.fillStyle = '#123e42';
    c.fillRect(0, 0, 768, 160);
    c.strokeStyle = '#f0c377';
    c.lineWidth = 6;
    c.strokeRect(8, 8, 752, 144);
    c.fillStyle = '#fff3d4';
    c.font = '600 78px Fredoka, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 384, 82, 600);
    c.fillStyle = '#ffc76b';
    c.font = '600 40px Nunito, sans-serif';
    c.fillText('✦', 44, 82);
    c.fillText('✦', 724, 82);
  });
  tex.anisotropy = 4;
  const faceMat = new T.MeshBasicMaterial({ map: tex });
  const planeGeo = new T.PlaneGeometry(w, h);
  mesh(b, planeGeo, faceMat, 0, 0, 0.125);
  if (doubleSided) {
    mesh(b, planeGeo, faceMat, 0, 0, -0.125).rotation.y = Math.PI;
  }
  return b;
}

export type RailCollider = [number, number, number];
export type RailHandle = {
  update: (ms: number, p: T.Vector3, dt: number) => void;
  blocks: RailCollider[];
  trainHits: (x: number, z: number, ms: number) => boolean;
};

export function makeRail(g: T.Group, m: Palette, halo: T.Texture): RailHandle {
  const base = part(g, 0, 2.4, 0);
  const blocks: RailCollider[] = [];

  const iron = new T.MeshStandardMaterial({ color: 0x2a3942, metalness: 0.44, roughness: 0.38 });
  const red = new T.MeshStandardMaterial({ color: 0xbe2439, roughness: 0.34, metalness: 0.08 });
  const ballastMat = new T.MeshStandardMaterial({ color: 0x5c6978, roughness: 0.94 });
  const blue = new T.MeshStandardMaterial({ color: 0x2677b0, roughness: 0.5 });

  // Grounded ballast bed, wooden sleepers, and steel rails in 4 instanced draw calls.
  const track = part(base);
  const n = Math.ceil(circuit / 0.85);
  const step = circuit / n;
  const pose = new T.Object3D();

  const ballast = new T.InstancedMesh(new T.BoxGeometry(3.2, 0.09, step + 0.12), ballastMat, n);
  const sleepers = new T.InstancedMesh(new T.BoxGeometry(2.68, 0.1, 0.31), m.trim, n);
  const railL = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.13, step + 0.06), iron, n);
  const railR = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.13, step + 0.06), iron, n);

  for (let i = 0; i < n; i++) {
    const { x, z, yaw } = railPoint(i * step);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    pose.rotation.set(0, yaw, 0);

    pose.position.set(x, 0.015, z);
    pose.updateMatrix();
    ballast.setMatrixAt(i, pose.matrix);

    pose.position.set(x, 0.06, z);
    pose.updateMatrix();
    sleepers.setMatrixAt(i, pose.matrix);

    pose.position.set(x - 0.85 * cosY, 0.16, z + 0.85 * sinY);
    pose.updateMatrix();
    railL.setMatrixAt(i, pose.matrix);

    pose.position.set(x + 0.85 * cosY, 0.16, z - 0.85 * sinY);
    pose.updateMatrix();
    railR.setMatrixAt(i, pose.matrix);
  }
  for (const inst of [ballast, sleepers, railL, railR]) {
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    track.add(inst);
  }

  // Timber level crossings with warm striped lanterns where footpaths cross the tracks.
  const crossings = part(base);
  for (const [cx, cz, rot] of [
    [125 - Math.sqrt(24 ** 2 - 16 ** 2), 67, Math.acos(-16 / 24)],
    [101, 0, Math.PI / 2],
    [145, -98, 0],
    [282, -98, 0],
  ] as const) {
    const c = part(crossings, cx, 0, cz, rot);
    for (let i = -3; i <= 3; i++) {
      box(c, m.oak, i * 0.56, 0.08, 0, 0.48, 0.07, 2.72, 0.015);
    }
    for (const s of [-1, 1]) {
      for (const side of [-1, 1]) {
        const px = side * 2.25;
        const pz = s * 1.95;
        box(c, m.trim, px, 0.72, pz, 0.16, 1.48, 0.16, 0.02);
        box(c, m.red, px, 1.12, pz, 0.2, 0.26, 0.2, 0.02);
        box(c, m.snow, px, 1.5, pz, 0.22, 0.09, 0.22, 0.03);
        if (side === 1) {
          lamp(c, m, px, 1.72, pz, 0.82);
          haze(base, halo, cx + px * Math.cos(rot) + pz * Math.sin(rot), 1.72, cz - px * Math.sin(rot) + pz * Math.cos(rot), 2.1, 2.1, 0.44);
        }
      }
    }
  }
  bake(crossings);

  // Build four distinct alpine railway stations with flush platforms and unique storytelling props.
  const stationGroups: Array<{ group: T.Group; x: number; z: number }> = [];
  stations.forEach(({ x, z, name }, idx) => {
    const yaw = z > 0 ? 0 : Math.PI;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const toWorld = (lx: number, lz: number): [number, number] => [
      x + lx * cosY + lz * sinY,
      z - lx * sinY + lz * cosY,
    ];

    const s = part(base, x, 0, z, yaw);
    stationGroups.push({ group: s, x, z });
    const sBaked = part(s);

    // Flush oak plank platform (top at local y = 0.06, matching ground so shoes never sink).
    box(sBaked, m.trim, 0, -0.02, -3.85, 16.4, 0.12, 4.35, 0.02);
    for (let i = -15; i <= 15; i++) {
      box(sBaked, i % 2 ? m.cedar : m.oak, i * 0.5, 0.04, -3.85, 0.47, 0.04, 4.15, 0.008);
    }
    box(sBaked, m.gold, 0, 0.066, -1.92, 16.1, 0.022, 0.16, 0);
    // Cozy snow drifts tucked neatly outside the platform perimeter.
    for (const side of [-1, 1]) {
      puff(sBaked, m.snow, side * 8.45, 0.05, -4.1, 0.9, 0.24, 1.35);
      puff(sBaked, m.snow, side * 6.2, 0.04, -6.35, 1.2, 0.2, 0.65);
    }

    // Open-sided alpine timber station pavilion (zero back-wall camera occlusion!).
    const shelter = part(sBaked, 3.4, 0, -4.85);
    const halfW = 3.5;
    for (const side of [-1, 1]) {
      const px = side * halfW;
      box(shelter, m.stone, px, 0.24, 0, 0.58, 0.5, 0.58, 0.05);
      box(shelter, m.trim, px, 1.98, 0, 0.28, 3.45, 0.28, 0.03);
      box(shelter, m.red, px, 1.0, 0, 0.36, 1.2, 0.36, 0.035);
      for (const dy of [1.66, 3.12]) {
        box(shelter, m.gold, px, dy, 0, 0.42, 0.12, 0.42, 0.02);
      }
      box(shelter, m.oak, px - side * 0.6, 3.18, 0, 0.15, 1.2, 0.17, 0.02).rotation.z = side * 0.72;

      const [wx, wz] = toWorld(3.4 + px, -4.85);
      blocks.push([wx, wz, 0.44]);
    }
    // Low open-slat timber waiting bench inside the pavilion (clear sightlines to train!).
    box(shelter, m.cedar, 0, 0.5, -0.22, 4.2, 0.11, 0.64, 0.02);
    box(shelter, m.red, 0, 0.59, -0.22, 3.9, 0.1, 0.52, 0.04);
    box(shelter, m.oak, 0, 0.96, -0.52, 4.2, 0.14, 0.1, 0.02);
    for (const bx of [-1.75, 0, 1.75]) {
      box(shelter, m.trim, bx, 0.26, -0.22, 0.13, 0.5, 0.54, 0.015);
      box(shelter, m.trim, bx, 0.74, -0.52, 0.11, 0.52, 0.1, 0.015);
    }

    // Pitched snow-blanketed shelter roof.
    for (const k of [-1, 1]) {
      const roof = part(shelter, 0, 4.32, -0.1 + k * 1.05);
      roof.rotation.x = k * 0.42;
      box(roof, m.pine, 0, 0, 0, 8.4, 0.2, 2.55, 0.03);
      box(roof, m.snow, 0, 0.18, 0, 8.55, 0.22, 2.62, 0.1);
    }
    box(shelter, m.gold, 0, 4.88, -0.1, 8.5, 0.14, 0.18, 0.04);

    // Festoon lights hung along the front eave well above head height.
    festoon(shelter, m, V(-halfW, 3.92, 0.95), V(halfW, 3.92, 0.95), 11);

    // Double-sided crisp station nameplate mounted clearly below the roof ridge.
    sign(s, m, name, 3.4, 3.3, -4.65, 4.8, 0, true);

    // Platform end lantern posts with glowing warm halos.
    for (const side of [-1, 1]) {
      const lx = side * 7.42;
      box(sBaked, m.trim, lx, 1.12, -2.9, 0.15, 2.15, 0.15, 0.02);
      box(sBaked, m.gold, lx, 2.02, -2.9, 0.24, 0.08, 0.24, 0.015);
      lamp(sBaked, m, lx, 2.34, -2.9, 1.05);
      haze(s, halo, lx, 2.38, -2.9, 2.75, 2.75, 0.52);
      const [hx, hz] = toWorld(lx, -2.9);
      blocks.push([hx, hz, 0.35]);
    }

    // Compact angled timetable post tucked cleanly at the far platform end (never blocking the view).
    const board = part(sBaked, -6.5, 0, -5.2, 0.48);
    box(board, m.trim, 0, 1.0, 0, 0.14, 2.0, 0.14, 0.02);
    box(board, m.oak, 0, 1.56, 0, 1.55, 0.92, 0.12, 0.03);
    box(board, m.honey, 0, 1.56, 0.07, 1.32, 0.72, 0.04, 0.01);
    box(board, m.snow, 0, 2.08, 0, 1.68, 0.12, 0.28, 0.05);
    const [bx, bz] = toWorld(-6.5, -5.2);
    blocks.push([bx, bz, 0.52]);

    // Station-specific storytelling details so each stop has unmistakable character.
    if (idx === 0) {
      // Bell Junction: hanging brass station bell + ribboned mail parcels.
      box(shelter, m.trim, 0, 5.2, 0.45, 0.14, 0.75, 0.14, 0.02);
      box(shelter, m.gold, 0, 5.55, 0.45, 1.1, 0.12, 0.18, 0.02);
      mesh(shelter, new T.CylinderGeometry(0.14, 0.32, 0.44, 14), m.gold, 0, 5.22, 0.45);
      puff(shelter, m.gold, 0, 4.98, 0.45, 0.09);
      box(sBaked, m.red, -6.1, 0.35, -4.6, 0.62, 0.56, 0.56, 0.04);
      box(sBaked, m.gold, -6.1, 0.35, -4.6, 0.12, 0.6, 0.6, 0.01);
      box(sBaked, m.pine, -5.45, 0.28, -4.85, 0.52, 0.42, 0.46, 0.03);
      box(sBaked, m.honey, -5.45, 0.28, -4.85, 0.56, 0.09, 0.5, 0.01);
    } else if (idx === 1) {
      // Snowkeep: miniature snow battlements, snowball crate, and red vs blue pennants.
      for (const side of [-1, 1]) {
        const tx = -6.1 + side * 0.75;
        box(sBaked, m.trim, tx, 1.5, -4.9, 0.09, 2.9, 0.09, 0.01);
        box(sBaked, side < 0 ? m.red : blue, tx + 0.46, 2.65, -4.9, 0.88, 0.46, 0.05, 0.01);
        puff(sBaked, m.gold, tx, 2.98, -4.9, 0.1);
      }
      box(sBaked, m.oak, -2.1, 0.32, -5.1, 0.9, 0.52, 0.65, 0.03);
      for (let i = 0; i < 4; i++) {
        puff(sBaked, m.snow, -2.3 + (i % 2) * 0.36, 0.64, -5.2 + Math.floor(i / 2) * 0.28, 0.17);
      }
    } else if (idx === 2) {
      // Pinefall: alpine ski rack & snowshoes beside the platform.
      box(sBaked, m.oak, -6.1, 0.52, -4.9, 1.3, 0.12, 0.18, 0.02);
      for (let i = 0; i < 4; i++) {
        const ski = box(
          sBaked,
          i % 2 ? m.red : m.pine,
          -6.5 + i * 0.27,
          0.95,
          -4.82,
          0.11,
          1.75,
          0.04,
          0.015,
        );
        ski.rotation.x = -0.18;
      }
      box(sBaked, m.gold, -6.1, 0.96, -4.78, 1.25, 0.08, 0.06, 0.01);
    } else {
      // Frostwater: red fishing bucket, ice tackle crates, and frost-blue station lantern.
      mesh(sBaked, new T.CylinderGeometry(0.28, 0.22, 0.52, 12), m.red, -6.15, 0.32, -4.55);
      box(sBaked, m.oak, -5.45, 0.32, -4.85, 0.72, 0.5, 0.56, 0.03);
      box(sBaked, m.cedar, -5.45, 0.74, -4.85, 0.56, 0.36, 0.44, 0.03);
    }

    bake(sBaked);
  });

  // Build locomotive and coaches with animated rotating wheels and soft glowing steam.
  function rollingStock(engine: boolean) {
    const c = new T.Group();
    const body = part(c);
    box(body, iron, 0, 0.75, 0, 2.44, 0.24, 4.78, 0.03);
    box(body, red, 0, 0.97, 0, 2.58, 0.28, 4.74, 0.04);
    for (const k of [-1, 1]) {
      box(body, m.gold, k * 1.3, 0.98, 0, 0.04, 0.08, 4.74, 0);
      box(body, m.gold, 0, 0.72, k * 2.42, 1.04, 0.18, 0.28, 0.03);
    }

    if (engine) {
      for (const [mat, r, z, len] of [
        [red, 0.86, 0.56, 3.16],
        [iron, 0.91, 2.04, 0.4],
        [m.gold, 0.75, 2.25, 0.11],
        [iron, 0.64, 2.32, 0.13],
        [m.light, 0.32, 2.42, 0.08],
      ] as const) {
        mesh(body, new T.CylinderGeometry(r, r, len, 20), mat, 0, 2, z).rotation.x = Math.PI / 2;
      }
      for (const z of [-0.36, 0.56, 1.42]) {
        mesh(body, new T.TorusGeometry(0.865, 0.065, 8, 24), m.gold, 0, 2, z);
      }
      // Flared smokestack and brass steam dome.
      mesh(body, new T.CylinderGeometry(0.41, 0.25, 1.24, 14), iron, 0, 3.3, 1.34);
      mesh(body, new T.CylinderGeometry(0.48, 0.44, 0.2, 14), m.gold, 0, 3.88, 1.34);
      puff(body, m.gold, 0, 2.86, 0.2, 0.31, 0.46, 0.31);
      // Warm pine cab with glowing windows and snow-topped roof.
      box(body, m.pine, 0, 2.14, -1.58, 2.44, 2.32, 1.54, 0.04);
      for (const k of [-1, 1]) {
        box(body, m.glass, 1.22 * k, 2.56, -1.58, 0.07, 0.86, 0.96, 0.01);
        box(body, m.gold, 1.24 * k, 2.56, -1.58, 0.04, 0.94, 0.07, 0);
        box(body, m.gold, 1.24 * k, 2.56, -1.58, 0.04, 0.07, 1.02, 0);
      }
      box(body, m.glass, 0, 2.58, -0.8, 1.45, 0.72, 0.06, 0.01);
      box(body, red, 0, 3.39, -1.56, 2.86, 0.28, 2.14, 0.11);
      box(body, m.snow, 0, 3.56, -1.56, 2.88, 0.15, 2.16, 0.065);
      // Cowcatcher slats.
      for (let i = -4; i <= 4; i++) {
        box(body, red, i * 0.26, 0.62, 2.56 - Math.abs(i) * 0.06, 0.18, 0.7, 0.17, 0.02).rotation.x =
          -0.47;
      }
    } else {
      box(body, m.oak, 0, 1.1, 0, 2.38, 0.1, 4.62, 0.02);
      for (const k of [-1, 1]) {
        box(body, m.red, 0, 1.32, k * 0.96, 2.24, 0.36, 0.82, 0.12);
        box(body, m.cedar, 0, 1.8, k * 1.42, 2.25, 0.96, 0.18, 0.03);
        box(body, m.gold, 0, 2.28, k * 1.42, 2.28, 0.12, 0.2, 0.02);
        // Side safety brass handrails.
        box(body, m.gold, 1.15 * k, 1.68, 0, 0.07, 0.07, 4.02, 0.01);
        for (const l of [-1, 1]) {
          box(body, m.gold, 1.15 * k, 2.18, 2 * l, 0.11, 2.28, 0.11, 0.02);
        }
        festoon(body, m, V(k * 1.21, 3.27, -2), V(k * 1.21, 3.27, 2), 9);
      }
      box(body, m.pine, 0, 3.42, 0, 2.7, 0.22, 4.74, 0.09);
      box(body, m.snow, 0, 3.61, 0, 2.72, 0.22, 4.76, 0.1);
    }
    bake(body);
    return body;
  }

  const locoTpl = rollingStock(true);
  const coachTpl = rollingStock(false);

  // Instance all rotating train axles across all 4 trains (36 axles -> 3 draw calls total).
  function mergeAxleParts(parts: T.BufferGeometry[]) {
    const normalized = parts.map((g) => {
      const copy = g.index ? g.toNonIndexed() : g.clone();
      for (const name of Object.keys(copy.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) copy.deleteAttribute(name);
      }
      g.dispose();
      return copy;
    });
    const merged = mergeGeometries(normalized);
    for (const g of normalized) g.dispose();
    return merged;
  }

  const axleTireGeo = mergeAxleParts(
    [-1, 1].map((k) =>
      new T.CylinderGeometry(0.47, 0.47, 0.16, 16).rotateZ(Math.PI / 2).translate(0.99 * k, 0, 0),
    ),
  );
  const axleHubGeo = mergeAxleParts(
    [-1, 1].map((k) =>
      new T.CylinderGeometry(0.35, 0.35, 0.18, 12).rotateZ(Math.PI / 2).translate(1.03 * k, 0, 0),
    ),
  );
  const axleGoldGeo = mergeAxleParts([
    ...[-1, 1].map((k) =>
      new T.CylinderGeometry(0.15, 0.15, 0.2, 10).rotateZ(Math.PI / 2).translate(1.07 * k, 0, 0),
    ),
    ...[-1, 1].map((k) =>
      new T.BoxGeometry(0.72, 0.07, 0.2).rotateY(Math.PI / 2).translate(1.05 * k, 0, 0),
    ),
  ]);

  const maxAxles = stations.length * 3 * 3;
  const wheelTires = new T.InstancedMesh(axleTireGeo, iron, maxAxles);
  const wheelHubs = new T.InstancedMesh(axleHubGeo, red, maxAxles);
  const wheelGold = new T.InstancedMesh(axleGoldGeo, m.gold, maxAxles);
  for (const inst of [wheelTires, wheelHubs, wheelGold]) {
    inst.castShadow = inst.receiveShadow = true;
    inst.frustumCulled = false;
    inst.count = 0;
    inst.visible = false;
    base.add(inst);
  }
  const axlePose = new T.Object3D();
  const axleOffsets = [-1.55, 0, 1.55];
  let prevAxleCount = 0;

  // Soft billowing radial smoke texture for realistic miniature locomotive steam.
  const { tex: steamTex } = makeCanvasTexture(128, 128, (c) => {
    const g2 = c.createRadialGradient(64, 64, 6, 64, 64, 60);
    g2.addColorStop(0, 'rgba(255, 250, 244, 0.72)');
    g2.addColorStop(0.45, 'rgba(240, 244, 252, 0.34)');
    g2.addColorStop(1, 'rgba(230, 240, 252, 0)');
    c.fillStyle = g2;
    c.fillRect(0, 0, 128, 128);
  });

  const trains = stations.map(() => {
    const cars = [locoTpl, coachTpl, coachTpl].map((tpl, idx) => {
      const car = new T.Group();
      car.add(tpl.clone());
      if (idx === 0) {
        // Warm headlamp halo & cab window aura.
        haze(car, halo, 0, 2.0, 2.65, 2.8, 2.8, 0.72);
        haze(car, halo, 0, 2.55, -1.58, 3.6, 2.6, 0.38);
      }
      base.add(car);
      return car;
    });

    const smoke = Array.from({ length: 8 }, () => {
      const mat = new T.SpriteMaterial({
        map: steamTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      });
      const sp = new T.Sprite(mat);
      cars[0].add(sp);
      return sp;
    });
    return { cars, smoke };
  });

  function update(ms: number, p: T.Vector3) {
    for (const st of stationGroups) {
      const dx = st.x - p.x;
      const dz = st.z - p.z;
      st.group.visible = dx * dx + dz * dz < 165 * 165;
    }

    let axleIdx = 0;
    trains.forEach(({ cars, smoke }, id) => {
      const train = trainAt(id, ms);
      const wheelRot = train.d / 0.47;
      cars.forEach((car, j) => {
        const { x, z, yaw } = railPoint(train.d + 5 * (1 - j));
        const dx = x - p.x;
        const dz = z - p.z;
        car.visible = dx * dx + dz * dz < 135 * 135;
        car.position.set(x, 0, z);
        car.rotation.y = yaw;
        if (car.visible) {
          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);
          axlePose.rotation.set(wheelRot, yaw, 0, 'YXZ');
          for (const az of axleOffsets) {
            axlePose.position.set(x + az * sinY, 0.65, z + az * cosY);
            axlePose.updateMatrix();
            wheelTires.setMatrixAt(axleIdx, axlePose.matrix);
            wheelHubs.setMatrixAt(axleIdx, axlePose.matrix);
            wheelGold.setMatrixAt(axleIdx, axlePose.matrix);
            axleIdx++;
          }
        }
      });
      if (cars[0].visible) {
        smoke.forEach((s, i) => {
          const u = (ms / 2100 + i / smoke.length) % 1;
          const size = 0.55 + u * 2.15;
          s.scale.set(size, size * 0.9, 1);
          s.position.set(
            0.35 * Math.sin(u * 4.5 + i),
            4.15 + 3.2 * u,
            1.34 - u * (train.waiting ? 1.4 : 6.4),
          );
          s.material.opacity = Math.sin(Math.PI * u) * (train.waiting ? 0.42 : 0.56);
        });
      }
    });

    if (axleIdx > 0 || prevAxleCount > 0) {
      const show = axleIdx > 0;
      wheelTires.count = wheelHubs.count = wheelGold.count = axleIdx;
      wheelTires.visible = wheelHubs.visible = wheelGold.visible = show;
      if (show) {
        wheelTires.instanceMatrix.needsUpdate = true;
        wheelHubs.instanceMatrix.needsUpdate = true;
        wheelGold.instanceMatrix.needsUpdate = true;
      }
      prevAxleCount = axleIdx;
    }
  }

  function trainHits(x: number, z: number, ms: number) {
    for (let id = 0; id < stations.length; id++) {
      const train = trainAt(id, ms);
      for (let j = 0; j < 3; j++) {
        const { x: cx, z: cz, yaw } = railPoint(train.d + 5 * (1 - j));
        const dx = x - cx;
        const dz = z - cz;
        if (dx * dx + dz * dz > 16) continue;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        if (Math.abs(lx) < 1.55 && Math.abs(lz) < 2.6) return true;
      }
    }
    return false;
  }

  return { update, blocks, trainHits };
}

export function seatAt(train: number, seat: number, ms: number) {
  const { x, z, yaw } = railPoint(trainAt(train, ms).d - 5 * Math.floor(seat / 4));
  const dx = seat % 2 ? 0.55 : -0.55;
  const dz = seat % 4 < 2 ? -0.96 : 0.96;
  return {
    x: x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
    z: z + dz * Math.cos(yaw) - dx * Math.sin(yaw),
    yaw: yaw + (dz > 0 ? Math.PI : 0),
  };
}
