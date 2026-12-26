import { hilltop, glades } from '../game/layout';
import { firLayer } from './fir';
import { shadowTexture } from '../game/yard';
import * as THREE from 'three';
import { WORLD_LAYOUT, type EnvModule, type WorldBuildContext } from './types';
import { cloneRepeatTexture } from './pbrAssets';
import { createTerrain } from '../stageblock/terrain';

// ---------------------------------------------------------------------------
// Deterministic 2D value noise & FBM for sculpted open-world winter valley
// ---------------------------------------------------------------------------
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3.0 - 2.0 * xf);
  const v = yf * yf * (3.0 - 2.0 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

import {
  landmarks as VALLEY_LANDMARKS,
  lakeWobble,
  lakeDistanceNorm,
  trails,
  streamX,
  postSites,
  cottages,
  nearbyPines,
} from '../game/layout';
export { VALLEY_LANDMARKS };
const POND_WATER_Y = -0.04;
export function isOnFrozenPond(x: number, z: number) {
  return lakeDistanceNorm(x, z) < 0.975 && !(Math.abs(x - 16.5) < 2.6 && Math.abs(z - 2.5) < 1.1);
}

export function terrainHeightAt(x: number, z: number) {
  const r = Math.hypot(x, z - 5);
  const rim = smoothstep(42, 85, r + 5 * Math.cos(z * 0.09) + 3 * Math.sin(x * 0.2));
  const valley = 0.12 + 0.36 * (fbm(0.16 * x, 0.16 * z, 2) - 0.45);
  const meadow =
    valley *
    smoothstep(
      0,
      3,
      Math.min(
        Math.max(Math.abs(x) - 11, Math.abs(z + 16) - 9),
        Math.hypot(x + 24, z - 24) - 8,
        Math.hypot(x - 26, z - 25) - 7,
        Math.abs(x + 27 + z * 0.76) - 6,
        Math.abs(z - 17) + Math.max(0, Math.abs(x - 16) - 5) - 2,
      ),
    );
  const ridge =
    rim * (6 + 17 * fbm(x * 0.059 + 23, z * 0.054, 4) + 3 * Math.cos(x * 0.2 + z * 0.11));
  const hills = smoothstep(29, 55, -z) * (1 - rim) * (3 + 7 * fbm(x * 0.06, z * 0.07, 3));
  const cliff =
    4.2 *
    (1 - smoothstep(5.5, 11.5, Math.hypot(x, Math.max(0, z - 35) * 1.03))) *
    smoothstep(16, 31, z);
  let y = meadow + ridge + hills;
  y = THREE.MathUtils.lerp(y, cliff, smoothstep(0, 1, cliff));
  const lake = lakeDistanceNorm(x, z);
  y = THREE.MathUtils.lerp(
    -0.18,
    Math.min(y, 0.145) + Math.max(0, y - 0.145) * smoothstep(1.04, 1.48, lake),
    smoothstep(0.956, 1.026, lake),
  );
  if (z > 3 && z < 47) {
    const creek = Math.abs(x - streamX(z));
    y = THREE.MathUtils.lerp(
      y,
      -0.19,
      (1 - smoothstep(1.3, 2.14, creek)) * smoothstep(3, 4.5, z) * (1 - smoothstep(42, 46, z)),
    );
  }
  // Ease the switchback onto a level terrace without a seam at its edges.
  const terrace =
    smoothstep(13, 31, -x) *
    (1 - smoothstep(61, 72, -x)) *
    smoothstep(11, 23, -z) *
    (1 - smoothstep(44, 57, -z));
  y = THREE.MathUtils.lerp(y, 3.8, terrace);
  for (const [gx, gz] of glades) {
    const d = (x - gx) ** 2 + (z - gz) ** 2;
    if (d < 58) y = THREE.MathUtils.lerp(0.14, y, smoothstep(22, 58, d));
  }
  return y;
}

// Share the sky function and animated uniforms with the reflected ray on the ice.
const winterSky = /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform vec3 uMist;
      uniform vec3 uMoonColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uAuroraBoost;


      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float cloudFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p = p * 2.05 + vec2(13.7, 7.3);
          a *= 0.5;
        }
        return v;
      }

      vec3 winterSky(vec3 dir){
        float h = clamp(dir.y, -0.2, 1.0);

        vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, max(h, 0.0)));
        col = mix(col, uZenith, smoothstep(0.22, 0.85, max(h, 0.0)));

        float horizonBand = exp(-abs(h - 0.015) * 9.5);
        col = mix(col, uMist, horizonBand * 0.45);
        if (h < 0.0) {
          col=mix(col,uHorizon*.82,smoothstep(0.,.25,-h));
        }

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0001);
        float wideGlow = pow(sunDot, 4.5) * 0.26;
        float tightHalo = pow(sunDot, 36.0) * 0.34;
        float moonCore = smoothstep(0.9985, 0.9996, sunDot) * 0.54;
        col += uMoonColor * (wideGlow + tightHalo + moonCore) * smoothstep(-0.05, 0.08, h);

        if (h > 0.03) {
          vec2 cloudUv = dir.xz / (h + 0.24) * 1.15 + vec2(uTime * 0.004, uTime * 0.002);
          float c = cloudFbm(cloudUv);
          float cloudMask = smoothstep(0.46, 0.82, c) * smoothstep(0.03, 0.22, h) * (1.-smoothstep(.35,.92,h));
          vec3 cloudCol = mix(uHorizon * 0.96, uMoonColor * 0.9, 0.28 + pow(sunDot, 3.0) * 0.5);
          col = mix(col, cloudCol, cloudMask * 0.26);
        }

        // Silky Aurora Borealis curtains across the open-world twilight vault
        if (h > 0.06) {
          vec2 skyP = dir.xz / (h + 0.32);
          float ribbon1 = sin(skyP.x * 1.45 + uTime * 0.14 + cloudFbm(skyP * 0.85 + uTime * 0.03) * 3.4);
          float ribbon2 = sin(skyP.x * 2.1 - skyP.y * 0.7 - uTime * 0.1 + cloudFbm(skyP * 1.25 - uTime * 0.025) * 2.8);
          float curtain1 = pow(max(1.0 - abs(ribbon1), 0.0001), 3.4);
          float curtain2 = pow(max(1.0 - abs(ribbon2), 0.0001), 4.0);
          float vertBand = smoothstep(0.08, 0.24, h) * (1.-smoothstep(.30,.78,h));
          float shimmer = 0.72 + 0.28 * sin(skyP.x * 7.5 + uTime * 0.65);

          vec3 auroraEmerald = vec3(0.18, 0.9, 0.7);
          vec3 auroraViolet  = vec3(0.56, 0.4, 0.98);
          vec3 auroraGold    = vec3(1.0, 0.84, 0.48);

          vec3 aCol = mix(auroraEmerald, auroraViolet, smoothstep(0.24, 0.56, h));
          aCol = mix(aCol, auroraGold, clamp(uAuroraBoost * 0.52, 0.0, 0.65) * smoothstep(0.14, 0.38, h));
          float auroraPower = (0.3 + uAuroraBoost * 0.8) * vertBand * shimmer;
          col += aCol * (curtain1 * 0.82 + curtain2 * 0.54) * auroraPower;
        }

        if (h > 0.14) {
          vec2 starGrid = floor(dir.xz / (h + 0.14) * 130.0);
          float starSeed = hash(starGrid);
          if (starSeed > 0.991) {
            float twinkle = 0.62 + 0.38 * sin(uTime * (1.4 + starSeed * 2.0) + starSeed * 90.0);
            float starAlpha = smoothstep(0.14, 0.5, h) * twinkle * (0.52 + uAuroraBoost * 0.35);
            vec3 starTint = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.92, 0.75), fract(starSeed * 19.3));
            col += starTint * starAlpha;
          }
        }


        return col;
      }
