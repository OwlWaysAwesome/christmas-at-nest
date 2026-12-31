import { lookoutSeats } from '../../server/lookout.mjs';
import { hosts, type Keeper } from './lanternNight';
import { stations } from '../../server/range.mjs';
import { createBonfireFlameMesh } from '../world/flame';
import { firLayer } from '../world/fir';
import { landmarks, postSites, streamX } from './layout';
import { part, palette, box, bake, lamp, puff, mesh, haze, starShape } from '../world/timber';
import { createBeveledBoxGeometry, createSculptedRockGeometry } from '../stageblock/geo';
import * as T from 'three';
import { VALLEY_LANDMARKS, terrainHeightAt } from '../world/env';
import type { WorldBuildContext } from '../world/types';
import { contact } from './yard';
import { createGreetingCard, type GreetingCardHandle } from './greetingCard';
import { createParticleSystem, type ParticleSystemHandle } from '../stageblock/fx';

export interface WishRecord {
  recipient?: string; // Earlier, unaddressed stars stay readable.
  id: string;
  text: string;
  color: string;
  slot: number;
  createdAt: string;
}

export interface SeatAnchor {
  id: number;
  zone: 'bonfire' | 'overlook';
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface ValleyHandle {
  group: T.Group;
  colliders: [number, number, number][];
  seats: SeatAnchor[];
  lanternPosts: T.Vector3[];
  card: GreetingCardHandle;
  shelter: T.Group;
  wishingTreeRoot: T.Group;
  wishingTreeTop: T.Vector3;
  cocoaStump: T.Object3D;
  bellInteractive: T.Object3D;
  lanternBasketInteractive: T.Object3D;
  bridgeDeckHeight(x: number, z: number): number | null;
  syncWishes(wishes: WishRecord[]): void;
  addWishOrnament(wish: WishRecord): T.Vector3;
  releaseLantern(x: number, y: number, z: number, colorHex?: string): void;
  setLanterns(memories: Partial<Record<Keeper, string>>): void;
  ringBell(): void;
  pulseCrown(power: number): void;
  setBonfireWarmth(peopleCount: number): void;
  update(dt: number, elapsed: number, playerX: number, playerZ: number): void;
}

const TAU = Math.PI * 2;

function wishOrnamentPosition(
  treeX: number,
  treeY: number,
  treeZ: number,
  slot: number,
): T.Vector3 {
  const golden = 2.399963229728653;
  const idx = slot % 48;
  const frac = (idx + 0.5) / 48;
  const y = treeY + 2.6 + frac * 7.6;
  const radius = T.MathUtils.lerp(3.6, 0.9, frac);
  const angle = idx * golden + 0.4;
  return new T.Vector3(treeX + Math.sin(angle) * radius, y, treeZ + Math.cos(angle) * radius);
}

function createSanctuaryRing(): { mesh: T.Mesh; material: T.ShaderMaterial } {
  const geo = new T.PlaneGeometry(13.2, 13.2);
  geo.rotateX(-Math.PI / 2);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        float a = atan(vUv.y, vUv.x);
        float outer = exp(-pow((r - 0.84) * 26.0, 2.0));
        float inner = exp(-pow((r - 0.64) * 32.0, 2.0));
        float petals = 0.55 + 0.45 * sin(a * 12.0 + uTime * 0.45);
        float starTick = 0.5 + 0.5 * sin(a * 24.0 - uTime * 0.9);
        float glow = (outer * (0.7 + 0.3 * petals) + inner * (0.45 + 0.55 * starTick)) * (0.4 + uPulse * 0.95);
        float softFill = (1.0 - smoothstep(0.18, 0.86, r)) * (0.09 + uPulse * 0.28);
        vec3 col = mix(vec3(1.0, 0.78, 0.36), vec3(0.75, 0.92, 1.0), 0.25 + 0.25 * sin(a * 3.0 + uTime));
        float alpha = (glow + softFill) * (1.0 - smoothstep(0.92, 1.0, r));
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return { mesh, material: mat };
}

function createPaperLanternMaterial(tintHex: string): T.ShaderMaterial {
  return new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    uniforms: { uTime: { value: 0 }, uTint: { value: new T.Color(tintHex) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTint;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float flicker = 0.92 + 0.08 * sin(uTime * 8.5 + vUv.y * 5.0);
        float core = pow(max(1.0 - vUv.y, 0.0001), 1.65);
        float ribs = 0.92 + 0.08 * cos(vUv.x * 37.699);
        float fresnel = pow(max(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0001), 2.0);
        vec3 col = mix(uTint * 1.15, vec3(1.85, 1.45, 0.78), core * 0.75) * ribs * flicker;
        col += vec3(1.2, 0.78, 0.35) * fresnel * 0.4;
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });
}

export function buildValley(ctx: WorldBuildContext, shadow: T.Texture): ValleyHandle {
  const group = new T.Group();
  group.name = 'ExpandedNestValley';
  group.userData.stageblock = { role: 'terrain' };
  ctx.scene.add(group);

  const colliders: [number, number, number][] = [];
  const seats: SeatAnchor[] = [];
  const lanternPosts: T.Vector3[] = [];
  const stageblockFx: ParticleSystemHandle[] = [];
  const haloMap = ctx.pbr.warmHaloMap;

  const m = palette(ctx);
  const { oak: woodMat, snow: snowMat, stone: stoneMat } = m;
  const ironMat = new T.MeshStandardMaterial({
    color: '#2b3240',
    metalness: 0.65,
    roughness: 0.38,
  });

  // -------------------------------------------------------------------------
  // 1. 3D Folded Nano Banana Watercolor Holiday Card
  // -------------------------------------------------------------------------
  const cx = VALLEY_LANDMARKS.card.x;
  const cz = VALLEY_LANDMARKS.card.z;
  const card = createGreetingCard(cx, terrainHeightAt(cx, cz), cz, haloMap, ctx);
  group.add(card.group);
  colliders.push([cx, cz, 0.92]);

  // -------------------------------------------------------------------------
  // 2. Open-World Lantern Posts illuminating all 4 valley trails & lakeside
  // -------------------------------------------------------------------------
  const trailLanternCoords = postSites;

  const fixtures = part(group);
  for (const [lx, lz] of trailLanternCoords) {
    const ly = terrainHeightAt(lx, lz);
    const holder = part(fixtures, lx, ly, lz);
    const side = lx < 0 ? 1 : -1;
    box(holder, m.trim, 0, 1.34, 0, 0.16, 2.8, 0.16);
    box(holder, m.stone, 0, 0.21, 0, 0.32, 0.54, 0.32);
    box(holder, m.oak, side * 0.32, 2.55, 0, 0.94, 0.125, 0.15);
    box(holder, m.oak, side * 0.21, 2.33, 0, 0.56, 0.091, 0.11).rotation.z = side * 0.78;
    box(holder, m.snow, side * 0.35, 2.66, 0, 0.94, 0.12, 0.18, 0.048);
    lamp(holder, m, side * 0.61, 2.05, 0);
    const lantern = { position: new T.Vector3(side * 0.61, 2.05, 0) };
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: haloMap,
        color: '#ffbe6b',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    halo.position.copy(lantern.position);
    halo.scale.setScalar(2.35);
    holder.add(halo);

    colliders.push([lx, lz, 0.34]);
    lanternPosts.push(new T.Vector3(lx + side * 0.61, ly + 2.05, lz));
  }

  // -------------------------------------------------------------------------
  // 3. THE ANCIENT WISHING TREE SANCTUARY (-24, 24) + Stageblock GPU Fireflies
  // -------------------------------------------------------------------------
  const wx = VALLEY_LANDMARKS.wishingTree.x;
  const wz = VALLEY_LANDMARKS.wishingTree.z;
  const wy = terrainHeightAt(wx, wz);
  const wishingTreeRoot = new T.Group();
  wishingTreeRoot.name = 'WishingTreeGlade';
  wishingTreeRoot.position.set(wx, wy, wz);
  group.add(wishingTreeRoot);
  colliders.push([wx, wz, 2.45]);

  const sanctuary = createSanctuaryRing();
  sanctuary.mesh.position.y = 0.06;
  wishingTreeRoot.add(sanctuary.mesh);

  const ringStoneGeo = new T.SphereGeometry(0.35, 10, 7);
  const garden = part(wishingTreeRoot);
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * TAU;
    if (Math.abs(Math.sin(a)) < 0.29 || Math.abs(a - 2.36) < 0.24) continue;
    const x = 6.65 * Math.sin(a),
      z = 6.65 * Math.cos(a);
    const block = part(garden, x, 0, z, a);
    box(block, m.stone, 0, 0.26, 0, 0.813, 0.62, 0.47, 0.085);
    box(block, m.snow, 0, 0.606, 0, 0.825, 0.165, 0.55, 0.075);
    if (i === 3 || i === 49 || i === 23 || i === 29) {
      box(block, m.stone, 0, 0.48, 0, 0.62, 0.95, 0.62);
      lamp(block, m, 0, 1.18, 0, 0.86);
    }
    colliders.push([wx + x, wz + z, 0.54]);
  }
  bake(garden);
  // Cozy snowy perch stump beside the Wishing Tree for Owl (the Wishing Tree Guardian!)
  puff(wishingTreeRoot, m.snow, 4.1, 0.65, 2.6, 0.39, 0.09, 0.38);
  const owlPerch = new T.Mesh(new T.CylinderGeometry(0.32, 0.4, 0.72, 12), woodMat);
  owlPerch.position.set(4.1, 0.32, 2.6);
  owlPerch.castShadow = true;
  owlPerch.receiveShadow = true;
  wishingTreeRoot.add(owlPerch);
  colliders.push([wx + 4.1, wz + 2.6, 0.52]);

