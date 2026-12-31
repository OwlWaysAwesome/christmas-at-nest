import { record } from '../cup/passport';
import { mountains } from './park';
import * as T from 'three';
import { at, bake, box, haze, lamp, mesh, palette, part, puff } from '../../world/timber';
import { createSculptedRockGeometry } from '../../stageblock/geo';
import { cloneRepeatTexture } from '../../world/pbrAssets';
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
  buildNestPinePrototype,
  createNestVenueAtmosphere,
  createSoftDiscTexture,
  makeCanvasTexture,
} from './worldKit';

const SLOPE = 0.245;
const SLOPE_ANGLE = Math.atan(SLOPE);
const CHUNK_LEN = 24;
const NUM_CHUNKS = 11; // 264 m including the apron behind the camera.

function trailCenter(d: number): number {
  if (d <= 22) return 0;
  const t = d - 22;
  const curveAmp = lerp(5.5, 13.5, clamp(d / 1200, 0, 1));
  return sin(t * 0.017) * curveAmp + sin(t * 0.041 + 1.3) * (curveAmp * 0.34);
}

function trailHalfWidth(d: number): number {
  // Smoothly narrows from 11.4m (22.8m wide) at start down to 7.4m (14.8m wide) deep in the mountain
  return lerp(11.4, 7.4, clamp(d / 1500, 0, 1));
}

function rollerHeight(d: number): number {
  if (d <= 16) return 0;
  const amp = lerp(0.28, 0.95, clamp(d / 1100, 0, 1));
  return sin(d * 0.09) * amp + cos(d * 0.047) * (amp * 0.55);
}

