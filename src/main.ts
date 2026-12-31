import { createFriends } from './game/friends';
import { createActivities } from './game/activities';
import { createWorldBuilder } from './game/builder';
import { createQuestManager } from './game/quests';
import { makeSleigh } from './game/sleigh';
import { batchRepeats } from './game/details';
import { loadCast, setBridgeHeightProvider } from './game/cast';
import { buildYard, shadowTexture } from './game/yard';
import { buildValley } from './game/valley';
import { createWishCeremony } from './game/wishCeremony';

import { createStage } from './stageblock/stage';
import { loadWorldPbrAssets } from './world/pbrAssets';
import { createWinterEnvironment } from './world/env';
import { createWinterAudio } from './world/audio';
import { buildLodge } from './world/lodge';
import { createSceneDirector } from './world/director';
import type { WorldBuildContext } from './world/types';
import { rangeTime } from './game/range/climate';
import { railDistance, railPoint, stations, trainAt } from '../server/range.mjs';

import { runGame } from './game/run';
import { element as el } from './game/controls';

const progress = el('loading').querySelector('progress')!;
function loaded() {
  progress.value++;
  if (progress.value >= 7) el('status').textContent = 'Lighting the Wishing Tree…';
}

async function main(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    void Promise.allSettled([
      document.fonts.load('600 28px "Dancing Script"'),
      document.fonts.load('700 48px "Dancing Script"'),
    ]);
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('showcase') === 'fairy') {
    const { runFairyShowcase } = await import('./characters/fairyShowcase');
    await runFairyShowcase();
    el('loading').remove();
    return;
  }

  const hudHidden = params.get('hud') === '0' || params.has('lens') || params.get('chrome') === '0';

  const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
  const stage = createStage({
    container: el('world'),
    fov: 42,
    near: 0.1,
    far: 260,
    exposure: 1.0,
    quality: 'balanced',
    maxDpr: mobile ? 1.35 : 1.4,
    adaptiveQuality: true,
    msaaSamples: 2,
    gtao: false,

    bloom: true,
    bloomScale: 0.5,
    bloomThreshold: 1.15,
    bloomStrength: 0.3,
    bloomRadius: 0.65,
    dof: false,
    optical: {
      grain: 0,
      vignette: 0.22,
      chroma: 0,
      saturation: 1.04,
      vibrance: 0.07,
      contrast: 1.1,
      warmth: 0.0,
      halation: 0.12,
      splitToneStrength: 0.08,
      shadowTint: '#6e94cf',
      highlightTint: '#ffe4bc',
    },
    ktx2TranscoderPath: './basis/',
    shadows: true,
  });

  const { scene, renderer, camera, gltfLoader } = stage;

  const shadow = shadowTexture();
  const [cast, pbr] = await Promise.all([
    loadCast(gltfLoader, renderer, shadow, loaded),
    loadWorldPbrAssets(renderer),
  ]);
  loaded();

  const ctx: WorldBuildContext = {
    scene,
    renderer,
    camera,
    gltfLoader,
    pbr,
  };

  const env = await createWinterEnvironment(ctx);
  const [cottage, friends, builder] = await Promise.all([
    buildLodge(ctx, shadow),
    createFriends(ctx, cast, shadow),
    createWorldBuilder(ctx, shadow),
  ]);

  cottage.root.userData.stageblock = { role: 'hero' };
  env.root.userData.stageblock = { role: 'terrain' };

  loaded();

  scene.add(cast.group);
  const sleigh = makeSleigh(ctx);
  const activities = createActivities(ctx);
  const quests = createQuestManager();
  const yard = buildYard(ctx);
  const valley = buildValley(ctx, shadow);
  setBridgeHeightProvider((x, z) => builder.floor(x, z) ?? valley.bridgeDeckHeight(x, z));
  const ceremony = createWishCeremony(scene, pbr.warmHaloMap);

  for (const key of ['FrozenMirrorLake']) {
    const group = env.root.getObjectByName(key);
    if (group) batchRepeats(group, group.children);
  }
  renderer.shadowMap.autoUpdate = false;
  const audio = createWinterAudio();
  renderer.domElement.addEventListener('webglcontextlost', () => {
    if (!document.getElementById('loading')) {
      const notice = document.createElement('div');
      notice.id = 'loading';
      notice.innerHTML =
        '<p>Graphics paused. Reload to return to the Nest.</p><button id="reload">Reload</button>';
      document.body.append(notice);
      el('reload').onclick = () => location.reload();
    }
  });

  let game: ReturnType<typeof runGame> | undefined;
  let timeScale = 1;
  let resolveReady!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });

  // Orbit a virtual camera so a wall can shorten the rendered boom without
  // ever changing the user's zoom or the heading used for movement.
  const rig =
    params.has('lens') || params.has('cam') || params.has('view') ? camera : camera.clone();
  let shadowDirty = true;
  const director = createSceneDirector({
    camera: rig,
    domElement: renderer.domElement,
    ready: readyPromise,
    onViewModeChange: (mode, instant) => {
      cottage.setViewMode(mode, instant);
      const inside = mode !== 'exterior';
      env.setInteriorMode?.(inside);
      stage.gradePass.uniforms.uSaturation.value = inside ? 0.9 : 1.04;
      stage.gradePass.uniforms.uContrast.value = inside ? 1.06 : 1.1;
      audio.setInside(inside);
      game?.view(mode);
      shadowDirty = true;
    },
    setTimeScale: (scale) => {
      timeScale = Number.isFinite(scale) && scale >= 0 ? scale : 1.0;
    },
    onBeforeAutomatedShot: () => {
      el('hud').hidden = true;
    },
  });

  if (import.meta.env.DEV || params.has('lens') || params.has('audit')) {
    const { attachDirectorLens } = await import('./stageblock/lens');
    attachDirectorLens(stage, {
      heroRoot: cottage.root,
      framingMode: 'architectural',
    });

    if (window.__stageblock) {
      const origAudit = window.__stageblock.audit;
      window.__stageblock.audit = () => {
        el('hud').hidden = true;
        shadowDirty = true;
        return origAudit();
      };
      if (window.__stageblock.setView) {
        const origSetView = window.__stageblock.setView;
        window.__stageblock.setView = (pos, target, opts) => {
          el('hud').hidden = true;
          director.controls.enabled = false;
          shadowDirty = true;
          origSetView(pos, target, opts);
        };
      }
    }
  }

  game = runGame(
    stage,
    director,
    env,
    cottage,
    cast,
    yard,
    valley,
    ceremony,
    audio,
    hudHidden,
    sleigh,
    activities,
    friends,
    quests,
    ctx,
    shadow,
    builder,
  );
  let elapsed = 0,
    frames = 0,
    shadowTimer = 0,
    lastActorHash = 0;
  const lastShadowFocus = env.sunLight.target.position.clone();
  const lastShadowSun = env.sunLight.position.clone();

  function nearbyCasterMoved(): boolean {
    const focus = env.sunLight.target.position;
    let hash = 0;
    for (let i = 0; i < cast.group.children.length; i++) {
      const c = cast.group.children[i];
      if (!c.visible) continue;
      const dx = c.position.x - focus.x;
      const dz = c.position.z - focus.z;
      if (dx * dx + dz * dz > 26 * 26) continue;
      hash =
        (hash * 31 +
          Math.round(c.position.x * 50) +
          Math.round(c.position.y * 50) * 7 +
          Math.round(c.position.z * 50) * 13) |
        0;
    }
    const moved = hash !== lastActorHash;
    lastActorHash = hash;
    if (moved) return true;

    if (focus.x > 80 && railDistance(focus.x, focus.z) < 28) {
      const ms = rangeTime();
      for (let i = 0; i < stations.length; i++) {
        const t = trainAt(i, ms);
        if (t.waiting) continue;
        const pt = railPoint(t.d);
        const dx = pt.x - focus.x;
        const dz = pt.z - focus.z;
        if (dx * dx + dz * dz < 36 * 36) return true;
      }
    }
    return false;
  }

  stage.onTick((rawDt) => {
    const dt = Math.min(rawDt, 0.067) * timeScale;
    rig.aspect = camera.aspect;
    const villageRunning = game?.update(dt);
    stage.setScenePaused(!!game?.staticView);
    if (!villageRunning) {
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    elapsed += dt;
    env.update(dt, elapsed);
    cottage.update(dt, elapsed);
    if (director.controls.enabled) {
      director.update(dt);
      game.present(dt);
    }
    shadowTimer += dt;
    const focus = env.sunLight.target.position;
    const sunPos = env.sunLight.position;
    const focusMoved = focus.distanceToSquared(lastShadowFocus) > 1e-4;
    const sunMoved = sunPos.distanceToSquared(lastShadowSun) > 0.04;
    const dynamicMotion = nearbyCasterMoved();
    const shouldRefreshShadow =
      shadowDirty ||
      frames < 6 ||
      focusMoved ||
      sunMoved ||
      shadowTimer >= 0.25 ||
      (dynamicMotion && (!mobile || frames % 2 === 0));
    if (shouldRefreshShadow) {
      renderer.shadowMap.needsUpdate = true;
      lastShadowFocus.copy(focus);
      lastShadowSun.copy(sunPos);
      shadowTimer = 0;
      shadowDirty = false;
    }
    if (stage.dofPass) {
      const d = camera.position.distanceTo(director.controls.target);
      stage.setDofFocus(Math.max(1, d - (d > 12 ? 1 : 0.12)));
    }
    if (++frames === 2) {
      loaded();
      el('hud').hidden = hudHidden;
      el('loading').classList.add('ready');
      setTimeout(() => el('loading')?.remove(), 260);
      resolveReady();
      void game.initOpenWorld();
    }
  });
  stage.start();
}

void main().catch((err) => {
  console.error(err);
  el('status').textContent =
    'The village could not load. Check your connection and WebGL settings.';
  progress.hidden = true;
  el('reload').hidden = false;
  el('reload').onclick = () => location.reload();
});