`;

function createSkyDome(sunDirection: THREE.Vector3): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const geo = new THREE.SphereGeometry(145, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color('#0d1c34') },
      uMidSky: { value: new THREE.Color('#193152') },
      uHorizon: { value: new THREE.Color('#5875a2') },
      uMist: { value: new THREE.Color('#7893b3') },
      uMoonColor: { value: new THREE.Color('#9ec4f0') },
      uSunDir: { value: sunDirection.clone().normalize() },
      uTime: { value: 0 },
      uAuroraBoost: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldDir;
      ${winterSky}
      void main(){
        vec3 col=winterSky(normalize(vWorldDir));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'TwilightWinterSky';
  mesh.userData.stageblock = { role: 'atmosphere', allowFloat: true, allowOverlap: true };
  mesh.frustumCulled = false;
  return { mesh, material: mat };
}

// ---------------------------------------------------------------------------
// Frozen Mirror Lake
// ---------------------------------------------------------------------------
function createFrozenIceSheet(
  name: string,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  wobbleFn: (a: number) => number,
  sky: THREE.ShaderMaterial,
  snowNormalMap: THREE.Texture,
  stoneCount: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group();
  group.name = name;

  const radialSegs = 144;
  const ringSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const edgeAttr: number[] = [];
  const indices: number[] = [];

  positions.push(cx, POND_WATER_Y, cz);
  uvs.push(0.5, 0.5);
  edgeAttr.push(0.0);

  for (let r = 1; r <= ringSegs; r++) {
    const frac = r / ringSegs;
    for (let s = 0; s < radialSegs; s++) {
      const a = -(s / radialSegs) * Math.PI * 2;
      const w = wobbleFn(a);
      const px = cx + Math.cos(a) * rx * w * frac * 1.04;
      const pz = cz + Math.sin(a) * rz * w * frac * 1.04;
      positions.push(px, POND_WATER_Y, pz);
      uvs.push(0.5 + Math.cos(a) * frac * 0.5, 0.5 + Math.sin(a) * frac * 0.5);
      edgeAttr.push(frac);
    }
  }

  for (let s = 0; s < radialSegs; s++) {
    indices.push(0, 1 + s, 1 + ((s + 1) % radialSegs));
  }
  for (let r = 1; r < ringSegs; r++) {
    const row0 = 1 + (r - 1) * radialSegs;
    const row1 = 1 + r * radialSegs;
    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      indices.push(row0 + s, row1 + s, row1 + next);
      indices.push(row0 + s, row1 + next, row0 + next);
    }
  }

  const iceGeo = new THREE.BufferGeometry();
  iceGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  iceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  iceGeo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edgeAttr, 1));
  iceGeo.setIndex(indices);
  iceGeo.computeVertexNormals();

  const iceMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uDeepIce: { value: new THREE.Color('#2c547e') },
        uMidIce: { value: new THREE.Color('#7cbcd3') },
        uFrostRim: { value: new THREE.Color('#a4bdd8') },
        uLampPos: { value: new THREE.Vector3(18.4, 0.85, 3.4) },
        uCottageGlowPos: { value: new THREE.Vector3(0, 2, -12.5) },
        uWarmColor: { value: new THREE.Color('#ffbe6e') },
      },
    ]),
    vertexShader: /* glsl */ `
      attribute float aEdge;
      varying float vEdge;
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vEdge = aEdge;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      ${winterSky}
      uniform vec3 uDeepIce;
      uniform vec3 uMidIce;
      uniform vec3 uFrostRim;
      uniform vec3 uLampPos;
      uniform vec3 uCottageGlowPos;
      uniform vec3 uWarmColor;
      varying float vEdge;
      varying vec3 vWorld;
      #include <fog_pars_fragment>

      void main() {
        vec2 p = vWorld.xz * 1.4;
        float n1 = vnoise(p);
        float n2 = vnoise(p * 3.1 + vec2(4.2, 1.7));
        float frostNoise = n1 * 0.65 + n2 * 0.35;

        vec3 n = normalize(vec3(
          (vnoise(p * 2.2 + vec2(0.08, 0.0)) - n1) * 0.045,
          1.0,
          (vnoise(p * 2.2 + vec2(0.0, 0.08)) - n1) * 0.045
        ));

        vec3 v = normalize(cameraPosition - vWorld);
        float fresnel = pow(max(1.0 - max(dot(n, v), 0.0), 0.0001), 3.0);

        vec3 col = mix(uDeepIce, uMidIce, smoothstep(0.25, 0.85, vEdge) * 0.65 + frostNoise * 0.22);
        vec3 ref = reflect(-v,n);
        col=col*.84+winterSky(ref)*(.69+fresnel*.36);
        // Short, overlapping skate arcs rather than continuous circular lines.
        vec2 uv = vWorld.xz - vec2(24.,.3);
        float d1 = abs(length(uv-vec2(-4.,-4.))-5.3);
        float d2 = abs(length(uv+vec2(1.,7.))-8.45);
        float d3 = abs(length(uv-vec2(5.,6.))-6.15);
        float distantLoops = min(abs(length(uv-vec2(17.,-14.))-7.6), abs(length(uv-vec2(6.,-19.))-5.95));
        float marks=min(distantLoops,min(d1,min(d2,d3)));
        float drift = cloudFbm(vWorld.xz*.16);
        col += vec3(.13,.22,.275)*smoothstep(.40,.76,drift);
        col += vec3(.25,.36,.41)*(1.-smoothstep(.003,.032,marks))*(.35+.65*n1);
        vec3 hMoon = normalize(uSunDir + v);
        col += uMoonColor * pow(max(dot(n, hMoon), 0.0001), 120.0) * 0.72;

        vec3 toLamp = uLampPos - vWorld;
        vec3 hLamp = normalize(normalize(toLamp) + v);
        float lampAtten = 1.0 / (1.0 + 0.06 * dot(toLamp, toLamp));
        col += uWarmColor * pow(max(dot(n, hLamp), 0.0001), 42.0) * lampAtten * 3.0;

        float rimFrost = smoothstep(0.76, 0.97, vEdge + (frostNoise - 0.5) * 0.14);
        col = mix(col, uFrostRim, rimFrost * 0.78);

        float alpha = mix(0.96, 0.0, smoothstep(0.9, 1.0, vEdge));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });

  Object.assign(iceMat.uniforms, sky.uniforms);
  const iceMesh = new THREE.Mesh(iceGeo, iceMat);
  iceMesh.renderOrder = 1;
  group.add(iceMesh);

  // Shoreline snow-dusted river stones
  const stoneGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#637185',
    normalMap: snowNormalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.72,
  });
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2 + 0.2;
    if (i % 5 > 2 || (a > 1.12 && a < 1.96) || (a > 2.25 && a < 3.1)) continue;
    const w = wobbleFn(a) + 0.06 * hash2(i, 2.8);
    const sx = cx + Math.cos(a) * rx * w * 1.02;
    const sz = cz + Math.sin(a) * rz * w * 1.02;
    const sy = Math.max(POND_WATER_Y + 0.01, terrainHeightAt(sx, sz));
    const st = new THREE.Mesh(stoneGeo, stoneMat);
    st.position.set(sx, sy - 0.02, sz);
    st.scale.set(0.9 + hash2(i, 1.1) * 1.1, 0.45 + hash2(i, 2.2) * 0.35, 0.8 + hash2(i, 3.3) * 0.9);
    st.rotation.y = a;
    st.receiveShadow = true;
    group.add(st);
  }

  disposables.geometries.push(iceGeo, stoneGeo);
  disposables.materials.push(iceMat, stoneMat);

  return {
    group,
    update: (t: number) => {
      iceMat.uniforms.uTime.value = t;
    },
  };
}

