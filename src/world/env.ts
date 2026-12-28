import { railDistance, runX } from '../../server/range.mjs';
import { weatherAt, rangeTime } from '../game/range/climate';
import { fishingLakeWobble } from '../game/range/scenery';
import { forestSites, oldFoundations, outerTrails, promenade } from '../game/layout';
import { bounds, meadow as subdivision } from '../../server/valley.mjs';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
  const edge = Math.max(bounds.west - x, x - bounds.east, bounds.north - z, z - bounds.south);
  const rim = smoothstep(-10, 29, edge + 4 * Math.cos(z * 0.09) + 4 * Math.sin(x * 0.2));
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
  const hills =
    smoothstep(29, 58, -z) * (1 - rim) * (2 + 4 * fbm(x * 0.045, z * 0.047, 3)) +
    smoothstep(43, 72, Math.hypot(x, z)) * (1 - rim) * (0.4 + 3 * fbm(x * 0.04, z * 0.052, 3));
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
  for (const [gx, gz] of oldFoundations) {
    const d = (x - gx) ** 2 + (z - gz) ** 2;
    if (d < 58) y = THREE.MathUtils.lerp(0.14, y, smoothstep(22, 58, d));
  }
  // Feather the four clearings into the surrounding hills. No per-plot
  // height queries or seams between neighbouring foundations.
  const district = Math.max(
    subdivision.west - x,
    x - subdivision.east,
    Math.min(x + 62.5, -8 - z),
    Math.min(x + 80, -44 - z),
    subdivision.north - z,
    z - subdivision.south,
  );
  if (district < 11) y = THREE.MathUtils.lerp(0.14, y, smoothstep(1, 11, district));
  if (z < -45) y = THREE.MathUtils.lerp(4.8, y, smoothstep(8, 15, Math.hypot(x * 0.7, z + 60)));
  if (x > 63)
    y = THREE.MathUtils.lerp(
      2.7,
      y,
      smoothstep(0, 11, Math.max(Math.abs(x - 81) - 6, Math.abs(z + 29) - 11)),
    );
  if (z > 30) y = THREE.MathUtils.lerp(2.2, y, smoothstep(8, 17, Math.hypot(x - 70, z - 48)));
  if(x>88) {
    const mix=THREE.MathUtils.lerp;
    const blend=smoothstep(88,99,x);
    let east=y+2*fbm(.04*x,.04*z,2);
    const plain=(distance:number,level:number,feather:number)=>{east=mix(level,east,smoothstep(0,feather,distance));};
    plain(railDistance(x, z) - 7, 2.4, 8);
    plain(Math.max(Math.abs(x - 229) - 23, Math.abs(z - 27) - 19), 2.4, 7);
    plain(Math.hypot((x - 145) * 0.85, z + 46) - 23, 2, 6);
    const progress=Math.max(0,Math.min(1,(z+69)/118));
    const hill=2.4+21*(1-smoothstep(-.09,1.07,progress))+.24*Math.sin(progress*9*Math.PI);
    plain(Math.max(Math.abs(x-runX(z))-10, -78-z,z-56),hill,14);
    y=mix(y,east,blend);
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
      uniform float uNight;
      uniform float uCloud;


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
          col = mix(col, cloudCol, cloudMask * (0.12+uCloud*.64));
        }

        // Silky Aurora Borealis curtains across the open-world twilight vault
        if (h > 0.06) {
          vec2 skyP = dir.xz / (h + 0.32);
          float fbm1 = cloudFbm(skyP * 0.85 + uTime * 0.03);
          float fbm2 = cloudFbm(skyP * 1.25 - uTime * 0.025);
          float ribbon1 = sin(skyP.x * 1.45 + uTime * 0.14 + fbm1 * 3.4);
          float ribbon2 = sin(skyP.x * 2.1 - skyP.y * 0.7 - uTime * 0.1 + fbm2 * 2.8);
          float curtain1 = pow(max(1.0 - abs(ribbon1), 0.0001), 3.4);
          float curtain2 = pow(max(1.0 - abs(ribbon2), 0.0001), 4.0);
          float vertBand = smoothstep(0.06, 0.17, h) * (1.0 - smoothstep(0.32, 0.82, h));
          float rays = 0.65 + 0.35 * sin(skyP.x * 16.0 + fbm1 * 6.0 + uTime * 0.45);
          float shimmer = (0.72 + 0.28 * sin(skyP.x * 7.5 + uTime * 0.65)) * rays;

          vec3 auroraEmerald = vec3(0.16, 0.94, 0.72);
          vec3 auroraAqua    = vec3(0.24, 0.76, 0.96);
          vec3 auroraViolet  = vec3(0.58, 0.38, 0.98);
          vec3 auroraGold    = vec3(1.0, 0.84, 0.48);

          vec3 aCol = mix(auroraEmerald, auroraAqua, smoothstep(0.16, 0.36, h));
          aCol = mix(aCol, auroraViolet, smoothstep(0.32, 0.62, h));
          aCol = mix(aCol, auroraGold, clamp(uAuroraBoost * 0.44, 0.0, 0.55) * smoothstep(0.12, 0.34, h));
          float auroraPower = (0.12 * uNight + uAuroraBoost * 1.18) * vertBand * shimmer;
          float veil = 0.5 + 0.5 * sin(11.0 * skyP.x + 12.0 * h + uTime * 0.24);
          col += aCol * (curtain1 * 0.94 + curtain2 * 0.74 + veil * 0.14) * auroraPower;
        }

        if (h > 0.14) {
          vec2 starGrid = floor(dir.xz / (h + 0.14) * 130.0);
          float starSeed = hash(starGrid);
          if (starSeed > 0.991) {
            float twinkle = 0.62 + 0.38 * sin(uTime * (1.4 + starSeed * 2.0) + starSeed * 90.0);
            float starAlpha = smoothstep(0.14, 0.5, h) * twinkle * (0.52 + uAuroraBoost * 0.35);
            vec3 starTint = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.92, 0.75), fract(starSeed * 19.3));
            col += starTint * starAlpha * uNight;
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
      uNight:{value:1},uCloud:{value:.4},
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
  opts?: { levelY?: number; lampPos?: [number, number, number]; deepIce?: string; midIce?: string },
): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group();
  group.name = name;
  const levelY = opts?.levelY ?? POND_WATER_Y;

  const radialSegs = 144;
  const ringSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const edgeAttr: number[] = [];
  const indices: number[] = [];

  positions.push(cx, levelY, cz);
  uvs.push(0.5, 0.5);
  edgeAttr.push(0.0);

  for (let r = 1; r <= ringSegs; r++) {
    const frac = r / ringSegs;
    for (let s = 0; s < radialSegs; s++) {
      const a = -(s / radialSegs) * Math.PI * 2;
      const w = wobbleFn(a);
      const px = cx + Math.cos(a) * rx * w * frac * 1.04;
      const pz = cz + Math.sin(a) * rz * w * frac * 1.04;
      positions.push(px, levelY, pz);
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
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uDeepIce: { value: new THREE.Color(opts?.deepIce ?? '#2c547e') },
        uMidIce: { value: new THREE.Color(opts?.midIce ?? '#7cbcd3') },
        uFrostRim: { value: new THREE.Color('#a4bdd8') },
        uLampPos: { value: new THREE.Vector3(...(opts?.lampPos ?? [18.4, 0.85, 3.4])) },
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
// Instanced firs in the central village and the wooded perimeter
// ---------------------------------------------------------------------------
function createOpenWorldPineForest(
  ctx: WorldBuildContext,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DistantWinterPines';

  const near = nearbyPines.map(([x, z, scale]) => ({ x, z, scale, y: terrainHeightAt(x, z) }));
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.26, 2.9, 7);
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
  const skirts = [1.94, 1.68, 1.38, 1.09, 0.76].map((r, j) =>
    firLayer(r, 2.07 - 0.055 * j, 1.74 * j).translate(0, 1.42 + j * 1.035, 0),
  );
  const canopy = mergeGeometries(skirts);
  for (const geo of skirts) geo.dispose();
  disposables.geometries.push(canopy);
  const clusters = new Map<number, THREE.Matrix4[]>();
  near.forEach(({ x, y, z, scale }, i) => {
    const key = Math.floor(x / 28) * 32 + Math.floor(z / 28);
    if (!clusters.has(key)) clusters.set(key, []);
    const pose = new THREE.Matrix4()
      .makeRotationY(x + z)
      .scale(new THREE.Vector3().setScalar(scale));
    clusters.get(key)!.push(pose.setPosition(x, y, z));
    feet.setMatrixAt(
      i,
      new THREE.Matrix4().makeScale(scale * 6, 1, scale * 6).setPosition(x, y + 0.05, z),
    );
  });
  for (const cluster of clusters.values()) {
    const rows = new THREE.InstancedMesh(canopy, blanket, cluster.length);
    cluster.forEach((pose, i) => rows.setMatrixAt(i, pose));
    rows.castShadow = rows.receiveShadow = true;
    rows.computeBoundingSphere();
    group.add(rows);
  }
  feet.computeBoundingSphere();
  const stems = new THREE.InstancedMesh(trunkGeo, trunkMat, near.length);
  near.forEach(({ x, y, z }, i) =>
    stems.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)),
  );
  stems.computeBoundingSphere();
  group.add(stems);
  disposables.materials.push(blanket, baseShadow);
  disposables.geometries.push(feet.geometry);
  // One low-poly silhouette per tree, including snowy skirts and trunk.
  // Cluster by region so a view down one lane never submits the whole forest.
  const trunk = new THREE.CylinderGeometry(0.12, 0.24, 2.4, 7).translate(0, 1.1, 0);
  const bark = new Float32Array(trunk.attributes.position.count * 3);
  for (let i = 0; i < bark.length; i += 3) bark.set([0.155, 0.062, 0.036], i);
  trunk.setAttribute('color', new THREE.BufferAttribute(bark, 3));
  const layers: THREE.BufferGeometry[] = [trunk];
  for (let level = 0; level < 4; level++) {
    const radius = 1.87 - level * 0.395;
    const ring = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.4),
        new THREE.Vector2(radius, -0.72),
        new THREE.Vector2(radius, -0.19),
        new THREE.Vector2(0.01, 1.77),
      ],
      10,
    );
    const attr = ring.attributes.position;
    const colors = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i++) {
      const wave = Math.sin(Math.floor(i / 4) * Math.PI * 0.8 + level);
      attr.setY(i, attr.getY(i) + 0.105 * wave);
      colors.set(
        i % 4 < 2 ? [0.014, 0.07, 0.08] : i % 4 === 2 ? [0.46, 0.62, 0.72] : [0.85, 0.94, 1],
        i * 3,
      );
    }
    ring.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    layers.push(ring.rotateY(level * 1.4).translate(0, 1.65 + level * 1.12, 0));
  }
  const fir = mergeGeometries(layers);
  for (const layer of layers) layer.dispose();
  const groups = new Map<number, number[][]>();
  for (const site of forestSites) {
    const cell = Math.floor(site[0] / 48) * 32 + Math.floor(site[1] / 48);
    if (!groups.has(cell)) groups.set(cell, []);
    groups.get(cell)!.push(site);
  }
  const pose = new THREE.Object3D();
  for (const sites of groups.values()) {
    const batch = new THREE.InstancedMesh(fir, foliageMat, sites.length);
    sites.forEach(([x, z, s], i) => {
      pose.position.set(x, terrainHeightAt(x, z) - 0.15, z);
      pose.rotation.set(0.03 * Math.cos(z), x * z, 0.025 * Math.sin(x));
      pose.scale.setScalar(s);
      pose.updateMatrix();
      batch.setMatrixAt(i, pose.matrix);
      batch.setColorAt(i, new THREE.Color().setScalar(0.66 + 0.3 * hash2(x, z)));
    });
    batch.receiveShadow = true;
    batch.computeBoundingSphere();
    group.add(batch);
  }
  disposables.geometries.push(trunkGeo, fir);
  disposables.materials.push(trunkMat, foliageMat);
  baseShadow.addEventListener('dispose', () => baseShadow.map?.dispose());
  return group;
}