function zoneName(d: number): string {
  if (d < 200) return 'Lantern Trail';
  if (d < 550) return 'Timberline Pines';
  if (d < 1000) return 'Frost Ridge';
  if (d < 1600) return 'Avalanche Gorge';
  return 'Aurora Abyss';
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function linkPole(obj: T.Object3D, a: T.Vector3, b: T.Vector3, r: number) {
  const len = Math.max(0.001, a.distanceTo(b));
  obj.position.lerpVectors(a, b, 0.5);
  obj.scale.set(r, len, r);
  obj.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
}

type HazardKind = 'gate' | 'star' | 'cocoa' | 'pine' | 'rock' | 'log' | 'ice' | 'ramp';

interface Hazard {
  kind: HazardKind;
  x: number; // world X
  d: number; // mountain distance in meters
  radius: number;
  halfWidth?: number; // for logs/ramps/ice
  nearMissed?: boolean;
  object?: T.Object3D;
  cap?: T.Object3D;
  used?: boolean;
}

interface Chunk {
  index: number;
  startD: number;
  group: T.Group;
  terrain: T.Mesh;
  hazards: Hazard[];
  obstacleMeshes: T.Group;
  release?: () => void;
  forest: ReturnType<ReturnType<typeof buildNestPinePrototype>>;
}

export function createSkiingVenue(ctx: VenueContext): Venue {
  const root = new T.Group();
  root.name = 'EndlessAlpineSkiRun';
  const m = palette(ctx.world);
  const halo = ctx.world.pbr.warmHaloMap;
  const ridge = part(root);
  // Sink the mountain skirt beneath the falling trail and clear the horizon.
  ridge.scale.set(1.63, 1.3, 1.63);
  ridge.position.y = -39;
  mountains(ridge);
  const atmo = createNestVenueAtmosphere(root, false);
  const pines = buildNestPinePrototype(ctx.world);

  // -------------------------------------------------------------------------
  // 1. Summit trailhead and launch deck
  // -------------------------------------------------------------------------
  const summitAnchor = part(root);
  const chalet = part(summitAnchor);
  const deckW = 9.2;
  const backZ = 5.8;
  const frontZ = -0.2;
  const midZ = (backZ + frontZ) * 0.5;
  const deckD = backZ - frontZ;

  // Raised snowy timber terrace overlooking the alpine slope
  box(chalet, m.stone, 0, -0.32, midZ, deckW + 0.5, 0.72, deckD + 0.5, 0.08);
  box(chalet, m.oak, 0, 0.04, midZ, deckW, 0.1, deckD, 0.02);

  // Side terrace railings & vintage wooden ski rack beside the trailhead
  for (const s of [-1, 1]) {
    box(chalet, m.trim, s * (deckW / 2 - 0.12), 0.56, midZ, 0.16, 1.05, deckD);
    box(chalet, m.snow, s * (deckW / 2 - 0.12), 1.12, midZ, 0.24, 0.12, deckD, 0.04);
    box(chalet, m.trim, s * (deckW / 2 - 0.12), 1.75, backZ - 2.3, 0.2, 3.5, 0.2);
    lamp(chalet, m, s * 2.75, 2.55, frontZ - 0.2, 0.92);
    haze(chalet, halo, s * 2.75, 2.55, frontZ - 0.2, 2.8, 2.8, 0.7);
  }

  // Timber ski launch gate right at the edge of the terrace (clickable to start!)
  const startGate = part(summitAnchor, 0, 0, -1.6);
  for (const s of [-1, 1]) {
    box(startGate, m.trim, s * 2.8, 1.12, 0, 0.24, 4.26, 0.24);
    box(startGate, m.snow, s * 2.8, 3.32, 0, 0.34, 0.16, 0.34, 0.05);
  }
  box(startGate, m.oak, 0, 3.12, 0, 6.2, 0.26, 0.26);
  box(startGate, m.snow, 0, 3.32, 0, 6.3, 0.16, 0.32, 0.05);
  const gateSign = (title: string) =>
    makeCanvasTexture(640, 144, (c) => {
      c.fillStyle = '#1b354b';
      c.fillRect(0, 0, 640, 144);
      c.strokeStyle = '#e0b060';
      c.lineWidth = 6;
      c.strokeRect(8, 8, 624, 128);
      c.fillStyle = '#fff2ce';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '600 48px Fredoka, sans-serif';
      c.fillText(title, 320, 74, 580);
    }).tex;
  const soloSign = gateSign('ENDLESS ALPINE RUN');
  const raceSign = gateSign('NORTHSTAR  ·  450 m');
  const signMaterial = new T.MeshStandardMaterial({ map: soloSign, roughness: 0.74 });
  mesh(startGate, new T.PlaneGeometry(3.8, 0.85), signMaterial, 0, 3.12, 0.15);
  at(summitAnchor, new T.PointLight('#ffbb66', 18, 14, 1.5), 0, 3.2, 1.6);

  // Leaning wooden skis beside the launch gate
  for (const sx of [3.55, 3.75, 4.05, 4.25]) {
    const sk = box(chalet, sx < 3.9 ? m.red : m.pine, sx, 0.92, 1.2, 0.1, 1.82, 0.04, 0.012);
    sk.rotation.x = -0.18;
  }
  bake(chalet);

  // -------------------------------------------------------------------------
  // 2. Shared Procedural Materials & Obstacle Geometries for Infinite Chunks
  // -------------------------------------------------------------------------
  const snowNorm = cloneRepeatTexture(ctx.world.pbr.snow.normalMap, 4, 3);
  const snowSlopeMat = new T.MeshStandardMaterial({
    color: '#dbe8f8',
    normalMap: snowNorm,
    normalScale: new T.Vector2(0.32, 0.32),
    roughness: 0.85,
  });
  snowSlopeMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vSnowP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSnowP = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.fragmentShader =
      'varying vec3 vSnowP;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        float cord = sin(vSnowP.x * 16.0) * 0.012;
        float spark = fract(sin(dot(floor(vSnowP.xz * 26.0), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= (0.95 + cord);
        diffuseColor.rgb += step(0.992, spark) * 0.32;
        `,
      );
  };

  const rockGeos = [11, 29, 47].map((s) =>
    createSculptedRockGeometry({
      style: 'stratified',
      seed: s,
      scale: [1.05, 0.85, 1.0],
      cragginess: 0.52,
    }),
  );
  const rockMat = m.stone;
  const iceMat = new T.MeshStandardMaterial({
    color: '#76b9df',
    roughness: 0.12,
    metalness: 0.14,
    emissive: '#1e4b6d',
    emissiveIntensity: 0.35,
  });
  const rampMat = new T.MeshStandardMaterial({
    color: '#eaf4ff',
    normalMap: ctx.world.pbr.snow.normalMap,
    normalScale: new T.Vector2(0.2, 0.2),
    roughness: 0.82,
  });
  const logGeo = new T.CylinderGeometry(0.24, 0.28, 3.4, 10).rotateZ(PI / 2);

  const glow = new T.MeshBasicMaterial({ color: 0xffcf62 });
  const red = new T.MeshStandardMaterial({ color: 0xc92d27, emissive: 0x581409 });
  // Ramp wedge geometry
  const rampShape = new T.Shape();
  rampShape.moveTo(0, 0);
  rampShape.lineTo(3.6, 0);
  rampShape.lineTo(3.6, 0.78);
  rampShape.quadraticCurveTo(1.8, 0.12, 0, 0);
  const rampGeo = new T.ExtrudeGeometry(rampShape, { depth: 3.1, bevelEnabled: false });
  // The ramp lip must face downhill, at the collision plane.
  rampGeo.rotateY(PI / 2);
  rampGeo.translate(-1.55, 0, 1.8);
  const ramp = new T.Group();
  mesh(ramp, rampGeo, rampMat, 0, 0, 0);
  for (const side of [-1, 1]) {
    box(ramp, red, side * 1.47, 0.48, -1.78, 0.13, 0.87, 0.12);
    for (const z of [0.4, -0.53]) {
      const strip = box(ramp, glow, side * 0.43, z > 0 ? 0.24 : 0.43, z, 1.08, 0.042, 0.23, 0);
      strip.rotation.set(0.22, -side * 0.5, 0);
    }
  }
  bake(ramp);
  function launchRamp(parent: T.Group, x: number, y: number, d: number) {
    const wedge = at(parent, ramp.clone(), x, y, -d);
    wedge.rotation.x = -SLOPE_ANGLE;
    return wedge;
  }

  // -------------------------------------------------------------------------
  // 3. Infinite Ring-Buffered Mountain Chunk Builder
  // -------------------------------------------------------------------------
  const chunksGroup = part(root);
  const chunks: Chunk[] = [];

  function buildChunkGeometry(startD: number, existing: T.BufferGeometry): T.BufferGeometry {
    const segX = 24;
    const segZ = 10;
    const width = 76;
    const geo = existing.attributes.position
      ? existing
      : new T.PlaneGeometry(width, CHUNK_LEN, segX, segZ).rotateX(-PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const localX = width * ((i % (segX + 1)) / segX - 0.5);
      const d = startD + CHUNK_LEN * (1 - Math.floor(i / (segX + 1)) / segZ);
      const cx = trailCenter(d);
      const hw = trailHalfWidth(d);
      const worldX = cx + localX;
      const edge = Math.max(0, Math.abs(localX) - hw);
      // Natural rising alpine valley snowbanks on left & right of the groomed ski corridor
      const bank =
        edge > 0 ? Math.pow(edge * 0.24, 1.45) * 2.15 + sin(d * 0.14 + localX * 0.3) * 0.45 : 0;
      const slopeY = -d * SLOPE + rollerHeight(d) + bank;
      pos.setXYZ(i, worldX, slopeY, -d);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  // Share the baked gate and pickup geometry across the recycled mountain strips.
  const gate = new T.Group();
  for (const side of [-1, 1]) {
    const x = side * 2.84;
    box(gate, red, x, 1.35, 0, 0.116, 2.78, 0.116);
    for (let k = 0; k < 3; k++) box(gate, glow, x, 0.68 + k * 0.75, 0, 0.13, 0.18, 0.13);
    box(gate, red, x + side * 0.48, 2.29, 0, 0.88, 0.56, 0.08);
    box(gate, glow, x + side * 0.48, 2.05, 0.05, 0.88, 0.08, 0.04);
    puff(gate, glow, x, 2.78, 0, 0.15);
  }
  bake(gate);
  for (const side of [-1, 1]) haze(gate, halo, side * 2.84, 2.78, 0, 1.8, 1.8, 0.63);
  const mug = new T.Group(),
    star = new T.Group();
  const starShape = new T.Shape();
  for (let j = 0; j < 10; j++) {
    const r = j % 2 ? 0.195 : 0.408;
    starShape[j ? 'lineTo' : 'moveTo'](sin((j * PI) / 5) * r, cos((j * PI) / 5) * r);
  }
  starShape.closePath();
  mesh(
    star,
    new T.ExtrudeGeometry(starShape, {
      depth: 0.1,
      bevelSize: 0.02,
      bevelThickness: 0.025,
      bevelSegments: 1,
    }),
    glow,
    0,
    0,
    0,
  );
  haze(star, halo, 0, 0, 0.12, 1.4, 1.4, 0.62);
  mesh(mug, new T.CylinderGeometry(0.31, 0.25, 0.54, 12), red, 0, 0, 0);
  mesh(mug, new T.TorusGeometry(0.18, 0.06, 6, 14), m.snow, 0.31, 0.02, 0);
  mesh(mug, new T.TorusGeometry(0.3, 0.045, 6, 16), m.snow, 0, 0.27, 0).rotation.x = PI / 2;
  for (let j = 0; j < 4; j++)
    puff(mug, m.snow, 0.09 * sin(j * 2), 0.37 + j * 0.14, 0, 0.068 + j * 0.018);
  bake(mug);
  haze(mug, halo, 0, 0, 0, 2.3, 2.3, 0.66);
  const iceGeo = new T.CircleGeometry(2.35, 22).rotateX(-PI / 2);
  const snowball = mesh(root, new T.SphereGeometry(0.18, 10, 8), m.snow, 0, 0, 0);
  snowball.visible = false;

  const plaqueGeo = new T.PlaneGeometry(1.4, 0.54);
  const trailLamp = new T.Group();
  lamp(trailLamp, m, 0, 0, 0);
  bake(trailLamp);
  const haloPost = new T.Group();
  haze(haloPost, halo, 0, 0, 0, 2.6, 2.6, 0.62);
  function postLight(group: T.Group, x: number, y: number) {
    at(group, trailLamp.clone(), x, y, 0);
    at(group, haloPost.clone(), x, y, 0);
  }
  function populateChunk(chunk: Chunk, chunkIndex: number, finish = Infinity) {
    chunk.index = chunkIndex;
    const startD = chunkIndex * CHUNK_LEN;
    chunk.startD = startD;
    chunk.hazards = [];

    // Only the distance plaque owns unique GPU resources. Terrain buffers,
    // lamps, obstacles and pickup materials survive chunk recycling.
    chunk.release?.();
    chunk.release = undefined;
    chunk.terrain.geometry = buildChunkGeometry(startD, chunk.terrain.geometry);
    chunk.obstacleMeshes.clear();
    const g = chunk.obstacleMeshes;
    const midD = startD + CHUNK_LEN * 0.5;
    const hw = trailHalfWidth(midD);

    // 1. Dense snow-laden Nest pine walls framing both edges of the valley
    for (let s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const d =
          startD + (k + 0.5) * (CHUNK_LEN / 4) + (hash1(chunkIndex * 31 + k * 7 + s) - 0.5) * 3;
        const cx = trailCenter(d);
        const edgeOffset = trailHalfWidth(d) + 1.8 + hash1(chunkIndex * 17 + k * 13 + s * 5) * 11;
        const wx = cx + s * edgeOffset;
        const wy =
          -d * SLOPE +
          rollerHeight(d) +
          Math.pow((edgeOffset - trailHalfWidth(d)) * 0.24, 1.45) * 2.15;
        const sc = 0.8 + hash1(chunkIndex * 53 + k * 11 + s) * 0.72;
        chunk.forest.add(wx, wy - 0.15, -d, sc, hash1(chunkIndex * 19 + k) * PI * 2);
      }
    }

    // 2. Warm Village Lantern Posts along the early trail + Milestone Arches every ~96m!
    if (chunkIndex > 0 && chunkIndex < 10 && chunkIndex % 2 === 1) {
      const ld = startD + 10;
      const cx = trailCenter(ld);
      const ly = -ld * SLOPE + rollerHeight(ld);
      const lhw = trailHalfWidth(ld) + 0.5;
      for (const s of [-1, 1]) {
        const lp = part(g, cx + s * lhw, ly, -ld);
        box(lp, m.trim, 0, 1.35, 0, 0.16, 2.7, 0.16);
        box(lp, m.oak, -s * 0.3, 2.45, 0, 0.76, 0.12, 0.14);
        postLight(lp, -s * 0.56, 2.02);
      }
    }
    if (chunkIndex > 0 && chunkIndex % 4 === 0) {
      const md = startD + 4;
      const cx = trailCenter(md);
      const my = -md * SLOPE + rollerHeight(md);
      const mhw = trailHalfWidth(md) - 0.6;
      const milestoneMeters = Math.round(md);
      const arch = part(g, cx, my, -md);
      for (const s of [-1, 1]) {
        box(arch, m.trim, s * mhw, 1.9, 0, 0.24, 3.8, 0.24);
        box(arch, m.oak, s * (mhw - 0.45), 3.35, 0, 1.1, 0.14, 0.16);
        postLight(arch, s * (mhw - 0.85), 2.85);
      }
      // Small wooden distance plaque on the right post
      const { tex } = makeCanvasTexture(256, 96, (c) => {
        c.fillStyle = '#251a16';
        c.fillRect(0, 0, 256, 96);
        c.strokeStyle = '#e0b05e';
        c.lineWidth = 5;
        c.strokeRect(5, 5, 246, 86);
        c.fillStyle = '#ffeec6';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '700 44px Fredoka, sans-serif';
        c.fillText(`${milestoneMeters}m`, 128, 50);
      });
      const plaque = new T.MeshStandardMaterial({ map: tex, roughness: 0.72 });
      chunk.release = () => {
        plaque.dispose();
        tex.dispose();
      };
      mesh(arch, plaqueGeo, plaque, mhw - 0.9, 1.85, 0.16);
    }

    // Clear the launch and the finish apron. Keep the trees on the banks.
    if (startD < CHUNK_LEN || startD + CHUNK_LEN >= finish) return chunk.forest.commit();

    const lane = sin(chunkIndex * 1.15) * 2.35;
    const gateD = startD + 6;
    function marker(kind: 'gate' | 'star' | 'cocoa', prototype: T.Group, d: number, x: number) {
      const object = prototype.clone();
      object.position.set(x, -d * SLOPE + rollerHeight(d) + (kind === 'gate' ? 0 : 1.03), -d);
      g.add(object);
      chunk.hazards.push({ kind, x, d, object, radius: kind === 'gate' ? 2.84 : 1.08 });
    }
    marker('gate', gate, gateD, trailCenter(gateD) + lane);
    const jumpChunk = chunkIndex % 5 === 3;
    if (jumpChunk) {
      const d = startD + 12,
        x = trailCenter(d) + lane;
      const wedge = launchRamp(g, x, -d * SLOPE + rollerHeight(d), d);
      wedge.scale.x = 1.44;
      chunk.hazards.push({ kind: 'ramp', x, d, radius: 2.24, halfWidth: 2.24 });
    }
    const cocoa = chunkIndex % 5 === 4;
    const pickupOffset = cocoa ? -3.3 : sin(chunkIndex * 1.15 + 0.42) * 3.7;
    marker(
      cocoa ? 'cocoa' : 'star',
      cocoa ? mug : star,
      startD + 17,
      trailCenter(startD + 17) + pickupOffset,
    );

    // 3. Escalating Interior Hazards & Natural Mountain Features
    const difficulty = clamp((midD - 24) / 1400, 0, 1.4);
    const hazardCount = Math.floor(lerp(2, 7.5, clamp(difficulty, 0, 1.2)));

    // Keep at least one guaranteed clean navigable lane through each chunk so it's ALWAYS fair & skill-based!
    const safeLaneOffset = (hash1(chunkIndex * 73 + 9) - 0.5) * (hw * 1.15);

    for (let h = 0; h < hazardCount; h++) {
      const seedBase = chunkIndex * 97 + h * 29;
      const d = startD + 2.5 + hash1(seedBase + 1) * (CHUNK_LEN - 5);
      const cx = trailCenter(d);
      const localHw = trailHalfWidth(d) - 1.3;
      let offset = (hash1(seedBase + 2) * 2 - 1) * localHw;

      // Ensure fair navigable gap around safe lane!
      if (Math.abs(offset - safeLaneOffset) < 2.65) {
        offset = safeLaneOffset + (offset >= safeLaneOffset ? 2.85 : -2.85);
        if (Math.abs(offset) > localHw) continue;
      }

      if (
        Math.abs(offset - lane) < (jumpChunk ? 3.25 : 1.95) ||
        (Math.abs(d - startD - 17) < 2.8 && Math.abs(offset - pickupOffset) < 2.2)
      )
        continue;
      const wx = cx + offset;
      const wy = -d * SLOPE + rollerHeight(d);
      const roll = hash1(seedBase + 3);

      // Unlock richer terrain features as player descends deeper!
      if (d > 420 && roll < 0.14) {
        // Glazed blue ice patch (slippery lateral grip!)
        const patch = mesh(g, iceGeo, iceMat, wx, wy + 0.04, -d);
        patch.rotation.x = SLOPE_ANGLE;
        patch.scale.set(1.1, 1, 1.45);
        chunk.hazards.push({ kind: 'ice', x: wx, d, radius: 2.4 });
      } else if (d > 85 && roll >= 0.14 && roll < 0.27) {
        // Natural snow mogul ramp (launches you cleanly into airtime!)
        launchRamp(g, wx, wy, d);
        chunk.hazards.push({ kind: 'ramp', x: wx, d, radius: 1.85, halfWidth: 1.55 });
      } else if (d > 160 && roll >= 0.27 && roll < 0.43) {
        // Fallen snow-covered pine log (jumpable with Space!)
        const logGroup = part(g, wx, wy + 0.22, -d);
        logGroup.rotation.x = SLOPE_ANGLE;
        mesh(logGroup, logGeo, m.oak, 0, 0, 0);
        puff(logGroup, m.snow, 0, 0.2, 0, 1.45, 0.09, 0.18);
        chunk.hazards.push({
          kind: 'log',
          object: logGroup,
          x: wx,
          d,
          radius: 0.55,
          halfWidth: 1.65,
        });
      } else if (d > 110 && roll >= 0.43 && roll < 0.63) {
        // Sculpted alpine boulder with snow cap
        const rScale = 0.85 + hash1(seedBase + 4) * 0.65;
        const rock = mesh(g, rockGeos[h % rockGeos.length], rockMat, wx, wy + 0.35 * rScale, -d);
        rock.scale.setScalar(rScale);
        rock.rotation.y = hash1(seedBase + 5) * PI * 2;
        const cap = mesh(g, rockGeos[h % rockGeos.length], m.snow, wx, wy + 0.65 * rScale, -d);
        cap.scale.set(rScale * 0.88, rScale * 0.32, rScale * 0.88);
        cap.rotation.y = rock.rotation.y;
        chunk.hazards.push({ kind: 'rock', object: rock, cap, x: wx, d, radius: 0.88 * rScale });
      } else {
        // Snow-laden alpine pine tree right on the slope
        const sc = 0.68 + hash1(seedBase + 6) * 0.58;
        chunk.forest.add(wx, wy - 0.15, -d, sc, hash1(seedBase + 7) * PI * 2);
        chunk.hazards.push({ kind: 'pine', x: wx, d, radius: 0.68 * sc + 0.22 });
      }
    }
    chunk.forest.commit();
  }

  for (let i = 0; i < NUM_CHUNKS; i++) {
    const group = part(chunksGroup);
    const terrain = new T.Mesh(new T.BufferGeometry(), snowSlopeMat);
    terrain.receiveShadow = true;
    const obstacleMeshes = part(group);
    group.add(terrain);
    const chunk: Chunk = {
      index: i,
      startD: i * CHUNK_LEN,
      group,
      terrain,
      hazards: [],
      obstacleMeshes,
      forest: pines(group, 18),
    };
    populateChunk(chunk, i);
    chunks.push(chunk);
  }

  // -------------------------------------------------------------------------
  // 4. Handcrafted Wooden Skis, Poles, Rooster-Tail Spray & Carved Ski Tracks
  // -------------------------------------------------------------------------
  const skis = part(root);
  const skiWoodMat = new T.MeshStandardMaterial({ color: '#9c2c38', roughness: 0.36 });
  const skiTipMat = new T.MeshStandardMaterial({
    color: '#e6b152',
    roughness: 0.42,
    metalness: 0.3,
  });
  const poles = [-1, 1].map((s) => {
    box(skis, skiWoodMat, s * 0.15, 0.035, 0, 0.13, 0.055, 1.78, 0.015);
    box(skis, skiTipMat, s * 0.15, 0.048, -0.68, 0.136, 0.058, 0.14, 0.012);
    const tip = box(skis, skiWoodMat, s * 0.15, 0.085, -0.95, 0.125, 0.05, 0.22, 0.012);
    tip.rotation.x = 0.52;
    box(skis, m.trim, s * 0.15, 0.085, 0, 0.14, 0.06, 0.32, 0.01);
    const pole = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6), m.cedar);
    root.add(pole);
    return pole;
  });
  skis.visible = false;
  poles.forEach((pl) => (pl.visible = false));

  // Carved dual ski tracks ribbon (ring buffer of world-space points relative to skier)
  const TRACK_SAMPLES = 44;
  const trackHistory: Array<{ x: number; d: number; y: number; air: boolean }> = [];
  const trackGeoL = new T.BufferGeometry();
  const trackGeoR = new T.BufferGeometry();
  const trackPosL = new Float32Array(TRACK_SAMPLES * 3);
  const trackPosR = new Float32Array(TRACK_SAMPLES * 3);
  trackGeoL.setAttribute('position', new T.BufferAttribute(trackPosL, 3));
  trackGeoR.setAttribute('position', new T.BufferAttribute(trackPosR, 3));
  const trackMat = new T.LineBasicMaterial({ color: '#8ba8cc', transparent: true, opacity: 0.58 });
  const trackLineL = new T.Line(trackGeoL, trackMat);
  const trackLineR = new T.Line(trackGeoR, trackMat.clone());
  trackLineL.frustumCulled = trackLineR.frustumCulled = false;
  root.add(trackLineL, trackLineR);

  // Rooster-tail carving snow spray particles
  const sprayCount = 120;
  const sprayPos = new Float32Array(sprayCount * 3);
  const sprayGeo = new T.BufferGeometry();
  sprayGeo.setAttribute('position', new T.BufferAttribute(sprayPos, 3));
  const sprayPoints = new T.Points(
    sprayGeo,
    new T.PointsMaterial({
      map: createSoftDiscTexture(),
      color: 0xf4f9ff,
      transparent: true,
      opacity: 0.78,
      size: 0.36,
      depthWrite: false,
    }),
  );
  sprayPoints.frustumCulled = false;
  sprayPoints.visible = false;
  root.add(sprayPoints);

  // -------------------------------------------------------------------------
  // 5. Responsive Skiing Physics & Endless Run State
  // -------------------------------------------------------------------------
  let mode: 'roam' | 'ski' | 'crashed' = 'roam';

  let distance = 0; // total meters traveled down the endless mountain!
  let skiX = 0;
  let skiVx = 0;
  let skiSpeed = 14;
  let jumpY = 0;
  let jumpVy = 0;
  let steerSmoothed = 0;
  let camRoll = 0;
  let tucking = false;
  let onIce = false;
  let crashTimer = 0;
  let crashYaw = 0;
  let glideAudioTimer = 0;
  let lastZone = 'Lantern Trail';
  let lastMilestone = 0;
  let nextChunkIndex = NUM_CHUNKS;

  const match = ctx.matches;
  const finishGate = part(chunksGroup);
  finishGate.visible = false;
  const { tex: finishSign } = makeCanvasTexture(768, 128, (c) => {
    c.fillStyle = '#173850';
    c.fillRect(0, 0, 768, 128);
    c.fillStyle = '#ffdc8a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 76px Fredoka, sans-serif';
    c.fillText('FINISH', 384, 64);
    for (const x of [0, 640])
      for (let i = 0; i < 16; i++) {
        c.fillStyle = (i + Math.floor(i / 4)) % 2 ? '#fff5d9' : '#b92f43';
        c.fillRect(x + (i % 4) * 32, Math.floor(i / 4) * 32, 32, 32);
      }
  });
  mesh(
    finishGate,
    new T.PlaneGeometry(9, 1.5),
    new T.MeshBasicMaterial({ map: finishSign }),
    0,
    4.3,
    0.21,
  );
  const reverseSign = finishGate.children[0].clone();
  reverseSign.position.z = -0.21;
  reverseSign.rotation.y = PI;
  finishGate.add(reverseSign);
  for (const side of [-1, 1]) {
    box(finishGate, m.trim, side * 10, 1.95, 0, 0.32, 5.2, 0.32);
    lamp(finishGate, m, side * 10, 4.9, 0, 1.2);
    haze(finishGate, halo, side * 10, 4.9, 0, 3, 3, 0.85);
    for (let i = 0; i < 6; i++) {
      box(finishGate, i % 2 ? m.red : m.snow, side * (5 + i * 0.88), 4.25, 0, 0.89, 0.74, 0.16);
    }
  }
  box(finishGate, m.trim, 0, 4.65, 0, 20.4, 0.34, 0.28);
  box(finishGate, m.snow, 0, 4.89, 0, 20.7, 0.18, 0.42, 0.05);
  box(finishGate, m.red, 0, 0.065, 0, 20, 0.032, 0.38).rotation.x = -SLOPE_ANGLE;

  const rivals = Array.from({ length: 3 }, () => {
    const gear = part(root);
    const runners = skis.clone();
    const sticks = poles.map((p) => p.clone());
    gear.add(runners, ...sticks);
    runners.visible = true;
    sticks.forEach((p) => (p.visible = true));
    gear.visible = false;
    return { gear, runners, sticks, x: 0, d: 0, y: 0, steer: 0 };
  });
  let hearts = 3,
    grace = 0,
    flow = 0,
    charge = 0,
    boost = 0,
    bonus = 0,
    drafting = false;
  let trick = '',
    trickDuration = 0,
    trickTime = 0,
    spin = 0,
    flip = 0;
  let tossTime = 0;
  const snowStart = V(),
    snowEnd = V();
  function startTrick(code: string) {
    if (trick || jumpY < 0.15 || mode !== 'ski') return;
    const airLeft = (jumpVy + Math.sqrt(jumpVy ** 2 + 43 * jumpY)) / 21.5;
    if (airLeft < 0.34) return;
    trick = code;
    landed = false;
    trickDuration = Math.min(0.72, airLeft * 0.92);
    trickTime = 0;
    ctx.audio.cue('rush');
  }
  function overdrive() {
    if (mode !== 'ski' || charge < 1 || boost > 0) return;
    charge = 0;
    boost = 3.5;
    ctx.note('Aurora overdrive!', 'mint');
    ctx.audio.cue('rush');
  }
  function smash(hz: Hazard) {
    hz.used = true;
    if (hz.object) hz.object.visible = false;
    if (hz.cap) hz.cap.visible = false;
    ctx.audio.cue('pinHit');
    ctx.burst(V(skiX, 0.8, 0), 0xbffbff, 82);
  }
  // Time the first 450 m of each endless run, including falls. A lantern
  // repeats the fastest line at 10 Hz, interpolated on the render clock.
  const paceKey = 'nest_ski_450_v1';
  type Trace = { time: number; line: number[][] };
  let best: Trace | undefined;
  try {
    const saved = JSON.parse(localStorage.getItem(paceKey) || 'null');
    if (
      Number.isFinite(saved?.time) &&
      Array.isArray(saved.line) &&
      saved.line.length > 1 &&
      saved.line.every(
        (p: unknown) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite),
      )
    )
      best = saved;
  } catch {}
  const pacer = part(chunksGroup);
  lamp(pacer, m, 0, 0, 0, 1.2);
  haze(pacer, halo, 0, 0, 0, 2.6, 2.6, 0.92);
  const sign = makeCanvasTexture(256, 64, (c) => {
    c.fillStyle = '#10324b';
    c.beginPath();
    c.roundRect(2, 2, 252, 60, 30);
    c.fill();
    c.fillStyle = '#ffdb72';
    c.font = '600 36px Fredoka';
    c.textAlign = 'center';
    c.fillText('Best pace', 128, 44);
  });
  mesh(
    pacer,
    new T.PlaneGeometry(2.2, 0.55),
    new T.MeshBasicMaterial({ map: sign.tex, transparent: true }),
    0,
    0.94,
    0,
  );
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let split = 0,
    runTime = 0,
    delta = 0,
    samples: number[][] = [],
    landed = false;
  function pace() {
    if (match.playing || split) return;
    if (runTime * 10 >= samples.length) samples.push([skiX, distance, jumpY]);
    if (best) {
      const f = Math.min(runTime * 10, best.line.length - 1),
        i = Math.floor(f);
      const a = best.line[i],
        b = best.line[Math.min(i + 1, best.line.length - 1)];
      const d = lerp(a[1], b[1], f - i);
      delta = distance - d;
      pacer.visible = delta < -1.5 && delta > -95 && !reduced.matches;
      pacer.position.set(
        lerp(a[0], b[0], f - i),
        -d * SLOPE + rollerHeight(d) + 1.1 + lerp(a[2], b[2], f - i),
        -d,
      );
    }
    if (distance < 450) return;
    split = runTime - (distance - 450) / skiSpeed;
    pacer.visible = false;
    const award = record('Skiing', 450);
    const faster = !best || split < best.time;
    if (faster) {
      samples.push([skiX, 450, jumpY]);
      best = { time: split, line: samples };
      try {
        localStorage.setItem(paceKey, JSON.stringify(best));
      } catch {}
    }
    ctx.note(
      (faster ? 'New best! ' : '450 m · ') + split.toFixed(2) + ' s' + (award ? ' · ★' : ''),
      'gold',
    );
    ctx.audio.cue('win');
    ctx.burst(V(skiX, 1, 0), 0xffd065, 66);
  }
  let crossed = false;
  function hideRace() {
    finishGate.visible = false;
    signMaterial.map = soloSign;
    for (const { gear } of rivals) gear.visible = false;
  }
  function grid(index: number) {
    return (index - ((match.table?.entries.length ?? 1) - 1) / 2) * 1.32;
  }
  // Actor.step normally raises only the model. Move the jump to the root
  // before pitching the rig, so the boots and bindings share one pivot.
  function airborneRig(rider: Actor, height: number, angle: number) {
    rider.root.position.y += height;
    rider.model.position.y -= height;
    rider.root.position.z -= 0.68 * sin(angle);
  }
  function showRacers(dt: number) {
    const table = match.table!;
    drafting = false;
    const toss = match.takeToss();
    let i = 0;
    for (const [id, rider] of match.guests) {
      const slot = table.entries.findIndex((e) => e.id === id);
      const entry = table.entries[slot];
      const r = rivals[i++];
      const sample = match.samples.get(id);
      const [d, x, y, steer, speed, fallen, turnSpin = 0, turnFlip = 0, boosted = 0] =
        sample?.data ?? [0, grid(slot), 0, 0, 14, 0];
      const age = match.time - ((sample?.at ?? table.start) - table.start) / 1000;
      const predicted = entry.done
        ? table.length
        : Math.min(table.length, d + (fallen ? 0 : speed) * clamp(age, 0, 0.18));
      const blend = 1 - Math.exp(-dt * 22);
      r.d = lerp(r.d, predicted, blend);
      r.x = lerp(r.x, x, blend);
      r.y = lerp(r.y, y, blend);
      r.steer = lerp(r.steer, steer, blend);
      const gap = r.d - distance;
      if (
        !entry.left &&
        !entry.done &&
        !fallen &&
        gap > 0.8 &&
        gap < 11 &&
        Math.abs(skiX - r.x) < 1.8
      )
        drafting = true;
      if (toss?.from === id) snowStart.set(r.x, 1.18 + r.y - gap * SLOPE, -gap);
      if (toss?.to === id) snowEnd.set(r.x, 1.18 + r.y - gap * SLOPE, -gap);
      const visible =
        !entry.left &&
        gap > (crossed ? -85 : -7) &&
        gap < 88 &&
        (Math.abs(gap) > 0.72 || Math.abs(skiX - r.x) > 0.52);
      rider.setVisible(visible);
      r.gear.visible = visible;
      if (!visible) continue;
      const ground = -gap * SLOPE + rollerHeight(r.d) - rollerHeight(distance);
      const turn = -r.steer * 0.44 + turnSpin;
      const lift = 0.68 * (1 - cos(turnFlip));
      if (boosted && r.y < 0.1 && Math.floor(match.time * 9) !== Math.floor((match.time - dt) * 9))
        ctx.burst(V(r.x, ground + 0.15, -gap), 0x81edff, 6);
      rider.play(fallen ? 'Sit' : 'Idle');
      rider.step(dt, r.x, -gap, PI + turn, r.y + lift, true, ground + 0.12);
      airborneRig(rider, r.y + lift, turnFlip);
      rider.root.rotation.order = 'YXZ';
      rider.root.rotation.x = fallen ? -0.35 : -SLOPE_ANGLE - turnFlip;
      rider.root.rotation.z = -r.steer * 0.32;
      const pose = rider.pose;
      if (!fallen) {
        const tuck = clamp(speed * 0.007, 0.11, 0.28);
        pose.crouch(tuck);
        pose.tilt('Chest', tuck * 2.2, 0, -r.steer * 0.25);
        pose.tilt('Head', -tuck * 1.4);
      }
      r.runners.position.set(r.x, ground + 0.02 + r.y + lift, rider.root.position.z);
      r.runners.rotation.set(
        r.y > 0.12 ? 0.15 + turnFlip : -SLOPE_ANGLE,
        turn,
        -r.steer * 0.26,
        'YXZ',
      );
      r.sticks.forEach((stick, k) => {
        const side = k ? 1 : -1;
        pose.reach(side, pose.point(0.36 * side, 0.54, 0.26), 1);
        linkPole(stick, pose.palm(side), pose.point(side * 0.5, -0.05, -0.56), 0.014);
      });
      rider.showName(ctx.player.root.position, ctx.camera, 7);
    }
    if (toss) {
      if (toss.from === match.self?.id) snowStart.set(skiX, 1.3 + jumpY, 0);
      if (toss.to === match.self?.id) snowEnd.set(skiX, 1.3 + jumpY, 0);
      tossTime = 0.38;
    }
    if (tossTime > 0) {
      tossTime = Math.max(0, tossTime - dt);
      const u = 1 - tossTime / 0.38;
      snowball.visible = tossTime > 0;
      snowball.position.lerpVectors(snowStart, snowEnd, u);
      snowball.position.y += sin(u * PI) * 1.5;
      if (!tossTime) {
        ctx.burst(snowEnd, 0xe4fbff, 64);
        ctx.audio.cue('step');
      }
    }
  }

  function resetWorldToSummit() {
    hideRace();
    runTime = split = delta = 0;
    samples = [];
    pacer.visible = landed = false;
    grace = flow = charge = boost = bonus = spin = flip = tossTime = 0;
    hearts = 3;
    trick = '';
    drafting = snowball.visible = false;
    crossed = false;
    summitAnchor.visible = true;
    distance = 0;
    skiX = 0;
    skiVx = 0;
    skiSpeed = 14;
    jumpY = 0;
    jumpVy = 0;
    steerSmoothed = 0;
    camRoll = 0;
    tucking = false;
    onIce = false;
    crashTimer = 0;
    lastZone = 'Lantern Trail';
    lastMilestone = 0;
    trackHistory.length = 0;
    nextChunkIndex = NUM_CHUNKS;

    // Repopulate chunks 0..NUM_CHUNKS-1 fresh from the summit
    for (let i = 0; i < NUM_CHUNKS; i++) {
      if (chunks[i].index !== i) populateChunk(chunks[i], i);
      else
        for (const hazard of chunks[i].hazards) {
          hazard.used = hazard.nearMissed = false;
          if (hazard.object) hazard.object.visible = true;
          if (hazard.cap) hazard.cap.visible = true;
        }
    }
    summitAnchor.position.set(0, 0, 0);
    chunksGroup.position.set(0, 0, 0);
  }

  function startActivity() {
    resetWorldToSummit();
    mode = 'ski';
    skis.visible = true;
    poles.forEach((pl) => (pl.visible = true));
    trackLineL.visible = trackLineR.visible = true;
    if (!match.staging) ctx.audio.cue('bell');
    if (!match.playing) {
      finishGate.visible = true;
      finishGate.position.set(trailCenter(450), -450 * SLOPE + rollerHeight(450), -450);
      ctx.note(best ? 'Chase your lantern!' : 'First split at 450 m', 'gold');
    }
    if (match.playing) {
      const table = match.table!;
      skiX = grid(table.entries.indexOf(match.self!));
      let i = 0;
      for (const [id] of match.guests) {
        const r = rivals[i++];
        r.d = r.y = r.steer = 0;
        r.x = grid(table.entries.findIndex((e) => e.id === id));
      }
      finishGate.visible = true;
      signMaterial.map = raceSign;
      const d = table.length;
      finishGate.position.set(trailCenter(d), -d * SLOPE + rollerHeight(d), -d);
      if (!match.staging) ctx.note('Go! · 450 m', 'mint');
    }
  }

  function stepBack() {
    if (mode === 'roam') return;
    mode = 'roam';
    resetWorldToSummit();
    skis.visible = false;
    poles.forEach((pl) => (pl.visible = false));
    sprayPoints.visible = false;
    trackLineL.visible = trackLineR.visible = false;
    const a = ctx.player;
    a.root.rotation.set(0, 0, 0);
    ctx.hud({ badge: '', primary: '', secondary: '', showJump: false });
  }

  function enter(player: Actor) {
    mode = 'roam';
    resetWorldToSummit();
    skis.visible = false;
    poles.forEach((pl) => (pl.visible = false));
    sprayPoints.visible = false;
    trackLineL.visible = trackLineR.visible = false;
    player.root.rotation.set(0, 0, 0);
    player.floorHeight = 0.08;
    player.play('Idle');
  }

  function leave() {
    mode = 'roam';
    skis.visible = false;
    poles.forEach((pl) => (pl.visible = false));
    sprayPoints.visible = false;
    ctx.player.root.rotation.set(0, 0, 0);
  }

  function triggerJump() {
    if (jumpY > 0.05) {
      if (trick && jumpVy < 0 && jumpY < 1.35) landed = true;
      else startTrick('Space');
      return;
    }
    if (mode !== 'ski') return;
    jumpVy = 6.9;
    ctx.audio.cue('jump');
    ctx.burst(V(skiX, 0.12, 0), 0xe6f3ff, 20);
  }

  function triggerWipeout(reason: string) {
    if (mode !== 'ski' || grace > 0) return;
    if (!match.playing) hearts--;
    trick = '';
    spin = flip = boost = flow = 0;
    mode = 'crashed';
    poles.forEach((p) => (p.visible = false));
    crashTimer = 0;
    crashYaw = steerSmoothed * 1.4;
    ctx.audio.cue('pinHit');
    ctx.burst(V(skiX, jumpY + 0.45, 0), 0xeef7ff, 95);
    ctx.note(reason, 'rose');
  }

  const touch = matchMedia('(pointer:coarse)').matches;
  const skiHint = touch
    ? 'Drag to steer · Jump over logs'
    : 'A/D steer · W tuck · S brake · Space jump';

  return {
    sport: 'Skiing',
    title: 'Alpine Ski Run',
    root,
    enter,
    leave,
    isPlaying: () => mode !== 'roam',
    stepBack,
    startActivity,
    press() {
      if (mode === 'ski') tucking = true;
    },
    release() {
      tucking = false;
    },
    jump: triggerJump,
    key(code) {
      if (code === 'KeyT' && match.playing) match.toss();
      if (code.startsWith('Shift')) overdrive();
      if (code === 'KeyA' || code === 'KeyD') startTrick(code);
    },
    onClickWorld(raycaster: T.Raycaster) {
      if (mode === 'roam' && raycaster.intersectObject(startGate, true).length > 0) return 'start';
      return null;
    },
    update(dt: number, elapsed: number, input: VenueInput) {
      const a = ctx.player;
      const intensity = mode === 'ski' ? clamp(distance / 900, 0.3, 2.2) : 0.45;
      atmo.update(elapsed, ctx.camera, sin(elapsed * 0.35) * intensity, intensity);

      if (mode === 'roam') return;
      // ---------------------------------------------------------------------
      // Endless Alpine Descent & Wipeout States
      // ---------------------------------------------------------------------
      const shiftY = distance * SLOPE - rollerHeight(distance);
      summitAnchor.position.set(0, shiftY, distance);
      chunksGroup.position.set(0, shiftY, distance);
      summitAnchor.visible = distance < 75;
      if (!match.playing) {
        runTime += dt;
        finishGate.visible = distance > 240 && distance < 466;
      }

      if (match.playing) {
        showRacers(dt);
        if (crossed) {
          // Watch the remaining racers approach from the other side of the finish.
          const x = finishGate.position.x;
          a.play('Cheer');
          a.step(dt, skiX, 0, PI, 0, true, 0.12);
          a.root.rotation.set(-SLOPE_ANGLE, PI, 0, 'YXZ');
          skis.position.set(skiX, 0.02, 0);
          skis.rotation.set(-SLOPE_ANGLE, 0, 0);
          poles.forEach((p) => (p.visible = false));
          const portrait = ctx.camera.aspect < 0.85;
          const center = portrait ? lerp(x, skiX, 0.43) : x;
          const back = portrait
            ? Math.max(20, 11.8 / ctx.camera.aspect)
            : Math.max(14, 20 / ctx.camera.aspect);
          ctx.view(V(center, 1.85, -back), V(center, 2.28, 1.5), portrait ? 68 : 58);
          return;
        }
        match.sample([
          distance,
          skiX,
          jumpY,
          steerSmoothed,
          skiSpeed,
          Number(mode === 'crashed'),
          spin,
          flip,
          Number(boost > 0),
        ]);
      }
      if (mode === 'crashed') {
        crashTimer += dt;
        a.play('Sit');
        a.step(dt, skiX, 0, PI + crashYaw, 0, true, 0.04);
        a.root.rotation.order = 'YXZ';
        a.root.rotation.x = -0.35;
        skis.position.set(skiX + 0.5, 0.08, -0.6);
        skis.rotation.set(SLOPE_ANGLE, crashYaw + 0.8, 0.35);
        sprayPoints.visible = false;

        ctx.view(V(skiX + 1.4, 2.4, 5.2), V(skiX, 0.5, -1.5), ctx.camera.aspect < 0.85 ? 58 : 48);
        ctx.hud({
          badge: match.playing ? 'Race' : '♥'.repeat(hearts) || 'Out of warmth',
          primary: Math.round(distance) + ' m',
        });
        if (crashTimer > 0.68) {
          if (match.playing || hearts > 0) {
            // Get back up in place and allow a short stretch to clear the hazard.
            mode = 'ski';
            poles.forEach((p) => (p.visible = true));
            grace = match.playing ? 0.88 : 2.5;
            skiX = lerp(skiX, trailCenter(distance), 0.4);
            skiVx = jumpY = jumpVy = 0;
            skiSpeed = 9.5;
            ctx.note('Back on your skis!', 'mint');
            return;
          }
          const finalDist = Math.round(distance);
          mode = 'roam';
          skis.visible = false;
          poles.forEach((pl) => (pl.visible = false));
          a.root.rotation.set(0, 0, 0);
          ctx.finish(
            finalDist + bonus,
            (finalDist + bonus).toLocaleString() + ' points',
            zoneName(finalDist) +
              ' · ' +
              finalDist +
              ' m · +' +
              bonus +
              ' bonus' +
              (split ? ' · 450 m in ' + split.toFixed(2) + ' s' : ''),
            Math.floor(distance),
          );
        }
        return;
      }

      // 1. Crisp, Responsive Steering Input (Left = -X screen-left, Right = +X screen-right!)
      grace = Math.max(0, grace - dt);
      boost = Math.max(0, boost - dt);
      const rawSteer = input.pointer
        ? clamp(input.pointer.x * 1.85, -1, 1)
        : clamp(input.axes.x, -1, 1);
      const rawAccel = input.pointer ? clamp(input.pointer.y, -1, 1) : clamp(-input.axes.y, -1, 1);
      const isTuck = tucking || rawAccel > 0.32;
      const isBrake = !isTuck && rawAccel < -0.32;

      const airborne = jumpY > 0.04;
      const grip = airborne ? 2.2 : onIce ? 3.4 : isBrake ? 14.5 : 11.8;
      steerSmoothed += (rawSteer - steerSmoothed) * (1 - Math.exp(-dt * grip));

      // 2. Relentless Escalating Speed Curve (gets steadily faster & harder forever!)
      const baseCruise = 14.8 + Math.min(24.0, Math.pow(distance / 85, 0.78) * 3.15);
      const carveDrag = Math.abs(steerSmoothed) * (onIce ? 0.5 : 1.6);
      const targetSpeed = clamp(
        baseCruise * (isTuck ? 1.26 : isBrake ? 0.68 : 1.0) -
          carveDrag +
          (boost > 0 ? 16 : 0) +
          (drafting ? 3.8 : 0),
        9.5,
        46.0,
      );
      skiSpeed += (targetSpeed - skiSpeed) * (1 - Math.exp(-dt * (isBrake ? 4.2 : 2.1)));

      // Crisp lateral carving velocity scales with speed so tight high-speed slaloms stay super responsive!
      const maxLateralSpeed = (10.5 + skiSpeed * 0.34) * (isBrake ? 1.15 : 1.0);
      const targetVx = steerSmoothed * maxLateralSpeed;
      skiVx += (targetVx - skiVx) * (1 - Math.exp(-dt * grip));

      skiX += skiVx * dt;
      const beforeStep = distance;
      distance += skiSpeed * dt;
      if (!match.playing && beforeStep < 250 && distance >= 250) ctx.checkpoint('Skiing', 250);
      pace();
      if (match.playing && distance >= match.table!.length) {
        crossed = true;
        distance = match.table!.length;
        sprayPoints.visible = false;
        match.report({});
        ctx.hud({ badge: 'Finish', primary: distance + ' m' });
        ctx.note('Finished!');
        ctx.audio.cue('win');
        ctx.burst(V(skiX, 1, 0), 0xffcb77, 92);
        return;
      }

      // Vertical jump & gravity physics
      if (jumpY > 0 || jumpVy > 0) {
        jumpY += jumpVy * dt;
        jumpVy -= 21.5 * dt;
        if (jumpY <= 0) {
          jumpY = 0;
          jumpVy = 0;
          if (trick && trickTime + dt >= trickDuration) {
            bonus += landed ? 400 : 250;
            skiSpeed = Math.min(46, skiSpeed + (landed ? 11 : 7));
            if (landed) charge = Math.min(1, charge + 0.34);
            ctx.note(
              landed
                ? 'Clean landing! +400'
                : (trick === 'Space' ? 'Alpine backflip!' : '360 spin!') + ' +250',
              'gold',
            );
            ctx.audio.cue('cheer');
          }
          trick = '';
          spin = flip = 0;
          ctx.audio.cue('step');
          ctx.burst(V(skiX, 0.08, 0), 0xeef7ff, 62);
        }
      }

      // Soft natural snowbank push-back at the deep pine forest edge (don't clip through forest walls)
      const cx = trailCenter(distance);
      const hw = trailHalfWidth(distance);
      const relX = skiX - cx;
      const bankLimit = hw + 0.65;
      if (Math.abs(relX) > bankLimit) {
        skiX = cx + Math.sign(relX) * bankLimit;
        skiVx *= -0.25;
        skiSpeed *= 0.88;
        if (grace <= 0 && !match.playing) {
          triggerWipeout('Snowbank!');
          return;
        }
      }

      // 3. Recycle chunks that have passed behind the skier!
      for (const ch of chunks) {
        // Keep the last stretch of the course for the uphill finish camera.
        const finish = match.playing ? match.table!.length : Infinity;
        if (ch.startD + CHUNK_LEN < distance - 18 && nextChunkIndex * CHUNK_LEN < finish + 60) {
          populateChunk(ch, nextChunkIndex++, finish);
        }
      }

      // 4. Hazard Collisions, Ice Patches, Mogul Ramps & Near-Miss Thrill!
      onIce = false;
      let rampLift = 0;
      for (const ch of chunks) {
        if (ch.startD > distance + 8 || ch.startD + CHUNK_LEN < distance - 8) continue;
        for (const hz of ch.hazards) {
          const dz = hz.d - distance;
          // Lower the flags behind the skier so they never cross the chase camera.
          if (hz.kind === 'gate' && dz <= 0) hz.object!.scale.y = Math.max(0.001, 1 + dz / 2.5);
          if (hz.used) continue;
          if (hz.kind === 'star' || hz.kind === 'cocoa')
            hz.object!.rotation.y = 0.64 * sin(elapsed * 4 + hz.d);
          if (Math.abs(dz) > 3.2) continue;
          const dx = skiX - hz.x;
          if (hz.kind === 'gate') {
            if (dz > 0) continue;
            hz.used = true;
            if (Math.abs(dx) < hz.radius) {
              flow = Math.min(5, flow + 1);
              bonus += 25 * flow;
              charge = Math.min(1, charge + 0.34);
              ctx.audio.cue('bell');
              ctx.note('Flow ×' + flow + '  +' + 25 * flow, 'gold');
            } else flow = 0;
            continue;
          }
          if (hz.kind === 'star' || hz.kind === 'cocoa') {
            if (Math.hypot(dx, dz) < hz.radius && jumpY < 1.65) {
              hz.used = true;
              hz.object!.visible = false;
              if (hz.kind === 'cocoa' && hearts < 3) {
                hearts++;
                ctx.note('Warm cocoa! +1 ♥', 'rose');
              } else bonus += 35;
              ctx.burst(V(skiX, 0.94, 0), 0xffd978, 23);
              ctx.audio.cue('gift');
            }
            continue;
          }
          if (grace > 0 && hz.kind !== 'ramp' && boost <= 0) continue;

          if (hz.kind === 'ice') {
            if (Math.hypot(dx, dz) < hz.radius) onIce = true;
          } else if (hz.kind === 'ramp') {
            if (Math.abs(dx) < (hz.halfWidth ?? 1.55) && dz < 1.8 && dz > -1.1 && !airborne) {
              const f = (1.8 - dz) / 3.6;
              rampLift = 0.24 * f + 0.54 * f * f;
            }
            if (Math.abs(dx) < (hz.halfWidth ?? 1.55) && dz <= -1.1 && dz >= -2.7 && jumpY < 0.35) {
              hz.used = true;
              jumpVy = 11.65 + skiSpeed * 0.052;
              jumpY = 0.66;
              ctx.audio.cue('jump');
              ctx.note('Big Air!', 'mint');
              ctx.burst(V(skiX, 0.1, 0), 0xffffff, 30);
            }
          } else if (hz.kind === 'log') {
            const hitX = Math.abs(dx) < (hz.halfWidth ?? 1.65) + 0.25;
            const hitZ = Math.abs(dz) < 0.62;
            if (hitX && hitZ) {
              if (jumpY < 0.48) {
                if (boost > 0) {
                  smash(hz);
                  continue;
                }
                triggerWipeout('Clipped a fallen log!');
                return;
              } else if (!hz.nearMissed) {
                hz.nearMissed = true;
                ctx.note('Clean hop!', 'mint');
                ctx.audio.cue('gift');
              }
            }
          } else {
            // Pine tree or sculpted alpine boulder
            const dist2D = Math.hypot(dx, dz);
            const clearH = hz.kind === 'rock' ? 1.15 : 99;
            if (dist2D < hz.radius + 0.22 && jumpY < clearH) {
              if (boost > 0 && hz.kind === 'rock') {
                smash(hz);
                continue;
              }
              if (grace > 0) continue;
              triggerWipeout(hz.kind === 'pine' ? 'Hit a snow pine!' : 'Hit an alpine boulder!');
              return;
            }
            if (!hz.nearMissed && dz < 0 && dist2D < hz.radius + 1.15) {
              hz.nearMissed = true;
              if (hz.kind === 'pine') {
                bonus += 50;
                ctx.note('Close call! +50', 'gold');
                ctx.audio.cue('rush');
              }
              ctx.burst(V(hz.x, 1.4, -dz), 0xe6f2ff, 18);
            }
          }
        }
      }

      // 5. Zone & 100m Milestone Callouts
      const curZone = zoneName(distance);
      if (curZone !== lastZone) {
        lastZone = curZone;
        ctx.note(`Entering ${curZone}`, 'gold');
        ctx.audio.cue('bell');
      }
      const milestone = Math.floor(distance / 100) * 100;
      if (milestone >= 100 && milestone > lastMilestone) {
        lastMilestone = milestone;
        ctx.audio.cue('gift');
      }

      // Carve snow audio cue on hard turns or snowplow braking
      glideAudioTimer -= dt;
      if (!airborne && glideAudioTimer <= 0 && (Math.abs(steerSmoothed) > 0.48 || isBrake)) {
        glideAudioTimer = 0.34;
        ctx.audio.cue('iceGlide');
      }

      // 6. Skier Kinematics, Skis, Poles, Dual Carved Tracks & Rooster-Tail Snow Spray
      if (trick) {
        trickTime += dt;
        const rot = 2 * PI * smooth(trickTime, 0, trickDuration);
        if (trick === 'Space') flip = rot;
        else spin = rot * (trick === 'KeyA' ? 1 : -1);
      }
      const lift = 0.68 * (1 - cos(flip)) + rampLift;
      const skiYaw = PI - steerSmoothed * 0.44 + spin;
      const bankRoll = -steerSmoothed * (airborne ? 0.14 : 0.34);

      a.play('Idle');
      a.step(dt, skiX, 0, skiYaw, jumpY + lift, true, 0.12);
      airborneRig(a, jumpY + lift, flip);
      a.root.rotation.order = 'YXZ';
      a.root.rotation.x = airborne ? -0.14 - flip : -SLOPE_ANGLE;
      a.root.rotation.z = bankRoll;

      const pose = a.pose;
      const crouchAmt = (isTuck ? 0.22 : isBrake ? 0.14 : 0.08) + skiSpeed * 0.004;
      pose.crouch(crouchAmt);
      pose.tilt('Chest', crouchAmt * 2.2, steerSmoothed * 0.08, -steerSmoothed * 0.26);
      pose.tilt('Head', -crouchAmt * 1.4, 0, steerSmoothed * 0.1);

      skis.position.set(skiX, jumpY + lift + 0.02, a.root.position.z);
      skis.rotation.order = 'YXZ';
      skis.rotation.set(
        airborne ? 0.15 + flip : -SLOPE_ANGLE,
        -steerSmoothed * 0.44 + spin,
        bankRoll * 0.8,
      );

      poles.forEach((pole, i) => {
        const s = i ? 1 : -1;
        pose.reach(s, pose.point(0.36 * s, isTuck ? 0.48 : 0.58, 0.26), 1);
        linkPole(
          pole,
          pose.palm(s),
          pose.point(0.5 * s, airborne ? 0.22 : -0.05, airborne ? -0.42 : -0.56),
          0.014,
        );
      });

      trackMat.color.setHex(boost ? 0x54ffff : 0x8ba8cc);
      trackLineR.material.color.setHex(boost ? 0xffcb44 : 0x8ba8cc);
      trackLineR.material.opacity = trackMat.opacity = boost ? 1 : 0.58;
      sprayPoints.material.color.setHex(boost ? 0x7cffff : 0xf4f9ff);
      // Update carved ski tracks behind the skier
      trackHistory.push({ x: skiX, d: distance, y: jumpY, air: airborne });
      if (trackHistory.length > TRACK_SAMPLES) trackHistory.shift();
      for (let i = 0; i < TRACK_SAMPLES; i++) {
        const rec = trackHistory[Math.min(i, trackHistory.length - 1)] ?? {
          x: skiX,
          d: distance,
          y: 0,
          air: false,
        };
        const dd = rec.d - distance; // <= 0
        const ty =
          -dd * SLOPE + rollerHeight(rec.d) - rollerHeight(distance) + (rec.air ? -10 : 0.04);
        const tz = -dd;
        trackPosL[i * 3] = rec.x - 0.15;
        trackPosL[i * 3 + 1] = ty;
        trackPosL[i * 3 + 2] = tz;
        trackPosR[i * 3] = rec.x + 0.15;
        trackPosR[i * 3 + 1] = ty;
        trackPosR[i * 3 + 2] = tz;
      }
      trackGeoL.attributes.position.needsUpdate = true;
      trackGeoR.attributes.position.needsUpdate = true;

      // Rooster-tail snow spray bursting from the outside edge of the skis!
      sprayPoints.visible = !match.staging && !airborne && skiSpeed > 6;
      if (sprayPoints.visible) {
        const sprayBoost = 0.65 + Math.abs(steerSmoothed) * 1.4 + (isBrake ? 0.9 : 0);
        for (let i = 0; i < sprayCount; i++) {
          const u = (elapsed * 2.8 + i * 0.137) % 1;
          const s = i % 2 ? 1 : -1;
          sprayPos[i * 3] = skiX + s * (0.16 + u * 0.42) - steerSmoothed * u * 1.65 * sprayBoost;
          sprayPos[i * 3 + 1] = 0.08 + u * 0.55 * sprayBoost + sin(u * PI) * 0.25;
          sprayPos[i * 3 + 2] = u * (2.6 + skiSpeed * 0.08) + 0.35;
        }
        sprayGeo.attributes.position.needsUpdate = true;
      }

      // 7. Dynamic Alpine Chase Camera looking downhill along -Z
      camRoll += (-steerSmoothed * 0.045 - camRoll) * (1 - Math.exp(-dt * 6));
      const narrow = ctx.camera.aspect < 0.85;
      const lineup = match.playing ? 1 - smooth(distance, 4, 35) : 0;
      const eye = V(
        skiX * (1 - lineup * 0.8) - steerSmoothed * 0.72,
        lerp(3.1, 3.83, smooth(distance, 3, 15)) + (match.playing ? 0.6 : 0) + jumpY * 0.8,
        (match.playing ? (narrow ? 9.5 : 8.25) : 7.15) + lineup * 1.15 + (isTuck ? -0.4 : 0),
      );
      const focus = V(skiX * (1 - lineup) + steerSmoothed * 1.15, -1.35 + jumpY * 0.67, -9.5);
      const fov = narrow ? 68 : 52 + clamp((skiSpeed - 14) * 0.55, 0, 14);
      ctx.view(eye, focus, fov + Math.min(1, boost * 3) * 7);
      if (!reduced.matches) ctx.camera.rotation.z += camRoll;

      const kmh = Math.round(skiSpeed * 3.6);
      ctx.hud({
        badge: match.staging
          ? 'Northstar'
          : (match.playing ? curZone : '♥'.repeat(hearts) + (grace > 0 ? ' ✧' : '')) +
            ' · ' +
            kmh +
            ' km/h',
        primary: match.staging ? '450 m' : `${Math.round(distance).toLocaleString()} m`,
        tactics: trick
          ? landed
            ? 'Locked in'
            : jumpVy < 0 && jumpY < 1.35
              ? 'Land now!'
              : 'Tap jump near the snow for +400'
          : match.playing
            ? undefined
            : split
              ? distance < 540
                ? '450 m · ' + split.toFixed(2) + ' s'
                : undefined
              : '450 m · ' +
                runTime.toFixed(1) +
                ' s' +
                (best
                  ? ' · ' + Math.round(Math.abs(delta)) + ' m ' + (delta >= 0 ? 'ahead' : 'behind')
                  : ''),
        boost: charge,
        rushing: boost > 0,
        secondary: drafting
          ? 'Drafting!'
          : !match.playing
            ? Math.round(distance + bonus) + ' pts'
            : onIce
              ? 'Glazed Ice!'
              : isTuck
                ? 'Tucking'
                : isBrake
                  ? 'Braking'
                  : '',
        hint: airborne
          ? touch
            ? 'Jump again to flip'
            : 'Space flip · A/D spin'
          : touch
            ? skiHint
            : skiHint +
              (charge >= 1 ? ' · Shift boost' : '') +
              (match.playing ? ' · T snowball' : ''),

        showJump: touch,
      });
    },
    getStatus() {
      return {
        sport: 'Skiing',
        mode,
        hearts,
        split,
        paceBest: best?.time,
        delta,
        grace,
        flow,
        boost,
        charge,
        bonus,
        jumpY,
        flip,
        spin,
        drafting,
        distance: Math.round(distance),
        speedKmh: Math.round(skiSpeed * 3.6),
        zone: zoneName(distance),
        onIce,
        player: [skiX, distance],
      };
    },
  };
}
