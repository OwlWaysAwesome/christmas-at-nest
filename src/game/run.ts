import { Handwork } from './handwork';
import { Encounter, specials as SPECIAL_ACTIONS, type Interaction } from './encounter';
import { actionLight } from './actionLight';
import type { createFriends } from './friends';
import type { createActivities } from './activities';
import type { QuestActionEvent, QuestManagerHandle } from './quests';
import type { makeSleigh } from './sleigh';
import { createCameraBoom } from './followCamera';
import { inLodge, landmarks, resolveWalls, lodgeFloor, nearbyPines, type CottageActivity } from './layout';
import type { buildLodge } from '../world/lodge';
import { footprintTrail } from './details';
import * as T from 'three';
import { controls, element as el } from './controls';
import { type Actor, type loadCast } from './cast';
import type { buildYard } from './yard';
import { type ValleyHandle, type WishRecord } from './valley';
import type { WishCeremonyHandle } from './wishCeremony';
import type { SceneDirector } from '../world/director';
import type { AudioModule, EnvModule, WorldBuildContext } from '../world/types';
import type { StageHandle } from '../stageblock/stage';
import type { CottagePhotoFrame, CottageViewMode } from '../world/christmasCottage';
import { VALLEY_LANDMARKS, isOnFrozenPond } from '../world/env';
import {
  createNestNetwork,
  type CharacterId,
  type PlayerNetState,
  type RemotePlayerRecord,
} from './net';

const specialIcons: Record<string, string> = {
  'Push swing': 'swingIcon',
  'Pet Debs': 'pawIcon',
  Hoot: 'owlIcon',
  'Build snowman': 'snowmanIcon',
  'Wind train': 'trainIcon',
  'Ring bell': 'bellIcon',
  'Warm hands': 'fireIcon',
  'Release lantern': 'lanternIcon',
  'High five': 'fiveIcon',
  'Dance together': 'danceIcon',
  Twirl: 'twirlIcon',
};
const clamp = T.MathUtils.clamp;
const lerp = T.MathUtils.lerp;

const YARD_BLOCKS: [number, number, number][] = [
  [VALLEY_LANDMARKS.swing.x, VALLEY_LANDMARKS.swing.z, 1.26],
  [VALLEY_LANDMARKS.fishing.x, VALLEY_LANDMARKS.fishing.z, 0.81],
  [-8.98, -8.68, 0.83],
  [-6.3, -9.2, 0.58],
  ...nearbyPines.map(([x, z, s]): [number, number, number] => [x, z, 0.42 + s * 0.44]),
];
// Spawn, aim point relative to the player, and orbit for each destination.
const WAYPOINTS: Record<string, number[]> = {
  cottage: [0, -3.1, 0, 5.72, -5, 23.8, 1.492, 0, 44],
  village: [-20, 4.4, -6.0, 2.4, -5.97, 24, 1.29, 0.91, 46],
  lake: [14, 5.1, 8, 1.1, -5.8, 26, 1.22, -0.9, 48],
  wishing: [-23.8, 29.16, -0.2, 5.18, -4.9, 21.5, 1.315, 0.065, 45],
  bonfire: [23.1, 28, 2.74, 1.32, -2.85, 13.2, 1.09, 0.21, 45],
  overlook: [0, 32.4, 0, -0.94, -10, 34, 1.125, 0, 61],
};
const mapModal = () => el<HTMLDialogElement>('mapModal');
const menu = () => el<HTMLDialogElement>('menu');
const wishModal = () => el<HTMLDialogElement>('wishModal');
const cardModal = () => el<HTMLDialogElement>('cardModal');
const photoModal = () => el<HTMLDialogElement>('photoModal');
const questModal = () => el<HTMLDialogElement>('questModal');
const reduce = () => el<HTMLInputElement>('reduce');
const setIcon = (id: string, icon: string) =>
  document
    .getElementById(id)
    ?.querySelector('use')
    ?.setAttribute('href', '#' + icon);

interface RemoteAvatar {
  id: string;
  characterId: CharacterId;
  displayName: string;
  actor: Actor;
  target: PlayerNetState;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
}

