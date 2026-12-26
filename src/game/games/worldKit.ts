import * as T from 'three';
import {
  at,
  bake,
  box,
  haze,
  lamp,
  mesh,
  palette,
  part,
  puff,
  type Palette,
} from '../../world/timber';
import { firLayer } from '../../world/fir';
import { contact } from '../yard';
import type { WorldBuildContext } from '../../world/types';
import type { ExitDoorHandle } from './events';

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
  keyLight.position.copy(indoors ? V(6, 14, 10) : sunDir.clone().multiplyScalar(55).add(V(0, 24, 0)));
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
        keyLight.target.position.set(camera.position.x, camera.position.y - 2, camera.position.z - 12);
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
  const m = palette(ctx);
  const foliageMat = buildNestPineMaterial(ctx);
  const trunkMat = new T.MeshStandardMaterial({
    color: '#4e3c32',
    map: ctx.pbr.oak.map,
    roughness: 0.92,
  });
  const tiers = [0, 1, 2, 3, 4].map((j) =>
    firLayer([1.88, 1.62, 1.32, 1.02, 0.72][j], 2.02 - 0.05 * j, 1.74 * j),
  );
  const trunkGeo = new T.CylinderGeometry(0.14, 0.27, 2.8, 7);

  function createSingleTree(scale = 1, rotY = 0) {
    const g = new T.Group();
    const tr = new T.Mesh(trunkGeo, trunkMat);
    tr.position.y = 1.2 * scale;
    tr.scale.setScalar(scale);
    tr.castShadow = true;
    tr.receiveShadow = true;
    g.add(tr);
    for (let j = 0; j < tiers.length; j++) {
      const lm = new T.Mesh(tiers[j], foliageMat);
      lm.position.y = scale * (1.42 + j * 1.035);
      lm.rotation.y = rotY + j * 0.45;
      lm.scale.setScalar(scale);
      lm.castShadow = true;
      lm.receiveShadow = true;
      g.add(lm);
    }
    return g;
  }

  return { m, foliageMat, trunkMat, tiers, trunkGeo, createSingleTree };
}

/**
 * Handcrafted timber ribbon/garland matching Grand Nest Lodge.
 */
export function buildGarland(g: T.Group, m: Palette, x: number, y: number, z: number, w: number) {
  const pts: T.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    const pt = new T.Vector3(x + w * (u - 0.5), y - 0.24 * Math.sin(u * PI), z);
    pts.push(pt);
    if (i % 2 === 0) puff(g, i % 6 === 0 ? m.red : m.light, pt.x, pt.y - 0.08, z + 0.09, 0.068);
  }
  mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, 0.095, 7), m.pine, 0, 0, 0);
}

/**
 * Physical Exit Door back to the snowy village!
 * Matches the Nest cottage front doors: weathered timber frame, wreath, brass knob,
 * glowing snowy village exterior light behind the hinged leaf, and subtle carved wood sign.
 * Walking up to the open doorway swings it open and stepping through exits cleanly to West Lane.
 */
