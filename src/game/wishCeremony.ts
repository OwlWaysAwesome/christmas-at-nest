import * as T from 'three';

export interface WishCeremonyHandle {
  isActive(): boolean;
  readonly age: number;
  getFocusPoint(): T.Vector3 | null;
  trigger(params: {
    origin: T.Vector3;
    hands?: () => T.Vector3 | null;
    treeBase: T.Vector3;
    treeTop: T.Vector3;
    targetOrnamentPos: T.Vector3;
    colorHex: string;
    onCrownBurst?: () => void;
    onComplete?: () => void;
  }): void;
  update(dt: number, elapsed: number): number; // returns auroraBoost 0..1.5
}

const TAU = Math.PI * 2;

export function createWishCeremony(scene: T.Scene, haloMap: T.Texture): WishCeremonyHandle {
  const root = new T.Group();
  const meteorMaterial = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const meteors = new T.InstancedMesh(new T.OctahedronGeometry(1), meteorMaterial, 84);
  const streak = new T.Object3D();
  meteors.frustumCulled = false;
  meteors.visible = false;
  meteors.name = 'Answering stars';
  root.add(meteors);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  root.name = 'WishCeremonyFX';
  root.visible = false;
  scene.add(root);

  // 1. Custom GLSL Volumetric Iridescent Wish Orb
  const orbMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new T.Color('#ffd875') },
      uPower: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vPos = position;
        float pulse = 1.0 + 0.09 * sin(uTime * 8.0 + position.y * 9.0);
        vec3 p = position * pulse;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0001, 1.0);
        float core = pow(ndv, 2.2);
        float rim = pow(max(1.0 - ndv, 0.0001), 2.6);
        float swirl = 0.5 + 0.5 * sin(vPos.y * 14.0 - uTime * 9.0 + atan(vPos.z, vPos.x) * 4.0);
        vec3 whiteHot = vec3(2.2, 2.05, 1.7);
        vec3 col = mix(uColor * 1.8, whiteHot, core * 0.8 + swirl * 0.2);
        col += vec3(0.7, 0.95, 1.6) * rim * 0.9;
        gl_FragColor = vec4(col * uPower, (core * 0.95 + rim * 0.78) * uPower);
      }
    `,
  });
  const orbMesh = new T.Mesh(new T.SphereGeometry(0.32, 24, 18), orbMat);
  orbMesh.renderOrder = 6;
  root.add(orbMesh);

  const orbHalo = new T.Sprite(
    new T.SpriteMaterial({
      map: haloMap,
      color: '#ffe08a',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  orbHalo.scale.setScalar(3.4);
  orbHalo.renderOrder = 5;
  root.add(orbHalo);

  // Dynamic climbing light that illuminates every frosted pine bough as the wish spirals upward!
  const orbLight = new T.PointLight('#ffd87a', 0, 16, 1.4);
  root.add(orbLight);

  // 2. Custom GLSL Flowing Ribbon Trail behind the rising wish
  const TRAIL_SEGS = 72;
  const trailPositions = new Float32Array(TRAIL_SEGS * 2 * 3);
  const trailUvs = new Float32Array(TRAIL_SEGS * 2 * 2);
  const trailIndices: number[] = [];
  for (let i = 0; i < TRAIL_SEGS; i++) {
    const u = i / (TRAIL_SEGS - 1);
    trailUvs[i * 4] = u;
    trailUvs[i * 4 + 1] = 0;
    trailUvs[i * 4 + 2] = u;
    trailUvs[i * 4 + 3] = 1;
    if (i < TRAIL_SEGS - 1) {
      const a = i * 2;
      trailIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const trailGeo = new T.BufferGeometry();
  trailGeo.setAttribute('position', new T.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('uv', new T.BufferAttribute(trailUvs, 2));
  trailGeo.setIndex(trailIndices);

  const trailMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new T.Color('#ffd875') },
      uFade: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uFade;
      varying vec2 vUv;
      void main() {
        float across = clamp(1.0 - abs(vUv.y * 2.0 - 1.0), 0.0, 1.0);
        float ribbonCore = across * across * sqrt(across + 0.0001);
        float along = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        float shimmer = 0.72 + 0.28 * sin(vUv.x * 26.0 - uTime * 11.0);
        vec3 col = mix(uColor * 1.55, vec3(1.95, 1.82, 1.4), ribbonCore * 0.65);
        float alpha = ribbonCore * along * shimmer * uFade * 0.92;
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const trailMesh = new T.Mesh(trailGeo, trailMat);
  trailMesh.frustumCulled = false;
  trailMesh.renderOrder = 5;
  root.add(trailMesh);

  // 3. Expanding Starlight Shockwave Ring at Crown Ignition!
  const shockMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new T.Color('#ffe08c') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        float a = atan(vUv.y, vUv.x);
        float ring = exp(-pow((r - uProgress) * 16.0, 2.0));
        float rays = 0.7 + 0.3 * sin(a * 12.0);
        float fade = (1.0 - uProgress) * (1.0 - uProgress);
        float alpha = ring * rays * fade * 1.15;
        if (alpha < 0.005 || r > 1.0) discard;
        gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.96, 0.85), 0.45) * 1.6, alpha);
      }
    `,
  });
  const shockPlane = new T.Mesh(new T.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), shockMat);
  shockPlane.renderOrder = 5;
  root.add(shockPlane);

  // 4. 320 Sparkling Stardust Cascade Particles
  const MAX_SPARKS = 320;
  const sparkGeo = new T.OctahedronGeometry(0.068, 0);
  const sparkMat = new T.MeshBasicMaterial({ color: new T.Color(2.4, 1.9, 1.05) });
  const sparksMesh = new T.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparksMesh.frustumCulled = false;
  sparksMesh.count = 0;
  root.add(sparksMesh);

  interface Spark {
    p: T.Vector3;
    v: T.Vector3;
    life: number;
    maxLife: number;
  }
  const sparks: Spark[] = [];
  const dummy = new T.Object3D();

  function emitSparks(pos: T.Vector3, count: number, spread: number, upward: number) {
    for (let i = 0; i < count; i++) {
      if (sparks.length >= MAX_SPARKS) sparks.shift();
      const a = Math.random() * TAU;
      const spd = (0.35 + Math.random() * 0.65) * spread;
      sparks.push({
        p: pos.clone(),
        v: new T.Vector3(
          Math.sin(a) * spd,
          upward + (Math.random() - 0.3) * spread,
          Math.cos(a) * spd,
        ),
        life: 0,
        maxLife: 1.2 + Math.random() * 1.5,
      });
    }
  }

  let active = false;
  let age = 0;
  let burstFired = false;
  let origin = new T.Vector3();
  let hands: (() => T.Vector3 | null) | undefined;
  let treeBase = new T.Vector3();
  let treeTop = new T.Vector3();
  let ornamentPos = new T.Vector3();
  let onBurstCb: (() => void) | undefined;
  let onDoneCb: (() => void) | undefined;
  const history: T.Vector3[] = [];
  const currentPos = new T.Vector3();

  function sampleWishPath(t: number): T.Vector3 {
    // Hold the star between the palms through the first part of the lift.
    const release = hands ? 1.57 : 0,
      arrival = release + 1.05;
    if (t < release) {
      const point = hands?.();
      if (point) origin.copy(point);
      return origin.clone();
    }
    if (t < arrival) {
      const k = T.MathUtils.smoothstep(t, release, arrival);
      const startAngle = Math.atan2(origin.x - treeBase.x, origin.z - treeBase.z);
      const entry = new T.Vector3(
        treeBase.x + Math.sin(startAngle) * 4.2,
        treeBase.y + 2.2,
        treeBase.z + Math.cos(startAngle) * 4.2,
      );
      return origin
        .clone()
        .lerp(entry, k)
        .add(new T.Vector3(0, Math.sin(k * Math.PI) * 1.1, 0));
    }
    // Keep the same rising spiral and crown timing for every visitor.
    if (t < 4.75) {
      const raw = (t - arrival) / (4.75 - arrival);
      // Ease-in-out cubic with lively crescendo
      const k = T.MathUtils.smoothstep(raw, 0, 1);
      const startAngle = Math.atan2(origin.x - treeBase.x, origin.z - treeBase.z);
      const angle = startAngle + k * TAU * 2.75;
      const radius = T.MathUtils.lerp(4.2, 0.25, Math.pow(k, 0.88));
      const y = T.MathUtils.lerp(treeBase.y + 2.2, treeTop.y, k);
      return new T.Vector3(
        treeBase.x + Math.sin(angle) * radius,
        y,
        treeBase.z + Math.cos(angle) * radius,
      );
    }
    // Phase 3 (4.75..6.8s): Crown bloom -> graceful starlight drift settling onto its permanent branch slot
    const settle = T.MathUtils.smoothstep(t, 5.2, 6.9);
    return treeTop.clone().lerp(ornamentPos, settle);
  }

  return {
    get age() {
      return active ? age : 0;
    },
    isActive: () => active,
    getFocusPoint: () => (active ? currentPos.clone() : null),
    trigger(params) {
      active = true;
      meteors.visible = false;
      meteorMaterial.color.set(params.colorHex).multiplyScalar(5);
      age = 0;
      burstFired = false;
      origin = params.origin.clone();
      hands = params.hands;
      treeBase = params.treeBase.clone();
      treeTop = params.treeTop.clone();
      ornamentPos = params.targetOrnamentPos.clone();
      onBurstCb = params.onCrownBurst;
      onDoneCb = params.onComplete;

      const c = new T.Color(params.colorHex || '#ffd875');
      orbMat.uniforms.uColor.value.copy(c);
      trailMat.uniforms.uColor.value.copy(c);
      shockMat.uniforms.uColor.value.copy(c);
      orbHalo.material.color.copy(c);
      orbLight.color.copy(c);
      sparkMat.color.copy(c).multiplyScalar(2.4);

      history.length = 0;
      for (let i = 0; i < TRAIL_SEGS; i++) history.push(origin.clone());
      sparks.length = 0;
      shockPlane.position.copy(treeTop);
      shockMat.uniforms.uProgress.value = 0;
      root.visible = true;
    },
    update(dt: number, elapsed: number): number {
      if (!active) return 0;
      age += dt;

      const p = sampleWishPath(age);
      currentPos.copy(p);
      orbMesh.position.copy(p);
      orbHalo.position.copy(p);
      orbLight.position.copy(p);

      // Update trail ribbon history
      history.push(p.clone());
      if (history.length > TRAIL_SEGS) history.shift();

      const posAttr = trailGeo.attributes.position as T.BufferAttribute;
      for (let i = 0; i < TRAIL_SEGS; i++) {
        const pt = history[Math.min(i, history.length - 1)];
        const u = i / (TRAIL_SEGS - 1);
        const halfW = 0.04 + Math.sin(u * Math.PI) * 0.26;
        posAttr.setXYZ(i * 2, pt.x, pt.y - halfW, pt.z);
        posAttr.setXYZ(i * 2 + 1, pt.x, pt.y + halfW, pt.z);
      }
      posAttr.needsUpdate = true;

      orbMat.uniforms.uTime.value = elapsed;
      trailMat.uniforms.uTime.value = elapsed;

      // Emit spiraling stardust during ascent
      if (age < 4.75) {
        if (!hands || age > 1.57) emitSparks(p, 4, 1.35, 0.35);
        const gather = hands ? T.MathUtils.smoothstep(age, 1.48, 2.22) : 1;
        const build = T.MathUtils.smoothstep(age, 0.18, 0.9) * (0.45 + 0.55 * gather);
        orbMat.uniforms.uPower.value = build * 1.35;
        orbMesh.scale.setScalar(0.11 + build * 1.09);
        orbHalo.scale.setScalar(0.12 + build * 4.38);
        orbLight.intensity = (0.2 + 13.8 * gather) * build;
        trailMat.uniforms.uFade.value = build * gather;
        shockPlane.visible = false;
      } else {
        if (!burstFired) {
          burstFired = true;
          emitSparks(treeTop, 160, 5.4, 2.2);
          onBurstCb?.();
        }
        const post = age - 4.75;
        // Fan across the sky above the crown, each with a tapered tail.
        let count = 0;
        for (let j = 0; j < 3; j++) {
          const f = (post - j * 0.39) / 1.56;
          if (f <= 0 || f >= 1) continue;
          for (let i = 0; i < (reduced.matches ? 1 : 28); i++) {
            const u = reduced.matches ? 0.32 + j * 0.18 : f - i * 0.006;
            const radius = (i === 0 ? 0.326 : 0.148) * (1 - i / 28) * Math.sin(f * Math.PI);
            streak.position
              .copy(treeTop)
              .add(new T.Vector3(-14 + 28 * u, 5.6 + j * 0.87 - 5.3 * u, -4 - j * 1.45));
            streak.scale.set(i === 0 ? radius : radius * 2.16, radius, radius);
            streak.rotation.z = -0.19;
            streak.updateMatrix();
            meteors.setMatrixAt(count++, streak.matrix);
          }
        }
        meteors.count = count;
        meteors.visible = count > 0;
        if (count) meteors.instanceMatrix.needsUpdate = true;
        const shockP = Math.min(1, post / 1.85);
        shockPlane.visible = shockP < 1;
        shockMat.uniforms.uProgress.value = shockP;

        const fadeOut = 1 - T.MathUtils.smoothstep(post, 1.6, 3.1);
        orbMat.uniforms.uPower.value = fadeOut * 1.4;
        orbMesh.scale.setScalar(Math.max(0.01, (1.4 - shockP * 0.7) * fadeOut));
        orbHalo.scale.setScalar(Math.max(0.01, (6.4 - shockP * 3.2) * fadeOut));
        orbLight.intensity = 28 * fadeOut;
        trailMat.uniforms.uFade.value = Math.max(0, 1 - post / 1.6);
      }

      // Update sparkling stardust cascade physics
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        s.v.y -= dt * 1.55; // dreamy slow golden starfall gravity
        s.v.multiplyScalar(Math.exp(-dt * 0.45));
        s.p.addScaledVector(s.v, dt);
        if (s.life >= s.maxLife) sparks.splice(i, 1);
      }
      sparksMesh.count = Math.min(MAX_SPARKS, sparks.length);
      for (let i = 0; i < sparksMesh.count; i++) {
        const s = sparks[i];
        const k = 1 - s.life / s.maxLife;
        dummy.position.copy(s.p);
        dummy.scale.setScalar(Math.max(0.001, k * 1.15));
        dummy.rotation.set(elapsed * 4 + i, elapsed * 3, i);
        dummy.updateMatrix();
        sparksMesh.setMatrixAt(i, dummy.matrix);
      }
      sparksMesh.instanceMatrix.needsUpdate = true;

      // Aurora surge peaks magnificently at crown burst and lingers warmly
      const auroraBoost =
        age < 4.75
          ? T.MathUtils.smoothstep(age, 1.2, 4.75) * 0.75
          : 1.45 * (1 - T.MathUtils.smoothstep(age, 5.4, 8.6));

      if (age >= 8.6) {
        active = false;
        root.visible = false;
        orbLight.intensity = 0;
        onDoneCb?.();
        return 0;
      }
      return auroraBoost;
    },
  };
}