  // Monumental 11.5m Ancient Wishing Tree
  const trunk = new T.Mesh(new T.CylinderGeometry(0.38, 0.92, 4.0, 12), woodMat);
  trunk.position.y = 1.8;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  wishingTreeRoot.add(trunk);

  const boughTiers: Array<[number, number, number]> = [
    [2.75, 4.45, 2.75],
    [4.25, 3.78, 2.45],
    [5.7, 3.12, 2.25],
    [7.1, 2.48, 2.05],
    [8.4, 1.85, 1.85],
    [9.6, 1.24, 1.65],
  ];

  for (let ti = 0; ti < boughTiers.length; ti++) {
    const [ty, rad, ht] = boughTiers[ti];
    const geo = firLayer(rad, ht, ti * 1.72, true);
    const tierMesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        normalMap: ctx.pbr.snow.normalMap,
        normalScale: new T.Vector2(0.24, 0.24),
        roughness: 0.84,
        emissive: new T.Color('#14333d'),
        emissiveIntensity: 0.34,
      }),
    );
    tierMesh.position.y = ty;
    tierMesh.castShadow = true;
    tierMesh.receiveShadow = true;
    wishingTreeRoot.add(tierMesh);
  }

  const crownMat = new T.MeshStandardMaterial({
    color: '#ffe082',
    emissive: '#ffb838',
    emissiveIntensity: 3.4,
    roughness: 0.15,
    metalness: 0.3,
  });
  const crownStar = new T.Mesh(
    new T.ExtrudeGeometry(starShape(6, 0.82, 0.36), {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 3,
    }),
    crownMat,
  );
  crownStar.geometry.center();
  crownStar.position.set(0, 11.05, 0);
  wishingTreeRoot.add(crownStar);

  // Faint floating "Wishing tree" title above the crown star
  const wishingSignCanvas = document.createElement('canvas');
  wishingSignCanvas.width = 512;
  wishingSignCanvas.height = 128;
  const wctx = wishingSignCanvas.getContext('2d')!;
  wctx.clearRect(0, 0, 512, 128);
  wctx.font = '600 46px Fredoka, Nunito, system-ui, sans-serif';
  wctx.textAlign = 'center';
  wctx.textBaseline = 'middle';
  wctx.shadowColor = 'rgba(255, 224, 148, 0.55)';
  wctx.shadowBlur = 16;
  wctx.fillStyle = 'rgba(255, 246, 224, 0.82)';
  wctx.fillText('Wishing tree', 256, 66);
  const wishingSignTex = new T.CanvasTexture(wishingSignCanvas);
  wishingSignTex.colorSpace = T.SRGBColorSpace;
  const wishingSign = new T.Sprite(
    new T.SpriteMaterial({
      map: wishingSignTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
  );
  wishingSign.name = 'WishingTreeLabel';
  wishingSign.userData.stageblock = { role: 'atmosphere' };
  wishingSign.position.set(0, 12.65, 0);
  wishingSign.scale.set(6.4, 1.6, 1);
  wishingSign.renderOrder = 6;
  wishingTreeRoot.add(wishingSign);

  const crownHalo = new T.Sprite(
    new T.SpriteMaterial({
      map: haloMap,
      color: '#ffd77a',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  crownHalo.position.set(0, 11.05, 0);
  crownHalo.scale.setScalar(5.4);
  wishingTreeRoot.add(crownHalo);

  const wishTreeLight = new T.PointLight('#ffca6b', 16, 22, 1.45);
  wishTreeLight.position.set(0, 5.0, 2.5);
  wishingTreeRoot.add(wishTreeLight);

  const wishingTreeTop = new T.Vector3(wx, wy + 11.05, wz);

  // Stageblock GPU Fireflies drifting softly around the Ancient Wishing Tree!
  const wishFireflies = createParticleSystem({
    preset: 'fireflies',
    count: 110,
    shape: { kind: 'sphere', center: [wx, wy + 4.8, wz], radius: 6.4 },
    color: '#ffe48a',
    secondaryColor: '#9ee6ff',
    size: 0.2,
    speed: 0.65,
    opacity: 0.88,
    name: 'WishingTreeFireflies',
  });
  group.add(wishFireflies.mesh);
  stageblockFx.push(wishFireflies);

  // Warm ambient fairy lights draping the Wishing Tree
  const wishAmbientBeads: T.Matrix4[] = [];
  const dummy = new T.Object3D();
  for (let i = 0; i < 150; i++) {
    const f = i / 150;
    const a = f * TAU * 6.0;
    const r = T.MathUtils.lerp(4.17, 0.65, f);
    const y = 1.95 + f * 8.4;
    dummy.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    dummy.scale.setScalar(i % 4 === 0 ? 0.115 : 0.078);
    dummy.updateMatrix();
    wishAmbientBeads.push(dummy.matrix.clone());
  }
  const wishBeadsMesh = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({ color: new T.Color(5.2, 2.5, 0.53) }),
    wishAmbientBeads.length,
  );
  wishAmbientBeads.forEach((m, i) => wishBeadsMesh.setMatrixAt(i, m));
  wishingTreeRoot.add(wishBeadsMesh);

  // Every wish adds a matching set of painted baubles as well as its own star.
  const baubles = new T.InstancedMesh(
    new T.SphereGeometry(1, 12, 9),
    new T.MeshStandardMaterial({ metalness: 0.34, roughness: 0.29, emissive: 0x301710 }),
    96,
  );
  baubles.name = 'Community baubles';
  baubles.count = 0;
  baubles.frustumCulled = false;
  wishingTreeRoot.add(baubles);
  function decorate(hex: string) {
    for (let j = 0; j < 6 && baubles.count < 96; j++) {
      const i = baubles.count++,
        tier = i % 6,
        angle = Math.floor(i / 6) * 2.399 + tier * 1.05;
      const [y, r] = boughTiers[tier];
      dummy.position.set(Math.sin(angle) * r, y - 0.42, Math.cos(angle) * r);
      dummy.scale.setScalar(0.211 - 0.011 * tier);
      dummy.updateMatrix();
      baubles.setMatrixAt(i, dummy.matrix);
      baubles.setColorAt(i, new T.Color(j % 3 === 0 ? '#e63746' : j % 3 === 1 ? '#ffbd3b' : hex));
    }
    baubles.instanceMatrix.needsUpdate = true;
    if (baubles.instanceColor) baubles.instanceColor.needsUpdate = true;
  }

  // Dynamic glowing star ornaments for every anonymous wish
  const wishOrnamentsGroup = new T.Group();
  wishOrnamentsGroup.name = 'WishStarOrnaments';
  // Keep the world-space ceremony targets while making the stars part of the clickable tree.
  wishOrnamentsGroup.position.copy(wishingTreeRoot.position).negate();
  wishingTreeRoot.add(wishOrnamentsGroup);
  const renderedWishIds = new Set<string>();
  const ornamentStars: Array<{ mesh: T.Mesh; halo: T.Sprite; phase: number; baseY: number }> = [];
  const ornamentStarGeo = new T.OctahedronGeometry(0.18, 0);

  function addWishOrnament(wish: WishRecord): T.Vector3 {
    const pos = wishOrnamentPosition(wx, wy, wz, wish.slot);
    if (renderedWishIds.has(wish.id)) return pos;
    renderedWishIds.add(wish.id);
    decorate(wish.color || '#ffd875');
    const col = new T.Color(wish.color || '#ffd875');
    const starMesh = new T.Mesh(
      ornamentStarGeo,
      new T.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.4) }),
    );
    starMesh.position.copy(pos);
    wishOrnamentsGroup.add(starMesh);

    const starHalo = new T.Sprite(
      new T.SpriteMaterial({
        map: haloMap,
        color: col,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    starHalo.position.copy(pos);
    starHalo.scale.setScalar(1.45);
    starMesh.userData.wishId = starHalo.userData.wishId = wish.id;
    wishOrnamentsGroup.add(starHalo);
    ornamentStars.push({ mesh: starMesh, halo: starHalo, phase: wish.slot * 1.17, baseY: pos.y });
    return pos;
  }

  // -------------------------------------------------------------------------
  // 4. BONFIRE CAMP & FIREWOOD SHELTER (26, 25) + Stageblock GPU Embers
  // -------------------------------------------------------------------------
  const bx = VALLEY_LANDMARKS.bonfire.x;
  const bz = VALLEY_LANDMARKS.bonfire.z;
  const by = terrainHeightAt(bx, bz);
  const bonfireGroup = new T.Group();
  bonfireGroup.name = 'BonfireHill';
  bonfireGroup.position.set(bx, by, bz);
  group.add(bonfireGroup);
  colliders.push([bx, bz, 1.7]);

  const firePitShade = contact(shadow, 4.6, 4.6, 0.55);
  firePitShade.position.y = 0.03;
  bonfireGroup.add(firePitShade);

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const rock = new T.Mesh(ringStoneGeo, stoneMat);
    rock.position.set(Math.sin(a) * 1.22, 0.14, Math.cos(a) * 1.22);
    rock.scale.set(1.05, 0.65, 0.9);
    rock.rotation.set(i * 0.4, a, 0.2);
    rock.castShadow = true;
    rock.receiveShadow = true;
    bonfireGroup.add(rock);
  }

  const coalBed = new T.Mesh(
    new T.CylinderGeometry(0.9, 1.0, 0.18, 16),
    new T.MeshBasicMaterial({ color: new T.Color(1.76, 0.24, 0.04) }),
  );
  coalBed.position.y = 0.09;
  bonfireGroup.add(coalBed);

  const charredLogGeo = new T.CylinderGeometry(0.11, 0.13, 1.62, 9);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const log = new T.Mesh(charredLogGeo, woodMat);
    log.position.set(Math.sin(a) * 0.28, 0.37, Math.cos(a) * 0.28);
    log.rotation.set(1.01, a, 0, 'YXZ');
    log.castShadow = true;
    bonfireGroup.add(log);
  }

  const flameOuter = createBonfireFlameMesh();
  flameOuter.mesh.position.y = 0.16;

  const bonfireLight = new T.PointLight('#ff9238', 22, 22, 1.4);
  bonfireLight.position.set(0, 1.85, 0);
  bonfireGroup.add(bonfireLight);

  // Stageblock GPU Embers rising from the Bonfire!
  const bonfireEmbers = createParticleSystem({
    preset: 'embers',
    count: 95,
    shape: { kind: 'disc', center: [bx, by + 0.5, bz], radius: 0.9 },
    color: '#ffae44',
    secondaryColor: '#ff511a',
    size: 0.13,
    speed: 1.0,
    opacity: 0.94,
    name: 'BonfireEmbersFX',
  });
  group.add(bonfireEmbers.mesh);
  stageblockFx.push(bonfireEmbers);

  // 6 Cozy Snow-Dusted Seating Logs around Bonfire
  const benchLogGeo = new T.CylinderGeometry(0.28, 0.3, 1.9, 12);
  benchLogGeo.rotateZ(Math.PI / 2);
  const benchSnowGeo = new T.CapsuleGeometry(0.14, 1.25, 4, 8);
  benchSnowGeo.rotateZ(Math.PI / 2);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.52;
    const dist = 3.7;
    const sx = bx + Math.sin(a) * dist;
    const sz = bz + Math.cos(a) * dist;
    const sy = terrainHeightAt(sx, sz);

    const logGroup = new T.Group();
    logGroup.position.set(sx - bx, sy - by, sz - bz);
    logGroup.rotation.y = a;
    const logMesh = new T.Mesh(benchLogGeo, woodMat);
    logMesh.position.y = 0.28;
    logMesh.castShadow = true;
    logMesh.receiveShadow = true;
    logGroup.add(logMesh);
    for (const side of [-1, 1]) {
      mesh(logGroup, new T.CircleGeometry(0.227, 16), m.cedar, side * 0.956, 0.28, 0).rotation.y =
        (side * Math.PI) / 2;
      mesh(
        logGroup,
        new T.TorusGeometry(0.158, 0.012, 4, 18),
        m.oak,
        side * 0.96,
        0.28,
        0,
      ).rotation.y = (side * Math.PI) / 2;
    }

    const snowCap = new T.Mesh(benchSnowGeo, snowMat);
    snowCap.position.set(0, 0.5, -0.14);
    snowCap.scale.set(1, 0.42, 0.65);
    logGroup.add(snowCap);
    const under = contact(shadow, 3.3, 1.43, 0.87);
    under.position.y = 0.02;
    logGroup.add(under);
    bonfireGroup.add(logGroup);
    colliders.push([sx, sz, 0.68]);

    seats.push({
      id: seats.length,
      zone: 'bonfire',
      x: sx - Math.sin(a) * 0.14,
      y: sy + 0.38,
      z: sz - Math.cos(a) * 0.14,
      yaw: Math.atan2(bx - sx, bz - sz),
    });
  }

  // Stacked firewood pile (Old Man's job station!) + Cozy Cocoa Stump Table cleanly between logs
  const woodPile = new T.Group();
  woodPile.position.set(4.8, 0, -2.6);
  woodPile.rotation.y = 0.79;
  const splitLogGeo = new T.CylinderGeometry(0.13, 0.14, 1.34, 12);
  splitLogGeo.rotateZ(Math.PI / 2);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4 - row; col++) {
      const l = new T.Mesh(splitLogGeo, woodMat);
      l.position.set(0, 0.13 + row * 0.2, (col - (3 - row) * 0.5) * 0.24);
      l.castShadow = true;
      l.receiveShadow = true;
      woodPile.add(l);
      mesh(
        woodPile,
        new T.CircleGeometry(0.111, 14),
        m.cedar,
        -0.68,
        l.position.y,
        l.position.z,
      ).rotation.y = -1.57;
    }
  }
  bake(woodPile);
  bonfireGroup.add(woodPile);
  colliders.push([bx + 4.8, bz - 2.6, 0.9]);

  const stump = new T.Mesh(new T.CylinderGeometry(0.44, 0.5, 0.65, 12), woodMat);
  stump.position.set(0.0, 0.32, 3.25);
  stump.castShadow = true;
  stump.receiveShadow = true;
  const cocoaStand = part(bonfireGroup);
  cocoaStand.add(stump);
  const mugMat = new T.MeshStandardMaterial({ color: '#c8343e', roughness: 0.35 });
  const cocoaMat = new T.MeshBasicMaterial({ color: '#5c311b' });
  for (const [mx, mz] of [
    [-0.14, 3.18],
    [0.14, 3.32],
  ]) {
    const mug = new T.Mesh(new T.CylinderGeometry(0.078, 0.07, 0.15, 12), mugMat);
    mug.position.set(mx, 0.72, mz);
    cocoaStand.add(mug);
    mesh(cocoaStand, new T.TorusGeometry(0.054, 0.014, 6, 12), mugMat, mx + 0.084, 0.735, mz);
    const cocoa = new T.Mesh(new T.CircleGeometry(0.068, 10).rotateX(-Math.PI / 2), cocoaMat);
    cocoa.position.set(mx, 0.796, mz);
    cocoaStand.add(cocoa);
  }

  // -------------------------------------------------------------------------
  cocoaStand.removeFromParent();
  bake(bonfireGroup);
  bonfireGroup.add(cocoaStand);
  bonfireGroup.add(flameOuter.mesh);
  const steam = createParticleSystem({
    preset: 'mist',
    count: 12,
    shape: { kind: 'disc', center: [bx, by + 0.84, bz + 3.25], radius: 0.18 },
    size: 0.14,
    opacity: 0.32,
    speed: 0.24,
    color: '#ffede0',
    wind: [0, 0.23, 0],
  });
  stageblockFx.push(steam);
  group.add(steam.mesh);
  colliders.push([bx, bz + 3.25, 0.67]);
  // Shore planking and a winding ice ribbon use the same profile as the
  // terrain cut. The creek flows south, so the arch runs west to east.
  const pier = part(fixtures, 16.5, 0, 2.5);
  for (let i = -6; i <= 6; i++) box(pier, m.cedar, i * 0.37, 0.165, 0, 0.357, 0.17, 2.04);
  for (const side of [-1, 1])
    for (const x of [-2.22, 0, 2.22]) {
      mesh(pier, new T.CylinderGeometry(0.105, 0.14, 1.39, 10), m.oak, x, 0.17, side * 0.98);
      puff(pier, m.snow, x, 0.89, side * 0.98, 0.15, 0.062, 0.15);
      colliders.push([16.5 + x, 2.5 + side * 0.98, 0.22]);
    }
  lamp(pier, m, 2.22, 1.07, 0.98, 0.88);
  const water = new T.PlaneGeometry(4.92, 42, 8, 140).rotateX(-Math.PI / 2);
  const wp = water.attributes.position;
  for (let i = 0; i < wp.count; i++) {
    const z = wp.getZ(i) + 24.45;
    wp.setXYZ(i, wp.getX(i) + streamX(z), -0.055, z);
  }
  water.computeVertexNormals();
  const frost = new Float32Array(wp.count * 3);
  for (let i = 0; i < wp.count; i++) {
    const edge = Math.abs(water.attributes.uv.getX(i) * 2 - 1);
    const col = new T.Color('#6bb7d9').lerp(
      new T.Color('#deedff'),
      T.MathUtils.smoothstep(edge, 0.39, 0.88),
    );
    col.toArray(frost, i * 3);
  }
  water.setAttribute('color', new T.BufferAttribute(frost, 3));
  const ice = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.1,
    roughness: 0.19,
    normalMap: ctx.pbr.snow.normalMap,
    normalScale: new T.Vector2(0.066, 0.066),
  });
  mesh(group, water, ice, 0, 0, 0);
  const bridge = part(fixtures, 16, 0, 17);
  const arch = (x: number) => 0.19 + 0.94 * Math.cos((Math.PI * x) / 7.2);
  function bridgeDeckHeight(x: number, z: number): number | null {
    const rink = VALLEY_LANDMARKS.curling;
    if (Math.abs(x - rink.x) < 3.62 && Math.abs(z - rink.z) < 9.18)
      return terrainHeightAt(rink.x, rink.z) + 0.072;
    if (Math.abs(x - 145) < 1.36 && Math.abs(z + 56.2) < 2.74) return 2.205;
    for (const stop of stations)
      if (Math.abs(x - stop.x) < 8.2 && Math.abs(z - stop.z + Math.sign(stop.z) * 3.85) < 2.16)
        return 2.46;
    if (Math.abs(x - 16.5) < 2.405 && Math.abs(z - 2.5) < 1.02) return 0.25;
    if (Math.abs(x - 16) <= 3.6 && Math.abs(z - 17) < 1.39) return arch(x - 16);
    return null;
  }
  for (let i = 0; i < 24; i++) {
    const x = -3.45 + i * 0.3;
    box(bridge, m.cedar, x, arch(x) - 0.077, 0, 0.3, 0.16, 2.78).rotation.z = Math.atan(
      -0.41 * Math.sin((Math.PI * x) / 7.2),
    );
  }
  for (const side of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const x = i * 1.15;
      box(bridge, m.oak, x, arch(x) + 0.36, 1.28 * side, 0.145, 1.41, 0.145);
      if (Math.abs(i) === 3) lamp(bridge, m, x, arch(x) + 1.21, side * 1.28, 0.74);
    }
    for (const [y, r, mat] of [
      [1, 0.096, m.oak],
      [1.08, 0.068, m.snow],
      [0.42, 0.054, m.oak],
      [-0.18, 0.15, m.trim],
    ] as const) {
      const path = Array.from({ length: 25 }, (_, i) => {
        const x = (i - 12) * 0.3;
        return new T.Vector3(x, arch(x) + y, 1.28 * side);
      });
      mesh(bridge, new T.TubeGeometry(new T.CatmullRomCurve3(path), 24, r, 9), mat, 0, 0, 0);
    }
    for (let i = -7; i <= 7; i++) colliders.push([16 + i * 0.49, 17 + side * 1.28, 0.333]);
  }
  bake(fixtures);

  // 7. AURORA SUMMIT OVERLOOK (0, 34) — Panoramic 360° Cliff Sanctuary!
  // -------------------------------------------------------------------------
  const ox = VALLEY_LANDMARKS.overlook.x;
  const oz = VALLEY_LANDMARKS.overlook.z;
  const oy = terrainHeightAt(ox, oz);
  const overlookGroup = new T.Group();
  overlookGroup.name = 'StargazingOverlook';
  overlookGroup.position.set(ox, oy, oz);
  group.add(overlookGroup);

  // The ridge shelter faces the lodge. Keep the bench entrances, central trail
  // and open sky above the lantern basket clear.
  const shelter = part(overlookGroup, -3.38, 0, 0.5);
  shelter.name = 'Aurora pavilion';
  const corners = 8;
  for (let i = 0; i < corners; i++) {
    const angle = ((i + 0.5) * TAU) / corners;
    const x = Math.sin(angle) * 2.52,
      z = Math.cos(angle) * 2.52;
    if (i === 0 || i >= 3) {
      box(shelter, m.red, x, 1.5, z, 0.24, 3.65, 0.24);
      box(shelter, m.trim, x, 0.25, z, 0.4, 0.72, 0.4);
      for (const h of [0.62, 2.95]) box(shelter, m.gold, x, h, z, 0.36, 0.12, 0.36);
      colliders.push([ox - 3.38 + x, oz + 0.5 + z, 0.42]);
    }
    const wall = part(shelter, 0, 0, 0, (i * TAU) / corners);
    box(wall, m.red, 0, 3.24, 2.33, 2.09, 0.24, 0.27);
    for (const k of [-1, 0, 1])
      puff(wall, m.glass, 0.65 * k, 3.04 + 0.06 * Math.abs(k), 2.45, 0.081, 0.115, 0.081);
    if (i === 0 || i >= 5) {
      for (const h of [0.38, 1.08]) box(wall, m.trim, 0, h, 2.33, 2.02, 0.14, 0.18);
      box(wall, m.snow, 0, 1.2, 2.33, 2.05, 0.12, 0.21, 0.055);
      for (const side of [-1, 1])
        box(wall, m.red, 0, 0.73, 2.33, 1.94, 0.13, 0.13).rotation.z = side * 0.35;
    }
  }
  for (const [height, radius, mat] of [
    [4.16, 3.12, m.trim],
    [4.34, 3.2, m.snow],
  ] as const) {
    mesh(
      shelter,
      new T.CylinderGeometry(0.17, radius, 1.72, corners),
      mat,
      0,
      height,
      0,
    ).rotation.y = Math.PI / 8;
  }
  puff(shelter, m.red, 0, 5.25, 0, 0.25);
  mesh(
    shelter,
    new T.ExtrudeGeometry(starShape(5, 0.42, 0.21), { depth: 0.085, bevelEnabled: false }),
    m.light,
    0,
    5.84,
    0,
  );
  lamp(shelter, m, 0, 2.69, 0, 1.58);
  haze(shelter, haloMap, 0, 2.67, 0, 4);
  bake(shelter);

  const benchGroup = new T.Group();
  benchGroup.position.set(-2.35, 0, 0.5);
  const benchSeat = new T.Mesh(createBeveledBoxGeometry(4.6, 0.15, 0.76), woodMat);
  benchSeat.position.y = 0.52;
  benchSeat.castShadow = true;
  benchSeat.receiveShadow = true;
  const benchBack = new T.Mesh(createBeveledBoxGeometry(4.6, 0.56, 0.12), woodMat);
  benchBack.position.set(0, 0.9, 0.36);
  benchBack.rotation.x = -0.14;
  benchBack.castShadow = true;
  benchGroup.add(benchSeat, benchBack);
  for (const lx of [-1.95, 0, 1.95]) {
    const leg = new T.Mesh(createBeveledBoxGeometry(0.18, 0.52, 0.64), woodMat);
    leg.position.set(lx, 0.26, 0);
    benchGroup.add(leg);
  }
  for (let i = -8; i <= 8; i++)
    box(benchGroup, m.cedar, i * 0.255, 0.89, 0.284, 0.164, 0.56, 0.066, 0.018).rotation.x = -0.14;
  box(benchGroup, m.snow, 0, 1.196, 0.32, 4.61, 0.082, 0.17, 0.044);
  bake(benchGroup);
  overlookGroup.add(benchGroup);
  for (let i = -3; i <= 3; i++) colliders.push([ox - 2.35 + i * 0.66, oz + 0.5, 0.55]);

  for (const { id, x: sx, z: sz } of lookoutSeats) {
    seats.push({
      id,
      zone: 'overlook',
      x: sx,
      y: terrainHeightAt(sx, sz) + 0.56,
      z: sz,
      yaw: Math.PI,
    });
  }

  const cliffFace = part(group);
  for (let j = 0; j < 17; j++) {
    const a = (Math.PI * j) / 16,
      r = 8.24 + 0.37 * Math.sin(4.3 * j),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r + 1;
    const h = 2.2 + 0.52 * Math.cos(j * 4.56);
    const geo = createSculptedRockGeometry({
      style: 'stratified',
      seed: j + 73,
      scale: [1.87, 2.68, 2.04],
      cragginess: 0.59,
    });
    const rock = mesh(cliffFace, geo, m.stone, x, h - 2.31, oz + z);
    rock.rotation.y = a;
    const powder = geo.clone();
    powder.scale(0.94, 0.32, 0.96);
    mesh(cliffFace, powder, m.snow, x, h - 0.61, oz + z).rotation.y = a;
  }
  bake(cliffFace);
  // Brass Holiday Bell Arch
  const bellArch = new T.Group();
  bellArch.position.set(3.7, 0, -0.35);
  for (const s of [-0.8, 0.8]) {
    const p = new T.Mesh(new T.CylinderGeometry(0.085, 0.105, 2.55, 9), woodMat);
    p.position.set(s, 1.25, 0);
    p.castShadow = true;
    bellArch.add(p);
  }
  const beam = new T.Mesh(createBeveledBoxGeometry(2.0, 0.16, 0.2), woodMat);
  beam.position.set(0, 2.5, 0);
  beam.castShadow = true;
  bellArch.add(beam);

  for (const side of [-1, 1]) {
    box(bellArch, m.oak, side * 0.49, 2.78, 0, 1.27, 0.17, 0.26).rotation.z = -side * 0.62;
    box(bellArch, m.snow, side * 0.49, 2.9, 0, 1.31, 0.15, 0.31, 0.067).rotation.z = -side * 0.62;
  }
  // Three little glass lanterns, visible from either approach to the bell.
  const brass = part(bellArch);
  const glass = new T.LatheGeometry(
    [[0.085, -0.16], [0.15, -0.08], [0.16, 0], [0.15, 0.08], [0.085, 0.16]]
      .map(([x, y]) => new T.Vector2(x, y)), 12,
  );
  const cap = new T.CylinderGeometry(0.04, 0.14, 0.09, 12);
  const lamps = hosts.map(({ name, color }, i) => {
    const x = (i - 1) * 0.8, y = i === 1 ? 3.54 : 2.98;
    box(brass, m.gold, x, y - 0.18, 0, 0.22, 0.07, 0.22);
    mesh(brass, cap, m.gold, x, y + 0.19, 0);
    const shade = new T.MeshBasicMaterial();
    mesh(bellArch, glass, shade, x, y, 0);
    const halo = haze(bellArch, haloMap, x, y, 0, 1.62);
    halo.material.color.set(color);
    // The same glass lights up at home and on the ridge, even on a later visit.
    const site = name === 'Dori'
      ? part(group, landmarks.swing.x, terrainHeightAt(landmarks.swing.x, landmarks.swing.z) + 4.19, landmarks.swing.z)
      : name === 'Chai'
        ? part(cocoaStand, 0.05, 0.84, 3.02)
        : part(group, landmarks.pier.x + 2.22, 1.13, landmarks.pier.z - 0.98);
    site.name = name + '’s lantern';
    site.scale.setScalar(name === 'Chai' ? 0.91 : 1.34);
    mesh(site, glass, shade, 0, 0, 0);
    mesh(site, cap, m.gold, 0, 0.19, 0);
    box(site, m.gold, 0, -0.18, 0, 0.22, 0.07, 0.22);
    const glow = haze(site, haloMap, 0, 0, 0, 1.62);
    glow.material.color.set(color);
    return { name, color, shade, halo, glow };
  });
  bake(brass);
  const bellPivot = new T.Group();
  bellPivot.position.set(0, 2.4, 0);
  const brassMat = new T.MeshStandardMaterial({
    color: '#f5be48',
    metalness: 0.82,
    roughness: 0.22,
    emissive: '#945a10',
    emissiveIntensity: 0.35,
  });
  const bellBody = new T.Mesh(
    new T.LatheGeometry(
      [
        [0.07, 0.31],
        [0.22, 0.24],
        [0.25, 0.14],
        [0.28, -0.1],
        [0.34, -0.21],
        [0.45, -0.26],
        [0.46, -0.32],
        [0.38, -0.32],
        [0.25, -0.18],
      ].map(([x, y]) => new T.Vector2(x, y)),
      32,
    ),
    brassMat,
  );
  bellBody.position.y = -0.36;
  bellBody.castShadow = true;
  const bellClapper = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), brassMat);
  bellClapper.position.y = -0.64;
  bellPivot.add(bellBody, bellClapper);
  // A pull cord brings the clapper within reach of the shorter wanderers.
  const pull = part(bellArch, 0, 1.74, 0);
  mesh(pull, new T.CylinderGeometry(0.016, 0.016, 0.762, 8), m.honey, 0, -0.381, 0);
  puff(pull, m.red, 0, -0.771, 0, 0.062, 0.09, 0.062);
  bellArch.add(bellPivot);
  overlookGroup.add(bellArch);
  for (const side of [-1, 1]) colliders.push([ox + 3.7 + side * 0.8, oz - 0.35, 0.35]);

  const bellWaveMat = new T.MeshBasicMaterial({
    color: new T.Color(2.2, 1.75, 0.8),
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const bellWave = new T.Mesh(
    new T.RingGeometry(0.599, 0.62, 64).rotateX(-Math.PI / 2),
    bellWaveMat,
  );
  bellWave.position.set(3.7, 1.65, -0.35);
  overlookGroup.add(bellWave);

  // Glowing Sky Lantern Basket
  const basketGroup = new T.Group();
  basketGroup.position.set(1, 0, 1.6);
  const basketMesh = new T.Mesh(new T.CylinderGeometry(0.6, 0.48, 0.62, 14), woodMat);
  basketMesh.position.y = 0.31;
  basketMesh.castShadow = true;
  basketGroup.add(basketMesh);

  const lanternGeo = new T.CylinderGeometry(0.24, 0.16, 0.42, 14, 1, true);
  const sampleLanternMat = createPaperLanternMaterial('#ff9e52');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3;
    const l = new T.Mesh(lanternGeo, sampleLanternMat);
    l.position.set(Math.sin(a) * 0.2, 0.76 + (i % 2) * 0.08, Math.cos(a) * 0.2);
    l.rotation.z = Math.sin(a) * 0.18;
    basketGroup.add(l);
  }
  for (const y of [0.1, 0.32, 0.58])
    mesh(
      basketGroup,
      new T.TorusGeometry(0.49 + y * 0.2, 0.026, 6, 20),
      m.cedar,
      0,
      y,
      0,
    ).rotation.x = Math.PI / 2;
  const basketLight = new T.PointLight('#ffac54', 5.8, 10, 1.5);
  basketLight.position.set(0, 1.25, 0);
  basketGroup.add(basketLight);
  overlookGroup.add(basketGroup);
  colliders.push([ox + 1, oz + 1.6, 0.78]);

  // -------------------------------------------------------------------------
  // 8. Synchronized Drifting Sky Lanterns
  // -------------------------------------------------------------------------
  interface FloatingLantern {
    group: T.Group;
    mat: T.ShaderMaterial;
    vel: T.Vector3;
    age: number;
    maxAge: number;
    phase: number;
  }
  const lanterns: FloatingLantern[] = [];
  const lanternRimGeo = new T.TorusGeometry(0.16, 0.015, 6, 16);
  lanternRimGeo.rotateX(Math.PI / 2);

  function releaseLantern(x: number, y: number, z: number, colorHex = '#ffaa58') {
    const lg = new T.Group();
    lg.position.set(x, y + 1.15, z);
    const mat = createPaperLanternMaterial(colorHex);
    const body = new T.Mesh(lanternGeo, mat);
    const rim = new T.Mesh(lanternRimGeo, ironMat);
    rim.position.y = -0.21;
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: haloMap,
        color: new T.Color(colorHex),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    glow.scale.setScalar(2.4);
    lg.add(body, rim, glow);
    group.add(lg);
    lanterns.push({
      group: lg,
      mat,
      vel: new T.Vector3(
        (Math.random() - 0.5) * 0.5,
        0.98 + Math.random() * 0.35,
        -0.38 - Math.random() * 0.35,
      ),
      age: 0,
      maxAge: 32,
      phase: Math.random() * TAU,
    });
  }

  // Ambient distant sky lanterns floating peacefully across the open valley
  for (let i = 0; i < 6; i++) {
    releaseLantern(
      -16 + i * 6.5,
      10 + (i % 3) * 2.5,
      14 + (i % 2) * 14,
      i % 2 ? '#ffb464' : '#ff9868',
    );
  }

  let crownBoost = 0;
  let bellSwing = 0;
  let bellWaveAge = -1;
  let bonfireWarmth = 1.0;
  let targetBonfireWarmth = 1.0;

  return {
    group,
    colliders,
    seats,
    lanternPosts,
    card,
    shelter,
    wishingTreeRoot,
    wishingTreeTop,
    cocoaStump: cocoaStand,
    bellInteractive: bellArch,
    lanternBasketInteractive: basketGroup,
    bridgeDeckHeight,
    syncWishes(wishes: WishRecord[]) {
      for (const w of wishes) addWishOrnament(w);
    },
    addWishOrnament,
    releaseLantern,
    setLanterns(memories) {
      for (const { name, color, shade, halo, glow } of lamps) {
        glow.visible = halo.visible = !!memories[name];
        shade.color.set(halo.visible ? color : '#45536b');
        if (halo.visible) shade.color.multiplyScalar(2.1);
      }
    },
    ringBell() {
      bellSwing = 1.0;
      bellWaveAge = 0;
    },
    pulseCrown(power: number) {
      crownBoost = Math.max(crownBoost, power);
    },
    setBonfireWarmth(peopleCount: number) {
      targetBonfireWarmth = 1.0 + Math.min(peopleCount, 6) * 0.24;
    },
    update(dt: number, elapsed: number, playerX: number, playerZ: number) {
      card.update(dt, elapsed, Math.hypot(playerX - cx, playerZ - cz));

      for (const fx of stageblockFx) fx.update(dt, elapsed);

      bonfireWarmth += (targetBonfireWarmth - bonfireWarmth) * Math.min(1, dt * 2.5);
      flameOuter.material.uniforms.uTime.value = elapsed;
      flameOuter.material.uniforms.uWarmth.value = bonfireWarmth;

      const flicker = 1 + 0.14 * Math.sin(elapsed * 9.3) + 0.08 * Math.cos(elapsed * 14.7);
      bonfireLight.intensity = (14.7 + bonfireWarmth * 6.5) * flicker;

      crownBoost = Math.max(0, crownBoost - dt * 0.65);
      sanctuary.material.uniforms.uTime.value = elapsed;
      sanctuary.material.uniforms.uPulse.value = crownBoost;
      crownStar.rotation.y = 0.44 * Math.sin(elapsed * 0.95);
      crownStar.scale.setScalar(1 + crownBoost * 0.45 + Math.sin(elapsed * 2.2) * 0.04);
      crownMat.emissiveIntensity = 3.2 + crownBoost * 5.2 + Math.sin(elapsed * 2.6) * 0.45;
      crownHalo.scale.setScalar(5.2 + crownBoost * 4.8 + Math.sin(elapsed * 2.1) * 0.28);
      wishTreeLight.intensity = 15 + crownBoost * 16;

      for (const o of ornamentStars) {
        o.mesh.rotation.y = elapsed * 1.1 + o.phase;
        o.mesh.position.y = o.baseY + Math.sin(elapsed * 1.8 + o.phase) * 0.06;
        o.halo.position.y = o.mesh.position.y;
        o.halo.scale.setScalar(1.3 + 0.2 * Math.sin(elapsed * 2.5 + o.phase) + crownBoost * 0.5);
      }

      if (bellSwing > 0.005) {
        bellSwing *= Math.exp(-dt * 1.35);
        bellPivot.rotation.z = Math.sin(elapsed * 11.5) * bellSwing * 0.58;
      } else {
        bellPivot.rotation.z = Math.sin(elapsed * 1.1) * 0.02;
      }
      pull.position.x = 0.64 * Math.sin(bellPivot.rotation.z);
      pull.rotation.z = -bellPivot.rotation.z * 0.63;
      if (bellWaveAge >= 0) {
        bellWaveAge += dt;
        const k = bellWaveAge / 1.8;
        if (k >= 1) {
          bellWaveAge = -1;
          bellWaveMat.opacity = 0;
        } else {
          bellWave.scale.setScalar(1 + k * 15);
          bellWaveMat.opacity = (1 - k) * (1 - k) * 0.43;
        }
      }

      sampleLanternMat.uniforms.uTime.value = elapsed;
      for (let i = lanterns.length - 1; i >= 0; i--) {
        const l = lanterns[i];
        l.age += dt;
        l.mat.uniforms.uTime.value = elapsed + l.phase;
        l.group.position.x += (l.vel.x + Math.sin(elapsed * 0.7 + l.phase) * 0.24) * dt;
        l.group.position.y += l.vel.y * dt;
        l.group.position.z += (l.vel.z + Math.cos(elapsed * 0.55 + l.phase) * 0.18) * dt;
        l.group.rotation.z = Math.sin(elapsed * 1.4 + l.phase) * 0.08;
        l.group.rotation.y += dt * 0.25;
        if (l.age > l.maxAge - 4) {
          l.group.scale.setScalar(Math.max(0.01, (l.maxAge - l.age) / 4));
        }
        if (l.age >= l.maxAge) {
          group.remove(l.group);
          l.mat.dispose();
          for (const child of l.group.children)
            if (child instanceof T.Sprite) child.material.dispose();
          lanterns.splice(i, 1);
        }
      }
    },
  };
}