export function buildExitDoor(
  parent: T.Group,
  m: Palette,
  halo: T.Texture,
  shadowTex: T.Texture,
  x: number,
  y: number,
  z: number,
  rotY: number,
  doorColor: T.Material,
  labelText = 'Exit to Village',
): ExitDoorHandle {
  const group = part(parent, x, y, z, rotY);
  group.name = 'ExitDoorToVillage';

  const w = 1.48;
  const h = 2.42;

  // Frame, stone sill & cool-moonlit snowy exterior glow behind the swinging door
  box(group, m.stone, 0, 0.08, 0.22, w + 0.72, 0.16, 0.72, 0.04);
  box(group, m.trim, -w / 2 - 0.14, h / 2, 0, 0.24, h + 0.32, 0.34, 0.04);
  box(group, m.trim, w / 2 + 0.14, h / 2, 0, 0.24, h + 0.32, 0.34, 0.04);
  box(group, m.trim, 0, h + 0.14, 0, w + 0.56, 0.28, 0.36, 0.05);

  // Soft snowy moonlit doorway portal glow behind the hinged leaf (feels like opening onto winter night!)
  const outsideGlowMat = new T.MeshBasicMaterial({ color: new T.Color(0.88, 1.15, 1.52) });
  mesh(group, new T.PlaneGeometry(w - 0.06, h - 0.06), outsideGlowMat, 0, h / 2, -0.06);

  // Hinged wooden door leaf with pine wreath and brass handle
  const hinge = part(group, -w / 2, 0, 0.04);
  const leaf = part(hinge, w / 2, 0, 0);
  box(leaf, doorColor, 0, h / 2, 0, w, h, 0.14, 0.04);
  for (const s of [-1, 1]) {
    box(leaf, m.trim, s * w * 0.23, h * 0.25, 0.08, w * 0.38, h * 0.36, 0.05, 0.02);
    box(leaf, m.trim, s * w * 0.23, h * 0.68, 0.08, w * 0.38, h * 0.3, 0.05, 0.02);
  }
  // Wreath on door
  const wreath = part(leaf, 0, h * 0.69, 0.13);
  wreath.scale.setScalar(0.24);
  mesh(wreath, new T.TorusGeometry(1, 0.28, 9, 28), m.pine, 0, 0, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i * PI * 2) / 10;
    puff(wreath, i % 2 ? m.red : m.gold, sin(a), cos(a), 0.25, 0.17);
  }
  puff(leaf, m.gold, w * 0.36, h * 0.44, 0.14, 0.072);
  bake(leaf);

  // Warm lantern over doorway + carved timber plaque
  lamp(group, m, w / 2 + 0.42, h - 0.25, 0.26, 0.84);
  haze(group, halo, w / 2 + 0.42, h - 0.25, 0.42, 2.2, 2.2, 0.68);
  const doorLight = at(group, new T.PointLight('#ffbb68', 9, 8, 1.6), 0, h + 0.2, 0.9);
  doorLight.castShadow = false;

  const { tex } = makeCanvasTexture(512, 128, (c) => {
    c.fillStyle = '#241815';
    c.fillRect(0, 0, 512, 128);
    c.strokeStyle = '#d9a65b';
    c.lineWidth = 6;
    c.strokeRect(8, 8, 496, 112);
    c.fillStyle = '#fff1cc';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 46px Fredoka, Nunito, sans-serif';
    c.fillText(labelText, 256, 66, 440);
  });
  box(group, m.trim, 0, h + 0.54, 0.08, 1.84, 0.48, 0.1, 0.025);
  mesh(
    group,
    new T.PlaneGeometry(1.72, 0.4),
    new T.MeshStandardMaterial({ map: tex, roughness: 0.72 }),
    0,
    h + 0.54,
    0.136,
  );

  // Subtle floor mat inside threshold
  box(group, m.oak, 0, 0.03, 0.68, 1.44, 0.04, 0.76, 0.015);
  const pad = contact(shadowTex, 2.4, 1.4, 0.42);
  at(group, pad, 0, 0.015, 0.55);

  const worldPos = new T.Vector3(x, y, z);
  let openAmt = 0;
  let armed = false;

  return {
    group,
    interactive: leaf,
    hinge,
    position: worldPos,
    update(dt: number, playerPos: T.Vector3, instant = false) {
      const d = Math.hypot(playerPos.x - worldPos.x, playerPos.z - worldPos.z);
      // Arm auto-exit once player has been at least 1.55m away from the door (so spawning inside doesn't instantly exit!)
      if (d > 1.55) armed = true;
      const near = d < 2.05;
      const target = near ? 1 : 0;
      openAmt = instant ? target : clamp(openAmt + (target > openAmt ? 1 : -1) * dt * 3.1, 0, 1);
      // Swing outward toward the snowy village so the leaf never blocks the interior camera!
      hinge.rotation.y = openAmt * 1.28;
      const crossed = armed && d < 0.96;
      return { near, crossed };
    },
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

  let age = 99;
  let activeCount = 0;

  return {
    burst(pos: T.Vector3, color: number, count = 70) {
      activeCount = Math.min(maxN, count);
      pts.visible = true;
      pts.position.copy(pos);
      mat.color.set(color);
      age = 0;
      for (let i = 0; i < maxN; i++) {
        if (i < activeCount) {
          vel[i].randomDirection().multiplyScalar(0.8 + Math.random() * 3.6);
          vel[i].y = Math.abs(vel[i].y) * 0.9 + 0.6;
        } else {
          vel[i].set(0, 0, 0);
        }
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
