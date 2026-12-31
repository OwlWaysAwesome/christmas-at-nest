import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from 'three';
import { firLayer } from '../../world/fir';
import type { WorldBuildContext } from '../../world/types';

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const { sin, cos, PI } = Math;
export const { clamp, lerp, smoothstep: smooth } = T.MathUtils;

export function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas, ctx, tex };
}

export function createSoftDiscTexture() {
  return makeCanvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,255,255,0.68)');
    g.addColorStop(0.68, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }).tex;
}

/**
 * Shared twilight winter sky & lighting matching the main Nest open world
 * so outdoor venues (Archery Range, Alpine Ski Run) feel 100% continuous with Nest!
 */
export function createNestVenueAtmosphere(root: T.Group, indoors: boolean) {
  const clock = { value: 0 };
  const sunDir = new T.Vector3(-0.48, 0.54, -0.69).normalize();

  let skyMesh: T.Mesh | null = null;
  let snowPoints: T.Points | null = null;

  if (!indoors) {
    const skyGeo = new T.SphereGeometry(420, 48, 32);
    const skyMat = new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: clock,
        uZenith: { value: new T.Color('#0d1c34') },
        uMidSky: { value: new T.Color('#193152') },
        uHorizon: { value: new T.Color('#5875a2') },
        uMist: { value: new T.Color('#7893b3') },
        uMoonColor: { value: new T.Color('#9ec4f0') },
        uSunDir: { value: sunDir },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uZenith, uMidSky, uHorizon, uMist, uMoonColor, uSunDir;
        varying vec3 vDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 3; i++) {
            v += a * vnoise(p);
            p = p * 2.05 + vec2(13.7, 7.3);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.28, max(h, 0.0)));
          col = mix(col, uZenith, smoothstep(0.22, 0.85, max(h, 0.0)));
          col = mix(col, uMist, exp(-abs(h - 0.015) * 9.5) * 0.45);
          if (h < 0.0) col = mix(col, uHorizon * 0.82, smoothstep(0.0, 0.25, -h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0001);
          col += uMoonColor * (pow(sunDot, 4.5) * 0.26 + pow(sunDot, 36.0) * 0.34 + smoothstep(0.9985, 0.9996, sunDot) * 0.54) * smoothstep(-0.05, 0.08, h);

          if (h > 0.06) {
            vec2 skyP = dir.xz / (h + 0.32);
            float r1 = sin(skyP.x * 1.45 + uTime * 0.14 + fbm(skyP * 0.85 + uTime * 0.03) * 3.4);
            float r2 = sin(skyP.x * 2.1 - skyP.y * 0.7 - uTime * 0.1 + fbm(skyP * 1.25 - uTime * 0.025) * 2.8);
            float c1 = pow(max(1.0 - abs(r1), 0.0001), 3.4);
            float c2 = pow(max(1.0 - abs(r2), 0.0001), 4.0);
            float band = smoothstep(0.08, 0.24, h) * (1.0 - smoothstep(0.30, 0.78, h));
            float shimmer = 0.72 + 0.28 * sin(skyP.x * 7.5 + uTime * 0.65);
            vec3 aCol = mix(vec3(0.18, 0.9, 0.7), vec3(0.56, 0.4, 0.98), smoothstep(0.24, 0.56, h));
            col += aCol * (c1 * 0.82 + c2 * 0.54) * 0.34 * band * shimmer;
          }

          if (h > 0.14) {
            vec2 sg = floor(dir.xz / (h + 0.14) * 130.0);
            float ss = hash(sg);
            if (ss > 0.991) {
              float tw = 0.62 + 0.38 * sin(uTime * (1.4 + ss * 2.0) + ss * 90.0);
              col += mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.92, 0.75), fract(ss * 19.3)) * smoothstep(0.14, 0.5, h) * tw * 0.55;
            }
          }

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    skyMesh = new T.Mesh(skyGeo, skyMat);
    skyMesh.frustumCulled = false;
    root.add(skyMesh);

    // Camera-centered falling snow particles (supports wind drift!)
    const flakeCount = matchMedia('(pointer: coarse)').matches ? 850 : 1600;
    const pos = new Float32Array(flakeCount * 3);
    const seed = new Float32Array(flakeCount * 3);
    for (let i = 0; i < flakeCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 48;
      pos[i * 3 + 1] = Math.random() * 24;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 48;
      seed[i * 3] = 0.65 + Math.random() * 0.95;
      seed[i * 3 + 1] = Math.random() * PI * 2;
      seed[i * 3 + 2] = 0.75 + Math.random() * 1.15;
    }
    const snowGeo = new T.BufferGeometry();
    snowGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
    snowGeo.setAttribute('aSeed', new T.BufferAttribute(seed, 3));
    const discMap = createSoftDiscTexture();
    const windUniform = { value: new T.Vector3(0.3, -1.0, 0.15) };
    const camCenter = { value: new T.Vector3() };
    const snowMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: clock,
        uMap: { value: discMap },
        uWind: windUniform,
        uCenter: camCenter,
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform vec3 uWind;
        uniform vec3 uCenter;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float sp = aSeed.x;
          float ph = aSeed.y;
          p += uWind * uTime * sp * 1.8;
          p.x += sin(uTime * 0.8 + ph + p.y * 0.35) * 0.45;
          p.x = mod(p.x - uCenter.x + 24.0, 48.0) - 24.0 + uCenter.x;
          p.y = mod(p.y - uCenter.y + 12.0, 24.0) - 12.0 + uCenter.y;
          p.z = mod(p.z - uCenter.z + 24.0, 48.0) - 24.0 + uCenter.z;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(0.8, -mv.z);
          gl_PointSize = clamp(58.0 * aSeed.z / dist, 1.8, 16.0);
          vAlpha = smoothstep(0.9, 3.0, dist) * (1.0 - smoothstep(16.0, 25.0, length(p - uCenter))) * 0.82;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vAlpha;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(0.91, 0.95, 1.0, a);
        }
      `,
    });
    snowPoints = new T.Points(snowGeo, snowMat);
    snowPoints.frustumCulled = false;
    snowPoints.renderOrder = 4;
    snowPoints.userData = { windUniform, camCenter };
    root.add(snowPoints);
  }

  // Primary lighting coupled to Nest twilight moon or warm interior hearth
  const keyLight = new T.DirectionalLight(indoors ? '#ffdfb8' : '#b9dbff', indoors ? 0.95 : 1.38);
  keyLight.position.copy(
    indoors
      ? V(6, 14, 10)
      : sunDir
          .clone()
          .multiplyScalar(55)
          .add(V(0, 24, 0)),
  );
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -28;
  keyLight.shadow.camera.right = 28;
  keyLight.shadow.camera.top = 28;
  keyLight.shadow.camera.bottom = -28;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 120;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.03;
  root.add(keyLight, keyLight.target);

  const hemiLight = new T.HemisphereLight(
    indoors ? '#ffdcb5' : '#c3d5ff',
    indoors ? '#4e3326' : '#8b8ca8',
    indoors ? 0.85 : 1.15,
  );
  root.add(hemiLight);

  return {
    keyLight,
    update(elapsed: number, camera: T.PerspectiveCamera, windX = 0.25, windIntensity = 1) {
      clock.value = elapsed;
      if (skyMesh) skyMesh.position.copy(camera.position);
      if (snowPoints) {
        snowPoints.userData.camCenter.value.copy(camera.position);
        snowPoints.userData.windUniform.value.set(
          windX * (0.8 + windIntensity * 0.9),
          -1.15 - windIntensity * 0.35,
          0.18,
        );
      }
      if (!indoors) {
        // Keep shadow frustum anchored around camera/player for crisp shadows even on endless ski slope
        keyLight.target.position.set(
          camera.position.x,
          camera.position.y - 2,
          camera.position.z - 12,
        );
        keyLight.position
          .copy(keyLight.target.position)
          .addScaledVector(sunDir, 44)
          .add(V(0, 22, 0));
      }
    },
  };
}

/**
 * Shared real Nest-style snow-laden spruce tree using `firLayer` geometry
 * so Archery & Skiing forests match the main village pines 1:1!
 */
export function buildNestPineMaterial(ctx: WorldBuildContext) {
  return new T.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    normalMap: ctx.pbr.snow.normalMap,
    normalScale: new T.Vector2(0.18, 0.18),
    roughness: 0.88,
    emissive: '#132638',
    emissiveIntensity: 0.32,
  });
}

export function buildNestPinePrototype(ctx: WorldBuildContext) {
  const foliageMat = buildNestPineMaterial(ctx);
  const trunkMat = new T.MeshStandardMaterial({
    color: '#4e3c32',
    map: ctx.pbr.oak.map,
    roughness: 0.92,
  });
  const tiers = [0, 1, 2, 3, 4].map((j) =>
    firLayer([1.88, 1.62, 1.32, 1.02, 0.72][j], 2.02 - 0.05 * j, 1.74 * j),
  );
  // Bake the five offsets and rotations into a single shared canopy.
  // Keep only two instance buffers per forest section (bark and snow).
  const canopy = mergeGeometries(
    tiers.map((tier, i) => tier.rotateY(i * 0.45).translate(0, 1.42 + i * 1.035, 0)),
  );
  for (const tier of tiers) tier.dispose();
  const trunkGeo = new T.CylinderGeometry(0.14, 0.27, 2.8, 7);

  // Share geometry across the park and all recycled trail sections. Keep
  // each section independently cullable, with two draw calls for all its trees.
  return function plant(parent: T.Group, capacity: number) {
    const layers = [trunkGeo, canopy].map((geometry, i) => {
      const trees = new T.InstancedMesh(geometry, i ? foliageMat : trunkMat, capacity);
      trees.receiveShadow = trees.castShadow = true;
      parent.add(trees);
      return trees;
    });
    let count = 0;
    const matrix = new T.Matrix4();
    return {
      add(x: number, y: number, z: number, size: number, yaw: number) {
        layers.forEach((layer, i) => {
          const h = i ? 0 : 1.2;
          matrix
            .makeRotationY(i ? yaw : yaw - 0.45)
            .scale(V(size, size, size))
            .setPosition(x, y + h * size, z);
          layer.setMatrixAt(count, matrix);
        });
        count++;
      },
      commit() {
        for (const layer of layers) {
          layer.count = count;
          layer.instanceMatrix.needsUpdate = true;
          layer.computeBoundingSphere();
        }
        count = 0;
      },
    };
  };
}

/**
 * Reusable burst particles for sparks, straw puffs, and snow clouds.
 */
export function createVenueBurst(root: T.Group) {
  const maxN = 120;
  const xyz = new Float32Array(maxN * 3);
  const vel = Array.from({ length: maxN }, () => V());
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(xyz, 3));
  const mat = new T.PointsMaterial({
    map: createSoftDiscTexture(),
    size: 0.16,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const pts = new T.Points(geo, mat);
  pts.visible = false;
  pts.frustumCulled = false;
  root.add(pts);

  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let age = 99;
  let activeCount = 0;

  return {
    burst(pos: T.Vector3, color: number, count = 70) {
      activeCount = Math.min(maxN, reduced.matches ? 8 : count);
      geo.setDrawRange(0, activeCount);
      pts.visible = true;
      pts.position.copy(pos);
      mat.color.set(color);
      age = 0;
      for (let i = 0; i < activeCount; i++) {
        vel[i].randomDirection().multiplyScalar(0.8 + Math.random() * 3.6);
        vel[i].y = Math.abs(vel[i].y) * 0.9 + 0.6;
        xyz[i * 3] = xyz[i * 3 + 1] = xyz[i * 3 + 2] = 0;
      }
      geo.attributes.position.needsUpdate = true;
    },
    tick(dt: number) {
      if (!pts.visible) return;
      age += dt;
      if (age >= 0.95) {
        pts.visible = false;
        return;
      }
      mat.opacity = (1 - age / 0.95) * 0.9;
      for (let i = 0; i < activeCount; i++) {
        const v = vel[i];
        xyz[i * 3] = v.x * age;
        xyz[i * 3 + 1] = v.y * age - 4.4 * age * age;
        xyz[i * 3 + 2] = v.z * age;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