// ---------------------------------------------------------------------------
// Camera-relative snowfall
// ---------------------------------------------------------------------------
function createSnowfall(
  renderer: THREE.WebGLRenderer,
  camera: THREE.Camera,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): {
  points: THREE.Points;
  setInteriorMode: (inside: boolean) => void;
  update: (elapsed: number, visibility:number,gust:number) => void;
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
      uGust:{value:0},
      uCamCenter: { value: new THREE.Vector3() },
      uClipMin: { value: new THREE.Vector3(clip.minX, clip.minY, clip.minZ) },
      uClipMax: { value: new THREE.Vector3(clip.maxX, clip.maxY, clip.maxZ) },
      uCoolColor: { value: new THREE.Color('#e2ecfa') },
      uWarmColor: { value: new THREE.Color('#ffebc9') },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uGust;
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
        p.x += uGust;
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
    update: (elapsed: number,visibility:number,gust:number) => {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uGust.value=gust;
      mat.uniforms.uOpacity.value=visibility;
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
  const extent = matchMedia('(pointer:coarse)').matches ? 17 : 22;
  sCam.left = sCam.bottom = -extent;
  sCam.right = sCam.top = extent;
  const keyOffset = sunLight.position.clone().sub(sunLight.target.position);
  sCam.near = 2;
  sCam.far = 140;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.03;
  sunLight.shadow.radius = 2.4;
  root.add(sunLight, sunLight.target);

  const hemiLight = new THREE.HemisphereLight('#c3d5ff', '#b299ac', 1.17);
  hemiLight.name = 'TwilightSkyHemisphere';
  root.add(hemiLight);

  // Extend terrain beyond the last walkable ridge while keeping a fixed vertex budget.
  const snowNormal = cloneRepeatTexture(pbr.snow.normalMap, 1, 1);
  const snowArm = cloneRepeatTexture(pbr.snow.armMap, 1, 1);
  disposables.textures.push(snowNormal, snowArm);

  const stageblockTerrain = createTerrain({
    name: 'StageblockOpenWorldSnowTerrain',
    size: [544, 308],
    segments: [544, 308],
    heightFn: (x,z)=>terrainHeightAt(x+112,z),
    splatResolution: 640,
    cliffSlopeThreshold: 0.78,
    highAltitudeHeight: 5.5,
    noiseBlend: 0.16,
    castShadow: false,
    receiveShadow: true,
    // Paint smooth open-world packed snow footpaths linking all landmarks!
    carves: trails.map((path, i) => ({
      points: path.map(([x, z]) => [x-112, 0, z] as [number, number, number]),
      width: path === promenade || i === outerTrails.length ? 2.55 : 1.8,
      shoulderWidth: 1.16,
      depth: 0,
      bankRaise: 0.024,
      profile: 'road',
      splatChannel: 3,
      splatWeight: i < outerTrails.length ? 1 : 0.78,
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
  terrain.position.x=112;
  const pools = [
    [0, -58, 4, 0.55],
    [-5, -57, 3, 0.6],
    [5, -57, 3, 0.6],
    [70, 49, 4, 0.6],
    [-45, 10, 3, 0.5],
    [81, -21, 3, 0.25],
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
    // Warm candlelight spill pools across Aurora Range gateways, stations, and landmarks.
    [92, 67, 5.5, 0.5],
    [94, 0, 5, 0.45],
    [136, 71, 6.5, 0.48],
    [242, 71, 6.5, 0.48],
    [282, -94, 6.5, 0.48],
    [145, -94, 6.5, 0.48],
    [145, -58, 5.5, 0.52],
    [145.5, -53.7, 4.2, 0.44],
    [143.2, -42.6, 3.2, 0.36],
    [132.3, -51.1, 3.2, 0.36],
    [158.7, -53.4, 3.2, 0.36],
    [282, -74, 6, 0.48],
    [282, 49, 6, 0.52],
    [211, 13, 5, 0.36],
    [247, 13, 5, 0.36],
    [211, 41, 5, 0.36],
    [247, 41, 5, 0.36],
  ];
  const xyz = terrain.geometry.attributes.position;
  const light = new Float32Array(xyz.count);
  for (let i = 0; i < xyz.count; i++) {
    const x = xyz.getX(i)+112,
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
    // The Outside editor pushes the near plane beyond foreground trees and
    // buildings. Keep the snowfield continuous all the way to the camera.
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      if (projectionMatrix[3][2] < -2.0 && gl_Position.w > 0.0) {
        gl_Position.z = max(gl_Position.z, -gl_Position.w * 0.99999);
      }`);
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
  // Split the 544x308 terrain into 8x4 frustum-culled tiles sharing the exact same vertex
  // buffers, normals, UVs, spill attribute, and material (zero seams, zero visual change).
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'StageblockOpenWorldSnowTerrain';
  terrainGroup.position.x = 112;
  const terrainChunks: THREE.Mesh[] = [];
  const segX = 544;
  const segZ = 308;
  const cols = 8;
  const rows = 4;
  const chunkSegX = segX / cols;
  const chunkSegZ = segZ / rows;
  const stride = segX + 1;
  const posAttr = terrain.geometry.attributes.position;
  const normAttr = terrain.geometry.attributes.normal;
  const uvAttr = terrain.geometry.attributes.uv;
  const spillAttr = terrain.geometry.attributes.spill;

  for (let cz = 0; cz < rows; cz++) {
    const z0 = cz * chunkSegZ;
    const z1 = z0 + chunkSegZ;
    for (let cx = 0; cx < cols; cx++) {
      const x0 = cx * chunkSegX;
      const x1 = x0 + chunkSegX;
      const chunkIndices = new Uint32Array(chunkSegX * chunkSegZ * 6);
      let ptr = 0;
      for (let iz = z0; iz < z1; iz++) {
        for (let ix = x0; ix < x1; ix++) {
          const a = iz * stride + ix;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          chunkIndices[ptr++] = a;
          chunkIndices[ptr++] = c;
          chunkIndices[ptr++] = b;
          chunkIndices[ptr++] = b;
          chunkIndices[ptr++] = c;
          chunkIndices[ptr++] = d;
        }
      }
      // Compute tight per-tile bounds from ONLY this tile's vertices (Three.js's built-in
      // computeBoundingBox scans the full shared position buffer and would defeat culling).
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;
      for (let iz = z0; iz <= z1; iz++) {
        const rowOff = iz * stride;
        for (let ix = x0; ix <= x1; ix++) {
          const vi = rowOff + ix;
          const vx = posAttr.getX(vi);
          const vy = posAttr.getY(vi);
          const vz = posAttr.getZ(vi);
          if (vx < minX) minX = vx;
          if (vy < minY) minY = vy;
          if (vz < minZ) minZ = vz;
          if (vx > maxX) maxX = vx;
          if (vy > maxY) maxY = vy;
          if (vz > maxZ) maxZ = vz;
        }
      }
      const chunkGeo = new THREE.BufferGeometry();
      chunkGeo.setAttribute('position', posAttr);
      chunkGeo.setAttribute('normal', normAttr);
      chunkGeo.setAttribute('uv', uvAttr);
      chunkGeo.setAttribute('spill', spillAttr);
      chunkGeo.setIndex(new THREE.BufferAttribute(chunkIndices, 1));
      chunkGeo.boundingBox = new THREE.Box3(
        new THREE.Vector3(minX, minY, minZ),
        new THREE.Vector3(maxX, maxY, maxZ),
      );
      chunkGeo.boundingSphere = chunkGeo.boundingBox.getBoundingSphere(new THREE.Sphere());
      disposables.geometries.push(chunkGeo);

      const chunkMesh = new THREE.Mesh(chunkGeo, mat);
      chunkMesh.castShadow = false;
      chunkMesh.receiveShadow = true;
      terrainGroup.add(chunkMesh);
      terrainChunks.push(chunkMesh);
    }
  }
  terrain.geometry.setIndex(null);
  root.add(terrainGroup);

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

  const frostwaterLake = createFrozenIceSheet(
    'FrozenFishingLake',
    145,
    -46,
    22.8,
    19.6,
    fishingLakeWobble,
    sky.material,
    pbr.snow.normalMap,
    0,
    disposables,
    {
      levelY: 2.012,
      lampPos: [145.6, 4.05, -53.7],
      deepIce: '#1b4768',
      midIce: '#6fb3cf',
    },
  );
  root.add(frostwaterLake.group);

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

  const colors = (...hex: string[]) => hex.map((v) => new THREE.Color(v));
  const skyTints: Record<string, THREE.Color[]> = {
    uZenith: colors('#0a1834', '#2e7fc4', '#3f387c', '#4c5f7b'),
    uMidSky: colors('#18335b', '#79c2fa', '#c26c89', '#8299b6'),
    uHorizon: colors('#4e6e9c', '#e4f2ff', '#ffb875', '#bccada'),
    uMist: colors('#5d7ba8', '#eaf6ff', '#f7b286', '#cfdce9'),
    uMoonColor: colors('#b0d0ff', '#fff4d2', '#ff9d5c', '#c0d2e2'),
  };
  const [moon, daylight, amber, cloudy] = colors('#b9d8ff', '#fff2d0', '#ffbe82', '#b3cde6');
  const [hemiSkyNight, hemiSkyDay, hemiSkyDusk, hemiSkyStorm, hemiSkyAurora] = colors(
    '#9cc0f7',
    '#dceeff',
    '#ffd1a8',
    '#aebfcf',
    '#7ce8cf',
  );
  const [hemiGroundNight, hemiGroundDay, hemiGroundDusk, hemiGroundStorm] = colors(
    '#6c789e',
    '#d8e5f5',
    '#c69ab0',
    '#9aa9bc',
  );
  let interior = false,
    gust = 0,
    lastPushedNear = false;
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  return {
    root,
    sunLight,
    hemiLight,
    sunDirection,
    heightAt: terrainHeightAt,
    setInteriorMode(inside: boolean) {
      interior = inside;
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

      const clock = rangeTime();
      const weather = weatherAt(clock);
      const { day, dusk, storm, phase, height, snow, cloud, aurora } = weather;
      const u = sky.material.uniforms;
      const activeAurora = Math.max(auroraCurrent, aurora);
      u.uAuroraBoost.value = activeAurora;
      u.uNight.value = (1 - day) * (1 - storm);
      u.uTime.value = (clock % 86400000) / 1000;
      u.uCloud.value = cloud;
      const angle = phase * Math.PI * 2;
      const dir = (u.uSunDir.value as THREE.Vector3)
        .set(Math.sin(angle), 0.16 + Math.abs(height) * 0.84, -0.75)
        .normalize();
      for (const [key, [night, noon, sunset, overcast]] of Object.entries(skyTints))
        u[key].value
          .copy(night)
          .lerp(noon, day)
          .lerp(sunset, dusk * 0.92)
          .lerp(overcast, storm * (0.28 + 0.62 * day));
      sunLight.color.copy(moon).lerp(daylight, day).lerp(amber, dusk).lerp(cloudy, storm);
      sunLight.intensity = (1.08 + day * 1.24) * (1 - 0.56 * storm);
      hemiLight.color
        .copy(hemiSkyNight)
        .lerp(hemiSkyDay, day)
        .lerp(hemiSkyDusk, dusk * 0.85)
        .lerp(hemiSkyStorm, storm * 0.72)
        .lerp(hemiSkyAurora, Math.min(0.32, activeAurora * 0.22 * (1 - day)));
      hemiLight.groundColor
        .copy(hemiGroundNight)
        .lerp(hemiGroundDay, day)
        .lerp(hemiGroundDusk, dusk * 0.75)
        .lerp(hemiGroundStorm, storm * 0.65);
      hemiLight.intensity = 1.12 + day * 0.42 + activeAurora * 0.12 * (1 - day);
      keyOffset.copy(dir).multiplyScalar(55);
      keyOffset.y += 24;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(u.uMist.value);
        // Crisp open views on clear sunny days, cozy atmospheric depth at night, dramatic blizzards without whiteout.
        const clearBase = THREE.MathUtils.lerp(0.0092, 0.0062, day);
        scene.fog.density = interior ? 0.0045 : clearBase + storm * 0.0125;
      }
      gust += dt * (0.35 + storm * 6.8) * (reduced.matches ? 0.24 : 1);
      // Follow the visible patch of snow with a fixed-resolution shadow map.
      const focus = sunLight.target.position;
      camera.getWorldDirection(focus).multiplyScalar(15).add(camera.position);
      focus.set(
        Math.round(focus.x),
        Math.round(terrainHeightAt(focus.x, focus.z)),
        Math.round(focus.z),
      );
      sunLight.position.copy(keyOffset).add(focus);
      sky.mesh.position.copy(camera.position);
      const pushedNear = camera instanceof THREE.PerspectiveCamera && camera.near > 1.0;
      if (pushedNear !== lastPushedNear) {
        lastPushedNear = pushedNear;
        for (const chunk of terrainChunks) chunk.frustumCulled = !pushedNear;
      }
      mirrorLake.group.visible = camera.position.x < 165;
      if (mirrorLake.group.visible) mirrorLake.update(u.uTime.value);
      frostwaterLake.group.visible = camera.position.x > 40;
      if (frostwaterLake.group.visible) frostwaterLake.update(u.uTime.value);
      snowfall.update(elapsed, interior ? 0 : snow * (reduced.matches ? 0.42 : 0.94), gust);
    },
    dispose() {
      scene.remove(root);
      distantPines.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      stageblockTerrain.dispose();
      if (scene.environment === envRT.texture) scene.environment = null;
      envRT.dispose();
      for (const g of disposables.geometries) g.dispose();
      for (const m of disposables.materials) m.dispose();
      for (const t of disposables.textures) t.dispose();
    },
  };
}