// ---------------------------------------------------------------------------
// Open-World Instanced Pine Forest (380+ snow-laden spruces across the 180m valley)
// ---------------------------------------------------------------------------
function createOpenWorldPineForest(
  ctx: WorldBuildContext,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DistantWinterPines';

  interface PineSpec {
    x: number;
    z: number;
    y: number;
    scale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
    tint: THREE.Color;
  }

  const pines: PineSpec[] = [];
  const palette = [
    new THREE.Color('#20403e'),
    new THREE.Color('#274b47'),
    new THREE.Color('#1c393c'),
    new THREE.Color('#2d524c'),
  ];

  // Deterministic scattered forest groves encircling the open world + dotted scenic groves
  for (let i = 0; i < 680; i++) {
    const a = hash2(i, 1.7) * Math.PI * 2;
    const r = 13.0 + Math.sqrt(hash2(i, 2.9)) * 66.0;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r + 8.0;

    if (hilltop(x, z) || glades.some(([gx, gz]) => Math.hypot(gx - x, gz - z) < 7)) continue;
    if (r < 42 + Math.sin(a * 5) * 3 || (z > 37 && Math.abs(x) < 16) || r > 71) continue;
    if (lakeDistanceNorm(x, z) < 1.16) continue;
    const y = terrainHeightAt(x, z);
    const scale = 0.63 + hash2(i, 3.3) * 0.75;
    const tint = palette[Math.floor(hash2(i, 7.8) * palette.length)].clone();
    tint.offsetHSL(0, 0, (hash2(i, 8.4) - 0.5) * 0.05);

    if (z > 29 && z < 53 && x > -34 && x < 36) continue;
    pines.push({
      x,
      z,
      y,
      scale,
      rotY: hash2(i, 4.1) * Math.PI * 2,
      leanX: (hash2(i, 5.5) - 0.5) * 0.06,
      leanZ: (hash2(i, 6.2) - 0.5) * 0.06,
      tint,
    });
  }

  const horizonCount = pines.length;
  for (const [x, z, scale] of nearbyPines) {
    pines.push({
      x,
      z,
      scale,
      y: terrainHeightAt(x, z),
      rotY: x + z,
      leanX: 0,
      leanZ: 0.013,
      tint: palette[0],
    });
  }
  function makeBoughTier(radius: number, height: number, jitterSeed: number, snowStrength: number) {
    const geo = new THREE.ConeGeometry(radius, height, 12, 3, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const dist = Math.hypot(vx, vz);
      if (dist > 0.04) {
        const a = Math.atan2(vz, vx);
        const branchWave =
          0.92 +
          0.08 * Math.sin(a * 5.0 + jitterSeed) +
          0.06 * Math.cos(a * 3.0 - jitterSeed * 1.7);
        const droop = vy < 0 ? -0.18 * (dist / radius) : 0;
        pos.setXYZ(i, vx * branchWave, vy + droop, vz * branchWave);
      }
    }
    geo.computeVertexNormals();
    const norm = geo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const pineBase = new THREE.Color('#214549');
    const snowDust = new THREE.Color('#d4e4f6');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const ny = norm.getY(i);
      const hNorm = (pos.getY(i) + height * 0.5) / height;
      const snowBlend =
        smoothstep(0.02, 0.38, ny) * smoothstep(0.12, 0.35, hNorm) * (0.62 + snowStrength * 0.4);
      c.copy(pineBase).lerp(snowDust, snowBlend);
      if (ny < 0.0) c.multiplyScalar(0.76);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.26, 2.9, 7);
  const tier1Geo = makeBoughTier(1.75, 2.35, 1.2, 0.45);
  const tier2Geo = makeBoughTier(1.36, 2.05, 2.7, 0.62);
  const tier3Geo = makeBoughTier(0.96, 1.8, 4.3, 0.78);
  const tier4Geo = makeBoughTier(0.6, 1.35, 5.9, 0.88);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#4e3c32',
    map: ctx.pbr.oak.map,
    roughness: 0.92,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    normalMap: ctx.pbr.snow.normalMap,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughness: 0.88,
    emissive: '#132638',
    emissiveIntensity: 0.34,
  });

  const near = pines.splice(horizonCount);
  const blanket = foliageMat.clone();
  blanket.normalScale.setScalar(0.075);
  const baseShadow = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: shadowTexture(),
    color: '#192e5d',
    opacity: 0.58,
  });
  const feet = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    baseShadow,
    near.length,
  );
  group.add(feet);
  for (let j = 0; j < 5; j++) {
    const geo = firLayer([1.94, 1.68, 1.38, 1.09, 0.76][j], 2.07 - 0.055 * j, 1.74 * j);
    const rows = new THREE.InstancedMesh(geo, blanket, near.length);
    rows.castShadow = rows.receiveShadow = true;
    near.forEach((pine, i) => {
      const pose = new THREE.Object3D(),
        s = pine.scale;
      pose.position.set(pine.x, pine.y + s * (1.42 + j * 1.035), pine.z);
      pose.rotation.y = pine.rotY;
      pose.scale.setScalar(s);
      pose.updateMatrix();
      rows.setMatrixAt(i, pose.matrix);
      if (j === 0) {
        pose.position.y = pine.y + 0.05;
        pose.scale.setScalar(s * 6);
        pose.updateMatrix();
        feet.setMatrixAt(i, pose.matrix);
      }
    });
    group.add(rows);
    disposables.geometries.push(geo);
  }
  const stems = new THREE.InstancedMesh(trunkGeo, trunkMat, near.length);
  near.forEach(({ x, y, z }, i) =>
    stems.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)),
  );
  group.add(stems);
  disposables.materials.push(blanket, baseShadow);
  disposables.geometries.push(feet.geometry);
  const count = pines.length;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1 = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
  const tier2 = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
  const tier3 = new THREE.InstancedMesh(tier3Geo, foliageMat, count);
  const tier4 = new THREE.InstancedMesh(tier4Geo, foliageMat, count);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const p = pines[i];
    dummy.position.set(p.x, p.y + 0.55 * p.scale, p.z);
    dummy.rotation.set(p.leanX, p.rotY, p.leanZ);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const tiers: Array<[THREE.InstancedMesh, number, number]> = [
      [tier1, 1.9, 0],
      [tier2, 3.15, 0.85],
      [tier3, 4.3, 1.7],
      [tier4, 5.25, 2.55],
    ];
    for (const [mesh, yOff, rotOff] of tiers) {
      dummy.position.set(p.x, p.y + yOff * p.scale, p.z);
      dummy.rotation.set(p.leanX, p.rotY + rotOff, p.leanZ);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, p.tint.clone().lerp(new THREE.Color(0xffffff), 0.72));
    }
  }

  for (const m of [trunks, tier1, tier2, tier3, tier4]) {
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = false;
    m.receiveShadow = true;
    group.add(m);
  }
  for (const m of [tier1, tier2, tier3, tier4]) {
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  disposables.geometries.push(trunkGeo, tier1Geo, tier2Geo, tier3Geo, tier4Geo);
  disposables.materials.push(trunkMat, foliageMat);
  return group;
}

