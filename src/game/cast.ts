import { dressFox } from '../characters/scar';
import { eyeControls } from './attention';
import { Pose, envelope } from './pose';
import { cottages, landmarks, lodgeFloor, postSites } from './layout';
import * as T from 'three';
import type { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { contact } from './yard';
import { VALLEY_LANDMARKS, terrainHeightAt } from '../world/env';
import { createMiniatureOwl, type MiniatureOwlHandle, type OwlAnimationName } from '../owl';
import type { CharacterId } from './net';

const GLTF_NAMES = [
  'girl_pigtails',
  'boy_striped',
  'grandpa',
  'kitten',
  'fairy_spring',
  'fairy_autumn',
  'phoenix_chick',
] as const;

const SCALES: Record<CharacterId, number> = {
  girl_pigtails: 1.64,
  boy_striped: 1.56,
  grandpa: 1.98,
  kitten: 1.15,
  fairy_spring: 1.05,
  fairy_autumn: 1.02,
  phoenix_chick: 1.08,
  owl: 0.72,
};

let bridgeElevationFn: ((x: number, z: number) => number | null) | null = null;
export function setBridgeHeightProvider(fn: (x: number, z: number) => number | null) {
  bridgeElevationFn = fn;
}

export function ground(x: number, z: number, upper = false) {
  const bridgeY = bridgeElevationFn?.(x, z);
  if (bridgeY !== null && bridgeY !== undefined) return bridgeY;

  const y = lodgeFloor(x, z, upper) ?? Math.max(-0.04, terrainHeightAt(x, z));
  return y;
}

export function makeNameplate(label: string): T.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 320, 84);
  ctx.font = '850 33px Nunito, system-ui, sans-serif';
  ctx.shadowColor = '#102139';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#132942bb';
  ctx.lineWidth = 5;
  ctx.fillStyle = '#fff5da';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(label, 160, 42, 265);
  ctx.fillText(label, 160, 42, 265);

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }),
  );
  sprite.renderOrder = 15;
  sprite.material.sizeAttenuation = false;
  sprite.material.toneMapped = false;
  sprite.material.opacity = 0;
  sprite.visible = false;
  sprite.name = label;
  return sprite;
}

// Hide a whole label behind a building instead of letting foreground objects
// cut individual letters in half. Small props and glass can sit behind the text.
const buildings = cottages.map(({ x, z, w, d, angle }) => ({
  inverse: new T.Matrix4().makeRotationY(angle).setPosition(x, 0, z).invert(),
  bounds: new T.Box3(new T.Vector3(-w / 2, 0, -d / 2), new T.Vector3(w / 2, 4.1, d / 2)),
}));
const lodgeBounds = new T.Box3(
  new T.Vector3(-8, 0, landmarks.cottage.z - 5.5),
  new T.Vector3(8, 7.4, landmarks.cottage.z + 5.5),
);
const destination = new T.Vector3(),
  hit = new T.Vector3(),
  sight = new T.Ray(),
  localSight = new T.Ray();
function behindBuilding(sprite: T.Sprite, camera: T.PerspectiveCamera) {
  sprite.getWorldPosition(destination);
  const range = destination.distanceToSquared(camera.position);
  sight.origin.copy(camera.position);
  sight.lookAt(destination);
  function blocked(ray: T.Ray, bounds: T.Box3) {
    return ray.intersectBox(bounds, hit) !== null && hit.distanceToSquared(ray.origin) < range;
  }
  if (!lodgeBounds.containsPoint(destination) && blocked(sight, lodgeBounds)) return true;
  for (const house of buildings)
    if (blocked(localSight.copy(sight).applyMatrix4(house.inverse), house.bounds)) return true;
  return false;
}
export function fadeName(
  sprite: T.Sprite,
  distance: number,
  camera: T.PerspectiveCamera,
  village = true,
) {
  const opacity = 1 - T.MathUtils.smoothstep(distance, 2.1, 3.25);
  sprite.visible = opacity > 0.015;
  if (!sprite.visible) return;
  if (village && behindBuilding(sprite, camera)) {
    sprite.visible = false;
    return;
  }
  sprite.material.opacity = opacity;
  const height =
    2 *
    Math.tan(T.MathUtils.degToRad(camera.fov * 0.5)) *
    T.MathUtils.clamp(35 / window.innerHeight, 0.032, 0.065);
  sprite.scale.set((height * 320) / 84, height, 1);
}

