import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  applySurfaceWeathering,
  loadModel,
  type LoadedModel,
} from './stageblock/index';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createOwlAnimationClips,
  createOwlSkeleton,
  computeOwlSkinWeights,
  OWL_ANIMATION_NAMES,
  type OwlAnimationName,
} from './owlRig';

export { OWL_ANIMATION_NAMES, type OwlAnimationName };

export interface MiniatureOwlHandle {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  rootBone: THREE.Bone;
  mixer: THREE.AnimationMixer;
  clips: Record<OwlAnimationName, THREE.AnimationClip>;
  actions: Record<OwlAnimationName, THREE.AnimationAction>;
  model: LoadedModel;
  material: THREE.MeshPhysicalMaterial;
  /** Smoothly cross-fade to another animation clip (`idle` | `happyFlap` | `hop` | `waddle` | `lookAround`). */
  play(name: OwlAnimationName, fadeSec?: number): void;
  /** Trigger a cute immediate eyelid blink. */
  blink(): void;
  /** Set a deterministic pose at exact animation time (and optional blink amount 0..1) for QA / cinema capture. */
  setDeterministicPose(name: OwlAnimationName, timeSec: number, blinkOverride?: number): void;
  /** Get current active animation name. */
  getCurrentAnimation(): OwlAnimationName;
  /** Current root hop height in meters (useful for coupling ground shadow fade). */
  getHopHeight(): number;
  /** Advance animation mixer & shader blink cleanly. */
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

export interface MiniatureOwlOptions {
  gltfLoader: GLTFLoader;
  renderer: THREE.WebGLRenderer;
  /** Optional world scale for miniature diorama placement (default `1.0` = 1.8m showcase height). */
  scale?: number;
  /** Initial animation clip (default `'idle'`). */
  initialAnimation?: OwlAnimationName;
}

function loadProjectionTexture(
  loader: THREE.TextureLoader,
  url: string,
  maxAniso: number,
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = maxAniso;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject,
    );
  });
}

interface OwlShaderUniforms {
  uOwlFront: { value: THREE.Texture };
  uOwlBack: { value: THREE.Texture };
  uOwlSide: { value: THREE.Texture };
  uOwlBlink: { value: number };
}

/**
 * MeshPhysicalMaterial with Nano Banana 3 multi-view orthographic projection
 * (locked to rest-pose `position` BEFORE bone skinning so textures stay glued to
 * deforming wings, head, tail, and feet!), per-region PBR roughness/clearcoat,
 * ink-black obsidian pupils, and smooth shader-driven eyelid blinking (`uOwlBlink`).
 */