// ---------------------------------------------------------------------------
// Open-World Falling Snow (follows camera smoothly across the entire 180m world!)
// ---------------------------------------------------------------------------
function createSnowfall(
  renderer: THREE.WebGLRenderer,
  camera: THREE.Camera,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): {
  points: THREE.Points;
  setInteriorMode: (inside: boolean) => void;
  update: (elapsed: number) => void;
} {
  const COUNT = matchMedia('(pointer: coarse)').matches ? 1100 : 2200;
  const positions = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT * 4);

  for (let i = 0; i < COUNT; i++) {
    positions[i * 3] = (hash2(i, 1.1) - 0.5) * 44.0;
    positions[i * 3 + 1] = hash2(i, 2.3) * 16.0;
    positions[i * 3 + 2] = (hash2(i, 3.7) - 0.5) * 44.0;

    const isBokeh = hash2(i, 8.9) > 0.78;
    seeds[i * 4] = 0.44 + hash2(i, 4.9) * 0.72;
    seeds[i * 4 + 1] = hash2(i, 5.5) * Math.PI * 2.0;
    seeds[i * 4 + 2] = isBokeh ? 1.9 + hash2(i, 6.1) * 1.4 : 0.78 + hash2(i, 6.1) * 0.95;
    seeds[i * 4 + 3] = 0.25 + hash2(i, 7.3) * 0.55;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const clip = { minX: -8.2, maxX: 8.2, minZ: -23.6, maxZ: -10.5, minY: 0, maxY: 9 };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(renderer.getPixelRatio(), 2) },
      uOpacity: { value: 0.88 },
      uCamCenter: { value: new THREE.Vector3() },
      uClipMin: { value: new THREE.Vector3(clip.minX, clip.minY, clip.minZ) },
      uClipMax: { value: new THREE.Vector3(clip.maxX, clip.maxY, clip.maxZ) },
      uCoolColor: { value: new THREE.Color('#e2ecfa') },
      uWarmColor: { value: new THREE.Color('#ffebc9') },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform vec3 uCamCenter;
      uniform vec3 uClipMin;
      uniform vec3 uClipMax;

      varying float vAlpha;
      varying float vWarmth;
      varying float vBokeh;

      void main() {
        float speed = aSeed.x;
        float phase = aSeed.y;
        float sizeScale = aSeed.z;
        float sway = aSeed.w;

        // Infinite snow wrap centered around camera so snow falls lushly everywhere in the open world!
        vec3 p = position;
        p.x += sin(uTime * 0.62 + phase + p.y * 0.34) * sway;
        p.z += cos(uTime * 0.50 + phase * 1.3 + p.y * 0.28) * sway * 0.85;
        p.x = mod(p.x - uCamCenter.x + 22.0, 44.0) - 22.0 + uCamCenter.x;
        p.z = mod(p.z - uCamCenter.z + 22.0, 44.0) - 22.0 + uCamCenter.z;
        p.y = mod(p.y - uTime * speed, 16.0) + max(0.0, uCamCenter.y - 10.0);

        bool insideWalls =
          p.x >= uClipMin.x && p.x <= uClipMax.x &&
          p.y >= uClipMin.y && p.y <= uClipMax.y &&
          p.z >= uClipMin.z && p.z <= uClipMax.z;
        float roofSlopeY = 7.65 - abs(p.x) * 0.72;
        bool insideRoof =
          p.x >= (uClipMin.x - 0.15) && p.x <= (uClipMax.x + 0.15) &&
          p.z >= (uClipMin.z - 0.15) && p.z <= (uClipMax.z + 0.15) &&
          p.y >= uClipMin.y && p.y <= roofSlopeY;

        if (insideWalls || insideRoof) {
          vAlpha = 0.0;
          gl_PointSize = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float dist = max(0.6, -mvPosition.z);
        gl_PointSize = clamp((46.0 * sizeScale * uPixelRatio) / dist, 2.2, 42.0);
        vBokeh = 1.0 - smoothstep(1.8, 9.0, dist);
        float nearFade = smoothstep(0.65, 2.2, dist);
        float farFade = 1.0 - smoothstep(16.0, 24.0, dist);
        vAlpha = nearFade * farFade * mix(0.86, 0.34, vBokeh);
        vWarmth = clamp(1.0 - smoothstep(1.5, 9.0, length(p.xz - vec2(0.0, 1.5))), 0.0, 0.7);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uCoolColor;
      uniform vec3 uWarmColor;
      varying float vAlpha;
      varying float vWarmth;
      varying float vBokeh;
      void main() {
        if (vAlpha <= 0.004) discard;
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float disc = 1.0 - smoothstep(mix(0.14, 0.02, vBokeh), 0.5, d);
        vec3 col = mix(uCoolColor, uWarmColor, vWarmth);
        gl_FragColor = vec4(col, pow(max(disc, 0.0001), 1.25) * vAlpha * uOpacity);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'FallingSnowParticles';
  points.userData.stageblock = { role: 'atmosphere' };
  points.frustumCulled = false;
  points.renderOrder = 3;

  disposables.geometries.push(geo);
  disposables.materials.push(mat);

  return {
    points,
    setInteriorMode: (inside: boolean) => {
      mat.uniforms.uOpacity.value = inside ? 0 : 0.8;
    },
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uCamCenter.value.copy(camera.position);
    },
  };
}

// ---------------------------------------------------------------------------
// Public Entry Point: Stageblock Open-World Winter Valley
// ---------------------------------------------------------------------------
export async function createWinterEnvironment(ctx: WorldBuildContext): Promise<EnvModule> {
  const { scene, renderer, camera, pbr } = ctx;
  const root = new THREE.Group();
  root.name = 'WinterEnvironment';

  const disposables = {
    geometries: [] as THREE.BufferGeometry[],
    materials: [] as THREE.Material[],
    textures: [] as THREE.Texture[],
  };

  const azRad = THREE.MathUtils.degToRad(WORLD_LAYOUT.twilight.moonAzimuthDeg);
  const elRad = THREE.MathUtils.degToRad(WORLD_LAYOUT.twilight.moonElevationDeg);
  const sunDirection = new THREE.Vector3(
    Math.cos(elRad) * Math.sin(azRad),
    Math.sin(elRad),
    -Math.cos(elRad) * Math.cos(azRad),
  ).normalize();

  // 1. Twilight Aurora Sky Dome + PMREM reflections
  const sky = createSkyDome(sunDirection);
  disposables.geometries.push(sky.mesh.geometry);
  disposables.materials.push(sky.material);
  root.add(sky.mesh);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSkyGeo = new THREE.SphereGeometry(40, 24, 16);
  const envSkyMat = sky.material.clone();
  envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));
  const envGroundGeo = new THREE.CircleGeometry(35, 24);
  envGroundGeo.rotateX(-Math.PI / 2);
  const envGroundMat = new THREE.MeshBasicMaterial({ color: '#4d6585' });
  const envGround = new THREE.Mesh(envGroundGeo, envGroundMat);
  envGround.position.y = -2;
  envScene.add(envGround);
  const envRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.36;
  pmrem.dispose();
  envSkyGeo.dispose();
  envSkyMat.dispose();
  envGroundGeo.dispose();
  envGroundMat.dispose();

  // 2. Open-world atmospheric depth fog (lets distant aurora ridges breathe cleanly!)
  const exteriorFogDensity = 0.0115;
  scene.fog = new THREE.FogExp2('#7386ad', exteriorFogDensity);

  // 3. Primary Moonlight Directional Light + Blue-Hour Hemisphere Fill
  const sunLight = new THREE.DirectionalLight('#b9dbff', 1.35);
  sunLight.name = 'TwilightMoonKeyLight';
  sunLight.position.copy(sunDirection).multiplyScalar(61);
  sunLight.position.y += 31;
  sunLight.target.position.set(0, 0.5, 3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const sCam = sunLight.shadow.camera;
  sCam.left = -40;
  sCam.right = 40;
  sCam.top = 48;
  sCam.bottom = -45;
  sCam.near = 2;
  sCam.far = 140;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.03;
  sunLight.shadow.radius = 2.4;
  root.add(sunLight, sunLight.target);

  const hemiLight = new THREE.HemisphereLight('#c3d5ff', '#b299ac', 1.17);
  hemiLight.name = 'TwilightSkyHemisphere';
  root.add(hemiLight);

  // 4. STAGEBLOCK SPLATMAP + SPLINE-CARVED OPEN-WORLD TERRAIN (180m x 180m!)
  const snowNormal = cloneRepeatTexture(pbr.snow.normalMap, 1, 1);
  const snowArm = cloneRepeatTexture(pbr.snow.armMap, 1, 1);
  disposables.textures.push(snowNormal, snowArm);

  const stageblockTerrain = createTerrain({
    name: 'StageblockOpenWorldSnowTerrain',
    size: [180, 180],
    segments: [300, 300],
    heightFn: terrainHeightAt,
    splatResolution: 512,
    cliffSlopeThreshold: 0.78,
    highAltitudeHeight: 5.5,
    noiseBlend: 0.16,
    castShadow: false,
    receiveShadow: true,
    // Paint smooth open-world packed snow footpaths linking all landmarks!
    carves: trails.map((path, i) => ({
      points: path.map(([x, z]) => [x, 0, z] as [number, number, number]),
      width: i === 0 ? 2.35 : 1.7,
      shoulderWidth: 1.16,
      depth: 0,
      bankRaise: 0.024,
      profile: 'road',
      splatChannel: 3,
      splatWeight: 0.73,
    })),
    layers: [
      {
        // Layer 0: Plush moonlit winter snow
        color: '#dde9f8',
        normalMap: snowNormal,
        armMap: snowArm,
        roughness: 0.87,
        scale: 0.16,
        normalScale: 0.34,
      },
      {
        // Layer 1: Frosted alpine slate rock on steep slopes
        color: '#697b96',
        normalMap: snowNormal,
        roughness: 0.82,
        scale: 0.22,
        normalScale: 0.55,
        triplanar: true,
      },
      {
        // Layer 2: Crisp high-altitude snow ridges
        color: '#edf5ff',
        normalMap: snowNormal,
        roughness: 0.84,
        scale: 0.18,
        normalScale: 0.28,
      },
      {
        // Layer 3: Gently packed moonlit trail snow (warmer subtle contrast!)
        color: '#d5af89',
        normalMap: snowNormal,
        roughness: 0.78,
        scale: 0.26,
        normalScale: 0.22,
      },
    ],
  });
  // Bake the small practical lights into one low-frequency irradiance field.
  // The snow shader only interpolates one scalar, independent of lamp count.
  const terrain = stageblockTerrain.mesh;
  const pools = [
    ...postSites.map(([x, z]) => [x, z, 2.2, 0.41]),
    ...cottages.map((h) => [
      h.x + Math.sin(h.angle) * 3.42,
      h.z + Math.cos(h.angle) * 3.42,
      3.4,
      0.57,
    ]),
    [-5, -10, 3, 0.43],
    [5, -10, 3, 0.43],
    [-24, 24, 6, 0.14],
    [16, 17, 4, 0.13],
    [18, 3.5, 1.6, 0.35],
  ];
  const xyz = terrain.geometry.attributes.position;
  const light = new Float32Array(xyz.count);
  for (let i = 0; i < xyz.count; i++) {
    const x = xyz.getX(i),
      z = xyz.getZ(i);
    for (const [cx, cz, size, value] of pools) {
      const sq = ((x - cx) ** 2 + (z - cz) ** 2) / (size * size);
      if (sq < 5) light[i] += value * Math.exp(-sq);
    }
  }
  terrain.geometry.setAttribute('spill', new THREE.BufferAttribute(light, 1));
  const mat = stageblockTerrain.material;
  const compile = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (shader, r) => {
    compile(shader, r);
    shader.vertexShader =
      'attribute float spill; varying float vLight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vLight=spill;',
      );
    shader.fragmentShader =
      'varying float vLight;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vLight*vec3(1.,.46,.105);',
      );
  };
  root.add(terrain);

  const mirrorLake = createFrozenIceSheet(
    'FrozenMirrorLake',
    VALLEY_LANDMARKS.lake.x,
    VALLEY_LANDMARKS.lake.z,
    VALLEY_LANDMARKS.lake.rx,
    VALLEY_LANDMARKS.lake.rz,
    lakeWobble,
    sky.material,
    pbr.snow.normalMap,
    51,
    disposables,
  );
  root.add(mirrorLake.group);

  // 6. Open-world pine forest framing every valley clearing & alpine mountain ridge
  const distantPines = createOpenWorldPineForest(ctx, disposables);
  root.add(distantPines);

  // 7. Camera-following open-world snowfall
  const snowfall = createSnowfall(renderer, camera, disposables);
  snowfall.points.name = 'Valley snowfall';
  root.add(snowfall.points);

  scene.add(root);

  let auroraTarget = 0;
  let auroraCurrent = 0;

  return {
    root,
    sunLight,
    hemiLight,
    sunDirection,
    heightAt: terrainHeightAt,
    setInteriorMode(inside: boolean) {
      snowfall.setInteriorMode(inside);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = inside ? 0.0045 : exteriorFogDensity;
      }
    },
    setAuroraBoost(boost: number) {
      auroraTarget = Math.max(0, Math.min(1.6, boost));
    },
    update(dt: number, elapsed: number) {
      auroraCurrent += (auroraTarget - auroraCurrent) * Math.min(1, dt * 2.4);
      sky.material.uniforms.uTime.value = elapsed;
      sky.material.uniforms.uAuroraBoost.value = auroraCurrent;
      sky.mesh.position.copy(camera.position);
      mirrorLake.update(elapsed);
      snowfall.update(elapsed);
    },
    dispose() {
      scene.remove(root);
      stageblockTerrain.dispose();
      if (scene.environment === envRT.texture) scene.environment = null;
      envRT.dispose();
      for (const g of disposables.geometries) g.dispose();
      for (const m of disposables.materials) m.dispose();
      for (const t of disposables.textures) t.dispose();
    },
  };
}