export class Actor {
  animateDetails?: (time: number) => void;
  private bubble?: T.Sprite;
  private speechStart = 0;
  private speechLife = 0;
  private typing = false;
  private dots = 0;
  get speaking() {
    return this.bubble?.visible ? this.bubble.name : '';
  }
  setTyping(on: boolean) {
    if (!on) {
      if (this.typing) this.setSpeechBubble(null);
      return;
    }
    if (this.bubble && !this.typing && performance.now() < this.speechStart + this.speechLife)
      return;
    this.setSpeechBubble('•••', 14);
    this.typing = true;
  }
  setSpeechBubble(text: string | null, durationSec?: number) {
    if (this.bubble) {
      this.bubble.removeFromParent();
      this.bubble.material.map?.dispose();
      this.bubble.material.dispose();
      this.bubble = undefined;
    }
    this.typing = false;
    if (!text) return;
    const canvas = document.createElement('canvas'),
      c = canvas.getContext('2d')!;
    const font = '850 32px Nunito, sans-serif';
    c.font = font;
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/(\s+)/)) {
      if (c.measureText(line + word).width > 532 && line.trim()) {
        lines.push(line.trim());
        line = '';
      }
      for (const ch of word) {
        if (c.measureText(line + ch).width > 532) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    if (line.trim()) lines.push(line.trim());
    if (lines.length > 3) lines.push(lines.splice(2).join(' '));
    const width = (canvas.width = Math.ceil(
        Math.min(532, Math.max(...lines.map((s) => c.measureText(s).width))) + 62,
      )),
      height = (canvas.height = lines.length * 41 + 53);
    c.font = font;
    c.fillStyle = '#fff7df';
    c.strokeStyle = '#deb36c';
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.beginPath();
    c.roundRect(4, 4, width - 8, height - 29, 30);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(width / 2 - 17, height - 26);
    c.lineTo(width / 2, height - 5);
    c.lineTo(width / 2 + 17, height - 26);
    c.stroke();
    c.fill();
    c.fillStyle = '#422d25';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach((s, j) => c.fillText(s, width / 2, 35 + 41 * j, width - 45));
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const sp = (this.bubble = new T.Sprite(
      new T.SpriteMaterial({
        map,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        transparent: true,
        sizeAttenuation: false,
      }),
    ));
    sp.name = text;
    sp.renderOrder = 120;
    sp.center.set(0.5, 0);
    this.root.add(sp);
    this.speechStart = performance.now();
    this.speechLife = (durationSec ?? 5.5 + text.length / 30) * 1000;
  }
  private speech(viewer: T.Vector3, camera: T.PerspectiveCamera) {
    const sp = this.bubble;
    if (!sp) return;
    const age = performance.now() - this.speechStart;
    if (age > this.speechLife) {
      this.setSpeechBubble(null);
      return;
    }
    const d = this.root.position.distanceTo(viewer);
    const factor = (2 * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
    const distance = camera.position.distanceTo(this.root.position);
    sp.position.y =
      this.scale +
      0.22 +
      this.model.position.y -
      this.baseOffsetY +
      (this.nameShown ? 0.26 + distance * factor * 19 : 0) +
      0.035 * Math.sin(age * 0.004);
    sp.visible = this.model.visible && d < 26 && (!this.village || !behindBuilding(sp, camera));
    if (!sp.visible) return;
    const pop = 1 - Math.exp(-age * 0.021) * Math.cos(age * 0.025);
    const scale = pop * factor * Math.min(0.49, innerWidth / 700);
    sp.scale.set(sp.material.map!.image.width * scale, sp.material.map!.image.height * scale, 1);
    this.dots = 0.72 + 0.28 * Math.sin(age * 0.009);
    sp.material.opacity =
      Math.min(1, (this.speechLife - age) / 440) * (this.typing ? this.dots : 1);
  }
  village = true;
  upstairs = false;
  readonly root = new T.Group();
  readonly mixer: T.AnimationMixer | null;
  readonly actions: Record<string, T.AnimationAction> = {};
  readonly shade: T.Mesh;
  readonly model: T.Object3D;
  readonly penumbra: T.Mesh;
  readonly isFlying: boolean;
  readonly pose: Pose;
  private readonly casters: T.Mesh[] = [];
  private gestureName = '';
  private gestureTime = 0;
  private warmWeight = 0;
  private active = '';
  gaze?: number[];
  get canLook() {
    return ['Idle', 'Sit', 'Hover', 'Walk'].includes(this.gestureName);
  }

  get resting() {
    return this.active === 'Idle' && this.gestureName === 'Idle';
  }
  private locoBlend = 0;
  private owlHandle: MiniatureOwlHandle | null = null;
  private labelSprite: T.Sprite | null = null;
  private prevYaw = 0;
  private bank = 0;
  private pitchLean = 0;
  private baseOffsetY: number;
  get liftHeight() {
    return this.model.position.y - this.baseOffsetY - (this.isFlying ? 0.58 : 0);
  }
  floorHeight?: number;

  constructor(
    source: {
      gltf?: GLTF;
      owl?: MiniatureOwlHandle;
      cloneScene?: T.Object3D;
      clips?: T.AnimationClip[];
    },
    readonly id: CharacterId,
    readonly scale: number,
    map: T.Texture,
  ) {
    this.isFlying = id === 'fairy_spring' || id === 'fairy_autumn' || id === 'phoenix_chick';
    this.root.name = id;
    this.root.userData.stageblock = { role: 'actor', allowFloat: true, allowOverlap: true };

    if (source.owl) {
      this.owlHandle = source.owl;
      this.model = source.owl.root;
      this.baseOffsetY = 0;
      this.mixer = null;
      this.root.add(source.owl.root);
    } else {
      const sceneObj = source.cloneScene ?? source.gltf!.scene;
      const clips = source.clips ?? source.gltf!.animations;
      this.model = sceneObj;
      sceneObj.scale.setScalar(scale);
      this.baseOffsetY = scale * (id === 'kitten' ? 0.342 : id === 'phoenix_chick' ? 0.41 : 0.496);
      sceneObj.position.y = this.baseOffsetY;
      sceneObj.traverse((n) => {
        if (!(n instanceof T.Mesh)) return;
        n.castShadow = true;
        n.receiveShadow = false;
        // A padded bind-pose sphere covers the limbs during gestures. Avoid
        // recomputing skinned vertices or drawing every rig behind the camera.
        if (n instanceof T.SkinnedMesh) {
          this.gaze = eyeControls(n, id);
          if (!n.geometry.boundingSphere) n.geometry.computeBoundingSphere();
          n.boundingSphere = n.geometry.boundingSphere!.clone();
          n.boundingSphere.radius *= 1.65;
        }
        n.frustumCulled = true;
        this.casters.push(n);
        if (n.material instanceof T.MeshStandardMaterial) {
          n.material.envMapIntensity = 0.68;
          n.material.emissiveMap = n.material.map;
          n.material.emissive.set(0xffdfc8);
          n.material.emissiveIntensity = n instanceof T.SkinnedMesh ? 0.08 : 0;
        }
      });
      this.mixer = new T.AnimationMixer(sceneObj);
      for (const clip of clips) this.actions[clip.name] = this.mixer.clipAction(clip);
      this.root.add(sceneObj);
    }

    this.pose = new Pose(this.root, this.model, scale);
    this.shade = contact(map, scale * 0.85, scale * (id === 'kitten' ? 1.24 : 0.64), 0.92);
    this.penumbra = contact(map, scale * 1.26, scale * 0.82, 0.52);

    if (!this.owlHandle && Object.keys(this.actions).length > 0) {
      this.play(Object.keys(this.actions)[0], 1, 0);
    }
  }

  setLabel(name: string | null) {
    if (this.labelSprite) {
      this.root.remove(this.labelSprite);
      (this.labelSprite.material as T.SpriteMaterial).map?.dispose();
      (this.labelSprite.material as T.SpriteMaterial).dispose();
      this.labelSprite = null;
    }
    if (!name) return;
    const sp = makeNameplate(name);

    this.labelSprite = sp;
    this.root.add(sp);
  }

  private fadeMaterials?: T.Material[];
  cameraFade(amount: number) {
    this.model.visible = amount > 0.01;
    if (amount === 0 || (!this.fadeMaterials && amount === 1)) return;
    if (!this.fadeMaterials) {
      this.fadeMaterials = [];
      for (const mesh of this.casters)
        if (!Array.isArray(mesh.material) && !mesh.material.transparent) {
          mesh.material = mesh.material.clone();
          this.fadeMaterials.push(mesh.material);
        }
    }
    for (const mat of this.fadeMaterials) {
      if (mat.transparent !== amount < 1) {
        mat.transparent = amount < 1;
        mat.needsUpdate = true;
      }
      mat.opacity = amount;
    }
  }
  get name() {
    return this.labelSprite?.name;
  }
  get nameShown() {
    return !!this.labelSprite?.visible && this.root.visible;
  }
  showName(viewer: T.Vector3, camera: T.PerspectiveCamera, rangeScale = 1) {
    this.speech(viewer, camera);
    const label = this.labelSprite;
    if (!label) return;
    label.position.y =
      (this.id === 'owl' ? 1.65 : this.scale + 0.42) + this.model.position.y - this.baseOffsetY;
    fadeName(
      label,
      viewer === this.root.position ? Infinity : viewer.distanceTo(this.root.position) / rangeScale,
      camera,
      this.village,
    );
  }
  updateShadow(viewer: T.Vector3) {
    if (!this.root.visible) return;
    const near = this.root.position.distanceToSquared(viewer) < 13 ** 2;
    for (const mesh of this.casters) mesh.castShadow = near;
  }
  setVisible(visible: boolean) {
    this.root.visible = visible;
    this.shade.visible = visible;
    this.penumbra.visible = visible;
  }

  play(name: string, speed = 1, fade = 0.24, seated = false) {
    if (this.gestureName !== name) {
      this.gestureName = name;
      this.gestureTime = 0;
    }
    if (this.pose.arms && ['Wave', 'WarmHands', 'Wish', 'Cheer'].includes(name)) {
      name = seated ? 'Sit' : 'Idle';
    }
    if (this.owlHandle) {
      const owlMap: Record<string, OwlAnimationName> = {
        Idle: 'idle',
        Walk: 'waddle',
        Run: 'hop',
        Skate: 'hop',
        Jump: 'happyFlap',
        Wish: 'happyFlap',
        Cheer: 'happyFlap',
        Wave: 'idle',
        LookAround: 'lookAround',
        Sit: 'idle',
        WarmHands: 'lookAround',
        Hover: 'idle',
        Fly: 'happyFlap',
      };
      const target = owlMap[name] ?? 'idle';
      if (this.active !== target) {
        this.owlHandle.play(target, fade);
        this.active = target;
      }
      return;
    }

    let resolved = name;
    if (!this.actions[resolved]) {
      if (resolved === 'Idle' && this.actions.Hover) resolved = 'Hover';
      else if (resolved === 'Walk' && this.actions.Hover) resolved = 'Hover';
      else if (resolved === 'Run' && this.actions.Fly) resolved = 'Fly';
      else if (resolved === 'Jump' && this.actions.Pounce) resolved = 'Pounce';
      else if (resolved === 'Jump' && this.actions.Fly) resolved = 'Fly';
      else if (resolved === 'Skate' && this.actions.Fly) resolved = 'Fly';
      else if (resolved === 'Skate' && this.actions.Walk) resolved = 'Walk';
      else resolved = Object.keys(this.actions)[0];
    }

    const action = this.actions[resolved];
    if (!action) return;
    if (this.active !== resolved) {
      // Smoothly stop any active locomotion dual-blend clip before switching to an emote/idle
      for (const [k, act] of Object.entries(this.actions)) {
        if (k !== resolved && act.isRunning()) act.fadeOut(fade);
      }
      action.reset().setEffectiveWeight(1).play();
      if (fade) action.fadeIn(fade);
      this.active = resolved;
    }
    action.timeScale = speed;
  }

  /**
   * Phase-locked dual-clip locomotion blending: smoothly morphs Walk -> Run without any
   * leg pop, glitch, or hyper-speed shuffling as runBlend eases 0 -> 1 after holding a direction.
   */
  moveBlended(
    dt: number,
    x: number,
    z: number,
    yaw: number,
    speed: number,
    runBlend: number,
    skating = false,
  ) {
    if (this.isFlying) {
      this.play(runBlend > 0.45 ? 'Fly' : 'Hover', 1 + runBlend * 0.25, 0.3);
      this.step(dt, x, z, yaw, 0.14 * Math.sin(performance.now() * 0.004));
      return;
    }
    if (this.owlHandle) {
      this.play(runBlend > 0.45 ? 'Run' : 'Walk', 1, 0.28);
      const hopLift =
        runBlend > 0.35 ? Math.abs(Math.sin(performance.now() * 0.011)) * 0.22 * runBlend : 0;
      this.step(dt, x, z, yaw, hopLift);
      return;
    }
    if (skating && this.actions.Skate) {
      this.play('Skate', T.MathUtils.clamp(speed * 0.26, 0.65, 1.35), 0.28);
      this.step(dt, x, z, yaw);
      return;
    }

    const walkAct = this.actions.Walk;
    const runAct = this.actions.Run;
    if (!walkAct || !runAct) {
      this.move(dt, x, z, yaw, speed, runBlend > 0.5, skating);
      return;
    }

    const rb = T.MathUtils.clamp(runBlend, 0, 1);
    this.locoBlend += (rb - this.locoBlend) * Math.min(1, dt * 8);
    const wRun = this.locoBlend;
    const wWalk = 1 - wRun;

    // Fade out any non-locomotion clip cleanly once
    if (this.active !== '__LOCO__') {
      for (const [k, act] of Object.entries(this.actions)) {
        if (k !== 'Walk' && k !== 'Run' && act.isRunning()) act.fadeOut(0.24);
      }
      if (!walkAct.isRunning()) walkAct.reset().play();
      if (!runAct.isRunning()) runAct.reset().play();
      walkAct.setEffectiveWeight(wWalk);
      runAct.setEffectiveWeight(wRun);
      this.gestureName = '';
      this.active = '__LOCO__';
    }

    // Calibrated natural strides (never frantic fast-shuffling!)
    const walkStride =
      this.scale * (this.id === 'kitten' ? 0.56 : this.id === 'grandpa' ? 0.68 : 0.88);
    const runStride = this.scale * (this.id === 'kitten' ? 0.92 : 1.48);
    const blendedStride = T.MathUtils.lerp(walkStride, runStride, wRun);
    const walkDur = walkAct.getClip().duration;
    const runDur = runAct.getClip().duration;

    // Master cycle frequency matched smoothly to physical ground speed & clamped to natural range
    const cycleRate = T.MathUtils.clamp(speed / Math.max(0.4, blendedStride), 0.55, 2.05);
    walkAct.timeScale = cycleRate * walkDur;
    runAct.timeScale = cycleRate * runDur;

    // Keep Walk & Run strictly phase-locked so footfalls align 100% smoothly across the blend!
    if (wWalk > 0.02 && wRun > 0.02) {
      const phase = (walkAct.time / walkDur) % 1;
      runAct.time = phase * runDur;
    }

    walkAct.setEffectiveWeight(wWalk);
    runAct.setEffectiveWeight(wRun);

    // Gentle forward athletic lean proportional to runBlend
    const targetLean = wRun * 0.085;
    this.pitchLean += (targetLean - this.pitchLean) * Math.min(1, dt * 6);
    this.model.rotation.x = this.pitchLean;

    this.step(dt, x, z, yaw);
  }

  step(dt: number, x: number, z: number, yaw: number, lift = 0, snap = false, overrideY?: number) {
    this.pose.clear();
    const p = this.root.position;
    p.x = x;
    p.z = z;
    const gY = overrideY ?? this.floorHeight ?? ground(x, z, this.upstairs);
    p.y = snap ? gY : gY + (p.y - gY) * Math.exp(-dt * 20);

    const floatLift = this.isFlying ? 0.58 + lift : lift;
    const targetY = this.baseOffsetY + floatLift;
    this.model.position.y =
      this.isFlying && !snap
        ? T.MathUtils.lerp(this.model.position.y, targetY, 1 - Math.exp(-dt * 8))
        : targetY;

    const dYaw = Math.atan2(
      Math.sin(yaw - this.root.rotation.y),
      Math.cos(yaw - this.root.rotation.y),
    );
    this.root.rotation.y += dYaw * (snap ? 1 : 1 - Math.exp(-dt * 12));

    const turnRate =
      dt > 0.001 ? Math.atan2(Math.sin(yaw - this.prevYaw), Math.cos(yaw - this.prevYaw)) / dt : 0;
    this.prevYaw = yaw;
    const targetBank =
      snap || (this.active !== '__LOCO__' && !['Walk', 'Run', 'Skate', 'Fly'].includes(this.active))
        ? 0
        : T.MathUtils.clamp(-turnRate * 0.04, -0.2, 0.2);
    this.bank += (targetBank - this.bank) * Math.min(1, dt * 8);
    this.model.rotation.z = this.bank;
    if (this.active !== '__LOCO__') {
      this.pitchLean *= Math.exp(-dt * 10);
      this.model.rotation.x = this.pitchLean;
    }

    this.shade.rotation.y = this.root.rotation.y;
    this.shade.position.set(x, gY + 0.036, z);
    this.penumbra.position.set(x + 0.14, gY + 0.033, z + 0.115);
    this.penumbra.rotation.y = -0.55;
    const effectiveLift = Math.max(0, floatLift);
    this.penumbra.scale.setScalar(1 / (1 + effectiveLift * 0.28));
    this.shade.scale.setScalar(1 / (1 + effectiveLift * 0.16));
    (this.shade.material as T.MeshBasicMaterial).opacity = 0.9 / (1 + effectiveLift * 2.1);
    (this.penumbra.material as T.MeshBasicMaterial).opacity = 0.5 / (1 + effectiveLift * 0.8);

    if (this.owlHandle) {
      this.owlHandle.update(dt, performance.now() * 0.001);
      if (this.gestureName === 'Wave') {
        const t = (this.gestureTime += dt);
        const w = envelope(t, 0.33, 1.21, 1.57);
        this.pose.tilt(
          'owl_wing_R_upper',
          -0.14 * w,
          0.12 * w,
          (0.67 + 0.22 * Math.sin(t * 11)) * w,
        );
        this.pose.tilt('owl_wing_R_tip', 0, 0, 0.33 * Math.sin(t * 11 - 0.48) * w);
        this.pose.tilt('owl_head', 0, 0, -0.14 * w);
      }
    } else {
      this.mixer?.update(dt);
      this.animateDetails?.(this.mixer!.time);
      this.gestureTime += dt;
      if (this.active === 'Sit' && this.pose.arms) {
        // The seat anchor is the bench surface, not the avatar's standing floor.
        const hips = this.pose.bones.Hips;
        this.model.position.y = 0.103 - hips.position.y * this.scale;
      }
      if (this.id === 'phoenix_chick' && this.gestureName === 'Wave') {
        const t = this.gestureTime,
          w = envelope(t, 0.29, 1.14, 1.53);
        this.pose.tilt('WingL', -0.27 * w, 0, 0.48 * w);
        this.pose.tilt('TipL', 0, 0, 0.43 * w * Math.sin(t * 12));
        this.pose.tilt('Head', 0.13 * w, 0, -0.14 * w);
      }
      if (this.active === 'Idle' || this.active === 'Sit' || this.active === 'Hover') {
        const warm = this.gestureName === 'WarmHands';
        this.warmWeight = T.MathUtils.clamp(this.warmWeight + ((warm ? 1 : -1) * dt) / 0.31, 0, 1);
        if (this.warmWeight > 0)
          this.pose.gesture('WarmHands', this.gestureTime, this.active === 'Sit', this.warmWeight);
        if (!warm) this.pose.gesture(this.gestureName, this.gestureTime, this.active === 'Sit');
      } else this.warmWeight = 0;
    }
  }

  move(
    dt: number,
    x: number,
    z: number,
    yaw: number,
    speed: number,
    running = false,
    skating = false,
  ) {
    if (this.isFlying) {
      this.play(running || speed > 2.4 ? 'Fly' : 'Hover', 1 + Math.min(0.45, speed * 0.12));
      this.step(dt, x, z, yaw, 0.14 * Math.sin(performance.now() * 0.004));
      return;
    }
    if (this.owlHandle) {
      this.play(running || speed > 2.2 ? 'Run' : 'Walk');
      const hopLift = running ? Math.abs(Math.sin(performance.now() * 0.011)) * 0.24 : 0;
      this.step(dt, x, z, yaw, hopLift);
      return;
    }
    if (skating && this.actions.Skate) {
      this.play('Skate', Math.max(0.75, speed * 0.42));
      this.step(dt, x, z, yaw);
      return;
    }
    const clip = running && this.actions.Run ? 'Run' : 'Walk';
    const stride =
      this.scale *
      (this.id === 'kitten'
        ? running
          ? 0.92
          : 0.56
        : this.id === 'grandpa'
          ? 0.68
          : running
            ? 1.48
            : 0.88);
    const act = this.actions[clip];
    const rate = act ? T.MathUtils.clamp((act.getClip().duration * speed) / stride, 0.65, 1.55) : 1;
    this.play(clip, rate);
    this.step(dt, x, z, yaw);
  }

  dispose(parent: T.Group) {
    this.setSpeechBubble(null);
    this.fadeMaterials?.forEach((mat) => mat.dispose());
    parent.remove(this.root, this.shade, this.penumbra);
    this.setLabel(null);
    this.owlHandle?.dispose();
  }
}

interface JobWaypoint {
  x: number;
  z: number;
  faceX: number;
  faceZ: number;
  workClip: string;
  dwellSec: number;
}

export async function loadCast(
  loader: GLTFLoader,
  renderer: T.WebGLRenderer,
  shadow: T.Texture,
  loaded: () => void,
) {
  const templates = new Map<CharacterId, { gltf: GLTF }>();
  const primaryActors = new Map<CharacterId, Actor>();

  await Promise.all(
    GLTF_NAMES.map(async (id) => {
      const g = await loader.loadAsync('./cast/' + id + '.glb');
      templates.set(id, { gltf: g });
      const actor = new Actor({ gltf: g }, id, SCALES[id], shadow);
      primaryActors.set(id, actor);
      loaded();
    }),
  );

  const owlHandle = await createMiniatureOwl({
    gltfLoader: loader,
    renderer,
    scale: SCALES.owl,
    initialAnimation: 'idle',
  });
  const owlActor = new Actor({ owl: owlHandle }, 'owl', SCALES.owl, shadow);
  primaryActors.set('owl', owlActor);

  const group = new T.Group();
  group.name = 'Christmas friends';
  for (const a of primaryActors.values()) group.add(a.shade, a.penumbra, a.root);

  const girl = primaryActors.get('girl_pigtails')!;
  const boy = primaryActors.get('boy_striped')!;
  const grandpa = primaryActors.get('grandpa')!;
  const cat = primaryActors.get('kitten')!;
  const spring = primaryActors.get('fairy_spring')!;
  const autumn = primaryActors.get('fairy_autumn')!;
  const bird = primaryActors.get('phoenix_chick')!;
  const owl = primaryActors.get('owl')!;

  async function spawnExtraActor(id: CharacterId | 'fox', label: string): Promise<Actor> {
    if (id === 'owl') {
      const oh = await createMiniatureOwl({
        gltfLoader: loader,
        renderer,
        scale: SCALES.owl,
        initialAnimation: 'idle',
      });
      const a = new Actor({ owl: oh }, 'owl', SCALES.owl, shadow);
      a.setLabel(label);
      group.add(a.shade, a.penumbra, a.root);
      return a;
    }
    const rig = id === 'fox' ? 'girl_pigtails' : id;
    const tpl = templates.get(rig)!;
    const cloned = cloneSkinned(tpl.gltf.scene);
    let animateDetails;
    if (id === 'fox') {
      const skin: T.Mesh[] = [];
      cloned.traverse((node) => {
        if (node instanceof T.Mesh) skin.push(node);
      });
      for (const mesh of skin) mesh.removeFromParent();
      animateDetails = dressFox(cloned);
    }
    const a = new Actor(
      { cloneScene: cloned, clips: tpl.gltf.animations },
      rig,
      SCALES[rig],
      shadow,
    );
    a.animateDetails = animateDetails;
    a.root.name = id;
    a.setLabel(label);
    group.add(a.shade, a.penumbra, a.root);
    return a;
  }

  // Dedicated boy NPC for Billu so Billu is always a boy regardless of the player's avatar choice.
  const billu = await spawnExtraActor('boy_striped', 'Billu');

  for (const [actor, name] of [
    [owl, 'Owl'],
    [spring, 'Lemon'],
    [autumn, 'Maples'],
    [cat, 'Debs'],
    [bird, 'Red'],
    [grandpa, 'Barry'],
  ] as const)
    actor.setLabel(name);

  const start = new T.Vector2(0.0, -3.1);

  // Purposeful Job Stations for each character!
  const bx = VALLEY_LANDMARKS.bonfire.x;
  const bz = VALLEY_LANDMARKS.bonfire.z;
  const wx = VALLEY_LANDMARKS.wishingTree.x;
  const wz = VALLEY_LANDMARKS.wishingTree.z;

  // 1. Old Man — Bonfire Keeper & Cocoa Host (Woodpile -> Stoke Fire -> Cocoa Table -> Rest)
  const grandpaJobs: JobWaypoint[] = [
    {
      x: bx + 3.6,
      z: bz - 2.1,
      faceX: bx + 4.8,
      faceZ: bz - 2.6,
      workClip: 'WarmHands',
      dwellSec: 4.5,
    }, // Gathering firewood
    { x: bx + 1.8, z: bz - 1.1, faceX: bx, faceZ: bz, workClip: 'WarmHands', dwellSec: 6.0 }, // Stoking bonfire embers
    { x: bx + 0.1, z: bz + 2.3, faceX: bx, faceZ: bz + 3.25, workClip: 'Idle', dwellSec: 4.0 }, // Checking hot cocoa mugs
  ];

  // 2. Village Friend (Boy/Girl NPC) — Gift Wrapper & Snowman Sculptor
  const helperJobs: JobWaypoint[] = [
    { x: -5.5, z: -8.7, faceX: -6.5, faceZ: -9.3, workClip: 'WarmHands', dwellSec: 5 },
    { x: -7.6, z: -8.3, faceX: -8.8, faceZ: -8.6, workClip: 'Cheer', dwellSec: 4.8 },
    { x: 2.15, z: -7.7, faceX: 3.65, faceZ: -7.25, workClip: 'Idle', dwellSec: 3.5 },
  ];
  const phoenixRoute = [0, 1, 2, 3, 4, 5, 6, 8, 7].map((i) => {
    const [x, z] = postSites[i];
    return new T.Vector3(x, ground(x, z) + 2.2, z);
  });

  interface JobRunner {
    idx: number;
    dwell: number;
  }
  const grandpaState: JobRunner = { idx: 1, dwell: 2.0 };
  const helperState: JobRunner = { idx: 0, dwell: 1.5 };
  const phoenixState = { idx: 0, dwell: 0, sparkTimer: 0 };
  let catFollowTimer = 0;

  function stepWorker(
    actor: Actor,
    jobs: JobWaypoint[],
    state: JobRunner,
    dt: number,
    speedMps: number,
    localPos: T.Vector3,
    emoteClip: string | null,
    talking: boolean,
  ) {
    const job = jobs[state.idx];
    const p = actor.root.position;
    const distToPlayer = Math.hypot(localPos.x - p.x, localPos.z - p.z);
    if (talking || emoteClip || distToPlayer < 2.8) {
      const faceYaw = Math.atan2(localPos.x - p.x, localPos.z - p.z);
      actor.play(emoteClip ?? 'Idle');
      actor.step(dt, p.x, p.z, faceYaw);
      return;
    }

    const dx = job.x - p.x;
    const dz = job.z - p.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.25 && dt > 0) {
      const stepDist = Math.min(dist, speedMps * dt);
      const nx = p.x + (dx / dist) * stepDist;
      const nz = p.z + (dz / dist) * stepDist;
      actor.move(dt, nx, nz, Math.atan2(dx, dz), speedMps, false);
    } else {
      state.dwell += dt;
      const nearPlayer = distToPlayer < 3.6;
      const faceYaw = nearPlayer
        ? Math.atan2(localPos.x - p.x, localPos.z - p.z)
        : Math.atan2(job.faceX - p.x, job.faceZ - p.z);
      actor.play(nearPlayer ? 'Idle' : job.workClip);
      actor.step(dt, p.x, p.z, faceYaw);
      if (state.dwell >= job.dwellSec) {
        state.dwell = 0;
        state.idx = (state.idx + 1) % jobs.length;
      }
    }
  }

  function reset() {
    girl.step(0, start.x, start.y, -0.32, 0, true);
    boy.step(0, start.x, start.y, -0.32, 0, true);
    billu.step(0, -5.5, -8.7, -0.8, 0, true);
    grandpa.step(0, bx + 1.8, bz - 1.1, -2.1, 0, true);
    cat.step(0, 2.2, -4.6, 0.7, 0, true);
    // Owl perched right on the snowy stump beside the Wishing Tree!
    const ox = wx + 4.1;
    const oz = wz + 2.6;
    owl.step(0, ox, oz, -0.7, 0, true, ground(ox, oz) + 0.68);
    spring.step(0, wx + 2.6, wz + 2.4, 0.6, 2.2, true);
    autumn.step(0, -2.0, 2.8, 0.2, 1.4, true);
    bird.step(0, -3.5, -4.4, -0.5, 2.4, true);
  }
  reset();

  const emotes = new Map<string, { clip: string; time: number }>();

  let chase: T.Vector3 | undefined,
    pounce = 0;
  function chaseSnow(spot: T.Vector3) {
    if (spot.distanceTo(cat.root.position) < 7) {
      chase = spot.clone();
      pounce = 0;
    }
  }
  function updateJobs(
    dt: number,
    t: number,
    celebrate: boolean,
    controlledIds: Set<CharacterId>,
    localPos: T.Vector3,
    onSparkle?: (x: number, y: number, z: number, count?: number) => void,
    talkingTo: string | null = null,
    snowPartner?: string,
  ) {
    for (const [k, v] of emotes) {
      if (v.time <= dt) emotes.delete(k);
      else v.time -= dt;
    }
    const emoteOf = (name: string) =>
      talkingTo === name ? null : (emotes.get(name)?.clip ?? (celebrate ? 'Cheer' : null));

    // 1. Barry (Old Man) — Bonfire & Cocoa Keeper
    if (!controlledIds.has('grandpa') && snowPartner !== 'Barry') {
      stepWorker(
        grandpa,
        grandpaJobs,
        grandpaState,
        dt,
        1.35,
        localPos,
        emoteOf('Barry'),
        talkingTo === 'Barry',
      );
    }

    // 2. Billu — Dedicated Boy Gift Wrapper & Snowman Sculptor
    if (snowPartner !== 'Billu')
      stepWorker(
        billu,
        helperJobs,
        helperState,
        dt,
        1.65,
        localPos,
        emoteOf('Billu'),
        talkingTo === 'Billu',
      );

    // 3. Owl — Wishing Tree Star Guardian perched on the snowy Wishing Glade stump
    if (!controlledIds.has('owl')) {
      const ox = wx + 4.1;
      const oz = wz + 2.6;
      const oy = ground(ox, oz) + 0.68;
      const d = Math.hypot(localPos.x - ox, localPos.z - oz);
      const faceYaw =
        d < 5.5 || talkingTo === 'Owl' || Boolean(emoteOf('Owl'))
          ? Math.atan2(localPos.x - ox, localPos.z - oz)
          : Math.atan2(wx - ox, wz - oz) + Math.sin(t * 0.65) * 0.55;
      owl.play(emoteOf('Owl') ?? (d < 3.2 ? 'Idle' : 'LookAround'));
      owl.step(dt, ox, oz, faceYaw, 0, dt === 0, oy);
    }

    // 4. Debs (Kitten) — Frozen Pond Ice-Crystal Hunter (follows player happily after being petted!)
    if (!controlledIds.has('kitten')) {
      catFollowTimer = Math.max(0, catFollowTimer - dt);
      const at = cat.root.position;
      const catEmote = emoteOf('Debs');
      const curious = Math.hypot(localPos.x - at.x, localPos.z - at.z) < 2.91 && !catFollowTimer;
      if (chase) {
        const dx = chase.x - at.x,
          dz = chase.z - at.z,
          d = Math.hypot(dx, dz);
        if (d > 0.74 && !pounce)
          cat.move(
            dt,
            at.x + (dx / d) * dt * 4,
            at.z + (dz / d) * dt * 4,
            Math.atan2(dx, dz),
            4,
            true,
          );
        else {
          pounce += dt;
          cat.play('Jump');
          cat.step(
            dt,
            at.x + dx * dt * 6,
            at.z + dz * dt * 6,
            cat.root.rotation.y,
            0.43 * Math.sin(Math.PI * Math.min(1, pounce / 0.51)),
          );
          if (pounce > 0.51) chase = undefined;
        }
      } else if (talkingTo === 'Debs' || catEmote || curious) {
        cat.play(catEmote ?? 'Idle');
        cat.step(dt, at.x, at.z, Math.atan2(localPos.x - at.x, localPos.z - at.z));
      } else if (catFollowTimer > 0) {
        const dx = localPos.x - at.x;
        const dz = localPos.z - at.z;
        const d = Math.hypot(dx, dz);
        const spd = Math.min(4.6, Math.max(0, (d - 1.55) * 2.5));
        if (spd > 0.14 && dt > 0) {
          cat.move(
            dt,
            at.x + (dx / d) * dt * spd,
            at.z + (dz / d) * dt * spd,
            Math.atan2(dx, dz),
            spd,
            spd > 2.6,
          );
        } else {
          cat.play('Idle');
          cat.step(dt, at.x, at.z, Math.atan2(dx, dz));
        }
      } else {
        // Playfully patrols & pounces along the frozen pond rim chasing frost crystals!
        const a = t * 0.42;
        const tx = 17.2 + Math.cos(a) * 2.35;
        const tz = -2.1 + Math.sin(a) * 1.65;
        const pausePhase = (t * 0.28) % 1;
        if (pausePhase < 0.35) {
          cat.play(pausePhase > 0.18 ? 'Jump' : 'WarmHands');
          cat.step(dt, at.x, at.z, Math.atan2(17.2 - at.x, -2.1 - at.z));
        } else if (dt > 0) {
          const dx = tx - at.x;
          const dz = tz - at.z;
          const d = Math.hypot(dx, dz);
          const spd = Math.min(2.1, d * 2.2);
          if (d > 0.12) {
            cat.move(
              dt,
              at.x + (dx / d) * spd * dt,
              at.z + (dz / d) * spd * dt,
              Math.atan2(dx, dz),
              spd,
            );
          } else {
            cat.play('Idle');
            cat.step(dt, at.x, at.z, cat.root.rotation.y);
          }
        }
      }
    }

    // 5. Lemon Fairy — Wishing Tree Star-Polisher spiraling smoothly around all boughs!
    if (!controlledIds.has('fairy_spring')) {
      const p = spring.root.position;
      const distPlayer = Math.hypot(localPos.x - p.x, localPos.z - p.z);
      const springEmote = emoteOf('Lemon');
      if (talkingTo === 'Lemon' || springEmote) {
        spring.play(springEmote ?? 'Hover', 1.1);
        spring.step(
          dt,
          p.x,
          p.z,
          Math.atan2(localPos.x - p.x, localPos.z - p.z),
          -0.09 + Math.sin(t * 2.4) * 0.024,
        );
      } else {
        const q = t * 0.45;
        const tierFrac = 0.5 + 0.42 * Math.sin(t * 0.22);
        const r = T.MathUtils.lerp(4.4, 1.8, tierFrac);
        const x = T.MathUtils.damp(p.x, wx + Math.sin(q) * r, 5, dt);
        const z = T.MathUtils.damp(p.z, wz + Math.cos(q) * r, 5, dt);
        const baseLift = 2.2 + tierFrac * 6.5 + Math.sin(t * 2.2) * 0.22;
        const dip = T.MathUtils.smoothstep(5.5 - distPlayer, 0, 3.5);
        const lift = T.MathUtils.lerp(baseLift, 1.55 + Math.sin(t * 2.4) * 0.14, dip);
        spring.play('Hover', 1.05);
        spring.step(
          dt,
          x,
          z,
          dip > 0.5 ? Math.atan2(localPos.x - x, localPos.z - z) : Math.atan2(wx - x, wz - z),
          lift,
          dt === 0,
        );
        if (onSparkle && Math.random() < dt * 7) onSparkle(x, ground(x, z) + lift, z, 1);
      }
    }

    // 6. Maples (Autumn Fairy) — Courtyard & Greeting Card Decorator tending cottage lights!
    if (!controlledIds.has('fairy_autumn')) {
      const p = autumn.root.position;
      const distPlayer = Math.hypot(localPos.x - p.x, localPos.z - p.z);
      const autumnEmote = emoteOf('Maples');
      if (talkingTo === 'Maples' || autumnEmote) {
        autumn.play(autumnEmote ?? 'Hover', 1.1);
        autumn.step(
          dt,
          p.x,
          p.z,
          Math.atan2(localPos.x - p.x, localPos.z - p.z),
          -0.09 + Math.sin(t * 2.4) * 0.024,
        );
      } else {
        const stops: [number, number, number][] = [
          [4.1, -7.5, 1.55],
          [6.3, -10.1, 2.8],
          [0, -9.9, 3.4],
          [-4, -10, 2.45],
        ];
        const cycle = (t * 0.11) % stops.length;
        const i0 = Math.floor(cycle);
        const i1 = (i0 + 1) % stops.length;
        const u = T.MathUtils.smoothstep(cycle - i0, 0.28, 0.92);
        const x = T.MathUtils.damp(
          p.x,
          T.MathUtils.lerp(stops[i0][0], stops[i1][0], u) + Math.sin(t * 1.9) * 0.22,
          5,
          dt,
        );
        const z = T.MathUtils.damp(
          p.z,
          T.MathUtils.lerp(stops[i0][1], stops[i1][1], u) + Math.cos(t * 1.7) * 0.22,
          5,
          dt,
        );
        const baseLift = T.MathUtils.lerp(stops[i0][2], stops[i1][2], u) + Math.sin(t * 2.6) * 0.16;
        const dip = T.MathUtils.smoothstep(4.8 - distPlayer, 0, 2.6);
        const lift = T.MathUtils.lerp(baseLift, 1.35 + Math.sin(t * 2.4) * 0.12, dip);
        const moving = u > 0.02 && u < 0.98;
        autumn.play(moving ? 'Fly' : 'WarmHands');
        autumn.step(
          dt,
          x,
          z,
          dip > 0.5
            ? Math.atan2(localPos.x - x, localPos.z - z)
            : moving
              ? Math.atan2(stops[i1][0] - stops[i0][0], stops[i1][1] - stops[i0][1])
              : 0.2,
          lift,
          dt === 0,
        );
        if (onSparkle && Math.random() < dt * 7) onSparkle(x, ground(x, z) + lift, z, 1);
      }
    }

    // 7. Red (Phoenix) — Open-World Lantern Lighter flying from lantern to lantern igniting embers!
    if (!controlledIds.has('phoenix_chick')) {
      const p = bird.root.position;
      const distPlayer = Math.hypot(localPos.x - p.x, localPos.z - p.z);
      const redEmote = emoteOf('Red');
      if (talkingTo === 'Red' || redEmote) {
        bird.play(redEmote ?? 'Hover', 1.1);
        bird.step(
          dt,
          p.x,
          p.z,
          Math.atan2(localPos.x - p.x, localPos.z - p.z),
          -0.06 + Math.sin(t * 3.5) * 0.024,
        );
      } else {
        const target = phoenixRoute[phoenixState.idx];
        const curY = p.y + bird.model.position.y;
        const dx = target.x - p.x;
        const dz = target.z - p.z;
        const distXZ = Math.hypot(dx, dz);
        if (distPlayer < 4.0) {
          bird.play('Cheer', 1.1);
          bird.step(
            dt,
            p.x,
            p.z,
            Math.atan2(localPos.x - p.x, localPos.z - p.z),
            1.4 + Math.sin(t * 3.5) * 0.14,
          );
        } else if (distXZ > 0.65 && dt > 0) {
          const flySpeed = 6.2;
          const step = Math.min(distXZ, flySpeed * dt);
          const nx = p.x + (dx / distXZ) * step;
          const nz = p.z + (dz / distXZ) * step;
          const wantLift = Math.max(1.2, target.y - ground(nx, nz) + 0.65);
          bird.play('Fly', 1.2);
          bird.step(dt, nx, nz, Math.atan2(dx, dz), wantLift);
          if (onSparkle && Math.random() < dt * 10) onSparkle(nx, curY, nz, 1);
        } else {
          phoenixState.dwell += dt;
          phoenixState.sparkTimer += dt;
          const wantLift = Math.max(
            1.1,
            target.y - ground(p.x, p.z) + 0.35 + Math.sin(t * 4) * 0.14,
          );
          bird.play('Cheer', 1.1);
          bird.step(dt, p.x, p.z, Math.atan2(dx, dz), wantLift);
          if (phoenixState.sparkTimer > 0.65) {
            phoenixState.sparkTimer = 0;
            onSparkle?.(target.x, target.y, target.z, 8);
          }
          if (phoenixState.dwell > 2.8) {
            phoenixState.dwell = 0;
            phoenixState.idx = (phoenixState.idx + 1) % phoenixRoute.length;
          }
        }
      }
    }
  }

  return {
    group,
    primaryActors,
    girl,
    boy,
    billu,
    grandpa,
    cat,
    spring,
    autumn,
    bird,
    owl,
    start,
    reset,
    spawnExtraActor,
    updateJobs,
    chaseSnow,
    emoteNpc(name: string, clip: string, duration = 1.8) {
      emotes.set(name, { clip, time: duration });
    },
    celebrateNpc(name: string) {
      emotes.set(name, { clip: 'Cheer', time: 2.0 });
    },
    petKitten() {
      catFollowTimer = 26;
    },
    isKittenFollowing() {
      return catFollowTimer > 0;
    },
    actors: [...primaryActors.values(), billu],
    npcActors: [
      { name: 'Billu', actor: billu, radius: 3.1 },
      { name: 'Barry', actor: grandpa, radius: 3.1 },
      { name: 'Owl', actor: owl, radius: 3.4 },
      { name: 'Debs', actor: cat, radius: 2.9 },
      { name: 'Lemon', actor: spring, radius: 4.5 },
      { name: 'Maples', actor: autumn, radius: 4.2 },
      { name: 'Red', actor: bird, radius: 4.2 },
    ],
  };
}