function createNanoBananaProjectedOwlMaterial(
  frontTex: THREE.Texture,
  backTex: THREE.Texture,
  sideTex: THREE.Texture,
): { material: THREE.MeshPhysicalMaterial; uniforms: OwlShaderUniforms } {
  const mat = new THREE.MeshPhysicalMaterial({
    name: 'owl_nano_banana_projected_pbr',
    color: '#ffffff',
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.14,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color('#8f735d'),
    clearcoat: 0.0,
    clearcoatRoughness: 0.04,
    ior: 1.44,
    envMapIntensity: 0.22,
  });

  // Grounding & crevice shadow depth without washing out darks
  applySurfaceWeathering(mat, {
    cavityAo: { undersideStrength: 0.42 },
    groundContactAo: { groundY: 0.0, height: 0.09, strength: 0.42 },
  });

  const sharedUniforms: OwlShaderUniforms = {
    uOwlFront: { value: frontTex },
    uOwlBack: { value: backTex },
    uOwlSide: { value: sideTex },
    uOwlBlink: { value: 0.0 },
  };

  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.bind(mat);

  mat.customProgramCacheKey = () => {
    const base = prevKey ? prevKey() : '';
    return base ? `${base}|owl_nb3_proj_rig_v1` : 'owl_nb3_proj_rig_v1';
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }

    Object.assign(shader.uniforms, sharedUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vOwlLocalPos;
varying vec3 vOwlLocalNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
// Captured from rest-pose attributes BEFORE <skinning_vertex> so projections stick to skinned bones!
vOwlLocalPos = position;
vOwlLocalNormal = normalize( normal );`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uOwlFront;
uniform sampler2D uOwlBack;
uniform sampler2D uOwlSide;
uniform float uOwlBlink;
varying vec3 vOwlLocalPos;
varying vec3 vOwlLocalNormal;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  vec3 lp = vOwlLocalPos;
  vec3 ln = normalize( vOwlLocalNormal );

  // Exact orthographic capture frame: X/Z in [-0.9, +0.9], Y in [0.0, 1.8]
  vec2 uvFront = clamp( vec2( ( lp.x + 0.9 ) / 1.8, lp.y / 1.8 ), vec2( 0.002 ), vec2( 0.998 ) );
  vec2 uvBack  = clamp( vec2( ( -lp.x + 0.9 ) / 1.8, lp.y / 1.8 ), vec2( 0.002 ), vec2( 0.998 ) );
  vec2 uvSide  = clamp( vec2( ( -lp.z + 0.9 ) / 1.8, lp.y / 1.8 ), vec2( 0.002 ), vec2( 0.998 ) );

  vec3 cFront = texture2D( uOwlFront, uvFront ).rgb;
  vec3 cBack  = texture2D( uOwlBack, uvBack ).rgb;
  vec3 cSide  = texture2D( uOwlSide, uvSide ).rgb;

  // Smooth hemisphere & normal-weighted tri-view blend
  float frontHalf = smoothstep( -0.14, 0.22, lp.z );
  float backHalf  = smoothstep( 0.14, -0.22, lp.z );

  float wFront = pow( max( ln.z, 0.0 ) + 0.03, 3.2 ) * mix( 0.05, 1.0, frontHalf );
  float wBack  = pow( max( -ln.z, 0.0 ) + 0.03, 3.2 ) * mix( 0.05, 1.0, backHalf );
  float wSide  = pow( abs( ln.x ) + 0.025, 3.0 );

  float yCap = pow( abs( ln.y ), 2.6 );
  wSide += yCap * 0.52;
  wBack += yCap * 0.34 * backHalf;
  wFront += yCap * 0.34 * frontHalf;

  float inFace = smoothstep( 0.16, 0.34, lp.z )
    * ( 1.0 - smoothstep( 0.38, 0.56, abs( lp.x ) ) )
    * smoothstep( 0.88, 1.04, lp.y )
    * ( 1.0 - smoothstep( 1.5, 1.66, lp.y ) );
  wFront = mix( wFront, wFront + 8.0, inFace );

  float inTail = smoothstep( -0.1, -0.26, lp.z ) * ( 1.0 - smoothstep( 0.42, 0.62, lp.y ) );
  wFront *= ( 1.0 - inTail * 0.96 );
  wBack += inTail * 3.0;

  float inFeet = 1.0 - smoothstep( 0.14, 0.22, lp.y );
  wBack *= ( 1.0 - inFeet * 0.6 * frontHalf );

  float wSum = max( wFront + wBack + wSide, 0.0001 );
  vec3 projColor = ( cFront * wFront + cBack * wBack + cSide * wSide ) / wSum;

  // Seamless top-down crown plumage patch for miniature overhead views
  float crownCap = smoothstep( 0.52, 0.88, ln.y ) * smoothstep( 1.38, 1.56, lp.y )
    * ( 1.0 - smoothstep( 0.28, 0.44, abs( lp.x ) ) );
  if ( crownCap > 0.001 ) {
    vec2 uvTop = clamp( vec2( 0.5 + lp.x * 0.48, 0.72 + lp.z * 0.42 ), vec2( 0.18 ), vec2( 0.82 ) );
    vec3 cTop = texture2D( uOwlBack, uvTop ).rgb;
    projColor = mix( projColor, cTop, crownCap * 0.88 );
  }

  // Bilateral eye coordinates for iris, pupil, and shader eyelid blink
  float eyeSide = lp.x >= 0.0 ? 1.0 : -1.0;
  vec2 eyeCenter = vec2( eyeSide * 0.245, 1.24 );
  vec2 eDelta = ( lp.xy - eyeCenter ) / 0.155;
  float eyeDist = length( eDelta );
  float inEyes = ( 1.0 - smoothstep( 0.72, 0.98, eyeDist ) ) * smoothstep( 0.26, 0.4, lp.z );

  float beakZone = ( 1.0 - smoothstep( 0.06, 0.11, abs( lp.x ) ) )
    * smoothstep( 0.96, 1.04, lp.y )
    * ( 1.0 - smoothstep( 1.18, 1.25, lp.y ) )
    * smoothstep( 0.34, 0.46, lp.z );
  float feetZone = 1.0 - smoothstep( 0.14, 0.22, lp.y );
  float goldZone = clamp( beakZone + feetZone, 0.0, 1.0 );

  // Rich reference tonal curve
  vec3 cDeep = pow( max( projColor, vec3( 0.0001 ) ), vec3( 1.38 ) );
  float luma = dot( cDeep, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 featherCol = max( mix( vec3( luma ), cDeep, 1.04 ), vec3( 0.0 ) ) * vec3( 0.80, 0.82, 0.86 );
  vec3 goldCol = max( mix( vec3( luma ), cDeep, 1.24 ), vec3( 0.0 ) ) * vec3( 0.98, 0.94, 0.80 );
  vec3 bodyColor = mix( featherCol, goldCol, goldZone );

  // Pitch-black obsidian pupil + vivid golden-amber iris
  float rawLuma = dot( projColor, vec3( 0.2126, 0.7152, 0.0722 ) );
  float darkPupil = ( 1.0 - smoothstep( 0.04, 0.16, rawLuma ) ) * inEyes;
  vec3 eyeBase = pow( max( projColor, vec3( 0.0001 ) ), vec3( 1.12 ) );
  float irisChroma = ( projColor.r - projColor.b );
  float isAmber = smoothstep( 0.08, 0.22, irisChroma ) * inEyes * ( 1.0 - darkPupil );
  eyeBase = mix( eyeBase, eyeBase * vec3( 1.22, 0.95, 0.62 ), isAmber * 0.72 );
  vec3 eyeColor = mix( eyeBase, vec3( 0.001 ), darkPupil );

  // Smooth shader-driven upper eyelid blink (curved lid + crisp dark espresso lash rim!)
  float blinkAmt = clamp( uOwlBlink, 0.0, 1.0 );
  if ( blinkAmt > 0.002 && inEyes > 0.001 ) {
    // Gently arched upper lid edge sweeping down over the eye circle
    float arch = -0.14 * eDelta.x * eDelta.x;
    float lidEdge = mix( 1.12, -0.78, blinkAmt ) + arch;
    float covered = smoothstep( lidEdge - 0.07, lidEdge + 0.04, eDelta.y );
    float lashBand = smoothstep( lidEdge - 0.13, lidEdge - 0.05, eDelta.y ) * ( 1.0 - covered );
    // Soft plush warm cream-tan closed eyelid color blending with surrounding orbital feathers
    vec3 lidColor = vec3( 0.56, 0.43, 0.32 ) * ( 0.9 + 0.14 * clamp( eDelta.y + 0.4, 0.0, 1.0 ) );
    vec3 lashColor = vec3( 0.045, 0.028, 0.018 );
    eyeColor = mix( eyeColor, lashColor, lashBand * 0.92 );
    eyeColor = mix( eyeColor, lidColor, covered );
  }

  diffuseColor.rgb *= mix( bodyColor, eyeColor, inEyes );
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  vec3 lp = vOwlLocalPos;
  float eyeSide = lp.x >= 0.0 ? 1.0 : -1.0;
  vec2 eDelta = ( lp.xy - vec2( eyeSide * 0.245, 1.24 ) ) / 0.155;
  float lidEdge = mix( 1.12, -0.78, clamp( uOwlBlink, 0.0, 1.0 ) ) - 0.14 * eDelta.x * eDelta.x;
  float lidOpen = 1.0 - smoothstep( lidEdge - 0.08, lidEdge + 0.04, eDelta.y );

  float eyeMask = ( 1.0 - smoothstep( 0.72, 0.98, length( eDelta ) ) )
    * smoothstep( 0.26, 0.4, lp.z ) * lidOpen;

  float beakMask = ( 1.0 - smoothstep( 0.06, 0.11, abs( lp.x ) ) )
    * smoothstep( 0.97, 1.04, lp.y )
    * ( 1.0 - smoothstep( 1.18, 1.25, lp.y ) )
    * smoothstep( 0.36, 0.48, lp.z );
  float feetMask = 1.0 - smoothstep( 0.13, 0.21, lp.y );

  roughnessFactor = mix( roughnessFactor, 0.38, clamp( beakMask + feetMask, 0.0, 1.0 ) );
  roughnessFactor = mix( roughnessFactor, 0.04, eyeMask );
}`,
      )
      .replace(
        '#include <clearcoat_roughness_fragment>',
        `#include <clearcoat_roughness_fragment>
{
  vec3 lp = vOwlLocalPos;
  float eyeSide = lp.x >= 0.0 ? 1.0 : -1.0;
  vec2 eDelta = ( lp.xy - vec2( eyeSide * 0.245, 1.24 ) ) / 0.155;
  float lidEdge = mix( 1.12, -0.78, clamp( uOwlBlink, 0.0, 1.0 ) ) - 0.14 * eDelta.x * eDelta.x;
  float lidOpen = 1.0 - smoothstep( lidEdge - 0.08, lidEdge + 0.04, eDelta.y );
  float eyeMask = ( 1.0 - smoothstep( 0.72, 0.98, length( eDelta ) ) )
    * smoothstep( 0.26, 0.4, lp.z ) * lidOpen;
  clearcoat = mix( clearcoat, 0.16, eyeMask );
  clearcoatRoughness = mix( clearcoatRoughness, 0.03, eyeMask );
}`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{
  vec3 lp = vOwlLocalPos;
  float eyeSide = lp.x >= 0.0 ? 1.0 : -1.0;
  vec2 eDelta = ( lp.xy - vec2( eyeSide * 0.245, 1.24 ) ) / 0.155;
  float lidEdge = mix( 1.12, -0.78, clamp( uOwlBlink, 0.0, 1.0 ) ) - 0.14 * eDelta.x * eDelta.x;
  float lidOpen = 1.0 - smoothstep( lidEdge - 0.08, lidEdge + 0.04, eDelta.y );
  float pupilCore = ( 1.0 - smoothstep( 0.44, 0.58, length( eDelta ) ) )
    * smoothstep( 0.3, 0.44, lp.z ) * lidOpen;
  reflectedLight.indirectDiffuse *= ( 1.0 - pupilCore * 0.96 );
  reflectedLight.indirectSpecular *= ( 1.0 - pupilCore * 0.88 );
  reflectedLight.directDiffuse *= ( 1.0 - pupilCore * 0.95 );
  #ifdef USE_SHEEN
    sheenSpecularDirect *= ( 1.0 - pupilCore );
    sheenSpecularIndirect *= ( 1.0 - pupilCore );
  #endif
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 lp = vOwlLocalPos;
  float eyeSide = lp.x >= 0.0 ? 1.0 : -1.0;
  vec2 eDelta = ( lp.xy - vec2( eyeSide * 0.245, 1.24 ) ) / 0.155;
  float lidEdge = mix( 1.12, -0.78, clamp( uOwlBlink, 0.0, 1.0 ) ) - 0.14 * eDelta.x * eDelta.x;
  float lidOpen = 1.0 - smoothstep( lidEdge - 0.08, lidEdge + 0.04, eDelta.y );

  float eyeZone = ( 1.0 - smoothstep( 0.7, 0.98, length( eDelta ) ) )
    * smoothstep( 0.26, 0.4, lp.z ) * lidOpen;
  totalEmissiveRadiance *= ( 1.0 - eyeZone );

  float inPupilZone = ( 1.0 - smoothstep( 0.56, 0.78, length( eDelta ) ) )
    * smoothstep( 0.3, 0.44, lp.z ) * lidOpen;

  float mainSparkle = 1.0 - smoothstep( 0.085, 0.145, length( ( eDelta - vec2( 0.23, 0.24 ) ) * vec2( 1.15, 0.92 ) ) );
  float tinySparkle = 1.0 - smoothstep( 0.032, 0.068, length( eDelta - vec2( -0.22, -0.2 ) ) );
  totalEmissiveRadiance += vec3( 1.45, 1.43, 1.38 ) * ( mainSparkle * 0.95 + tinySparkle * 0.42 ) * inPupilZone;
}`,
      );
  };

  mat.needsUpdate = true;
  return { material: mat, uniforms: sharedUniforms };
}

export async function createMiniatureOwl(opts: MiniatureOwlOptions): Promise<MiniatureOwlHandle> {
  const texLoader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, opts.renderer.capabilities.getMaxAnisotropy());

  const [loaded, frontTex, backTex, sideTex] = await Promise.all([
    loadModel('./assets/owl_mesh.manifest.json', {
      gltfLoader: opts.gltfLoader,
      name: 'owl_mesh_geo',
      role: 'hero',
      boundsShape: 'cylinder',
      castShadow: true,
      receiveShadow: true,
    }),
    loadProjectionTexture(texLoader, './assets/owl_proj/owl_front.webp', maxAniso),
    loadProjectionTexture(texLoader, './assets/owl_proj/owl_back.webp', maxAniso),
    loadProjectionTexture(texLoader, './assets/owl_proj/owl_side.webp', maxAniso),
  ]);

  const { material, uniforms } = createNanoBananaProjectedOwlMaterial(frontTex, backTex, sideTex);

  // Extract & bake normalized owl-space vertices, weld split vertices for smooth normals,
  // and compute topology-smoothed 12-bone skin weights!
  loaded.object.updateMatrixWorld(true);
  const invRoot = loaded.object.matrixWorld.clone().invert();
  const posChunks: Float32Array[] = [];
  let totalVerts = 0;

  loaded.object.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const srcMesh = obj as THREE.Mesh;
      const posAttr = srcMesh.geometry.getAttribute('position');
      if (!posAttr) return;

      const relMatrix = invRoot.clone().multiply(srcMesh.matrixWorld);
      const idxAttr = srcMesh.geometry.getIndex();
      const count = idxAttr ? idxAttr.count : posAttr.count;
      const chunk = new Float32Array(count * 3);
      const tmpV = new THREE.Vector3();

      for (let i = 0; i < count; i++) {
        const vi = idxAttr ? idxAttr.getX(i) : i;
        tmpV.fromBufferAttribute(posAttr, vi).applyMatrix4(relMatrix);
        chunk[i * 3] = tmpV.x;
        chunk[i * 3 + 1] = tmpV.y;
        chunk[i * 3 + 2] = tmpV.z;
      }
      posChunks.push(chunk);
      totalVerts += count;
    }
  });

  const mergedPos = new Float32Array(totalVerts * 3);
  let writeOffset = 0;
  for (const chunk of posChunks) {
    mergedPos.set(chunk, writeOffset);
    writeOffset += chunk.length;
  }

  const plainGeo = new THREE.BufferGeometry();
  plainGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  const weldedGeo = mergeVertices(plainGeo, 1e-4);
  plainGeo.dispose();
  weldedGeo.computeVertexNormals();
  computeOwlSkinWeights(weldedGeo);

  // Create real 12-bone Skeleton + SkinnedMesh
  const { rootBone, skeleton } = createOwlSkeleton();
  const skinnedMesh = new THREE.SkinnedMesh(weldedGeo, material);
  skinnedMesh.name = 'owl_skinned_mesh';
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false; // prevent false frustum culling during hops/flaps
  skinnedMesh.add(rootBone);
  skinnedMesh.bind(skeleton);

  const root = new THREE.Group();
  root.name = 'baby_owl';
  root.add(skinnedMesh);

  const scale = opts.scale ?? 1.0;
  if (scale !== 1.0) {
    root.scale.setScalar(scale);
  }

  // Wire AnimationMixer + 5 expressive AnimationClips
  const mixer = new THREE.AnimationMixer(skinnedMesh);
  const clips = createOwlAnimationClips();
  const actions = {} as Record<OwlAnimationName, THREE.AnimationAction>;
  for (const name of OWL_ANIMATION_NAMES) {
    actions[name] = mixer.clipAction(clips[name]);
    actions[name].setLoop(THREE.LoopRepeat, Infinity);
  }

  let currentAnim: OwlAnimationName = opts.initialAnimation ?? 'idle';
  actions[currentAnim].play();
  mixer.update(0);

  let manualBlinkTimer = -1;
  let deterministicMode = false;
  let lastElapsed = 0;

  const play = (name: OwlAnimationName, fadeSec = 0.28): void => {
    deterministicMode = false;
    if (name === currentAnim && actions[name].isRunning()) return;
    const prev = actions[currentAnim];
    const next = actions[name];
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prev && prev !== next && fadeSec > 0) {
      prev.crossFadeTo(next, fadeSec, false);
    } else if (prev && prev !== next) {
      prev.stop();
    }
    currentAnim = name;
  };

  const blink = (): void => {
    manualBlinkTimer = 0;
  };

  const setDeterministicPose = (
    name: OwlAnimationName,
    timeSec: number,
    blinkOverride?: number,
  ): void => {
    deterministicMode = true;
    for (const k of OWL_ANIMATION_NAMES) {
      actions[k].stop();
    }
    currentAnim = name;
    actions[name].reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    mixer.setTime(Math.max(0, timeSec));
    skeleton.update();
    if (blinkOverride !== undefined) {
      uniforms.uOwlBlink.value = THREE.MathUtils.clamp(blinkOverride, 0, 1);
    } else {
      uniforms.uOwlBlink.value = 0;
    }
  };

  const update = (dt: number, elapsed: number): void => {
    if (deterministicMode) return;

    // Support deterministic renderFrame(timeSec) jumps cleanly!
    const delta = Math.abs(elapsed - lastElapsed - dt) > 0.08 ? 0 : Math.min(Math.max(dt, 0), 0.1);
    if (elapsed === 0) {
      mixer.setTime(0);
    } else if (delta > 0) {
      mixer.update(delta);
    } else {
      mixer.setTime(elapsed);
    }
    lastElapsed = elapsed;

    // Natural periodic blink (~every 4.3s) + manual blink trigger (open at elapsed === 0!)
    let blinkVal = 0;
    if (manualBlinkTimer >= 0) {
      manualBlinkTimer += Math.max(dt, 0.016);
      const dur = 0.2;
      if (manualBlinkTimer >= dur) {
        manualBlinkTimer = -1;
      } else {
        blinkVal = Math.sin((manualBlinkTimer / dur) * Math.PI);
      }
    } else if (elapsed > 0.2) {
      const cycle = elapsed % 4.3;
      if (cycle > 4.02 && cycle < 4.22) {
        blinkVal = Math.sin(((cycle - 4.02) / 0.2) * Math.PI);
      }
    }
    uniforms.uOwlBlink.value = blinkVal;
  };

  const dispose = (): void => {
    mixer.stopAllAction();
    frontTex.dispose();
    backTex.dispose();
    sideTex.dispose();
    material.dispose();
    weldedGeo.dispose();
    skeleton.dispose();
    loaded.dispose();
  };

  return {
    root,
    skinnedMesh,
    skeleton,
    rootBone,
    mixer,
    clips,
    actions,
    model: loaded,
    material,
    play,
    blink,
    setDeterministicPose,
    getCurrentAnimation: () => currentAnim,
    getHopHeight: () => Math.max(0, rootBone.position.y * scale),
    update,
    dispose,
  };
}