export function runGame(
  stage: StageHandle,
  director: SceneDirector,
  env: EnvModule,
  cottage: Awaited<ReturnType<typeof buildLodge>>,
  cast: Awaited<ReturnType<typeof loadCast>>,
  yard: ReturnType<typeof buildYard>,
  valley: ValleyHandle,
  ceremony: WishCeremonyHandle,
  audio: AudioModule,
  hudHidden: boolean,
  sleigh: ReturnType<typeof makeSleigh>,
  activities: ReturnType<typeof createActivities>,
  friends: Awaited<ReturnType<typeof createFriends>>,
  quests: QuestManagerHandle,
  worldCtx: WorldBuildContext,
  shadowTex: T.Texture,
) {
  const { renderer } = stage;
  const camera = director.controls.object as T.PerspectiveCamera;
  const constrain = createCameraBoom(stage.camera);
  const lights = actionLight(yard.group);
  let encounter: Encounter | null = null;
  let taskMotion: Handwork | null = null;
  let remotePush = false;
  let snapBoom = true;
  const closeCamera = camera.clone();
  const shotTarget = new T.Vector3(),
    meeting = new T.Vector3();
  let closeAmount = 0,
    sideView = 0;
  let manualOrbit = false;
  let departure = 0;
  let savedView = [13.8, 1.346, 0, 45];
  function present(dt: number) {
    if (camera === stage.camera) return;
    const close = encounter && !manualOrbit && !inside() && !reduced();
    closeAmount =
      reduced() || snapBoom || inside()
        ? 0
        : T.MathUtils.damp(closeAmount, close ? 1 : 0, close ? 3.6 : 2.7, dt);
    if (closeAmount > 0.003) {
      const p = localActor.root.position;
      if (encounter) {
        meeting.copy(encounter.focus).lerp(p, 0.48);
        meeting.y =
          p.y + (encounter.name === 'Dori' ? 1.45 : encounter.name === 'Debs' ? 0.81 : 1.05);
      }
      shotTarget.copy(orbit.target).lerp(meeting, closeAmount);
      cameraAngle.setFromVector3(offset.subVectors(camera.position, orbit.target));
      cameraAngle.radius = lerp(
        cameraAngle.radius,
        Math.min(cameraAngle.radius, camera.aspect < 1 ? 6.65 : 5.35),
        closeAmount,
      );
      cameraAngle.phi = lerp(cameraAngle.phi, 1.325, closeAmount);
      cameraAngle.theta += sideView * T.MathUtils.smoothstep(closeAmount, 0, 1);
      closeCamera.position.copy(shotTarget).add(offset.setFromSpherical(cameraAngle));
      closeCamera.fov = camera.fov;
      closeCamera.lookAt(shotTarget);
      constrain(closeCamera, shotTarget, p, false, dt, snapBoom);
    } else
      constrain(
        camera,
        orbit.target,
        localActor.root.position,
        inside(),
        dt,
        snapBoom || reduced(),
      );
    snapBoom = false;
  }
  const orbit = director.controls;
  const canvas = renderer.domElement;
  const tracks = footprintTrail(yard.group);
  const allBlocks: [number, number, number][] = [
    ...YARD_BLOCKS,
    ...valley.colliders,
    [activities.friend.x, activities.friend.z, 0.67],
  ];

  let localActor: Actor = cast.girl;
  const velocity = new T.Vector2();
  let yaw = -0.25;
  let time = 0;
  let moveHoldTime = 0;
  let releaseGrace = 0;
  let runBlend = 0;
  let jumping = 0;
  let waving = 0;
  let cheering = 0;
  let warming = 0;
  let wishingAnim = 0;
  let seatedId = -1;
  let lastFoot = 0;
  let lastSkateSound = 0;
  let lanternCooldown = 0;
  let serverBonfireFriends = 0;
  let allWishes: WishRecord[] = [];
  let selectedWishColor = '#ffd875';
  let hasUnlockedAudio = false;
  const npcPositions = new Map<string, { pos: T.Vector3; visible: boolean; height: number }>();
  const doriPos = friends.swing.position;

  const remoteAvatars = new Map<string, RemoteAvatar>();
  const controlledIds = new Set<CharacterId>(['girl_pigtails']);

  const aim = new T.Vector3();
  const offset = new T.Vector3();
  const delta = new T.Vector3();
  const cameraAngle = new T.Spherical();
  const reduced = () => reduce().checked;
  const inside = director.isInterior;
  const focusBias = new T.Vector3();
  let framing = 0;
  let cameraTransition = 0;
  let desiredAngle = 0,
    desiredRadius = 0,
    desiredPhi = 0,
    desiredFov = 43;
  let steppedInside = false;
  const params = new URLSearchParams(location.search);
  const fixedCamera = params.has('cam') || params.has('lens') || params.has('view');

  // Wire Nano Banana watercolor pages into the open Holiday Card reader!
  const cardLeftImg = document.getElementById('cardLeftImg') as HTMLImageElement | null;
  const cardRightImg = document.getElementById('cardRightImg') as HTMLImageElement | null;
  if (cardLeftImg) cardLeftImg.src = valley.card.leftPageUrl;
  if (cardRightImg) cardRightImg.src = valley.card.rightPageDataUrl;

  // Unlock cozy ambient winter soundscape gracefully on first gesture
  function unlockAudioOnce(event: Event) {
    if (hasUnlockedAudio) return;
    hasUnlockedAudio = true;
    if (
      (event.target instanceof Element && event.target.closest('#sound, #gSound')) ||
      (event instanceof KeyboardEvent && event.code === 'KeyM')
    )
      return;
    if (audio.isMuted()) {
      audio.setMuted(false);
      el('sound').setAttribute('aria-pressed', 'true');
      setIcon('sound', 'volume');
    }
  }
  window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
  window.addEventListener('keydown', unlockAudioOnce, { once: true });

  let toastTimer = 0;
  function toast(message: string, durationMs = 2800) {
    clearTimeout(toastTimer);
    const t = el('toast');
    t.textContent = message;
    t.hidden = false;
    toastTimer = window.setTimeout(() => (t.hidden = true), durationMs);
  }

  function updateWishCountBadge() {
    const countEl = document.getElementById('wishCount');
    if (countEl) countEl.textContent = String(allWishes.length);
    el('wishNoun').textContent = allWishes.length === 1 ? 'Wish' : 'Wishes';
  }

  function renderWishList() {
    const list = document.getElementById('wishList');
    const formWrap = document.getElementById('wishFormWrap');
    const doneNote = document.getElementById('wishDoneNote');
    if (!list) return;

    const gallery = el<HTMLDetailsElement>('wishGallery');
    gallery.hidden = !allWishes.length;
    el('wishGalleryLabel').textContent =
      allWishes.length === 1 ? 'Read 1 wish' : `Read ${allWishes.length} wishes`;
    list.replaceChildren();
    for (const w of [...allWishes].reverse()) {
      const card = document.createElement('article');
      card.className = 'wish-card';
      card.style.setProperty('--star', w.color || '#ffd875');
      const star = document.createElement('span');
      star.className = 'wish-star';
      star.textContent = '✦';
      const body = document.createElement('p');
      if (w.recipient) {
        const recipient = document.createElement('strong');
        recipient.textContent =
          w.recipient === 'Myself' ? 'A wish for myself' : 'For ' + w.recipient;
        body.append(recipient);
      }
      body.append(w.text);
      card.append(star, body);
      list.append(card);
    }

    const already = net.getSession().hasWished;
    if (already) gallery.open = true;
    el('wishAudience').textContent = net.getSession().offline
      ? 'Saved on this device only.'
      : 'Everyone in Nest can read it.';
    if (formWrap) formWrap.hidden = already;
    if (doneNote) doneNote.hidden = !already;
  }

  function startWishCeremonyVisual(
    wish: WishRecord,
    origin: { x: number; y: number; z: number },
    own = false,
  ) {
    if (!allWishes.some((w) => w.id === wish.id)) allWishes.push(wish);
    updateWishCountBadge();
    renderWishList();

    const targetPos = valley.addWishOrnament(wish);
    audio.cue('wishStart');
    toast(
      wish.recipient && wish.recipient !== 'Myself'
        ? 'A new star for ' + wish.recipient
        : 'A new star on the tree',
      2500,
    );

    if (reduced()) {
      audio.cue('wishCrown');
      return;
    }
    ceremony.trigger({
      hands: own
        ? () =>
            wishingAnim > 0 ? localActor.pose.palm(-1).lerp(localActor.pose.palm(1), 0.5) : null
        : undefined,
      origin: new T.Vector3(origin.x, origin.y + 1.3, origin.z),
      treeBase: new T.Vector3(
        VALLEY_LANDMARKS.wishingTree.x,
        valley.wishingTreeRoot.position.y,
        VALLEY_LANDMARKS.wishingTree.z,
      ),
      treeTop: valley.wishingTreeTop,
      targetOrnamentPos: targetPos,
      colorHex: wish.color || '#ffd875',
      onCrownBurst() {
        valley.pulseCrown(1.85);
        audio.cue('wishCrown');
        if (!reduced()) {
          yard.burst(valley.wishingTreeTop.x, valley.wishingTreeTop.y, valley.wishingTreeTop.z, 96);
        }
      },
    });
  }

  function spawnRemotePlayer(rec: RemotePlayerRecord) {
    if (remoteAvatars.has(rec.id)) return;
    void cast.spawnExtraActor(rec.characterId, rec.displayName || 'Nest Friend').then((actor) => {
      actor.setVisible(rec.state.inside === inside());
      actor.upstairs = rec.state.inside && rec.state.y > 3.4;
      actor.step(0, rec.state.x, rec.state.z, rec.state.yaw, 0, true);
      remoteAvatars.set(rec.id, {
        id: rec.id,
        characterId: rec.characterId,
        displayName: rec.displayName,
        actor,
        target: { ...rec.state },
        curX: rec.state.x,
        curY: rec.state.y,
        curZ: rec.state.z,
        curYaw: rec.state.yaw,
      });
    });
  }

  function removeRemotePlayer(id: string) {
    const r = remoteAvatars.get(id);
    if (!r) return;
    r.actor.dispose(cast.group);
    remoteAvatars.delete(id);
  }

  const net = createNestNetwork({
    onStatus(online, count) {
      const dot = document.getElementById('onlineDot');
      const text = document.getElementById('onlineText');
      if (dot && text) {
        dot.classList.toggle('live', online);
        text.textContent = String(Math.max(count, 1)) + ' in Nest';
      }
    },
    onSnapshot(players, wishes, bonfireCount) {
      allWishes = [...wishes];
      valley.syncWishes(allWishes);
      updateWishCountBadge();
      renderWishList();
      serverBonfireFriends = bonfireCount;
      for (const p of players) spawnRemotePlayer(p);
    },
    onPlayerJoin(player, bonfireCount) {
      serverBonfireFriends = bonfireCount;
      spawnRemotePlayer(player);
      toast('A friend arrived in the snowy valley ❄️', 2600);
    },
    onPlayerLeave(id, bonfireCount) {
      serverBonfireFriends = bonfireCount;
      removeRemotePlayer(id);
    },
    onPlayerState(id, st, bonfireCount) {
      serverBonfireFriends = bonfireCount;
      const r = remoteAvatars.get(id);
      if (r) r.target = st;
    },
    onWishCeremony(wish, origin) {
      startWishCeremonyVisual(wish, origin);
    },
    onEvent(ev) {
      // The server broadcasts back to the sender, whose effects already ran.
      if (!remoteAvatars.has(ev.id)) return;
      if (ev.kind === 'push') {
        // Waiting for the seat avoids reversing its motion on network delay.
        if (encounter?.name !== 'Dori') remotePush = true;
      } else if (ev.kind === 'lantern') {
        valley.releaseLantern(ev.x, ev.y, ev.z, ev.color || '#ffaa58');
        audio.cue('lantern');
      } else if (ev.kind === 'bell') {
        valley.ringBell();
        audio.cue('bell');
        toast('The Summit Holiday Bell chimes across the valley 🔔', 2800);
      } else if (ev.kind === 'cheer' || ev.kind === 'cocoa') {
        if (!reduced()) yard.burst(ev.x, ev.y + 1.5, ev.z, 26);
        audio.cue('cheer');
      } else if (ev.kind === 'pet') {
        if (!reduced()) lights.show('heart', new T.Vector3(ev.x, ev.y, ev.z));
        audio.cue('pet');
      }
    },
  });

  function setActiveWanderer(charId: CharacterId) {
    encounter = null;
    taskMotion = null;
    const pos = localActor.root.position.clone();
    const next = cast.primaryActors.get(charId) || cast.girl;
    if (next !== localActor) {
      next.upstairs = localActor.upstairs;
      localActor.upstairs = false;
      localActor.setVisible(false);
      localActor = next;
    }
    controlledIds.clear();
    controlledIds.add(localActor.id);
    localActor.setVisible(true);
    localActor.step(0, pos.x, pos.z, yaw, 0, true);
  }

  // Zero-friction silent initialization — drops player straight into the open world!
  async function initOpenWorld() {
    const sess = await net.autoJoin({ x: cast.start.x, y: 0, z: cast.start.y, yaw });
    setActiveWanderer(sess.characterId);
    const directActivity = new URLSearchParams(location.search).get('activity');
    if (directActivity === 'Bowling' || directActivity === 'Archery' || directActivity === 'Skiing') {
      void enterCottageActivity(directActivity);
    }
  }

  // -------------------------------------------------------------------------
  // Modals: Wishing Tree, Watercolor Holiday Card, Framed Cottage Photo, Guide
  // -------------------------------------------------------------------------
  function closeAnyModal(dlg: HTMLDialogElement) {
    if (!dlg.open) return;
    dlg.close();
    orbit.enabled = !document.querySelector('dialog[open]');
    el('hud').style.visibility = document.querySelector('dialog[open]') ? 'hidden' : '';
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function openModal(dlg: HTMLDialogElement, keepHudVisible = false) {
    if (dlg.open) return;
    input.release();
    velocity.set(0, 0);
    orbit.enabled = false;
    if (!keepHudVisible) el('hud').style.visibility = 'hidden';
    dlg.showModal();
  }

  function updateQuestHud() {
    const counts = quests.getCounts();
    const countEl = document.getElementById('questCountText');
    if (countEl) countEl.textContent = `${counts.completed}/${counts.total}`;

    const tracker = document.getElementById('questTracker');
    const trackerText = document.getElementById('questTrackerText');
    if (!tracker || !trackerText) return;
    const tracked = quests.getTrackedQuest();
    if (!tracked) {
      tracker.hidden = true;
      return;
    }
    tracker.hidden = false;
    tracker.classList.toggle('ready', tracked.status === 'ready');
    if (tracked.status === 'ready') {
      trackerText.textContent = `${tracked.def.name} · Ready to complete`;
    } else if (tracked.def.kind === 'deliver' && tracked.def.deliverTo) {
      trackerText.textContent = `${tracked.def.name} · Deliver ${tracked.def.deliveryItem} to ${tracked.def.deliverTo}`;
    } else {
      trackerText.textContent = `${tracked.def.name} · ${tracked.def.questTitle} (${tracked.progress}/${tracked.def.goal})`;
    }
  }

  function notifyQuestAction(event: QuestActionEvent, count = 1) {
    const { completedAny, updated } = quests.recordAction(event, count);
    if (updated.length === 0) return;
    updateQuestHud();
    if (completedAny) {
      const readyOne = updated.find((q) => quests.getStatus(q.name) === 'ready');
      if (readyOne) {
        quests.completeQuest(readyOne.name);
        updateQuestHud();
        audio.cue('win');
        const p = localActor.root.position;
        if (!reduced()) yard.burst(p.x, p.y + 1.3, p.z, 26);
        toast(`Completed · ${readyOne.questTitle}`, 2600);
      }
    }
  }

  const partners = new Map(
    [...cast.npcActors, ...friends.workers].map(({ name, actor }) => [name, actor]),
  );
  function meet(name: string, kind: Interaction) {
    if (encounter?.kind === 'push' && kind === 'push') {
      encounter.enqueue();
      return;
    }
    if (jumping || encounter || taskMotion) return;
    input.release();
    velocity.set(0, 0);
    waving = warming = cheering = wishingAnim = moveHoldTime = runBlend = 0;
    const friend = partners.get(name);
    encounter = new Encounter(name, kind, localActor, friend, friends.swing, (point) => {
      if (kind === 'push') notifyQuestAction('push_dori');
      if (quests.markCompleted(name)) updateQuestHud();
      if (kind === 'pet') {
        cast.petKitten();
        toast('Debs is following you!', 1800);
      }
      audio.cue(
        kind === 'pet' ? 'pet' : kind === 'push' ? 'wave' : kind === 'five' ? 'cheer' : 'gift',
      );
      if (!reduced())
        lights.show(
          kind === 'hug' || kind === 'pet'
            ? 'heart'
            : kind === 'push'
              ? 'frost'
              : kind === 'five'
                ? 'glint'
                : 'dance',
          point,
        );
      if (kind === 'pet' || kind === 'push') net.sendEvent(kind, point);
    });
    // Prefer the closer side view. Leave a manually placed camera untouched.
    const angle = encounter.heading - orbit.getAzimuthalAngle();
    const side = Math.atan2(Math.sin(2 * angle + Math.PI), Math.cos(2 * angle + Math.PI)) * 0.5;
    if (name === 'Dori') {
      const view = friends.swing.root.rotation.y + (kind === 'push' ? 2.38 : 0.4);
      sideView = Math.atan2(
        Math.sin(view - orbit.getAzimuthalAngle()),
        Math.cos(view - orbit.getAzimuthalAngle()),
      );
    } else sideView = clamp(side, -0.73, 0.73);
  }

  function npcWorldPos(name: string): T.Vector3 {
    return npcPositions.get(name)?.pos ?? localActor.root.position;
  }

  function faceCharacter(name: string) {
    const p = localActor.root.position;
    const pos = npcWorldPos(name);
    yaw = Math.atan2(pos.x - p.x, pos.z - p.z);
  }

  function emoteCharacter(name: string, clip: string, duration = 1.8) {
    cast.emoteNpc(name, clip, duration);
    friends.emoteWorker(name, clip, duration);
  }

  function doNpcWave(name: string) {
    if (encounter || jumping || taskMotion) return;
    if (name === 'Dori') friends.swing.greet();
    input.release();
    faceCharacter(name);
    velocity.set(0, 0);
    waving = 1.57;
    cheering = warming = 0;
    emoteCharacter(name, 'Wave', 1.7);
    const pos = npcWorldPos(name);
    audio.cue('wave');

    net.sendEvent('wave', { x: pos.x, y: pos.y, z: pos.z });
    if (quests.markCompleted(name)) updateQuestHud();
  }

  function doNpcHug(name: string) {
    meet(name, 'hug');
  }

  function doNpcSpecial(name: string) {
    const spec = SPECIAL_ACTIONS[name];
    if (!spec || jumping || taskMotion) return;
    if (name === 'Dori') return meet(name, 'push');
    if (encounter) return;
    if (name === 'Debs') return meet(name, 'pet');
    if (spec === 'High five') return meet(name, 'five');
    if (spec === 'Dance together') return meet(name, 'dance');
    if (spec === 'Twirl') return meet(name, 'twirl');
    input.release();
    faceCharacter(name);
    velocity.set(0, 0);
    waving = cheering = warming = wishingAnim = 0;
    const pos = npcWorldPos(name);
    if (name === 'Owl') {
      taskMotion = new Handwork(
        'hoot',
        localActor,
        (point) => {
          audio.cue('owl');
          if (!reduced()) lights.show('glint', point);
        },
        pos,
      );
      emoteCharacter('Owl', 'Cheer', 1.9);

      if (quests.markCompleted('Owl')) updateQuestHud();
      return;
    }
    if (name === 'Billu') return shapeSnow(name);
    if (name === 'Baby Bond') return useBench(true, name);
    if (name === 'Machi') return ring(name);
    if (name === 'Barry' || name === 'Chai') {
      warming = 4.0;
      emoteCharacter(name, 'WarmHands', 2.5);
      audio.cue('cheer');

      net.sendEvent('cocoa', { x: pos.x, y: pos.y, z: pos.z });
      if (quests.markCompleted(name)) updateQuestHud();
      toast('Warming hands by the bonfire', 2000);
      return;
    }
    // Lantern keepers: Piyush, Ananya, Yukii, Meet, Lemon
    triggerLanternRelease(name);
  }

  function renderQuestJournal() {
    const body = document.getElementById('questJournalBody');
    const sub = document.getElementById('questModalSub');
    if (!body) return;
    const counts = quests.getCounts();
    if (sub) {
      sub.textContent = `${counts.completed} of ${counts.total} friends met · Walk near anyone to wave (F), hug (G), or use their special action (H).`;
    }
    body.innerHTML = '';

    const groups: Array<{ title: string; items: typeof quests.defs }> = [
      { title: 'Boys (9)', items: quests.defs.filter((q) => q.group === 'boy') },
      { title: 'Girls (9)', items: quests.defs.filter((q) => q.group === 'girl') },
      { title: 'Village Friends (7)', items: quests.defs.filter((q) => q.group === 'cast') },
    ];

    for (const grp of groups) {
      const head = document.createElement('div');
      head.className = 'quest-section-head';
      head.textContent = grp.title;
      body.append(head);

      const grid = document.createElement('div');
      grid.className = 'quest-grid';
      for (const q of grp.items) {
        const st = quests.getStatus(q.name);
        const item = document.createElement('article');
        item.className = `quest-item ${st}`;

        const top = document.createElement('div');
        top.className = 'quest-item-top';
        const nm = document.createElement('span');
        nm.className = 'quest-item-name';
        nm.textContent = q.name;
        const pill = document.createElement('span');
        pill.className = 'quest-item-pill';
        const spec = SPECIAL_ACTIONS[q.name];
        if (st === 'completed') pill.textContent = 'Done';
        else if (spec) {
          const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          const use = document.createElementNS(icon.namespaceURI, 'use');
          use.setAttribute('href', '#' + specialIcons[spec]);
          icon.setAttribute('role', 'img');
          icon.setAttribute('aria-label', spec);
          pill.title = spec;
          icon.append(use);
          pill.append(icon);
        }
        top.append(nm, pill);

        const meta = document.createElement('div');
        meta.className = 'quest-item-meta';
        meta.textContent = `${q.role} · ${q.zone}`;

        item.append(top, meta);
        grid.append(item);
      }
      body.append(grid);
    }
  }

  function toggleQuestJournal() {
    if (questModal().open) closeAnyModal(questModal());
    else if (!document.querySelector('dialog[open]')) {
      renderQuestJournal();
      audio.cue('card');
      openModal(questModal());
    }
  }

  function openCardReader() {
    audio.cue('card');
    notifyQuestAction('card');
    openModal(cardModal());
  }

  function openPhotoViewer(frame: CottagePhotoFrame) {
    audio.cue('card');
    const img = document.getElementById('photoViewerImg') as HTMLImageElement | null;
    const title = document.getElementById('photoViewerTitle');
    const caption = document.getElementById('photoViewerCaption');
    if (img) img.src = frame.imageUrl;
    if (title) title.textContent = frame.title;
    if (caption) caption.textContent = frame.caption;
    openModal(photoModal());
  }

  async function openWishingModal() {
    audio.cue('card');
    notifyQuestAction('wish_visit');
    allWishes = await net.fetchWishes();
    valley.syncWishes(allWishes);
    updateWishCountBadge();
    renderWishList();
    openModal(wishModal());
  }

  el('resume').onclick = el('x').onclick = () => closeAnyModal(menu());
  menu().oncancel = (e) => {
    e.preventDefault();
    closeAnyModal(menu());
  };
  document
    .getElementById('closeQuests')
    ?.addEventListener('click', () => closeAnyModal(questModal()));
  questModal().oncancel = (e) => {
    e.preventDefault();
    closeAnyModal(questModal());
  };
  questModal().onclick = (e) => {
    if (e.target === questModal()) closeAnyModal(questModal());
  };
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (questModal().open && e.code === 'KeyQ') {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeAnyModal(questModal());
    }
  });
  updateQuestHud();
  document.getElementById('closeCard')?.addEventListener('click', () => closeAnyModal(cardModal()));
  cardModal().oncancel = (e) => {
    e.preventDefault();
    closeAnyModal(cardModal());
  };
  document.getElementById('closeWish')?.addEventListener('click', () => closeAnyModal(wishModal()));
  wishModal().oncancel = (e) => {
    e.preventDefault();
    closeAnyModal(wishModal());
  };
  document
    .getElementById('closePhoto')
    ?.addEventListener('click', () => closeAnyModal(photoModal()));
  photoModal().oncancel = (e) => {
    e.preventDefault();
    closeAnyModal(photoModal());
  };

  const recipient = el<HTMLSelectElement>('wishRecipient');
  const other = el<HTMLInputElement>('wishOther');
  for (const name of quests.defs.map((q) => q.name).sort()) {
    el('wishFriends').append(new Option(name, name));
  }
  recipient.onchange = () => {
    other.hidden = recipient.value !== 'other';
    other.required = !other.hidden;
    if (!other.hidden) other.focus();
    el('selfHint').hidden = recipient.value !== 'Myself';
    el('wishError').textContent = '';
  };
  document.querySelectorAll<HTMLButtonElement>('.wish-gem').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
    btn.onclick = () => {
      document.querySelectorAll('.wish-gem').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', String(b === btn));
      });
      btn.classList.add('active');
      selectedWishColor = btn.dataset.color || '#ffd875';
    };
  });

  const wishForm = document.getElementById('wishForm') as HTMLFormElement | null;
  if (wishForm) {
    wishForm.onsubmit = async (e) => {
      e.preventDefault();
      const inputEl = document.getElementById('wishInput') as HTMLTextAreaElement;
      const errEl = document.getElementById('wishError')!;
      const submitBtn = document.getElementById('wishSubmit') as HTMLButtonElement;
      const text = inputEl.value.trim();
      errEl.textContent = '';
      const to =
        recipient.value === 'other' ? other.value.replace(/[<>]/g, '').trim() : recipient.value;
      if (!to) {
        errEl.textContent = 'Choose someone or enter a name.';
        return;
      }
      if (text.length < 3) {
        errEl.textContent = 'Write at least 3 characters.';
        return;
      }
      submitBtn.disabled = true;
      const p = localActor.root.position;
      const result = await net.submitWish(to, text, selectedWishColor);
      submitBtn.disabled = false;
      if (!result.ok) {
        errEl.textContent = result.message;
        return;
      }
      inputEl.value = '';
      closeAnyModal(wishModal());
      renderWishList();
      seatedId = -1;
      encounter = null;
      taskMotion = null;
      working();
      wishingAnim = 3.2;
      yaw = Math.atan2(VALLEY_LANDMARKS.wishingTree.x - p.x, VALLEY_LANDMARKS.wishingTree.z - p.z);
      if (!allWishes.some((w) => w.id === result.wish.id)) {
        startWishCeremonyVisual(result.wish, { x: p.x, y: p.y, z: p.z }, true);
      }
    };
  }

  // -------------------------------------------------------------------------
  // Contextual Open-World Interactions
  // -------------------------------------------------------------------------
  interface InteractOption {
    kind:
      | 'npc'
      | 'workshop'
      | 'cottageDoor'
      | 'friends'
      | 'activity'
      | 'wish'
      | 'card'
      | 'seat'
      | 'bell'
      | 'lantern'
      | 'door'
      | 'stand'
      | 'photo';
    label: string;
    npcName?: string;
    activity?: CottageActivity;
    seatId?: number;
    photo?: CottagePhotoFrame;
  }

  function findClosestNpc(p: T.Vector3): { name: string; dist: number } | null {
    const indoor = inside();
    let best: { name: string; dist: number } | null = null;
    const consider = (name: string, x: number, z: number, radius: number) => {
      const d = Math.hypot(p.x - x, p.z - z);
      // A following kitten should never block another friend's controls.
      const following = cast.isKittenFollowing();
      if (
        d <= radius &&
        (!best ||
          (following && best.name === 'Debs') ||
          (d < best.dist && !(following && name === 'Debs')))
      ) {
        best = { name, dist: d };
      }
    };

    for (const w of friends.workers) {
      if (w.actor.upstairs ? !(indoor && localActor.upstairs) : indoor) continue;
      if (!w.actor.root.visible) continue;
      consider(w.name, w.actor.root.position.x, w.actor.root.position.z, w.skating ? 4.0 : 3.2);
    }

    if (!indoor) {
      for (const n of cast.npcActors) {
        if (!n.actor.root.visible || n.actor === localActor) continue;
        consider(n.name, n.actor.root.position.x, n.actor.root.position.z, n.radius);
      }
      consider('Dori', landmarks.swing.x, landmarks.swing.z, 3.3);
    }

    return best;
  }

  function findNearbyInteract(): InteractOption | null {
    if (seatedId >= 0) return { kind: 'stand', label: 'Stand up' };
    const p = localActor.root.position;
    if (encounter) return { kind: 'npc', npcName: encounter.name, label: encounter.name };
    const nearNpc = findClosestNpc(p);
    const treeDistance = Math.hypot(p.x - landmarks.wishingTree.x, p.z - landmarks.wishingTree.z);
    if (!inside() && treeDistance < 6.4 && (!nearNpc || nearNpc.dist > 2.2))
      return { kind: 'wish', label: 'Wishing Tree' };

    if (inside()) {
      const action = localActor.upstairs && cottage.workshop.action(p);
      if (action) return { kind: 'workshop', label: action };
      if (nearNpc) {
        return { kind: 'npc', npcName: nearNpc.name, label: nearNpc.name };
      }
      for (const photo of cottage.photoFrames) {
        if (!photo.mesh.visible) continue;
        const pos = photo.mesh.getWorldPosition(delta);
        if (Math.abs(pos.y - p.y - 1.8) < 1.82 && Math.hypot(pos.x - p.x, pos.z - p.z) < 3.75)
          return { kind: 'photo', photo, label: photo.title };
      }
      return !localActor.upstairs && Math.hypot(p.x, p.z + 12.5) < 1.48
        ? { kind: 'door', label: 'Step outside' }
        : null;
    }

    // Prioritize urgent direct interactive props right at the player's feet,
    // otherwise let nearby friends take priority so pressing F always talks to them!
    const friendsTask = friends.label(p);
    if (friendsTask) return { kind: 'friends', label: friendsTask };

    const task = activities.label(p);
    if (
      task &&
      (!nearNpc ||
        nearNpc.dist > 1.85 ||
        Math.hypot(p.x - 14.72, p.z - 2.5) < 3.15 ||
        Math.hypot(p.x - activities.friend.x, p.z - activities.friend.z) < 1.5 ||
        activities.giftTarget(p))
    )
      return { kind: 'activity', label: task };

    // Three West Lane village cottages act as natural entrance doors to Bowling, Archery & Skiing!
    for (const cd of cottage.cottageDoors) {
      if (Math.hypot(p.x - cd.doorX, p.z - cd.doorZ) < 2.25) {
        return { kind: 'cottageDoor', activity: cd.activity, label: cd.doorLabel };
      }
    }

    if (Math.hypot(p.x, p.z + 12.5) < 2.25) {
      return { kind: 'door', label: 'Step Inside Grand Lodge' };
    }
    const cardDistance = Math.hypot(p.x - landmarks.card.x, p.z - landmarks.card.z);
    if (cardDistance < 1.65 || (cardDistance < 2.65 && (!nearNpc || nearNpc.dist > 1.9))) {
      return { kind: 'card', label: 'Read Holiday Card' };
    }
    if (Math.hypot(p.x - VALLEY_LANDMARKS.bell.x, p.z - VALLEY_LANDMARKS.bell.z) < 2.25) {
      return { kind: 'bell', label: 'Ring Holiday Bell' };
    }
    if (Math.hypot(p.x - VALLEY_LANDMARKS.basket.x, p.z - VALLEY_LANDMARKS.basket.z) < 1.87) {
      return { kind: 'lantern', label: 'Release Sky Lantern' };
    }

    let bestSeat: { id: number; zone: 'bonfire' | 'overlook'; dist: number } | null = null;
    for (const s of valley.seats) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < (s.zone === 'bonfire' ? 2.15 : 1.7) && (!bestSeat || d < bestSeat.dist)) {
        bestSeat = { id: s.id, zone: s.zone, dist: d };
      }
    }
    if (nearNpc && (!bestSeat || (bestSeat.dist > 1.55 && nearNpc.dist < bestSeat.dist))) {
      return { kind: 'npc', npcName: nearNpc.name, label: nearNpc.name };
    }
    if (task) return { kind: 'activity', label: task };
    if (bestSeat) {
      return {
        kind: 'seat',
        label: bestSeat.zone === 'bonfire' ? 'Sit by the Bonfire' : 'Sit & Stargaze Together',
        seatId: bestSeat.id,
      };
    }
    if (Math.hypot(p.x, p.z + 12.5) < 2.88) {
      return { kind: 'door', label: 'Step Inside Grand Lodge' };
    }
    return null;
  }

  function working() {
    input.release();
    velocity.set(0, 0);
    waving = cheering = warming = wishingAnim = 0;
  }
  function finishWith(name: string | undefined) {
    if (!name) return;
    emoteCharacter(name, 'Cheer', 1.55);
    if (quests.markCompleted(name)) updateQuestHud();
  }
  function shapeSnow(name?: string) {
    working();
    const job =
      activities.status.step === 0 ? 'snow' : activities.status.step === 1 ? 'scarf' : 'hat';
    taskMotion = new Handwork(
      job,
      localActor,
      (point) => {
        const result = activities.buildSnowman();
        audio.cue(result.win ? 'win' : 'gift');
        if (!reduced()) lights.show('frost', point);
        notifyQuestAction('snowman');
        finishWith(name);
        toast(result.message, 2000);
      },
      activities.friend,
      job === 'snow' ? 0.777 : 0.692,
    );
  }
  function useBench(train: boolean, name?: string) {
    working();
    const p = localActor.root.position;
    // Reach the closest edge of the appropriate table.
    const station = train
      ? { x: clamp(p.x, -6.175, -1.225), z: clamp(p.z, -18.72, -15.8) }
      : { x: clamp(p.x, 0.65, 3.85), z: clamp(p.z, -15.125, -13.675) };
    taskMotion = new Handwork(
      train ? 'wind' : 'wrap',
      localActor,
      (point) => {
        const workshop = cottage.workshop;
        toast(train ? workshop.windTrain() : workshop.activate(p), 2100);
        audio.cue('gift');
        if (!reduced()) lights.show('glint', point);
        notifyQuestAction('workshop');
        finishWith(name);
      },
      station,
      0.366,
    );
  }
  function ring(name?: string) {
    working();
    taskMotion = new Handwork(
      'bell',
      localActor,
      (point) => {
        valley.ringBell();
        sleigh.request();
        audio.cue('bell');
        if (!reduced()) lights.show('glint', point);
        net.sendEvent('bell', { ...landmarks.bell, y: point.y });
        notifyQuestAction('bell');
        finishWith(name);
      },
      landmarks.bell,
      0.36,
    );
  }

  function triggerLanternRelease(name?: string) {
    if (inside() || lanternCooldown > 0 || encounter || jumping || taskMotion) return;
    working();
    lanternCooldown = 1.4;
    if (name) emoteCharacter(name, 'Wish', 2.8);
    const colors = ['#ffaa58', '#ffc86e', '#ff8c66', '#ffd984'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    taskMotion = new Handwork('lantern', localActor, (point) => {
      const { x, z } = point,
        y = point.y - 0.965;
      valley.releaseLantern(x, y, z, color);
      if (!reduced()) lights.show('warmth', point);
      audio.cue('lantern');
      net.sendEvent('lantern', { x, y, z }, color);
      if (name && quests.markCompleted(name)) updateQuestHud();
      notifyQuestAction('lantern');
    });
  }

  function triggerInteract() {
    if (taskMotion || jumping) return;
    const opt = findNearbyInteract();
    if (!opt) return;
    const p = localActor.root.position;
    if (opt.kind === 'npc' && opt.npcName) {
      doNpcWave(opt.npcName);
      return;
    }
    if (opt.kind === 'cottageDoor' && opt.activity) return void enterCottageActivity(opt.activity);
    if (opt.kind === 'workshop') return useBench(opt.label.includes('train'));
    if (opt.kind === 'friends') {
      working();
      const casting = friends.fishing.status.elapsed < 0;
      taskMotion = new Handwork(
        casting ? 'cast' : 'reel',
        localActor,
        () => {
          const result = friends.interact();
          toast(result.message, 2100);
          audio.cue(result.win ? 'win' : 'gift');
          if (result.win) notifyQuestAction('fish');
        },
        landmarks.fishing,
      );
      return;
    }
    if (opt.kind === 'activity') {
      if (
        !activities.giftTarget(p) &&
        Math.hypot(p.x - activities.friend.x, p.z - activities.friend.z) < 2.33
      )
        return shapeSnow();
      const jobPoint = activities.giftTarget(p);
      if (jobPoint) {
        const delivering = activities.status.delivery;
        const from = p.clone();
        working();
        taskMotion = new Handwork(
          'gift',
          localActor,
          (point) => {
            if (delivering !== activities.status.delivery) return;
            const result = activities.interact(from);
            if (!reduced()) lights.show('glint', point);
            if (delivering) notifyQuestAction('gift_delivery');
            audio.cue(result.win ? 'win' : 'gift');
            toast(result.message, 2600);
          },
          jobPoint,
          0.673,
        );
        return;
      }
      const outcome = activities.interact(p);
      toast(outcome.message, 2600);
      audio.cue('gift');
      return;
    }
    if (opt.kind === 'stand') {
      seatedId = -1;
      warming = 0;
      return;
    }
    if (opt.photo) {
      openPhotoViewer(opt.photo);
      return;
    }
    if (opt.kind === 'card') {
      openCardReader();
      return;
    }
    if (opt.kind === 'wish') {
      void openWishingModal();
      return;
    }
    if (opt.kind === 'bell') return ring();
    if (opt.kind === 'lantern') {
      triggerLanternRelease();
      return;
    }
    if (opt.kind === 'seat' && opt.seatId !== undefined) {
      const seat = valley.seats[opt.seatId];
      if (!seat) return;
      seatedId = seat.id;
      velocity.set(0, 0);
      jumping = waving = cheering = 0;
      localActor.step(0, seat.x, seat.z, seat.yaw, 0, true, seat.y);
      yaw = seat.yaw;
      if (seat.zone === 'overlook') {
        framing = 1;
        focusBias.set(0, 0.52, -6.45);
        setOrbit(15.6, 1.306, 0, camera.aspect < 1 ? 63 : 49, true);
      } else if (seat.zone === 'bonfire') {
        notifyQuestAction('bonfire_warm');
      }
      audio.cue('sit');
      toast(
        seat.zone === 'bonfire'
          ? 'Warming up by the bonfire · Press R to warm hands, WASD or Space to stand'
          : 'Stargazing over the valley · Press L to release a lantern',
        3200,
      );
      return;
    }
    if (opt.kind === 'door') visit();
  }

  // -------------------------------------------------------------------------
  // Seamless Open-World Third-Person Spring Camera (ZERO fighting OrbitControls!)
  // -------------------------------------------------------------------------
  function setOrbit(radius: number, phi: number, theta: number, fov: number, animate: boolean) {
    desiredAngle = theta;
    desiredRadius = radius;
    desiredPhi = phi;
    desiredFov = fov;
    cameraTransition = animate && !reduced() ? 1 : 0;
    if (!cameraTransition) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      orbit.target.copy(localActor.root.position).add(focusBias);
      camera.position
        .copy(orbit.target)
        .add(offset.setFromSpherical(cameraAngle.set(radius, phi, theta)));
      orbit.update();
    }
  }

  function travel(zone: string) {
    encounter = null;
    taskMotion = null;
    const [x, z, dx, dy, dz, r, phi, theta, fov] = WAYPOINTS[zone];
    input.release();
    if (inside()) director.followMode('exterior');
    activities.leaveIce();
    localActor.upstairs = false;
    snapBoom = true;
    manualOrbit = false;
    departure = 0;
    seatedId = -1;
    jumping =
      waving =
      warming =
      wishingAnim =
      cheering =
      moveHoldTime =
      releaseGrace =
      runBlend =
        0;
    velocity.set(0, 0);
    tracks.clear();
    yaw = theta - 0.14;
    localActor.step(0, x, z, yaw, 0, true);
    focusBias.set(dx, dy, dz);
    framing = 1;
    const narrow = camera.aspect < 1;
    // Clear residual drag momentum before teleporting.
    const damping = orbit.enableDamping;
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = damping;
    setOrbit(narrow ? r * 1.14 : r, phi, theta, narrow ? Math.max(60, fov) : fov, false);
    el('toast').hidden = true;
  }

  function updateSeamlessFollowCamera(dt: number) {
    if (fixedCamera || !orbit.enabled) return;
    const p = localActor.root.position;
    const nearTree = Math.hypot(p.x + 24, p.z - 24) < 14;
    const ceremonyFocus = nearTree && !reduced() ? ceremony.getFocusPoint() : null;
    if (velocity.lengthSq() > 0.05 && framing === 1) {
      framing = 0;
      departure = reduced() ? 0 : 1;
      if (!manualOrbit)
        setOrbit(13.8, 1.346, orbit.getAzimuthalAngle(), camera.aspect < 1 ? 60 : 45, true);
    }
    if (departure > 0) departure = Math.max(0, departure - dt / 1.18);
    const indoor = inside();
    if (indoor) {
      const upstairs = T.MathUtils.smoothstep(p.y, 0.4, 3.7);
      const portrait = camera.aspect < 1;
      aim.set(
        p.x * (portrait ? 0.8 : 0.56),
        2.68 + upstairs * 2.1,
        lerp(-18.2, p.z, 0.34 + upstairs * 0.19) - upstairs * 0.4,
      );
    } else if (ceremonyFocus) {
      aim.copy(ceremonyFocus).lerp(delta.set(-24, 5.5, 24), 0.5);
    } else if (framing) aim.copy(p).add(focusBias);
    else {
      aim.set(p.x + velocity.x * 0.12, p.y + 1.62, p.z + velocity.y * 0.12);
      if (departure > 0)
        aim.lerp(delta.copy(p).add(focusBias), T.MathUtils.smoothstep(departure, 0, 1));
    }
    const spring = reduced() ? 1 : 1 - Math.exp(-dt * (ceremonyFocus ? 3.5 : indoor ? 6.5 : 9.5));
    delta.subVectors(aim, orbit.target).multiplyScalar(spring);
    orbit.target.add(delta);
    camera.position.add(delta);
    if (cameraTransition > 0) {
      const k = 1 - Math.exp(-dt * (departure > 0 ? 0.18 + 5.25 * (1 - departure) : 5));
      cameraTransition *= 1 - k;
      cameraAngle.setFromVector3(offset.subVectors(camera.position, orbit.target));
      cameraAngle.radius = lerp(cameraAngle.radius, desiredRadius, k);
      cameraAngle.phi = lerp(cameraAngle.phi, desiredPhi, k);
      cameraAngle.theta +=
        Math.atan2(
          Math.sin(desiredAngle - cameraAngle.theta),
          Math.cos(desiredAngle - cameraAngle.theta),
        ) * k;
      camera.position.copy(orbit.target).add(offset.setFromSpherical(cameraAngle));
      camera.fov = lerp(camera.fov, desiredFov, k);
      camera.updateProjectionMatrix();
      if (cameraTransition < 0.002) cameraTransition = 0;
    }
  }

  function view(mode: CottageViewMode) {
    const indoor = mode !== 'exterior';
    if (indoor === steppedInside) return;
    steppedInside = indoor;
    framing = 0;
    focusBias.set(0, indoor ? 2.22 : 1.5, indoor ? -3 : 0);
    el('toast').hidden = true;
    departure = 0;
    if (fixedCamera) return;
    if (indoor) {
      savedView = manualOrbit
        ? [orbit.getDistance(), orbit.getPolarAngle(), orbit.getAzimuthalAngle(), camera.fov]
        : [13.8, 1.346, 0, camera.aspect < 1 ? 60 : 45];
      setOrbit(14.5, 1.34, 0, camera.aspect < 1 ? 63 : 45, true);
    } else {
      setOrbit(savedView[0], savedView[1], savedView[2], savedView[3], true);
    }
  }

  function flash(id: string) {
    const node = document.getElementById(id);
    if (!node) return;
    node.classList.add('down');
    setTimeout(() => node.classList.remove('down'), 160);
  }

  function visit() {
    encounter = null;
    taskMotion = null;
    jumping = waving = warming = cheering = wishingAnim = 0;
    const exit = inside();
    localActor.upstairs = false;
    moveHoldTime = releaseGrace = runBlend = 0;
    seatedId = -1;
    velocity.set(0, 0);
    localActor.step(0, 0, exit ? -10.1 : -13.9, exit ? 0 : Math.PI, 0, true);
    director.followMode(exit ? 'exterior' : 'floor1');
  }
  function toggleMap() {
    if (mapModal().open) closeAnyModal(mapModal());
    else openModal(mapModal());
  }
  const input = controls({
    jump() {
      encounter = null;
      taskMotion = null;
      if (seatedId >= 0) {
        seatedId = -1;
        warming = 0;
        return;
      }
      if (jumping) return;
      jumping = 0.001;
      waving = cheering = warming = 0;
      flash('jump');
      audio.cue('jump');
      if (cast.isKittenFollowing()) notifyQuestAction('pet_jump');
    },
    wave() {
      if (jumping || encounter || taskMotion) return;
      input.release();
      velocity.set(0, 0);
      waving = 1.65;
      cheering = warming = 0;
      if (seatedId < 0) yaw = orbit.getAzimuthalAngle();
      flash('wave');
      audio.cue('wave');
      const p = localActor.root.position;
      net.sendEvent('wave', { x: p.x, y: p.y, z: p.z });
      if (isOnFrozenPond(p.x, p.z)) notifyQuestAction('lake_emote');
    },
    interact: triggerInteract,
    hug() {
      const opt = findNearbyInteract();
      if (opt?.kind === 'npc' && opt.npcName) doNpcHug(opt.npcName);
    },
    special() {
      const opt = findNearbyInteract();
      if (opt?.kind === 'npc' && opt.npcName && SPECIAL_ACTIONS[opt.npcName]) {
        doNpcSpecial(opt.npcName);
      }
    },
    warmOrCheer() {
      if (jumping || encounter || taskMotion) return;
      input.release();
      velocity.set(0, 0);
      const p = localActor.root.position;
      const nearFire =
        Math.hypot(p.x - VALLEY_LANDMARKS.bonfire.x, p.z - VALLEY_LANDMARKS.bonfire.z) < 7.0;
      flash('cheerBtn');
      if (nearFire) {
        waving = 0;
        warming = warming > 0 ? 0 : 6.0;
        cheering = 0;
        if (seatedId < 0) {
          yaw = Math.atan2(VALLEY_LANDMARKS.bonfire.x - p.x, VALLEY_LANDMARKS.bonfire.z - p.z);
        }
        audio.cue('cheer');
        net.sendEvent('cocoa', { x: p.x, y: p.y, z: p.z });
        toast('Warming hands by the glowing bonfire 🔥', 2200);
        notifyQuestAction('bonfire_warm');
      } else {
        cheering = 1.55;
        waving = warming = 0;
        audio.cue('cheer');
        if (!reduced()) yard.burst(p.x, p.y + 1.5, p.z, 28);
        net.sendEvent('cheer', { x: p.x, y: p.y, z: p.z });
        notifyQuestAction('cheer');
        if (isOnFrozenPond(p.x, p.z)) notifyQuestAction('lake_emote');
      }
    },
    lantern() {
      flash('lanternBtn');
      triggerLanternRelease();
    },
    pause() {
      if (menu().open) closeAnyModal(menu());
      else if (!document.querySelector('dialog[open]')) openModal(menu());
    },
    sound() {
      audio.setMuted(!audio.isMuted());
      el('sound').setAttribute('aria-pressed', String(!audio.isMuted()));
      setIcon('sound', audio.isMuted() ? 'mute' : 'volume');
      if (!audio.isMuted()) audio.cue('wave');
    },
    visit,
    map: toggleMap,
    quests: toggleQuestJournal,
    look(x, y) {
      takeCamera();
      cameraAngle.setFromVector3(offset.subVectors(camera.position, orbit.target));
      cameraAngle.theta += x;
      cameraAngle.phi = clamp(cameraAngle.phi + y, 0.28, 1.44);
      camera.position.copy(orbit.target).add(offset.setFromSpherical(cameraAngle));
    },
  });

  el('interactBtn').onclick = triggerInteract;
  el('npcWaveBtn').onclick = () => {
    const opt = findNearbyInteract();
    if (opt?.kind === 'npc' && opt.npcName) doNpcWave(opt.npcName);
  };
  el('npcHugBtn').onclick = () => {
    const opt = findNearbyInteract();
    if (opt?.kind === 'npc' && opt.npcName) doNpcHug(opt.npcName);
  };
  el('npcSpecialBtn').onclick = () => {
    const opt = findNearbyInteract();
    if (opt?.kind === 'npc' && opt.npcName) doNpcSpecial(opt.npcName);
  };
  document.getElementById('wishBtn')?.addEventListener('click', () => void openWishingModal());
  document.getElementById('swapCharBtn')?.addEventListener('click', () => {
    const next = net.toggleWanderer();
    setActiveWanderer(next);
    closeAnyModal(menu());
    audio.cue('wave');
  });
  el('center').onclick = () => {
    framing = 0;
    focusBias.set(0, 1.55, 0);
    manualOrbit = false;
    setOrbit(inside() ? 14.5 : 13.8, inside() ? 1.34 : 1.346, 0, camera.aspect < 1 ? 60 : 45, true);
    closeAnyModal(menu());
  };
  let venues: Awaited<ReturnType<typeof import('./games/district').createActivityVenues>> | undefined;
  let enteringVenue = false;
  let doorCooldown = 0;
  async function enterCottageActivity(activity: CottageActivity) {
    if (enteringVenue || venues?.active) return;
    closeAnyModal(mapModal());
    enteringVenue = true;
    input.release();
    velocity.set(0, 0);
    const hud = el('hud');
    try {
      const { createActivityVenues } = await import('./games/district');
      venues ??= await createActivityVenues(
        worldCtx,
        shadowTex,
        cast,
        audio,
        net,
        (exitedSport) => {
          hud.hidden = hudHidden;
          orbit.enabled = true;
          input.release();
          velocity.set(0, 0);
          doorCooldown = 1.6;
          // Step cleanly back out onto the porch of the exact cottage whose door you exited!
          const door = cottage.cottageDoors.find((d) => d.activity === exitedSport);
          if (door) {
            yaw = door.outYaw;
            localActor.step(0, door.porchX, door.porchZ, yaw, 0, true);
            focusBias.set(0, 1.55, 0);
            framing = 0;
            manualOrbit = false;
            setOrbit(13.2, 1.32, door.outYaw, camera.aspect < 1 ? 60 : 45, false);
          }
          if (!reduced()) {
            canvas.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
          }
          snapBoom = true;
        },
      );
      input.release();
      if (document.querySelector('dialog[open]')) return;
      if (!reduced()) {
        canvas.animate([{ opacity: 0.28 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
      }
      venues.enter(activity, localActor.id, reduced());
      orbit.enabled = false;
      hud.hidden = true;
    } catch (error) {
      console.error(error);
      toast('Could not step inside right now. Try again.');
    } finally {
      enteringVenue = false;
    }
  }
  el('closeMap').onclick = toggleMap;
  mapModal().oncancel = (e) => {
    e.preventDefault();
    toggleMap();
  };
  mapModal().onclick = (e) => {
    if (e.target === mapModal()) toggleMap();
  };
  document.querySelectorAll<HTMLButtonElement>('[data-waypoint]').forEach((btn) => {
    btn.onclick = () => {
      const zone = btn.dataset.waypoint!;
      closeAnyModal(mapModal());
      if (!reduced())
        canvas.animate([{ opacity: 0.22 }, { opacity: 1 }], { duration: 530, easing: 'ease-out' });
      travel(zone);
    };
  });

  reduce().checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motion = () => {
    document.documentElement.toggleAttribute('data-reduced', reduce().checked);
    orbit.enableDamping = !reduced();
    if (reduced()) {
      director.cancelTravel();
      cottage.setViewMode(director.getViewMode(), true);
    }
  };
  motion();
  reduce().onchange = motion;

  function takeCamera() {
    manualOrbit = true;
    cameraTransition = 0;
    if (framing === 1) {
      framing = 0;
      departure = reduced() ? 0 : 1;
    }
  }
  canvas.addEventListener('wheel', takeCamera, { passive: true });

  // Raycast clicking on 3D landmarks & framed interior photos!
  const ray = new T.Raycaster();
  const point = new T.Vector2();
  let downX = 0;
  let downY = 0;

  function hitTarget(e: PointerEvent): {
    kind: 'door' | 'cottageDoor' | 'owl' | 'card' | 'wish' | 'bell' | 'lantern' | 'photo';
    activity?: CottageActivity;
    photo?: CottagePhotoFrame;
  } | null {
    const rect = canvas.getBoundingClientRect();
    point.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    );
    ray.setFromCamera(point, stage.camera);
    if (inside()) {
      for (const frame of cottage.photoFrames) {
        if (frame.mesh.visible && ray.intersectObject(frame.mesh, true).length > 0) {
          return { kind: 'photo', photo: frame };
        }
      }
      return null;
    }
    if (ray.intersectObject(cast.owl.root, true).length) return { kind: 'owl' };
    if (ray.intersectObject(valley.card.interactive, true).length > 0) return { kind: 'card' };
    if (ray.intersectObject(valley.wishingTreeRoot, true).length > 0) return { kind: 'wish' };
    if (ray.intersectObject(valley.bellInteractive, true).length > 0) return { kind: 'bell' };
    if (ray.intersectObject(valley.lanternBasketInteractive, true).length > 0)
      return { kind: 'lantern' };
    const p = localActor.root.position;
    for (const cd of cottage.cottageDoors) {
      if (
        Math.hypot(p.x - cd.doorX, p.z - cd.doorZ) < 6.5 &&
        ray.intersectObject(cd.doorMesh, true).length > 0
      ) {
        return { kind: 'cottageDoor', activity: cd.activity };
      }
    }
    const door = cottage.doorInteractive;
    return Math.hypot(p.x, p.z + 12.5) < 3.3 &&
      door &&
      door.visible &&
      ray.intersectObject(door, true).length > 0
      ? { kind: 'door' }
      : null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons && Math.hypot(e.clientX - downX, e.clientY - downY) > 4) takeCamera();
    canvas.style.cursor = e.buttons ? 'grabbing' : hitTarget(e) ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerup', (e) => {
    canvas.style.cursor = '';
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const hit = hitTarget(e);
    if (!hit) return;
    if (hit.kind === 'photo' && hit.photo) openPhotoViewer(hit.photo);
    else if (hit.kind === 'owl') {
      cast.emoteNpc('Owl', 'Cheer', 1.5);
      audio.cue('owl');
    } else if (hit.kind === 'door') visit();
    else if (hit.kind === 'cottageDoor' && hit.activity) void enterCottageActivity(hit.activity);
    else if (hit.kind === 'card') openCardReader();
    else if (hit.kind === 'wish') void openWishingModal();
    else if (hit.kind === 'bell') {
      const spot = localActor.root.position;
      if (taskMotion || jumping || encounter || seatedId >= 0) return;
      if (Math.hypot(spot.x - landmarks.bell.x, spot.z - landmarks.bell.z) < 2.3) return ring();
      toast('Walk up to the bell to pull the cord.', 1700);
    } else if (hit.kind === 'lantern') triggerLanternRelease();
  });

  function update(dt: number) {
    if (venues?.active) {
      venues.update(dt);
      return false;
    }
    const { direction, run } = input.read(dt);
    if (menu().open) return false;

    const ambient = reduced() ? 0 : dt;
    time += ambient;
    lanternCooldown = Math.max(0, lanternCooldown - dt);
    doorCooldown = Math.max(0, doorCooldown - dt);

    const ceremonyAurora = ceremony.update(dt, time);
    const p = localActor.root.position;
    const overlookBonus =
      !inside() &&
      Math.hypot(p.x - VALLEY_LANDMARKS.overlook.x, p.z - VALLEY_LANDMARKS.overlook.z) < 12.0
        ? 0.36
        : 0;
    env.setAuroraBoost?.(Math.max(ceremonyAurora, overlookBonus));

    let actionName = 'idle';
    let jumpHeight: number | undefined;
    if (direction.lengthSq() > 0.001) {
      if (seatedId >= 0) {
        seatedId = -1;
        warming = 0;
      }
      encounter = null;
      taskMotion = null;
      waving = cheering = warming = wishingAnim = 0;
    }

    const onIce = isOnFrozenPond(p.x, p.z);
    const onBridge = valley.bridgeDeckHeight(p.x, p.z) !== null || lodgeFloor(p.x, p.z) !== null;

    const procedural = !!taskMotion || !!encounter;
    if (taskMotion) {
      const task = taskMotion;
      yaw = task.update(localActor, dt, seatedId >= 0);
      actionName = task.walking ? 'walk' : task.job;
      if (task.done) taskMotion = null;
    } else if (encounter) {
      yaw = encounter.move(dt);
      actionName = encounter.progress ? encounter.kind : 'walk';
      if (actionName === 'hug' && encounter.name === 'Dori') actionName = 'hugDori';
    } else if (seatedId >= 0) {
      const seat = valley.seats[seatedId];
      if (warming > 0) {
        warming = Math.max(0, warming - dt);
        localActor.play('WarmHands', 1, 0.22, true);
        actionName = 'warm';
      } else if (cheering > 0) {
        cheering = Math.max(0, cheering - dt);
        localActor.play('Cheer', 1, 0.18, true);
        actionName = 'cheer';
      } else if (waving > 0) {
        waving = Math.max(0, waving - dt);
        localActor.play('Wave', 1, 0.18, true);
        actionName = 'wave';
      } else {
        localActor.play('Sit');
        actionName = 'sit';
      }
      localActor.step(ambient || dt, seat.x, seat.z, seat.yaw, 0, false, seat.y);
    } else {
      const az = orbit.getAzimuthalAngle();
      const sx = direction.x;
      const sz = direction.y;
      const hasInput = direction.lengthSq() > 0.001;

      // A short grace period carries momentum through changes of direction.
      if (hasInput) {
        releaseGrace = 0.24; // forgiving curve-change window (W -> W+D -> D keeps your momentum!)
        moveHoldTime = Math.min(moveHoldTime + dt, 4);
      } else {
        releaseGrace = Math.max(0, releaseGrace - dt);
        if (releaseGrace <= 0) {
          moveHoldTime = 0;
        }
      }

      // Shift overrides the two-second hold. Keep the footfall oscillator running.
      const targetRunBlend = hasInput
        ? run
          ? 1.0
          : T.MathUtils.smoothstep(moveHoldTime, 2, 2.72)
        : 0;
      runBlend += (targetRunBlend - runBlend) * (1 - Math.exp(-dt * (hasInput ? 4.2 : 7.5)));

      // Calibrated natural walk (1.9 m/s) smoothly ramping into fluid run (4.6 m/s) or ice glide (6.4 m/s)
      const topSpeed = onIce ? lerp(3.4, 6.4, runBlend) : lerp(1.9, 4.65, runBlend);
      direction.set(sx * Math.cos(az) + sz * Math.sin(az), sz * Math.cos(az) - sx * Math.sin(az));

      const response = onIce ? (hasInput ? 2.4 : 1.4) : hasInput ? 9.5 : 10.5;
      velocity.lerp(direction.multiplyScalar(topSpeed), 1 - Math.exp(-dt * response));
      if (velocity.length() < 0.03) velocity.set(0, 0);

      // Include the new north and east banks.
      let x = clamp(p.x + velocity.x * dt, -54, 62);
      let z = clamp(p.z + velocity.y * dt, -45, 52);
      [x, z] = resolveWalls(x, z, localActor.upstairs);
      // Only the stair connects the two walkable surfaces at this X,Z.
      if (!inLodge(x, z, true)) localActor.upstairs = false;
      else if (x >= 5.72) localActor.upstairs = z <= -20.5;

      for (const [bx, bz, r] of allBlocks) {
        const dx = x - bx;
        const dz = z - bz;
        const d = Math.hypot(dx, dz);
        if (d < r && d > 0.001) {
          x = bx + (dx * r) / d;
          z = bz + (dz * r) / d;
        }
      }

      const distMoved = Math.hypot(x - p.x, z - p.z);
      const spd = distMoved / Math.max(0.001, dt);
      if (velocity.length() > 0.14 && waving <= 0 && wishingAnim <= 0) {
        yaw = Math.atan2(velocity.x, velocity.y);
      }

      if (jumping) {
        jumping += dt;
        const k = Math.min(1, jumping / 0.72);
        localActor.play('Jump', 0.78 / 0.72, 0.065);
        const flight = clamp((k - 0.145) / 0.68, 0, 1);
        jumpHeight = 4 * flight * (1 - flight) * (reduced() ? 0.21 : 0.77);
        localActor.step(dt, x, z, yaw, jumpHeight);
        actionName = 'jump';
        if (k === 1) {
          jumping = 0;
          audio.cue(onBridge ? 'woodStep' : 'step');
        }
      } else if (wishingAnim > 0) {
        wishingAnim = Math.max(0, wishingAnim - dt);
        localActor.play('Wish', 1, 0.2);
        localActor.step(dt, x, z, yaw);
        actionName = 'wish';
      } else if (spd > 0.08) {
        const isRunning = runBlend > 0.55;
        localActor.moveBlended(dt, x, z, yaw, spd, runBlend, onIce);
        actionName = onIce ? 'skate' : isRunning ? 'run' : 'walk';
        if (onIce) {
          lastSkateSound += dt;
          if (lastSkateSound > 0.38 && spd > 0.9) {
            audio.cue('iceGlide');
            lastSkateSound = 0;
          }
        } else {
          lastFoot += distMoved;
          const stride = lerp(0.68, 1.12, runBlend);
          if (lastFoot >= stride) {
            if (!reduced() && !onBridge) tracks.stamp(x, z, yaw);
            lastFoot -= stride;
            audio.cue(onBridge ? 'woodStep' : 'step');
          }
        }
      } else if (friends.fishing.status.elapsed >= 0 && !inside()) {
        localActor.play('Idle');
        localActor.step(dt, x, z, yaw);
        for (const side of [-1, 1])
          localActor.pose.reach(
            side,
            localActor.pose.point(side * 0.088, 0.94 + 0.018 * Math.sin(time * 3.1), 0.34),
            1,
          );
        actionName = 'fish';
      } else if (cheering > 0) {
        cheering = Math.max(0, cheering - dt);
        localActor.play('Cheer', 1, 0.18);
        localActor.step(dt, x, z, yaw);
        actionName = 'cheer';
      } else if (warming > 0) {
        warming = Math.max(0, warming - dt);
        localActor.play('WarmHands', 1, 0.22);
        localActor.step(dt, x, z, yaw);
        actionName = 'warm';
      } else if (waving > 0) {
        waving = Math.max(0, waving - dt);
        localActor.play('Wave', 1, 0.18);
        localActor.step(dt, x, z, yaw);
        actionName = 'wave';
      } else {
        localActor.play('Idle');
        localActor.step(dt, x, z, yaw);
        actionName = 'idle';
      }
    }

    if (!fixedCamera && inLodge(p.x, p.z, inside()) !== inside()) {
      director.followMode(inside() ? 'exterior' : 'floor1');
    }
    cottage.showLevel(inside() ? p.y : 0);
    cottage.workshop.update(dt);
    cottage.approachDoor(p.x, p.z, reduced());
    // Walking directly into one of the three open West Lane cottage doorways enters naturally!
    if (
      !inside() &&
      !enteringVenue &&
      doorCooldown <= 0 &&
      !activities.status.delivery &&
      !document.querySelector('dialog[open]') &&
      direction.lengthSq() > 0.04
    ) {
      for (const cd of cottage.cottageDoors) {
        if (Math.hypot(p.x - cd.doorX, p.z - cd.doorZ) < 0.86) {
          void enterCottageActivity(cd.activity);
          break;
        }
      }
    }
    // Smooth 60fps remote player interpolation
    const clipMap: Record<string, string> = {
      idle: 'Idle',
      walk: 'Walk',
      run: 'Run',
      jump: 'Jump',
      wave: 'Wave',
      sit: 'Sit',
      warm: 'WarmHands',
      wish: 'Wish',
      cheer: 'Cheer',
      skate: 'Skate',
    };
    let remoteHug: number | null = null;
    for (const r of remoteAvatars.values()) {
      r.actor.upstairs = r.target.inside && r.target.y > 3.4;
      const sameRoom =
        r.target.inside === inside() && (!inside() || Math.abs(r.target.y - p.y) < 2.65);
      r.actor.setVisible(sameRoom);
      if (!sameRoom) continue;
      r.actor.showName(p, stage.camera);
      const blend = 1 - Math.exp(-dt * 12);
      r.curX = lerp(r.curX, r.target.x, blend);
      r.curY = lerp(r.curY, r.target.y, blend);
      r.curZ = lerp(r.curZ, r.target.z, blend);
      const dYaw = Math.atan2(Math.sin(r.target.yaw - r.curYaw), Math.cos(r.target.yaw - r.curYaw));
      r.curYaw += dYaw * blend;
      if (r.target.action === 'hugDori') {
        const distance = Math.hypot(r.curX - landmarks.swing.x, r.curZ - landmarks.swing.z);
        if (distance < 1.4) remoteHug = 1 - T.MathUtils.smoothstep(distance, 0.49, 1.17);
      }
      const spd = Math.hypot(r.target.vx, r.target.vz);
      if (r.target.action === 'walk' || r.target.action === 'run' || r.target.action === 'skate') {
        r.actor.move(
          dt,
          r.curX,
          r.curZ,
          r.curYaw,
          Math.max(0.7, spd),
          r.target.action === 'run',
          r.target.action === 'skate',
        );
      } else {
        r.actor.play(
          clipMap[r.target.action] || (r.target.seat >= 0 ? 'Sit' : 'Idle'),
          1,
          0.18,
          r.target.seat >= 0,
        );
        const seatOverride = r.target.seat >= 0 ? valley.seats[r.target.seat]?.y : undefined;
        r.actor.step(dt, r.curX, r.curZ, r.curYaw, r.target.lift ?? 0, false, seatOverride);
        if (r.target.pose) r.actor.pose.applySnapshot(r.target.pose);
      }
    }

    activities.update(
      document.querySelector('dialog[open]') ? 0 : dt,
      time,
      p,
      inside(),
      reduced(),
      (point, win) => {
        if (!reduced()) yard.burst(point.x, point.y, point.z, win ? 55 : 17);
        audio.cue(win ? 'win' : 'gift');
        if (win) {
          toast(win, 3400);
          notifyQuestAction('skate_trail');
        }
      },
    );

    const withDori = encounter?.name === 'Dori';
    if (withDori || remoteHug !== null) remotePush = false;
    if (remotePush && friends.swing.ready()) {
      remotePush = false;
      friends.swing.push(reduced());
      if (!reduced()) lights.show('frost', friends.swing.handle(0));
    }
    friends.update(
      dt,
      time,
      p,
      inside(),
      localActor.upstairs,
      reduced(),
      !!document.querySelector('dialog[open]') || taskMotion?.job === 'reel',
      toast,
      encounter?.name ?? null,
      withDori ? (encounter?.kind === 'hug' ? encounter.squeeze : null) : remoteHug,
      localActor,
    );

    // Update contextual Interact button or 1-click Character Action Bar (Wave / Hug / Special)
    const interactPrompt = el('interactBtn');
    const npcBar = el('npcActions');
    const nearby = findNearbyInteract();
    const showControls =
      nearby && !taskMotion && !hudHidden && !document.querySelector('dialog[open]');
    if (showControls && nearby.kind === 'npc' && nearby.npcName) {
      interactPrompt.hidden = true;
      npcBar.hidden = false;
      const nameTag = el('npcNameTag');
      if (nameTag.textContent !== nearby.npcName) nameTag.textContent = nearby.npcName;
      const spec = SPECIAL_ACTIONS[nearby.npcName];
      const specBtn = el('npcSpecialBtn');
      specBtn.hidden = !spec;
      if (spec && specBtn.getAttribute('aria-label') !== spec) {
        specBtn.setAttribute('aria-label', spec);
        specBtn.title = spec + ' (H)';
        setIcon('npcSpecialBtn', specialIcons[spec]);
      }
      for (const id of ['npcWaveBtn', 'npcHugBtn', 'npcSpecialBtn']) {
        const active = encounter
          ? (encounter.kind === 'hug' ? 'npcHugBtn' : 'npcSpecialBtn') === id
          : waving > 0 && id === 'npcWaveBtn';
        el(id).classList.toggle('active', !!active);
        const button = el<HTMLButtonElement>(id);
        const disabled =
          !!encounter && !(active && encounter.kind === 'push' && encounter.pushes < 3);
        if (button.disabled !== disabled) button.disabled = disabled;
      }
    } else if (showControls) {
      npcBar.hidden = true;
      interactPrompt.hidden = false;
      el('interactLabel').textContent = nearby.label;
    } else {
      npcBar.hidden = true;
      interactPrompt.hidden = true;
    }

    // Seamless zero-fight third-person spring camera!
    updateSeamlessFollowCamera(dt);

    // Run every character's purposeful holiday job across the open world!
    cast.updateJobs(
      encounter || waving > 0 || cheering > 0 || warming > 0 ? dt : ambient,
      time,
      reduced(),
      ceremony.isActive(),
      controlledIds,
      p,
      (sx, sy, sz, n = 1) => {
        if (!reduced()) yard.burst(sx, sy, sz, n);
      },
      encounter?.name ?? null,
    );
    encounter?.pose(reduced());
    if (encounter?.done) encounter = null;
    // Live 20Hz multiplayer sync
    net.sendState(
      {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: localActor.root.rotation.y,
        lift: jumpHeight,
        vx: velocity.x,
        vz: velocity.y,
        action: actionName === 'wish' ? 'idle' : actionName,
        seat: seatedId,
        inside: inside(),
      },
      procedural ? () => localActor.pose.snapshot() : undefined,
    );

    lights.update(dt, reduced());
    if (!reduced() && actionName === 'wave' && waving < 1.04 && waving + dt >= 1.04)
      lights.show('glint', localActor.pose.palm(-1));
    if (!reduced() && actionName === 'warm' && Math.floor(warming) !== Math.floor(warming + dt))
      lights.show('warmth', localActor.pose.palm(1));
    doriPos.copy(friends.swing.position);

    for (const actor of cast.actors) {
      const isPlayerModel = actor === cast.girl || actor === cast.boy;
      actor.setVisible(actor === localActor || (!isPlayerModel && !inside()));
      actor.showName(p, stage.camera);
    }

    // Feed live NPC positions into the Christmas quest system for 3D collectibles & overhead beacons
    npcPositions.clear();
    for (const w of friends.workers) {
      npcPositions.set(w.name, {
        pos: w.actor.root.position,
        visible: w.actor.root.visible,
        height: w.actor.scale + 0.55,
      });
    }
    for (const n of cast.npcActors) {
      npcPositions.set(n.name, {
        pos: n.actor.root.position,
        visible: n.actor.root.visible,
        height:
          n.actor.id === 'owl'
            ? 1.75
            : n.actor.scale + 0.55 + Math.max(0, n.actor.model.position.y - n.actor.scale * 0.5),
      });
    }
    npcPositions.set('Dori', { pos: doriPos, visible: !inside(), height: 2.35 });

    quests.update(dt, time, p, inside(), npcPositions, (pickupPos, message, ready) => {
      if (!reduced()) yard.burst(pickupPos.x, pickupPos.y, pickupPos.z, ready ? 40 : 22);
      audio.cue(ready ? 'win' : 'gift');
      toast(message, ready ? 3200 : 2200);
      updateQuestHud();
    });

    const dBonfire = Math.hypot(p.x - VALLEY_LANDMARKS.bonfire.x, p.z - VALLEY_LANDMARKS.bonfire.z);
    const dWish = Math.hypot(
      p.x - VALLEY_LANDMARKS.wishingTree.x,
      p.z - VALLEY_LANDMARKS.wishingTree.z,
    );
    const totalBonfireWarmth = Math.max(serverBonfireFriends, dBonfire < 7.0 ? 1 : 0);
    valley.setBonfireWarmth(totalBonfireWarmth);
    valley.update(ambient, time, p.x, p.z);
    audio.setSpatialMix?.(
      clamp(1 - dBonfire / 20, 0, 1),
      clamp(1 - dWish / 18, 0, 1),
      totalBonfireWarmth,
    );

    yard.fill.position.set(p.x, p.y + 3.7, p.z + 2.8);
    yard.update(ambient, time);
    sleigh.update(dt, inside() || ceremony.isActive() || fixedCamera, reduced());
    return true;
  }

  if (import.meta.env.DEV) {
    Object.defineProperty(window, '__nest', {
      configurable: true,
      get: () => ({
        player: [localActor.root.position.x, localActor.root.position.z],
        games: venues?.active ? venues.status : null,
        taskMotion: taskMotion?.job,
        interaction: encounter && {
          name: encounter.name,
          kind: encounter.kind,
          time: encounter.progress,
          queue: encounter.pushes,
        },
        camera: stage.camera.position.toArray(),
        zoom: orbit.getDistance(),
        santa: sleigh.status,
        upstairs: localActor.upstairs,
        workshop: cottage.workshop.status,
        friends: friends.status,
        quests: quests.status,
        nearby: cast.actors.filter((a) => a.nameShown).map((a) => a.name),
        interactLabel: findNearbyInteract()?.label ?? null,
        activity: activities.status,
        roof: cottage.roof.visible && !!cottage.roof.parent,
        height: localActor.root.position.y,
        inside: inside(),
        speed: velocity.length(),
        runBlend,
        moveHoldTime,
        ceremony: ceremony.isActive(),
        renderer: stage.stats,
        azimuth: orbit.getAzimuthalAngle(),
        onIce: isOnFrozenPond(localActor.root.position.x, localActor.root.position.z),
        seat: seatedId,
        photos: cottage.photoFrames.map((f) =>
          f.mesh.getWorldPosition(new T.Vector3()).project(stage.camera).toArray(),
        ),
        character: localActor.id,
        wishes: allWishes.length,
        online: remoteAvatars.size + 1,
      }),
    });
  }

  view(director.getViewMode());
  if (!fixedCamera) travel('cottage');
  return { update, present, view, reduced, toast, initOpenWorld, openCardReader, openWishingModal };
}
