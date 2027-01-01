import { festival } from './cup/passport';
import { newYear, holidayShortcut } from './newYear';
import { wishReader } from './wishReader';
import {midnight} from './midnight';
import { shops } from './shops';
import { westLane } from './westLane';
import { hearth, recline } from './hearth';
import { snowPhysics } from './snowPhysics';
import { skate, bounce } from './skating';
import { attention } from './attention';
import { volumes } from './volumes';
import { createCafe } from './cafe';
import { snowGames } from './snowGames';
import type { SnowGameKind } from '../../server/snowGames.mjs';
import {makeMemories} from './range/memories';
import './range/memories.css';
import { makeRange } from './range';
import { accessories, snowPrints } from './merriment';
import { bonfireSwings } from './bonfireSwings';
import { makePlayground, slideDuration } from './playground';
import { playgroundFriends } from './playgroundFriends';
import { palette } from '../world/timber';
import { nearTrail } from './layout';
import { type HeatState, type PlayMessage } from './net';
import { cleanLine, strike, heat, swingX, swingZ } from '../../server/play.mjs';
import { fair } from './fair';
import { districts } from './districts';
import { destinations, villageAtlas, zone } from './atlas';
import { bounds, inMeadow, lotAt, lots } from '../../server/valley.mjs';
import { snowballPlay } from './snowballPlay';
import { villageBreaks } from './villageBreaks';
import { winterPastimes } from './winterPastimes';
import { buildTrail } from './buildTrail';
import { createRoomEditor } from './roomEditor';
import { createPlanEditor } from './planEditor';
import { timber, timberPerFir } from '../../server/plan.mjs';
import { Handwork } from './handwork';
import { Encounter, specials as SPECIAL_ACTIONS, type Interaction } from './encounter';
import { actionLight } from './actionLight';
import type { createFriends } from './friends';
import type { createActivities } from './activities';
import type { QuestManagerHandle } from './quests';
import { lanternNight, hosts, renderInvitations, type Keeper } from './lanternNight';
import { lanternWalk } from './lanternWalk';
import { makeLanternFlight } from './lanternFlight';
import type { makeSleigh } from './sleigh';
import { createCameraBoom } from './followCamera';
import {
  summitPath,
  meadowApproach,
  inLodge,
  landmarks,
  resolveWalls,
  lodgeFloor,
  nearbyPines,
  nearbyForest,
  isSport,
  shopAt,
  type CottageUse,
  type CottageActivity,
} from './layout';
import type { buildLodge } from '../world/lodge';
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
import { VALLEY_LANDMARKS, isOnFrozenPond, terrainHeightAt } from '../world/env';
import {
  BUILD_CATALOG,
  HOUSE_ACCENTS,
  getSpec,
  costOf,
  type Pick,
  formatCost,
  type BuildCategory,
  type BuilderHandle,
} from './builder';
import {
  cleanName,
  createNestNetwork,
  guestName,
  type BuildRecord,
  type CharacterId,
  type PlayerNetState,
  type RemotePlayerRecord,
  type SocialMessage,
  type PairKind,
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
const mapModal = () => el<HTMLDialogElement>('mapModal');
const menu = () => el<HTMLDialogElement>('menu');
const wishModal = () => el<HTMLDialogElement>('wishModal');
const cardModal = () => el<HTMLDialogElement>('cardModal');
const photoModal = () => el<HTMLDialogElement>('photoModal');
const questModal = () => el<HTMLDialogElement>('questModal');
const houseModal = () => el<HTMLDialogElement>('houseModal');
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
  builder: BuilderHandle,
) {
  const { renderer } = stage;
  const camera = director.controls.object as T.PerspectiveCamera;
  const constrain = createCameraBoom(stage.camera);
  const lights = actionLight(yard.group);
  let encounter: Encounter | null = null;
  const night = lanternNight();
  const flight = makeLanternFlight(valley, sleigh, audio);
  const fireworks = newYear(stage.scene, renderer, env, audio);
  const winter = winterPastimes(builder.group, audio, yard.burst, toast,
    () => remember('Ananya', 'You lit all three targets at the snowball toss.'));
  let taskMotion: Handwork | ReturnType<typeof winter.start> | null = null;
  let remotePush = false;
  let snapBoom = true;
  const closeCamera = camera.clone();
  const gestures = attention();
  const shafts = volumes(yard.group);
  const nearActors: Actor[] = [];
  const steps = new WeakMap<Actor, { x: number; z: number; stride: number }>();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const lastShot = stage.camera.clone();
  let shotKey = '', shotAge = 1;
  const shotTarget = new T.Vector3(),
    meeting = new T.Vector3();
  let closeRange = 0,
    closeAmount = 0,
    sideView = 0;
  let manualOrbit = false;
  let departure = 0;
  let savedView = [13.8, 1.346, 0, 45];
  const drift = new T.Vector3(),
    trailOffset = new T.Vector3();
  let framedTarget: { x: number; z: number } | undefined;
  function present(dt: number) {
    if (camera === stage.camera) return;
    const rival = snow.partner?.actor.root.position;
    const interior = inside() || !!builder.room;
    const first = interior && !builder.active && orbit.getDistance() <= 0.85;
    const eye = el('eyeView');
    eye.hidden = !interior || builder.active;
    const mode = first ? 'Third person' : 'First person';
    if (eye.textContent !== mode) eye.textContent = mode;
    const match = games.active;
    const seated = seatedId >= 0 && valley.seats[seatedId]?.zone !== 'overlook';
    const close = (encounter || rival || match || seated) && !manualOrbit && !interior;
    closeAmount =
      snapBoom || inside()
        ? 0
        : T.MathUtils.damp(closeAmount, close ? 1 : 0, close ? 3.6 : 2.7, dt);
    if (closeAmount > 0.003 && !interior) {
      const p = localActor.root.position;
      if (encounter) {
        meeting.copy(encounter.focus).lerp(encounter.player.root.position, 0.48);
        meeting.y =
          p.y + (encounter.name === 'Dori' ? 1.45 : encounter.name === 'Debs' ? 0.81 : 1.05);
      }
      if (rival) {
        meeting.copy(p).lerp(rival, 0.5);
        meeting.y += 1.12;
      }
      if (seated) {
        meeting.copy(p);
        meeting.y += 0.59;
        closeRange = camera.aspect < 1 ? 7.3 : 6.4;
      }
      if (match) {
        if (match.kind === 'piggyback') {
          meeting.copy(p);
          meeting.y += 1.23;
          closeRange = camera.aspect < 1 ? 6.4 : 5.9;
        } else {
          meeting.copy(match.center);
          meeting.y += 0.94;
          const width =
            match.kind === 'tug' ? 5.6 + 1.92 * (Math.ceil(match.members.length / 2) - 1) : 5;
          closeRange = Math.max(
            5.7,
            width / (2 * camera.aspect * Math.tan((camera.fov * Math.PI) / 360)),
          );
        }
      }
      shotTarget.copy(orbit.target).lerp(meeting, closeAmount);
      cameraAngle.setFromVector3(offset.subVectors(camera.position, orbit.target));
      // Keep the same framing distance as the close-up eases back to the orbit.
      if (rival)
        closeRange = Math.max(
          camera.aspect < 1 ? 8.5 : 6.7,
          p.distanceTo(rival) * (camera.aspect < 1 ? 2.65 : 1.46),
        );
      else if (encounter)
        closeRange = Math.min(cameraAngle.radius, camera.aspect < 1 ? 6.65 : 5.35);
      cameraAngle.radius = lerp(cameraAngle.radius, closeRange, closeAmount);
      cameraAngle.phi = lerp(cameraAngle.phi, 1.325, closeAmount);
      cameraAngle.theta += (seated ? 0.31 : sideView) * T.MathUtils.smoothstep(closeAmount, 0, 1);
      closeCamera.position.copy(shotTarget).add(offset.setFromSpherical(cameraAngle));
      closeCamera.fov = camera.fov;
      closeCamera.lookAt(shotTarget);
      localActor.cameraFade(1);
      constrain(closeCamera, shotTarget, p, false, dt, snapBoom);
    } else {
      const reach = constrain(
        camera,
        orbit.target,
        localActor.root.position,
        interior,
        dt,
        snapBoom,
        builder.room,
        localActor.scale * 0.84,
      );
      localActor.cameraFade(
        builder.active || reach === undefined ? 1 : T.MathUtils.smoothstep(reach, 1.28, 1.94),
      );
    }
    // Give the destination room on narrow screens. The first manual drag
    // hands framing back to the player without changing their orbit.
    trailOffset.set(0, 0, 0);
    const family = secrets.reunion;
    if (family && stage.camera.aspect < 0.9 && !manualOrbit && !photographing && !close && !reduce.matches) {
      // Keep both deer and the player in the portrait frame as the fawn walks over.
      const p = localActor.root.position;
      const weight = 1 - T.MathUtils.smoothstep(family.distanceTo(p), 3, 5);
      const right = offset.set(1, 0, 0).applyQuaternion(stage.camera.quaternion);
      const across = (family.x - p.x) * right.x + (family.z - p.z) * right.z;
      trailOffset.copy(right).multiplyScalar(0.48 * weight * across);
      trailOffset.addScaledVector(offset.set(0, 0, 1).applyQuaternion(stage.camera.quaternion), 1.6 * weight);
    } else if (framedTarget && !manualOrbit) {
      const p = localActor.root.position;
      const x = framedTarget.x - p.x,
        z = framedTarget.z - p.z;
      const d = Math.hypot(x, z);
      const w = (1 - T.MathUtils.smoothstep(d, 7.5, 14)) * T.MathUtils.smoothstep(d, 1, 4.5);
      trailOffset.set(x * 0.45, 0, z * 0.45).multiplyScalar(w);
      trailOffset.addScaledVector(
        offset.set(0, 0, 1).applyQuaternion(stage.camera.quaternion),
        w * (stage.camera.aspect < 0.9 ? 5 : 2.9),
      );
    }
    if (snapBoom) drift.set(0, 0, 0);
    else drift.lerp(trailOffset, 1 - Math.exp(-dt * 4));
    if (!interior) stage.camera.position.add(drift);
    winter.frame(stage.camera, localActor, dt, !interior && !manualOrbit && !builder.active);
    if (builder.decorating) {
      localActor.cameraFade(0);
      localActor.shade.visible = localActor.penumbra.visible = false;
      roomEditor.frame();
    }
    builder.frame(stage.camera, orbit.getAzimuthalAngle(), dt);
    winter.updateSightline(stage.camera, localActor.root.position);
    if (time < shakeEnd && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      stage.camera.position.y += 0.04 * Math.sin(time * 103);
    cafe.frame(
      stage.camera,
      orbit.getAzimuthalAngle(),
      orbit.getPolarAngle(),
      orbit.getDistance(),
      dt,
      snapBoom,
    );
    // Blend the final camera, including wall clearance and framing changes.
    // Start a fresh blend from the current view if a player changes their mind.
    const screen = stage.camera;
    flight.frame(screen, manualOrbit || photographing || reduce.matches);
    // Open the view above the crown while the stars cross, then release it.
    if (
      ceremony.age > 3.1 &&
      !manualOrbit &&
      !interior &&
      !reduce.matches &&
      localActor.root.position.distanceToSquared(valley.wishingTreeRoot.position) < 196
    ) {
      const w =
        T.MathUtils.smoothstep(ceremony.age, 3.1, 4.8) *
        (1 - T.MathUtils.smoothstep(ceremony.age, 7.1, 8.58));
      closeCamera.position
        .copy(valley.wishingTreeRoot.position)
        .add(delta.set(0, 6.8, screen.aspect < 1 ? 21 : 15));
      closeCamera.lookAt(valley.wishingTreeTop);
      screen.position.lerp(closeCamera.position, w);
      screen.quaternion.slerp(closeCamera.quaternion, w);
    }
    if (cabin.resting === 'armchair' && inside() && !manualOrbit && !first) {
      screen.position.set(-4.28, 2.54, -15.32);
      screen.lookAt(-6.58, 1.31, -16.96);
      localActor.cameraFade(1);
    }
    if (cabin.resting === 'bed' && inside() && !manualOrbit && !first) {
      const p = localActor.root.position;
      screen.position.set(p.x + 2.64, p.y + 1.92, p.z + 0.59);
      if (screen.aspect < 0.7) {
        screen.fov = 76;
        screen.updateProjectionMatrix();
      }
      screen.lookAt(p.x, p.y + 0.23, p.z);
      localActor.cameraFade(1);
    }
    if (
      inside() &&
      localActor.upstairs &&
      cottage.workshop.attic.passable &&
      localActor.root.position.z < -20.64 &&
      localActor.root.position.x < -3.1 &&
      !cabin.resting &&
      !manualOrbit &&
      !first
    ) {
      screen.position.set(-3.64, 6.35, -20.72);
      screen.lookAt(-5.78, 4.44, -21.97);
      localActor.cameraFade(1);
    }
    shopsView.frame(screen);
    const key =
      shopsView.active || cabin.resting ||
      (cafe.active
        ? 'cafe'
        : interior
          ? 'indoor'
          : seatedId >= 0
            ? 'seat'
            : match || encounter || rival
              ? 'friends'
              : 'walk');
    if (snapBoom || reduce.matches || manualOrbit || photographing) shotAge = 1;
    else if (shotKey && shotKey !== key) shotAge = 0;
    shotKey = key;
    if (shotAge < 1 && lastShot.position.distanceTo(screen.position) < 32) {
      shotAge = Math.min(1, shotAge + dt / 0.72);
      const k = Math.min(1, (dt * (3 + 12 * shotAge)) / Math.max(0.08, 1 - shotAge));
      screen.position.lerpVectors(lastShot.position, screen.position, k);
      screen.quaternion.slerpQuaternions(lastShot.quaternion, screen.quaternion.clone(), k);
      screen.fov = lerp(lastShot.fov, screen.fov, k);
      screen.updateProjectionMatrix();
    }
    fireworks.frame(screen, manualOrbit || photographing || interior);
    walk.frame(screen, dt, time, localActor.root.position,
      hudHidden || photographing || interior || !!route || cafe.active || !!shopsView.active ||
      builder.active || range.busy || !!playground.current || swing >= 0 || seatedId >= 0 ||
      !!games.active || !!snow.partner || !!encounter || !!taskMotion || activities.status.skating ||
      fireworks.watching || ceremony.isActive() || !!document.querySelector('dialog[open]') || !el('toast').hidden,
      !!cabin.carrying);
    lastShot.position.copy(screen.position);
    lastShot.quaternion.copy(screen.quaternion);
    lastShot.fov = screen.fov;
    snapBoom = false;
  }
  const orbit = director.controls;
  const canvas = renderer.domElement;
  const tracks = env.powder;
  let miniatureRevision=-1;
  const areas = districts(worldCtx, shadowTex);
  builder.protectSightline(valley.shelter);
  builder.protectSightline(areas.gate);
  const fairGames = fair(areas, stage.camera, audio, openModal, closeAnyModal, yard.burst,
    game => remember('Ananya', 'You scored in ' + game + '.'));
  const timberPalette = palette(worldCtx),
    fun = accessories(timberPalette),
    angelPrint = snowPrints(builder.group);
  const swings = bonfireSwings(
    builder.group,
    timberPalette,
    worldCtx.pbr.warmHaloMap,
    audio,
    yard.burst,
  );
  const playground = makePlayground(
    builder.group,
    timberPalette,
    worldCtx.pbr.warmHaloMap,
    shadowTex,
    audio,
    yard.burst,
  );
  builder.protectSightline(playground.fixed);
  builder.protectSightline(swings.root);
  const secrets = midnight(
    yard.group,
    timberPalette,
    shadowTex,
    audio,
    toast,
    openPhotoViewer,
    yard.burst,
    id => memories.collected(id),
    reduce,
    (point, free) => {
      taskMotion = new Handwork('snow', localActor, free, point, .89);
    },
  );
  const cabin = hearth(yard.group, timberPalette, cottage, builder, audio, toast, reduce);
  const powderPlay = snowPhysics(yard.group, timberPalette, env, builder.grove, audio);
  const snowmanBlock: [number, number, number] = [activities.friend.x, activities.friend.z, 0.67];
  const allBlocks: [number, number, number][] = [
    ...YARD_BLOCKS,
    ...powderPlay.bumps,
    ...swings.posts,
    ...playground.blocks,
    ...areas.blocks,
    ...valley.colliders,
    snowmanBlock,
  ];

  const obstacles = () => [...allBlocks, ...builder.walkingBlocks()];
  const playmates = playgroundFriends(friends, playground, swings, obstacles, yard.burst);
  const breaks = villageBreaks(friends.workers, winter, builder.group, audio, obstacles);
  const snow = snowballPlay(
    builder.group,
    audio,
    stage.camera,
    [
      ...friends.workers,
      { name: 'Billu', actor: cast.billu },
      { name: 'Barry', actor: cast.grandpa },
    ],
    breaks.playing,
    obstacles,
    () =>
      [...remoteAvatars.values()]
        .filter((r) => samePlace(r) && !r.target.busy && r.target.seat < 0)
        .map((r) => ({ actor: r.actor, id: r.id, name: r.displayName })),
    (to: string) => net.sendSocial({ phase: 'offer', kind: 'snow', to }),
    (point, roll) => {
      cast.chaseSnow(point);
      if (roll) powderPlay.trail(point.x, point.z, roll.x, roll.y, 0.123);
    },
  );
  const snowButton = el<HTMLButtonElement>('snowballBtn');
  const snowTarget = el('snowTarget');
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
  let craftedSeat: ReturnType<typeof builder.nearbyUse>;
  let lastFoot = 0;
  let lastSkateSound = 0;
  let lanternCooldown = 0;
  let serverBonfireFriends = 0;
  let selectedWishColor = '#ffd875';
  let hasUnlockedAudio = false;
  const remoteAvatars = new Map<string, RemoteAvatar>();
  const controlledIds = new Set<CharacterId>(['girl_pigtails']);

  const aim = new T.Vector3();
  const offset = new T.Vector3();
  const delta = new T.Vector3();
  const cameraAngle = new T.Spherical();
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
      (event.target instanceof Element && event.target.closest('#sound, #gSound, #northstar [data-act=sound]')) ||
      (event instanceof KeyboardEvent && event.code === 'KeyM')
    )
      return;
    if (audio.isMuted()) {
      audio.setMuted(false);
      el('soundLabel').textContent = audio.isMuted() ? 'Sound off' : 'Sound on';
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

  function renderWishList() {
    const { hasWished, offline } = net.getSession();
    const already = hasWished && !offline;
    reader.render(!already);
    el('wishAudience').textContent = offline
      ? 'Offline. Sending will try to reconnect and share with everyone in Nest.'
      : 'Everyone in Nest can read your wish.';
    el('wishFormWrap').hidden = already;
    el('wishDoneNote').hidden = !already;
  }

  function receiveWishes(wishes: WishRecord[]) {
    reader.add(wishes);
    valley.syncWishes(wishes);
    if (wishModal().open) renderWishList();
  }

  function startWishCeremonyVisual(
    wish: WishRecord,
    origin: { x: number; y: number; z: number },
    own = false,
  ) {
    reader.add([wish]);
    if (wishModal().open) renderWishList();

    const targetPos = valley.addWishOrnament(wish);
    audio.cue('wishStart');
    toast(
      wish.recipient && wish.recipient !== 'Myself'
        ? 'A new star for ' + wish.recipient
        : 'A new star on the tree',
      2500,
    );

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
        yard.burst(valley.wishingTreeTop.x, valley.wishingTreeTop.y, valley.wishingTreeTop.z, 96);
      },
    });
  }

  const loadingPlayers = new Set<RemotePlayerRecord>();
  function playerName(id: string, name: string) {
    return name === guestName ? 'Friend ' + id.slice(0, 3).toUpperCase() : name;
  }

  function spawnRemotePlayer(rec: RemotePlayerRecord) {
    if (remoteAvatars.has(rec.id)) return;
    loadingPlayers.add(rec);
    void cast
      .spawnExtraActor(rec.characterId, playerName(rec.id, rec.displayName))
      .then((actor) => {
        if (!loadingPlayers.delete(rec)) {
          actor.dispose(cast.group);
          return;
        }
        const displayName = playerName(rec.id, rec.displayName);
        if (actor.name !== displayName) actor.setLabel(displayName);
        actor.setVisible(rec.state.inside === inside());
        actor.upstairs = rec.state.inside && rec.state.y > 3.4;
        actor.step(0, rec.state.x, rec.state.z, rec.state.yaw, 0, true);
        remoteAvatars.set(rec.id, {
          id: rec.id,
          characterId: rec.characterId,
          displayName,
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
    range.drop(id);
    for (const rec of loadingPlayers) if (rec.id === id) loadingPlayers.delete(rec);
    if (pair?.peer.id === id) stopPair('remote');
    const r = remoteAvatars.get(id);
    if (!r) return;
    r.actor.dispose(cast.group);
    snow.leave(id);
    remoteAvatars.delete(id);
    angelStarts.delete(id);
    roastStarts.delete(id);
  }

  const net: ReturnType<typeof createNestNetwork> = createNestNetwork({
    onSocial,
    onPlay(msg) {
      if (msg.type === 'heat') {
        heatAt = performance.now();
        mischief = {
          mischief: msg.mischief,
          cloud: msg.cloud,
          crown: msg.crown,
          timeout: msg.timeout,
        };
        return;
      }
      if (msg.type === 'swing') return handleSwing(msg);
      if (msg.type === 'rideUnavailable') {
        if (playground.current) {
          leaveRide();
          toast('That seat is taken');
        }
        return;
      }
      if (msg.type === 'doorbell') {
        if (builder.room?.id === msg.home || msg.id === net.selfId) {
          audio.cue('doorbell');
          if (msg.id !== net.selfId) toast(msg.name + ' is at your front door!');
        }
        return;
      }
      const v = remoteAvatars.get(msg.id);
      if (!v) return;
      if (msg.type === 'typing') v.actor.setTyping(msg.active);
      else {
        say(v.actor, msg.text);
        if (samePlace(v) && v.actor.root.position.distanceTo(localActor.root.position) < 26)
          audio.cue('chat');
      }
    },
    onSpawn({ x, z }) {
      const p = localActor.root.position;
      if (Math.hypot(p.x - cast.start.x, p.z - cast.start.y) < 0.15)
        localActor.step(0, x, z, yaw, 0, true);
    },
    onStatus(online, count) {
      if (!online) {
        games.reset();
        if (swing >= 0) leaveSwing();
        if (playground.current) leaveRide();
        loadingPlayers.clear();
        for (const id of remoteAvatars.keys()) removeRemotePlayer(id);
      }
      const dot = document.getElementById('onlineDot');
      const text = document.getElementById('onlineText');
      if (dot && text) {
        dot.classList.toggle('live', online);
        text.textContent = String(Math.max(count, 1)) + ' in Nest';
      }
    },
    onSnapshot(players, wishes, bonfireCount, builds) {
      receiveWishes(wishes);
      if (builds) builder.syncAll(builds);
      serverBonfireFriends = bonfireCount;
      const entry = localActor.root.position;
      if (!cafe.active && cafe.near(entry) && players.some(({state}) =>
        Math.hypot(state.x - entry.x, state.z - entry.z) < .5)) {
        localActor.step(0, -12.04, 11.52, yaw, 0, true);
      }
      for (const p of players) spawnRemotePlayer(p);
    },
    onBuildPlace(build: BuildRecord) {
      const existing = builder.getRecord(build.id);
      builder.addRecord(build);
      if (builder.active) updateBuildHint();
      if (!existing && build.kind.startsWith('house_')) {
        toast(`${build.builderName} built "${build.label || 'a new cabin'}" ✦`, 3200);
      }
    },
    onBuildRemove(id: string) {
      builder.removeRecord(id);
    },
    onPlayerJoin(player, bonfireCount) {
      serverBonfireFriends = bonfireCount;
      spawnRemotePlayer(player);
      toast(playerName(player.id, player.displayName) + ' joined the village ❄️', 2600);
    },
    onPlayerName(id, name) {
      const peer = remoteAvatars.get(id);
      if (peer) {
        peer.displayName = playerName(id, name);
        peer.actor.setLabel(peer.displayName);
      } else {
        for (const rec of loadingPlayers) if (rec.id === id) rec.displayName = name;
      }
    },
    onPlayerLeave(id, bonfireCount) {
      serverBonfireFriends = bonfireCount;
      removeRemotePlayer(id);
    },
    onPlayerState(id, st, bonfireCount) {
      serverBonfireFriends = bonfireCount;
      const r = remoteAvatars.get(id);
      // During a rolling update older servers only relay player state.
      if (!net.sharedFireworks && r && st.seat !== r.target.seat && valley.seats[st.seat]?.zone === 'overlook') {
        fireworks.start(reader.wishes, reduce.matches);
      }
      if (st.action === 'roast' && r?.target.action !== 'roast') roastStarts.set(id, time);
      if (r) r.target = st;
      else for (const rec of loadingPlayers) if (rec.id === id) rec.state = st;
    },
    onFireworks(elapsedMs, colors) {
      fireworks.sync(elapsedMs, colors, reduce.matches);
    },
    onWishCeremony(wish, origin) {
      startWishCeremonyVisual(wish, origin);
    },
    onEvent(ev) {
      // The server broadcasts back to the sender, whose effects already ran.
      if (!remoteAvatars.has(ev.id)) return;
      if (ev.kind === 'cookies' || ev.kind === 'chocolate') {
        if (ev.to === net.selfId) {
          const who = remoteAvatars.get(ev.id)!.displayName;
          toast(
            who + ' served you ' + (ev.kind === 'cookies' ? 'fresh cookies!' : 'hot chocolate!'),
          );
          if (ev.kind === 'chocolate') cabin.takeCocoa();
          else cheering = 1.8;
          say(localActor, 'Thank you!');
          audio.cue('cup');
        }
        return;
      }
      if (ev.kind === 'fir') {
        const tree = powderPlay.treeAt(ev.x, ev.z, 0.06);
        if (tree) powderPlay.shake(tree, remoteAvatars.get(ev.id)!.actor);
        return;
      }
      if (ev.kind === 'angel') {
        angelStarts.set(ev.id, time);
        const v = remoteAvatars.get(ev.id)!;
        angelPrint(new T.Vector3(ev.x, ev.y, ev.z), v.target.yaw);
      } else if (ev.kind === 'card') {
        if (
          localActor.root.position.distanceTo(remoteAvatars.get(ev.id)!.actor.root.position) < 22
        ) {
          lights.show('warmth', new T.Vector3(ev.x, ev.y + 1.48, ev.z));
          audio.cue('card');
        }
      } else if (ev.kind === 'spin') lights.show('frost', new T.Vector3(ev.x, ev.y + 0.34, ev.z));
      else if (ev.kind === 'push') {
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
        yard.burst(ev.x, ev.y + 1.5, ev.z, 26);
        audio.cue('cheer');
      } else if (ev.kind === 'pet') {
        lights.show('heart', new T.Vector3(ev.x, ev.y, ev.z));
        audio.cue('pet');
      }
    },
  });

  const range = makeRange(
    worldCtx.scene,
    timberPalette,
    net,
    {
      actor: () => localActor,
      toast,
      sound: (cue) => audio.cue(cue),
      reward: (timber) => builder.spendAndRefund({ timber }, true),
      challenge: memory => remember('Ananya', memory),
      burst: (x, y, z, n) => yard.burst(x, y, z, n),
      frame(r, phi, theta, dy, dz) {
        yaw = localActor.root.rotation.y;
        input.release();
        velocity.set(0, 0);
        manualOrbit = false;
        framing = 1;
        departure = 0;
        focusBias.set(0, dy, dz);
        snapBoom = true;
        setOrbit(r, phi, theta, camera.aspect < 1 ? 64 : 49, false);
      },
    },
    worldCtx.pbr.warmHaloMap,
  );

  const cafe = createCafe(yard.group, timberPalette, worldCtx.pbr.warmHaloMap, cast, net, audio, {
    actor: () => localActor,
    person: id => id === (net.selfId || 'local') ? localActor : remoteAvatars.get(id)?.actor,
    name: id => remoteAvatars.get(id)?.displayName || 'Friend',
    lane: (): number => {
      const group = [...remoteAvatars.values()].filter(({target}) =>
        target.room === 'juniper' || cafe.near(target)).map(v => v.id);
      return [...group, net.selfId].sort().indexOf(net.selfId) % 2 ? .61 : -.61;
    },
    reset() {
      stopPair();
      snow.cancel();
      working();
      if (learning) finishTips();
      setExtraActions(false);
      yaw = Math.PI;
      framing = departure = 0;
      manualOrbit = false;
      setOrbit(14.2, 1.35, 0, 46, true);
    },
    leave() {
      working();
      yaw = 0;
      framing = 1;
      manualOrbit = false;
      focusBias.set(0, 2.45, -2.24);
      setOrbit(14.2, 1.35, 0, camera.aspect < 1 ? 60 : 46, true);
    },
    served: () => remember('Chai', 'You filled a drink order at nestcafe.'),
    reward() {
      builder.spendAndRefund({ timber: 1 }, true);
      toast('Three drinks served · +1 timber');
    },
  });

  function setActiveWanderer(charId: CharacterId) {
    cabin.leave(localActor);
    stopPair();
    snow.cancel();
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

  const nameDialog = el<HTMLDialogElement>('nameDialog');
  function updateGuideName() {
    const name = net.getSession().displayName;
    el('guideName').textContent = name === guestName ? 'Choose a name' : name;
  }

  function chooseName(editing: boolean) {
    const field = el<HTMLInputElement>('playerName');
    const error = el('nameError');
    const current = net.getSession().displayName;
    field.value = current === guestName ? '' : current;
    error.textContent = '';
    field.oninput = () => (error.textContent = '');
    el('saveName').textContent = editing ? 'Save name' : 'Enter village';
    el('skipName').textContent = editing ? 'Cancel' : 'Play as guest';
    return new Promise<void>((resolve) => {
      function finish(name?: string) {
        if (name) net.setDisplayName(name);
        closeAnyModal(nameDialog);
        if (editing) {
          updateGuideName();
          el('editName').focus();
        }
        resolve();
      }
      const skip = () => finish(editing ? undefined : guestName);
      el('skipName').onclick = skip;
      nameDialog.oncancel = (e) => {
        e.preventDefault();
        skip();
      };
      el('nameForm').onsubmit = (e) => {
        e.preventDefault();
        const name = cleanName(field.value);
        if (!name || name === guestName) {
          error.textContent = name ? 'Nest Friend is reserved for guests.' : 'Enter a nickname.';
          field.focus();
          return;
        }
        finish(name);
      };
      openModal(nameDialog);
      if (editing) field.select();
    });
  }
  el('editName').onclick = () => void chooseName(true);

  async function initOpenWorld() {
    const visitor = net.getSession();
    if (!hudHidden && !visitor.nameChosen && visitor.displayName === guestName)
      await chooseName(false);
    const sess = await net.autoJoin({ x: cast.start.x, y: 0, z: cast.start.y, yaw });
    builder.setOwner(sess.offline ? sess.uid : (sess.ownerId ?? sess.uid));
    setActiveWanderer(sess.characterId);
    if (sess.offline) void refreshWishes();
    const directActivity = new URLSearchParams(location.search).get('activity');
    if (directActivity === 'Northstar' || directActivity === 'hockey' || directActivity === 'rush') {
      void enterCup(directActivity === 'Northstar' ? undefined : directActivity);
    } else if (
      directActivity === 'Bowling' ||
      directActivity === 'Archery' ||
      directActivity === 'Skiing'
    ) {
      void enterCottageActivity(directActivity);
    } else {
      const place=new URLSearchParams(location.search).get('place');
      if(place&&destinations.some(s=>s.id===place))travel(place);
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
    games.cancel();
    stopPair();
    input.release();
    velocity.set(0, 0);
    orbit.enabled = false;
    if (!keepHudVisible) el('hud').style.visibility = 'hidden';
    dlg.showModal();
  }

  // A single first-visit cue leaves the view as soon as movement starts.
  const coarse = matchMedia('(pointer: coarse)');
  const firstTip = el('firstTip'),
    skipTip = el('skipTip');
  let learning = true,
    tipStart: number | undefined;
  try {
    learning = localStorage.getItem('nest_intro_v1') !== 'done';
  } catch {}
  function finishTips() {
    learning = false;
    firstTip.hidden = skipTip.hidden = true;
    try {
      localStorage.setItem('nest_intro_v1', 'done');
    } catch {}
  }
  skipTip.onclick = finishTips;
  function updateTip(nearby: InteractOption | null, p: T.Vector3) {
    if (!learning) return;
    tipStart ??= time;
    if (
      time - tipStart > 7 ||
      Math.hypot(p.x - cast.start.x, p.z - cast.start.y) > 1.2 ||
      builder.active ||
      route ||
      encounter ||
      pair ||
      snow.partner ||
      taskMotion ||
      inside() ||
      builder.room ||
      (nearby && nearby.kind !== 'npc')
    ) {
      finishTips();
      return;
    }
    if (firstTip.hidden) {
      firstTip.textContent = coarse.matches ? 'Stick · Drag' : 'WASD · Drag';
      firstTip.hidden = skipTip.hidden = false;
    }
  }
  function greet(name: string, waved = false) {
    if (learning) finishTips();
    if (night.status.celebrated && hosts.some(host => host.name === name))
      partners.get(name)?.setSpeechBubble('I saw our lights over the lodge!', 4);
    else walk.greet(name, localActor.root.position, !!cabin.carrying, waved);
    if (!quests.markCompleted(name)) return;
    updateQuestHud();
    const { completed, total } = quests.getCounts();
    toast(
      completed === total
        ? 'You met everyone in Nest!'
        : 'You met ' + name + ' · ' + completed + ' of ' + total + ' friends',
      2000,
    );
  }
  function updateQuestHud() {
    const counts = quests.getCounts();
    const countEl = document.getElementById('questCountText');
    if (countEl) countEl.textContent = `${counts.completed}/${counts.total}`;

    const { memories, count, ready, celebrated } = night.status;
    valley.setLanterns(memories);
    el('mapNight').textContent = ready && !celebrated ? 'Visit the Lookout' : 'Lantern Night · ' + count + '/3';
  }

  const walk = lanternWalk(valley, npcWorldPos, () => night.status, reduce, (name) => {
    if (name === 'Dori') friends.swing.greet();
    else if (!playmates.riding(name)) emoteCharacter(name, 'Wave', 1.6);
  });
  function remember(name: Keeper, memory: string) {
    if (!night.light(name, memory)) return;
    updateQuestHud();
    walk.progress(name);
    const pos = localActor.root.position;
    if (!inside() && !venues?.active && !cafe.active && !shopsView.active && !builder.room) {
      const color = hosts.find(h => h.name === name)!.color;
      if (!reduce.matches) valley.releaseLantern(pos.x, pos.y + 0.9, pos.z, color);
    }
  }

  const partners = new Map(
    [...cast.npcActors, ...friends.workers].map(({ name, actor }) => [name, actor]),
  );
  const lane = westLane(yard.group, timberPalette, shadowTex, audio, cabin, partners, toast,
    emoteCharacter, reduce, (name, gift) => {
      if (quests.markCompleted(name)) updateQuestHud();
      remember('Chai', 'You brought ' + name + (gift ? ' a gift and a letter.' : ' a letter.'));
    });
  const shopsView = shops(
    cottage, timberPalette, shadowTex, worldCtx.pbr.warmHaloMap, audio, cabin, lane,
    () => localActor, toast, (h, entering) => {
      working();
      snow.cancel();
      setExtraActions(false);
      yaw = h.angle + (entering ? Math.PI : 0);
      manualOrbit = false;
      framing = departure = 0;
      doorCooldown = 1;
      focusBias.set(0, 1.42, 0);
      snapBoom = true;
      orbit.enableRotate = orbit.enableZoom = !entering;
      setOrbit(8.15, 1.22, h.angle, camera.aspect < 1 ? 64 : 49, false);
      if (!reduce.matches) canvas.animate([{opacity: .45}, {opacity: 1}], {duration: 290});
    }, reduce,
  );
  function playerRoom() {
    return shopsView.active ?? (cafe.active ? 'juniper' : builder.room?.id);
  }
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
      if (kind === 'push') remember('Dori', 'You sent Dori soaring on the cedar swing.');
      if (kind === 'dance' || kind === 'twirl') remember('Dori', 'You danced with ' + name + '.');
      greet(name);
      if (kind === 'pet') {
        cast.petKitten();
        toast('Debs is following you!', 1800);
      }
      audio.cue(
        kind === 'pet' ? 'pet' : kind === 'push' ? 'wave' : kind === 'five' ? 'cheer' : 'gift',
      );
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
    frameMeeting(encounter);
  }
  function frameMeeting(encounter: Encounter) {
    const { name, kind } = encounter;
    // Prefer the closer side view. Leave a manually placed camera untouched.
    const angle = encounter.heading - orbit.getAzimuthalAngle();
    const side = Math.atan2(Math.sin(2 * angle + Math.PI), Math.cos(2 * angle + Math.PI)) * 0.5;
    if (name === 'Dori') {
      const view = friends.swing.root.rotation.y + (kind === 'push' ? 2.38 : 0.4);
      sideView = Math.atan2(
        Math.sin(view - orbit.getAzimuthalAngle()),
        Math.cos(view - orbit.getAzimuthalAngle()),
      );
    } else if (pair?.active && kind === 'hug') {
      // Look diagonally across the shoulders to keep both heads in view.
      const diagonal = angle - Math.PI / 2 + 0.58;
      sideView = clamp(Math.atan2(Math.sin(2 * diagonal), Math.cos(2 * diagonal)) / 2, -1, 1);
    } else sideView = clamp(side, -0.73, 0.73);
  }

  function npcWorldPos(name: string): T.Vector3 {
    if (name === 'Dori') return friends.swing.position;
    return partners.get(name)?.root.position ?? localActor.root.position;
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
    greet(name, true);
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
          lights.show('glint', point);
        },
        pos,
      );
      emoteCharacter('Owl', 'Cheer', 1.9);

      greet('Owl');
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
      greet(name);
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
      sub.textContent =
        counts.completed === counts.total
          ? 'You’ve met everyone in Nest!'
          : counts.completed +
            ' of ' +
            counts.total +
            ' met. ' +
            (coarse.matches ? 'Tap the hand to wave.' : 'Press F to wave.');
    }
    body.replaceChildren();
    renderInvitations(el('lanternNight'), night.status, (destination, message) => {
      closeAnyModal(questModal());
      if (learning) finishTips();
      travel(destination, undefined, true);
      if (destination === 'cottage') {
        message = coarse.matches ? 'Tap the swing icon to give Dori a push.' : 'Press H to push Dori. Press again to go higher.';
      }
      if (destination === 'bonfire' && cabin.carrying) message = 'Bring what you’re carrying to a friend by the fire.';
      toast(message, 4600);
    });

    const groups: Array<{ title: string; items: typeof quests.defs }> = [
      {
        title: 'Still to meet',
        items: quests.defs.filter((q) => quests.getStatus(q.name) !== 'completed'),
      },
      {
        title: 'Friends met',
        items: quests.defs.filter((q) => quests.getStatus(q.name) === 'completed'),
      },
    ];

    for (const grp of groups) {
      if (!grp.items.length) continue;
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
        if (st === 'completed') {
          pill.textContent = '✓';
          pill.ariaLabel = 'Met';
        } else if (spec) {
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
        meta.textContent = q.zone;
        item.title = q.role;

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
      questModal().scrollTop = 0;
    }
  }

  function openCardReader() {
    audio.cue('card');
    openModal(cardModal());
  }

  function openPhotoViewer(frame: CottagePhotoFrame) {
    audio.cue('card');
    const img = el<HTMLImageElement>('photoViewerImg');
    img.src = frame.imageUrl;
    img.alt = frame.title;
    el('photoViewerTitle').textContent = frame.title;
    el('photoViewerCaption').textContent = frame.caption;
    const save = el<HTMLButtonElement>('savePrint');
    save.textContent = memories.collected(frame.id) ? 'View Memories' : 'Keep in Memories';
    save.onclick = async () => {
      if (memories.collected(frame.id)) {
        closeAnyModal(photoModal());
        await memories.open();
        return;
      }
      const saved = await memories.collect(frame);
      if (!photoModal().open || img.getAttribute('src') !== frame.imageUrl) return;
      audio.cue('card');
      save.textContent = 'View Memories';
      if (!saved) toast('Kept for this visit.');
    };
    openModal(photoModal());
  }

  const reader = wishReader(el('wishList'), net.deviceWishes(), (wish) => {
    const input = el<HTMLTextAreaElement>('wishInput');
    if (input.value && input.value !== wish.text) {
      el('wishError').textContent = 'Clear your current draft to review this wish.';
    } else {
      const name = wish.recipient || '';
      recipient.value = [...recipient.options].some((o) => o.value === name && !o.disabled)
        ? name : name ? 'other' : '';
      other.value = recipient.value === 'other' ? name : '';
      recipient.dispatchEvent(new Event('change'));
      input.value = wish.text;
      for (const gem of document.querySelectorAll<HTMLButtonElement>('.wish-gem')) {
        if (gem.dataset.color === wish.color) gem.click();
      }
    }
    input.focus();
    input.scrollIntoView({ block: 'center' });
  });

  let refreshId = 0;
  async function refreshWishes() {
    const request = ++refreshId;
    reader.pending(true);
    const wishes = await net.fetchWishes();
    if (wishes) receiveWishes(wishes);
    if (request === refreshId) reader.pending(false, !wishes);
  }
  el('retryWishes').onclick = refreshWishes;

  el('newYear').onclick = () => {
    closeAnyModal(wishModal());
    travel('overlook');
  };

  function openWishingModal(wishId?: string) {
    el('newYear').hidden = !holidayShortcut();
    audio.cue('card');
    reader.select(wishId);
    renderWishList();
    openModal(wishModal());
    wishModal().scrollTop = 0;
    void refreshWishes();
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
  el('mapNight').onclick = () => {
    closeAnyModal(mapModal());
    if (night.status.ready && !night.status.celebrated) travel('overlook', undefined, true);
    else toggleQuestJournal();
  };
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
      submitBtn.textContent = 'Sending…';
      const color = selectedWishColor;
      const p = localActor.root.position;
      if (net.getSession().offline) {
        const sess = await net.autoJoin({ x: p.x, y: p.y, z: p.z, yaw }, AbortSignal.timeout(15000));
        if (!sess.offline) {
          builder.setOwner(sess.ownerId ?? sess.uid);
          if (localActor.id !== sess.characterId) setActiveWanderer(sess.characterId);
        }
      }
      const result = await net.submitWish(to, text, color);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send wish';
      if (!result.ok) {
        errEl.textContent = result.message;
        renderWishList();
        void refreshWishes();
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
      startWishCeremonyVisual(result.wish, { x: p.x, y: p.y, z: p.z }, true);
    };
  }

  // -------------------------------------------------------------------------
  // Contextual Open-World Interactions
  // -------------------------------------------------------------------------
  interface InteractOption {
    kind:
      | 'play'
      | 'player'
      | 'npc'
      | 'workshop'
      | 'cottageDoor'
      | 'furniture'
      | 'kick'
      | 'gather'
      | 'plot'
      | 'friends'
      | 'fair'
      | 'winter'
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
    run?: () => void;
    waiting?: boolean;
    alt?: { label: string; run: () => void };
    npcName?: string;
    peer?: RemoteAvatar;
    activity?: CottageActivity;
    gatherId?: number;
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
      if (!w.actor.root.visible || playmates.riding(w.name)) continue;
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

  // Only the two participants run the contact rig. Both use the same starting
  // positions and initiator, while spectators get their usual pose snapshots.
  let pair: {
    peer: RemoteAvatar;
    token: number;
    incoming: boolean;
    active: boolean;
    lastFrame: number;
  } | null = null;
  const games = snowGames(yard.group, net, audio, {
    local: () => localActor,
    peer: id => remoteAvatars.get(id)?.actor,
    ready: () => !pair && !busyForPlayers() && !inside() && !builder.room && !snow.partner,
    offer: kind => personAction(kind),
    viewAngle: () => orbit.getAzimuthalAngle() + sideView * T.MathUtils.smoothstep(closeAmount, 0, 1),
    start(round, joining) {
      if (pair ? pair.token !== round.token : !joining) return false;
      if (pair) stopPair('remote');
      if (busyForPlayers() || inside() || builder.room || snow.partner) return false;
      working();
      moveHoldTime = runBlend = spin = angelHold = 0;
      if (learning) finishTips();
      setExtraActions(false);
      const angle = round.yaw - orbit.getAzimuthalAngle() - Math.PI / 2;
      sideView = round.kind === 'piggyback' ? 0.46 :
        Math.atan2(Math.sin(2 * angle), Math.cos(2 * angle)) / 2;
      return true;
    },
    stop() {
      yaw = localActor.root.rotation.y;
      working();
    },
    toast,
  });
  const verbs: Record<PairKind | SnowGameKind, string> = {
    piggyback: 'Ride on the back of',
    wrestle: 'Snow wrestle with',
    tug: 'Play tug of war with',
    hug: 'Hug',
    five: 'High five',
    dance: 'Dance with',
    twirl: 'Twirl with',
  };
  const inviteBar = el('playerInvite');
  const acceptButton = el<HTMLButtonElement>('acceptInvite');
  const cancelButton = el<HTMLButtonElement>('cancelInvite');
  function busyForPlayers() {
    return !!(
      cabin.resting || shopsView.active || cafe.active || games.active || photographing || launch || range.busy || playground.current ||
      swing >= 0 ||
      angel > 0 ||
      builder.active ||
      builder.grove.busy ||
      taskMotion ||
      jumping ||
      seatedId >= 0 ||
      (encounter && !pair?.active) ||
      (snow.partner && !snow.partner.id) ||
      wishingAnim ||
      enteringVenue ||
      venues?.active ||
      ceremony.isActive() ||
      document.querySelector('dialog[open]')
    );
  }
  function samePlace(r: RemoteAvatar) {
    return (
      r.actor.root.visible &&
      r.target.inside === inside() &&
      r.target.room === playerRoom() &&
      Math.abs(r.target.y - localActor.root.position.y) < 1.45
    );
  }
  function stopPair(phase: 'done' | 'cancel' | 'remote' = 'cancel') {
    if (!pair) return;
    if (phase !== 'remote') net.sendSocial({ phase, token: pair.token });
    if (pair.active) encounter = null;
    pair = null;
    inviteBar.hidden = true;
  }
  function acceptPair() {
    if (pair?.incoming && !pair.active && !acceptButton.disabled) {
      acceptButton.disabled = true;
      net.sendSocial({ phase: 'accept', token: pair.token });
    }
  }
  acceptButton.onclick = acceptPair;
  cancelButton.onclick = () => stopPair();
  function playerAction(kind: PairKind | SnowGameKind | 'wave', peer?: RemoteAvatar) {
    if (!peer || pair || busyForPlayers() || snow.partner) return;
    if (kind === 'wave') {
      working();
      const p = localActor.root.position,
        q = peer.actor.root.position;
      yaw = Math.atan2(q.x - p.x, q.z - p.z);
      waving = 1.57;
      audio.cue('wave');
      if (learning) finishTips();
    }
    net.sendSocial({ phase: 'offer', kind, to: peer.id });
  }
  const offline = { state: {} },
    npcSafe = new Map<string, number>();
  let mischief: HeatState = heat(offline),
    heatAt = 0,
    shakeEnd = 0,
    revenge = '',
    revengeEnd = 0,
    slip = 0,
    skidCooldown = 0;
  let skid = 0;
  const npcList = [...cast.npcActors, ...friends.workers];
  const nudge = new Map<Actor, { x: number; z: number; left: number }>();
  function bonk() {
    if (busyForPlayers() || pair || snow.partner) return;
    if (mischief.timeout > 0)
      return toast('Mittens on timeout · ' + Math.ceil(mischief.timeout / 1000) + 's');
    const opt = findNearbyInteract();
    const peer = opt?.peer ?? (!opt?.npcName ? nearbyPlayers()[0] : undefined);
    const npc = peer ? undefined : (opt?.npcName ?? findClosestNpc(localActor.root.position)?.name);
    const target = peer?.actor ?? npcList.find((n) => n.name === npc)?.actor;
    if (
      !target ||
      npc === 'Dori' ||
      peer?.target.busy ||
      peer?.target.swing !== undefined ||
      (builder.room && !peer)
    )
      return;
    const p = localActor.root.position,
      q = target.root.position;
    if (Math.hypot(p.x - q.x, p.z - q.z) > 2.6) return toast('Step a little closer', 1100);
    yaw = Math.atan2(q.x - p.x, q.z - p.z);
    if (net.connected) net.sendSocial({ phase: 'bonk', to: peer?.id, npc, x: q.x, y: q.y, z: q.z });
    else if (npc && (npcSafe.get(npc) ?? -1) < time) {
      npcSafe.set(npc, time + 4);
      onSocial({
        phase: 'bonk',
        from: net.selfId,
        to: 'npc:' + npc,
        a: { x: p.x, y: p.y, z: p.z, yaw },
        b: { x: q.x, y: q.y, z: q.z, yaw: 0 },
        revenge: false,
        ...strike(offline, false),
      });
    }
  }
  function onSocial(msg: SocialMessage) {
    if (msg.phase === 'round' || msg.phase === 'roundEnd' || msg.phase === 'effort')
      return games.receive(msg);
    if (msg.phase === 'bonk' || msg.phase === 'nice') {
      const mine = msg.from === net.selfId,
        source = mine ? localActor : remoteAvatars.get(msg.from)?.actor;
      if (mine) {
        heatAt = performance.now();
        mischief = {
          mischief: msg.mischief,
          crown: msg.crown,
          cloud: msg.cloud,
          timeout: msg.timeout,
        };
        if (msg.phase === 'nice') toast('Back on the Nice List!');
        else if (!msg.revenge && msg.mischief === 2)
          toast('Santa saw that! Personal snowcloud unlocked.');
        else if (!msg.revenge && msg.mischief === 3)
          toast('Coal crown! Wave or hug a friend to make up.');
      }
      if (!source?.root.visible) return;
      if (msg.phase === 'nice') {
        lights.show('warmth', source.pose.point(0, 1, 0));
        return;
      }
      const npc = msg.to.startsWith('npc:') ? msg.to.slice(4) : undefined;
      const victim =
        msg.to === net.selfId
          ? localActor
          : npc
            ? npcList.find((v) => v.name === npc)?.actor
            : remoteAvatars.get(msg.to)?.actor;
      if (!victim) return;
      if (msg.mischief === 1 && !msg.revenge) source.setSpeechBubble('Naughty?', 1.65);
      fun.swat(source, time);
      if (victim === localActor && !msg.revenge) {
        revenge = msg.from;
        revengeEnd = time + 6;
      }
      if (msg.revenge && mine) revengeEnd = 0;
      const a = Math.atan2(msg.b.x - msg.a.x, msg.b.z - msg.a.z);
      const hit = () => {
        if (!victim.root.parent || !victim.root.visible) return;
        if (victim === localActor || npc)
          nudge.set(victim, { x: Math.sin(a), z: Math.cos(a), left: 0.9 });
        fun.dizzy(victim, time, msg.revenge);
        victim.setSpeechBubble(
          npc
            ? 'Hey! Catch this!'
            : ['My hat!', 'Oh it’s ON!', 'Rude!!', 'Hey!!'][msg.mischief % 4],
          2.6,
        );
        const q = victim.root.position;
        lights.show('glint', victim.pose.point(0, victim.scale, 0));
        yard.burst(q.x, q.y + 0.64, q.z, msg.revenge ? 55 : 24);
        if (mine || victim === localActor) shakeEnd = time + 0.145;
        if (q.distanceTo(localActor.root.position) < 15) audio.cue('bonk');
        if (npc) {
          emoteCharacter(npc, 'Cheer', 1.25);
          snow.receive(msg.to, victim, source, msg.a);
        }
      };
      window.setTimeout(hit, 185);
      return;
    }
    if (msg.phase === 'end') {
      if (pair?.token !== msg.token || (msg.reason === 'done' && pair.active)) return;
      if (!pair.incoming && msg.reason === 'declined') toast('Maybe later!', 1600);
      if (msg.reason === 'expired') toast('Invitation expired', 1600);
      stopPair('remote');
      return;
    }
    if (msg.phase === 'unavailable') return toast('Your friend is busy or out of reach.', 1750);
    if (msg.phase === 'wave') {
      const r = remoteAvatars.get(msg.from);
      if (r && samePlace(r)) {
        toast(r.displayName + ' waved at you!', 2200);
        lights.show('glint', r.actor.pose.palm(-1));
        audio.cue('wave');
      }
      return;
    }
    if (msg.phase === 'snow') {
      if (msg.revenge && msg.from === net.selfId) revengeEnd = 0;
      const from = remoteAvatars.get(msg.from);
      const to = msg.to === net.selfId ? localActor : remoteAvatars.get(msg.to)?.actor;
      if (to && msg.revenge) window.setTimeout(() => fun.dizzy(to, time, true), 560);
      if (from && to && samePlace(from) && !inside() && !builder.room)
        snow.receive(from.id, from.actor, to, msg.b);
      return;
    }
    const incoming = msg.to === net.selfId;
    const peer = remoteAvatars.get(incoming ? msg.from : msg.to);
    if (
      !peer ||
      busyForPlayers() ||
      snow.partner ||
      pair?.active ||
      !samePlace(peer) ||
      (msg.phase === 'start' && pair?.token !== msg.token)
    ) {
      net.sendSocial({ phase: 'cancel', token: msg.token });
      return;
    }
    if (msg.phase === 'invite') {
      pair = { peer, token: msg.token, incoming, active: false, lastFrame: 0 };
      inviteBar.hidden = false;
      acceptButton.hidden = !incoming;
      acceptButton.disabled = false;
      cancelButton.ariaLabel = incoming ? 'Decline' : 'Cancel';
      cancelButton.title = cancelButton.ariaLabel + ' (Esc)';
      el('inviteLabel').textContent = incoming
        ? verbs[msg.kind] + ' ' + peer.displayName + '?'
        : 'Waiting for ' + peer.displayName + '…';
      if (incoming) audio.cue('wave');
      return;
    }
    if (!pair) return;
    working();
    moveHoldTime = runBlend = 0;
    pair.active = true;
    pair.lastFrame = performance.now();
    inviteBar.hidden = true;
    if (learning) finishTips();
    const a = incoming ? peer.actor : localActor,
      b = incoming ? localActor : peer.actor;
    a.step(0, msg.a.x, msg.a.z, msg.a.yaw, 0, true);
    b.step(0, msg.b.x, msg.b.z, msg.b.yaw, 0, true);
    encounter = new Encounter('peer:' + peer.id, msg.kind, a, b, friends.swing, (point) => {
      if (msg.kind === 'dance' || msg.kind === 'twirl') remember('Dori', 'You danced with a friend.');
      audio.cue(msg.kind === 'five' ? 'cheer' : 'gift');
      lights.show(msg.kind === 'hug' ? 'heart' : msg.kind === 'five' ? 'glint' : 'dance', point);
    });
    frameMeeting(encounter);
  }
  function advancePair(action: Encounter, session: NonNullable<typeof pair>) {
    const now = performance.now();
    let remaining = clamp((now - session.lastFrame) / 1000, 0.001, 0.5);
    session.lastFrame = now;
    const friend = action.friend!,
      facing = action.heading + Math.PI;
    friend.play('Idle', 1, 0.16);
    // The render loop caps dt on slow devices. Keep both sides on real time.
    do {
      const step = Math.min(remaining, 1 / 30);
      const heading = action.move(step);
      friend.step(step, action.focus.x, action.focus.z, facing);
      yaw = friend === localActor ? facing : heading;
      remaining -= step;
    } while (remaining > 0.0001);
  }

  let chosenTarget: string | undefined;
  function nearbyPlayers() {
    const p = localActor.root.position;
    return [...remoteAvatars.values()]
      .filter((r) => samePlace(r) && p.distanceTo(r.actor.root.position) < 3.25)
      .sort(
        (a, b) =>
          p.distanceToSquared(a.actor.root.position) - p.distanceToSquared(b.actor.root.position),
      );
  }
  function findNearbyInteract(): InteractOption | null {
    const roomAction = shopsView.option();
    if (roomAction) return { kind: 'cottageDoor', ...roomAction };
    if (pair || games.active || cafe.active) return null;
    if (
      !encounter &&
      !builder.active &&
      !builder.grove.busy &&
      !playground.current &&
      !range.busy &&
      swing < 0 &&
      seatedId < 0 &&
      !angel
    ) {
      const hidden = !inside() && !builder.room && secrets.action(localActor.root.position);
      if (hidden) return { kind: 'photo', ...hidden };
      const home = cabin.action(localActor, inside());
      if (cabin.resting && home) return { kind: 'furniture', ...home };
      const p = localActor.root.position;
      if (!inside() && !builder.room) {
        const letter = lane.delivery(p);
        if (letter) return { kind: 'cottageDoor', ...letter };
        // At the parcels or a marked doorstep a passing villager must not intercept F.
        if (activities.giftTarget(p)) {
          const label = activities.label(p);
          if (label) return { kind: 'activity', label };
        }
        const shop = shopAt(p);
        if (shop) {
          const enter = { label: 'Enter ' + shop.name, run: () => shopsView.enter(shop) };
          const service = lane.shop(shop.activity, shop.doorLabel);
          const u = (p.x - shop.x) * Math.cos(shop.angle) - (p.z - shop.z) * Math.sin(shop.angle);
          return u * shop.doorSide >= 0
            ? { kind: 'cottageDoor', ...enter, alt: service }
            : { kind: 'cottageDoor', ...service, alt: enter };
        }
      }
      const dish = cabin.carrying;
      if (dish) {
        const peer = nearbyPlayers()[0],
          npc = findClosestNpc(localActor.root.position);
        const name = peer?.displayName ?? npc?.name;
        if (name && (peer || !['Dori', 'Owl', 'Debs', 'Red'].includes(name)))
          return {
            kind: 'furniture',
            label: 'Serve ' + name,
            alt: cabin.snack(),
            run() {
              if (peer) net.sendEvent(dish, localActor.root.position, undefined, peer.id);
              else if (npc) {
                const guest = npcList.find((n) => n.name === npc.name);
                if (guest)
                  guest.actor.setSpeechBubble(dish === 'cookies' ? 'Still warm!' : 'Just what I needed!', 1.7);
                emoteCharacter(npc.name, 'Cheer', 1.9);
              }
              if (!peer && quests.markCompleted(name)) updateQuestHud();
              remember('Chai', 'You shared ' + (dish === 'cookies' ? 'cookies' : 'hot chocolate') +
                ' with ' + (peer ? 'a friend' : name) + '.');
              cabin.serve();
              warming = 1;
              toast('Served ' + name + ' ' + (dish === 'cookies' ? 'cookies' : 'hot chocolate'));
            },
          };
      }
      if (home) return { kind: 'furniture', ...home };
    }
    const prompt = playPrompt();
    const option: InteractOption | null = prompt
      ? { kind: 'play', label: prompt.label }
      : worldInteraction();
    if (!option && !busyForPlayers() && !pair && !snow.partner) {
      const snack = cabin.snack();
      if (snack) return { kind: 'furniture', ...snack };
    }
    if (prompt && (cafe.near(localActor.root.position) || !chosenTarget || range.busy || swing >= 0 || playground.current)) return option;
    if (encounter || seatedId >= 0 || !remoteAvatars.size) return option;
    const peers = nearbyPlayers();
    if (chosenTarget === 'world' && option && peers.length) return option;
    const peer = peers.find((r) => r.id === chosenTarget) ?? peers[0];
    if (chosenTarget !== peer?.id) chosenTarget = undefined;
    // A friend standing at the tree shouldn't hide its prompt. Players can still cycle to them.
    const atBench = option?.kind === 'seat' && valley.seats[option.seatId!]?.zone === 'overlook';
    if (!peer || ((option?.kind === 'wish' || atBench) && !chosenTarget)) return option;
    return { kind: 'player', peer, label: peer.displayName };
  }
  el('nextTarget').onclick = () => {
    const targets = nearbyPlayers().map((r) => r.id);
    if (playPrompt() || worldInteraction()) targets.push('world');
    const current = findNearbyInteract()?.peer?.id ?? 'world';
    chosenTarget = targets[(targets.indexOf(current) + 1) % targets.length];
  };
  function personAction(kind: PairKind | SnowGameKind | 'wave') {
    const opt = findNearbyInteract();
    if (opt?.peer) return playerAction(kind, opt.peer);
    if (!opt?.npcName) return;
    if (kind === 'wave') doNpcWave(opt.npcName);
    else if (kind === 'hug') doNpcHug(opt.npcName);
    else if (kind === 'five' && SPECIAL_ACTIONS[opt.npcName]) doNpcSpecial(opt.npcName);
  }

  function worldInteraction(): InteractOption | null {
    if (seatedId >= 0) return { kind: 'stand', label: 'Stand up' };
    const p = localActor.root.position;
    if (encounter) return { kind: 'npc', npcName: encounter.name, label: encounter.name };
    const gameLabel = fairGames.label(p);
    if (gameLabel && !builder.active && !builder.grove.busy)
      return { kind: 'fair', label: gameLabel };
    if (route === 'wood' && !inside() && !builder.active && !builder.grove.busy) {
      const fir = builder.grove.nearest(p.x, p.z);
      if (fir && fir.d < 2.45) return { kind: 'gather', gatherId: fir.id, label: fir.label };
    }
    if (
      route === 'plot' &&
      atPlot() &&
      !builder.active &&
      !builder.grove.busy &&
      !inside() &&
      !builder.room &&
      !builder.owned()
    )
      return { kind: 'plot', label: builder.draft ? 'Preview home' : 'Draw your home' };
    const nearNpc = findClosestNpc(p);
    const treeDistance = Math.hypot(p.x - landmarks.wishingTree.x, p.z - landmarks.wishingTree.z);
    if (!inside() && treeDistance < 6.4 && (!nearNpc || nearNpc.dist > 2.2))
      return { kind: 'wish', label: 'Read wishes' };

    if (inside()) {
      const action = localActor.upstairs && cottage.workshop.action(p,
        activities.status.delivery ? 0 : 3 - activities.status.delivered);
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

    if (!builder.active && !builder.grove.busy) {
      const job = winter.nearby(p);
      if (job) return { kind: 'winter', label: winter.label(job) };
      const item = builder.nearbyUse(p);
      if (item) return { kind: 'furniture', label: item.fire ? 'Warm hands' : 'Sit down' };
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

    for (const cd of cottage.cottageDoors) {
      if (isSport(cd.activity) && Math.hypot(p.x - cd.doorX, p.z - cd.doorZ) < 2.25) {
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
      if (flight.age >= 0) return null;
      return { kind: 'bell', label: night.status.ready ? 'Ring in Lantern Night' : 'Ring Holiday Bell' };
    }
    if (Math.hypot(p.x - VALLEY_LANDMARKS.basket.x, p.z - VALLEY_LANDMARKS.basket.z) < 1.87) {
      return { kind: 'lantern', label: 'Release Sky Lantern' };
    }
    const gatherNode = builder.grove.nearest(p.x, p.z);
    if (
      !builder.grove.busy &&
      gatherNode &&
      gatherNode.d < 2.45 &&
      (!nearNpc || nearNpc.dist > 1.7)
    ) {
      return { kind: 'gather', gatherId: gatherNode.id, label: gatherNode.label };
    }

    if (!builder.room && !builder.grove.busy && powderPlay.treeAt(p.x, p.z))
      return { kind: 'kick', label: 'Kick tree' };
    let bestSeat: { id: number; zone: 'bonfire' | 'overlook'; dist: number } | null = null;
    for (const s of valley.seats) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (s.zone === 'overlook' && d < 1.7 && [...remoteAvatars.values()].some(v => v.target.seat === s.id)) continue;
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
        label: bestSeat.zone === 'bonfire' ? 'Sit by the Bonfire' : 'Sit for fireworks',
        seatId: bestSeat.id,
      };
    }
    if (Math.hypot(p.x, p.z + 12.5) < 2.88) {
      return { kind: 'door', label: 'Step Inside Grand Lodge' };
    }
    return null;
  }

  function canPlaySnow() {
    return (
      !range.busy && !playground.current &&
      swing < 0 &&
      !angel &&
      !pair && !games.active && !cafe.active && !shopsView.active &&
      !inside() &&
      !builder.active &&
      !builder.grove.busy &&
      !builder.room &&
      !taskMotion &&
      !encounter &&
      !venues?.active &&
      !enteringVenue &&
      seatedId < 0 &&
      !wishingAnim &&
      !ceremony.isActive() &&
      localActor.pose.arms
    );
  }
  function throwSnow(ray?: T.Ray) {
    if (!canPlaySnow() || jumping || snow.partner || document.querySelector('dialog[open]'))
      return false;
    const target = snow.begin(localActor, ray);
    if (!target) {
      if (!ray) toast('Find a villager in the snow with room to throw.', 1650);
      return false;
    }
    working();
    const p = localActor.root.position;
    yaw = Math.atan2(target.x - p.x, target.z - p.z);
    const angle = yaw - orbit.getAzimuthalAngle();
    sideView = clamp(0.5 * Math.atan2(-Math.sin(2 * angle), -Math.cos(2 * angle)), -0.83, 0.83);
    return true;
  }
  function working() {
    input.release();
    velocity.set(0, 0);
    waving = cheering = warming = wishingAnim = 0;
  }
  function finishWith(name: string | undefined) {
    if (!name) return;
    emoteCharacter(name, 'Cheer', 1.55);
    greet(name);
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
        lights.show('frost', point);
        if (result.win) remember('Dori', 'You finished Billu’s snowman by the lodge.');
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
        if (train) toast(workshop.windTrain(), 2100);
        else {
          workshop.pack(3 - activities.status.delivered);
          activities.startDelivery();
          toast('Packed! Take the gifts to the starred doors on West Lane.', 4100);
        }
        audio.cue('gift');
        lights.show('glint', point);
        finishWith(name);
      },
      station,
      0.366,
    );
  }
  function ring(name?: string) {
    if (flight.age >= 0) return;
    if (night.status.ready) manualOrbit = false;
    working();
    taskMotion = new Handwork(
      'bell',
      localActor,
      (point) => {
        valley.ringBell();
        audio.cue('bell');
        lights.show('glint', point);
        net.sendEvent('bell', { ...landmarks.bell, y: point.y });
        if (night.ring()) {
          walk.finish();
          updateQuestHud();
          flight.start(reduce.matches);
          if (reduce.matches || manualOrbit) toast('Your lanterns are guiding Santa home!', 1800);
          else el('toast').hidden = true;
        } else {
          sleigh.request();
          walk.progress('early');
        }
        finishWith(name);
      },
      landmarks.bell,
      0.36,
    );
  }

  function triggerLanternRelease(name?: string) {
    if (games.active || cafe.active || shopsView.active) return;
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
      lights.show('warmth', point);
      audio.cue('lantern');
      net.sendEvent('lantern', { x, y, z }, color);
      if (name) greet(name);
    });
  }

  function kickTree() {
    if (busyForPlayers() || pair || inside() || builder.room || snow.partner) return;
    const p = localActor.root.position,
      tree = powderPlay.treeAt(p.x, p.z, 2.45);
    if (!tree) return;
    working();
    yaw = Math.atan2(tree.x - p.x, tree.z - p.z);
    powderPlay.shake(tree, localActor);
    net.sendEvent('fir', { x: tree.x, y: tree.y, z: tree.z });
  }
  function triggerInteract() {
    if (cafe.active) return cafe.press();
    if (games.active) return games.press();
    if (pair) return acceptPair();
    if (taskMotion || jumping) return;
    const opt = findNearbyInteract();
    if (!opt || opt.waiting) return;
    const p = localActor.root.position;
    if (opt.run) {
      working();
      snow.cancel();
      manualOrbit = false;
      opt.run();
      return;
    }
    if (opt.kind === 'kick') return kickTree();
    if (opt.kind === 'play') return playPrompt()?.run();
    if (opt.peer) return playerAction('wave', opt.peer);
    if (opt.kind === 'npc' && opt.npcName) {
      doNpcWave(opt.npcName);
      return;
    }
    if (opt.kind === 'cottageDoor' && opt.activity) return void enterCottageActivity(opt.activity);
    if (opt.kind === 'fair') {
      working();
      snow.cancel();
      yaw = Math.PI;
      fairGames.play(p);
      return;
    }
    if (opt.kind === 'winter') {
      const job = winter.nearby(p);
      if (job) {
        working();
        manualOrbit = false;
        taskMotion = winter.start(job, localActor);
      }
      return;
    }
    if (opt.kind === 'plot') {
      working();
      setBuildMode(true);
      if (builder.active && !builder.draft) drawPlan();
      return;
    }
    if (opt.kind === 'gather' && opt.gatherId !== undefined) {
      startChop(opt.gatherId);
      return;
    }
    if (opt.kind === 'furniture') {
      const item = builder.nearbyUse(p);
      if (!item) return;
      velocity.set(0, 0);
      waving = cheering = 0;
      yaw = item.yaw;
      if (item.fire) {
        warming = 4;
        return;
      }
      warming = 0;
      craftedSeat = item;
      seatedId = valley.seats.length;
      audio.cue('sit');
      return;
    }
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
          if (result.win) remember('Ananya', 'You caught a golden sunfish at Skating Lake.');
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
            lights.show('glint', point);
            if (result.win) remember('Chai', 'You brought gifts to all three shops on West Lane.');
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
      manualOrbit = false;
      yaw = seat.yaw;
      if (seat.zone === 'overlook') {
        fireworks.start(reader.wishes, reduce.matches, seat);
        framing = 1;
        focusBias.set(0, 0.52, -6.45);
        setOrbit(15.6, 1.306, 0, camera.aspect < 1 ? 63 : 49, true);
      }
      audio.cue('sit');
      if (seat.zone === 'bonfire') toast('Roast a marshmallow. Eat it when it turns gold.', 3000);
      else el('toast').hidden = true;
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
    cameraTransition = animate ? 1 : 0;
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

  function travel(zone: string, plot?: { x: number; z: number }, invitation = false) {
    cafe.leave(true);
    games.cancel();
    stopPair();
    snow.cancel();
    encounter = null;
    taskMotion = null;
    resetPlay();
    const stop = destinations.find((s) => s.id === zone)!;
    let [x, z, dx, dy, dz, r, phi, theta, fov] = stop.pose;
    route = null;
    if (zone === 'cafe' && [...remoteAvatars.values()].some(({target}) =>
      Math.abs(target.x - x) < .55 && Math.abs(target.z - z) < 1.2)) x += .96;
    if (zone === 'village' && plot) {
      x = plot.x;
      z = plot.z;
      dx = dz = theta = 0;
      dy = 1.42;
      r = 9;
      phi = 1.22;
    }
    if (zone === 'homes') {
      const home = plot ?? builder.owned();
      if (home && inMeadow(home.x, home.z)) {
        x = home.x;
        z = home.z + 9;
        dx = 0;
        dz = -5;
        theta = 0;
        r = 15;
        phi = 1.12;
      }
    }
    if (invitation) walk.requestTrail();
    // A friend's invitation brings you within reach. The map keeps its wide establishing views.
    if (invitation && zone === 'cottage')
      [x, z, dx, dy, dz, r, phi, theta, fov] = [6.45, -3.1, 0.85, 1.5, -0.4, 7, 1.32, -0.44, 46];
    if (invitation && zone === 'bonfire')
      [x, z, dx, dy, dz, r, phi, theta, fov] = [26, 29.35, 0, 1.18, -1.65, 8.6, 1.05, -1.18, 50];
    if (invitation && zone === 'overlook')
      [x, z, dx, dy, dz, r, phi, theta, fov] = [3.7, 35, 0, 2.2, -2.2, 8, 1.43, 0, 55];
    input.release();
    builder.grove.cancel();
    if (builder.active) setBuildMode(false);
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
    // The slide and carousel sit on opposite edges of the camp.
    if (zone === 'bonfire' && !invitation) {
      if (narrow) fov = 65;
      r = Math.max(r, 10.8 / (camera.aspect * Math.tan(T.MathUtils.degToRad(fov / 2))));
    } else if (narrow) {
      r *= 1.14;
      fov = Math.max(60, fov);
    }
    setOrbit(r, phi, theta, fov, false);
    el('toast').hidden = true;
  }

  function updateSeamlessFollowCamera(dt: number) {
    if (fixedCamera || !orbit.enabled) return;
    const p = localActor.root.position;
    const nearTree = Math.hypot(p.x + 24, p.z - 24) < 14;
    const ceremonyFocus = nearTree ? ceremony.getFocusPoint() : null;
    if (velocity.lengthSq() > 0.05 && framing === 1) {
      framing = 0;
      departure = 1;
      if (!manualOrbit)
        setOrbit(13.8, 1.346, orbit.getAzimuthalAngle(), camera.aspect < 1 ? 60 : 45, true);
    }
    if (departure > 0) departure = Math.max(0, departure - dt / 1.18);
    const indoor = inside() || !!builder.room;
    if (indoor) {
      aim.set(p.x, p.y + localActor.scale * 0.84, p.z);
    } else if (playground.current) {
      playground.focus(aim);
    } else if (ceremonyFocus) {
      aim.copy(ceremonyFocus).lerp(delta.set(-24, 5.5, 24), 0.5);
    } else if (framing) {
      aim.copy(p).add(focusBias);
      if (!manualOrbit && focusBias.y > 5 && (pair || nearbyPlayers().length)) aim.y -= 1.55;
    } else {
      aim.set(p.x + velocity.x * 0.12, p.y + 1.62, p.z + velocity.y * 0.12);
      if (departure > 0)
        aim.lerp(delta.copy(p).add(focusBias), T.MathUtils.smoothstep(departure, 0, 1));
    }
    const railView=range.railView;
    if(railView!==undefined&&!manualOrbit){
      cameraAngle.setFromVector3(offset.subVectors(camera.position,orbit.target));
      const deltaYaw=railView-cameraAngle.theta;
      cameraAngle.theta+=Math.atan2(Math.sin(deltaYaw),Math.cos(deltaYaw))*(1-Math.exp(-dt*6));
      camera.position.copy(orbit.target).add(offset.setFromSpherical(cameraAngle));
    }
    const spring = 1 - Math.exp(-dt * (ceremonyFocus ? 3.5 : indoor ? 6.5 : 9.5));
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
    if (inside() && builder.active) setBuildMode(false);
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
      setOrbit(3.25, 1.42, orbit.getAzimuthalAngle(), 65, true);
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
    if (shopsView.active) return shopsView.leave();
    if (cafe.active) return cafe.leave();
    games.cancel();
    resetPlay();
    stopPair();
    snow.cancel();
    encounter = null;
    taskMotion = null;
    jumping = waving = warming = cheering = wishingAnim = 0;
    const exit = inside();
    localActor.upstairs = false;
    moveHoldTime = releaseGrace = runBlend = 0;
    seatedId = -1;
    velocity.set(0, 0);
    yaw = exit ? 0 : Math.PI;
    localActor.step(0, 0, exit ? -10.1 : -15.62, yaw, 0, true);
    // For a shortcut from across the village, start at the porch instead
    // of flying the camera through the intervening cottages.
    if (!exit && lastShot.position.distanceTo(localActor.root.position) > 23) {
      lastShot.position.set(0, 2.65, -6.9);
      lastShot.lookAt(0, 1.65, -15.62);
      lastShot.fov = 53;
    }
    director.followMode(exit ? 'exterior' : 'floor1');
  }
  let followId = '',
    mapTick = 0;
  function friendGoal(v: RemoteAvatar) {
    const s = v.target,
      house = s.room ? builder.getRecord(s.room) : undefined;
    const shop = cottage.cottageDoors.find(d => !isSport(d.activity) && d.activity === s.room);
    if (shop) return {x: shop.porchX, z: shop.porchZ};
    if (s.room === 'juniper') return { x: -13, z: 11.52 };
    if (s.venue) {
      const door = cottage.cottageDoors.find((d) => d.activity === s.venue);
      return door ? { x: door.porchX, z: door.porchZ } : landmarks.park;
    }
    return s.inside ? { x: 0, z: -10.3 } : house ? builder.porch(house) : s;
  }
  function liveMap() {
    const { x, z } = localActor.root.position;
    const others = Array.from(remoteAvatars.values(), (v) => {
      const s = v.target,
        home = s.room && builder.getRecord(s.room);
      const label = cottage.cottageDoors.some(d => d.activity === s.room) ? s.room! : s.room === 'juniper' ? 'nestcafe' : home
        ? 'Plot ' + (lotAt(home.x, home.z)?.name ?? home.label)
        : s.inside
          ? 'Grand Lodge'
          : s.venue || zone(s);
      return {
        x: s.venue ? landmarks.park.x : s.x,
        z: s.venue ? landmarks.park.z : s.z,
        id: v.id,
        name: v.displayName,
        place: label,
        color: v.characterId === 'boy_striped' ? '#196c80' : '#ab344b',
      };
    });
    refreshAtlas.live([
      { id: 'you', name: 'You', x, z, place: shopsView.active ?? (cafe.active ? 'nestcafe' : zone({ x, z })), color: '#155047' },
      ...others,
    ]);
  }
  const refreshAtlas = villageAtlas(mapModal(), (id, follow) => {
    const v = remoteAvatars.get(id);
    if (!v) return;
    closeAnyModal(mapModal());
    if (follow) {
      followId = id;
      route = 'friend';
      return;
    }
    const target = friendGoal(v);
    let spot: { x: number; z: number } | undefined;
    for (const radius of target === v.target ? [4, 3, 5, 2, 6] : [0, 1.2, 2]) {
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8,
          x = target.x + Math.sin(a) * radius,
          z = target.z + Math.cos(a) * radius;
        if (
          x < bounds.west ||
          x > bounds.east ||
          z < bounds.north ||
          z > bounds.south ||
          inLodge(x, z) ||
          builder.floor(x, z) !== null
        )
          continue;
        const [u, w] = builder.resolveCollisions(...resolveWalls(x, z));
        let blocked = false;
        nearbyForest(x, z, (a, b, s) => {
          if (Math.hypot(a - x, b - z) < 0.7 + s * 0.35) blocked = true;
        });
        if (
          blocked ||
          [...remoteAvatars.values()].some(
            (friend) => Math.hypot(friend.target.x - x, friend.target.z - z) < 0.78,
          ) ||
          Math.hypot(u - x, w - z) > 0.05 ||
          allBlocks.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 0.3)
        )
          continue;
        spot = { x, z };
        break;
      }
      if (spot) break;
    }
    if (!spot) return toast('No clear landing. Try the compass.');
    travel('village', spot);
  });
  function toggleMap() {
    if (mapModal().open) closeAnyModal(mapModal());
    else {
      refreshAtlas.open(localActor.root.position, builder.meadowCount);
      openModal(mapModal());
      liveMap();
    }
  }
  const chat = el<HTMLInputElement>('chatLine');
  let lastChat = -Infinity;
  function say(actor: Actor, text: string) {
    actor.setSpeechBubble(text);
    const p = actor.root.position;
    if (/hoot/i.test(text) && Math.hypot(p.x + 24, p.z - 24) < 9) {
      cast.emoteNpc('Owl', 'Cheer', 1.8);
      cast.owl.setSpeechBubble('Hoo hoo!', 2.3);
      audio.cue('owl');
    }
  }
  chat.onblur = () => {
    chat.hidden = true;
    chat.value = '';
    net.play({ type: 'typing', active: false });
  };
  chat.onkeydown = (e) => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Escape') chat.blur();
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const text = cleanLine(chat.value);
    if (text && performance.now() - lastChat < 1200) return;
    if (text) {
      lastChat = performance.now();
      say(localActor, text);
      net.play({ type: 'chat', text });
    }
    chat.blur();
  };
  const groundAtSwing = terrainHeightAt(25.5, swingZ);
  let swing = -1,
    pumpUntil = 0,
    lastPump = -1,
    roasting = 0,
    angelHold = 0,
    angel = 0,
    spin = 0;
  const angelStarts = new Map<string, number>(),
    roastStarts = new Map<string, number>();
  let launch: { height: number; vy: number; vz: number } | undefined;
  let photographing = false;
  function toggleCard() {
    if (games.active && games.active.kind !== 'piggyback') return;
    if (venues?.active || builder.active) return;
    if (menu().open) closeAnyModal(menu());
    photographing = !photographing;
    el('hud').hidden = hudHidden || photographing;
    el('viewfinder').hidden = !photographing;
    takeCamera();
  }
  const memories=makeMemories(worldCtx.scene,timberPalette,{
    open:openModal,close:closeAnyModal,toast,
    records:()=>range.status.records,
    home:()=>builder.portraitSpot(),
    camera:()=>{if(!photographing)toggleCard();},
  });
  el('memoriesBtn').onclick=el('openAlbum').onclick=()=>{
    if(menu().open)closeAnyModal(menu());
    void memories.open();
  };
  el('photoMode').onclick = el('endCard').onclick = toggleCard;
  el('snapCard').onclick = () => {
    stage.composer.render(0);
    const image = document.createElement('canvas'),
      c = image.getContext('2d')!;
    const w = (image.width = Math.max(canvas.width, 1280)),
      pad = w * 0.029,
      h = Math.round(((w - 2 * pad) * canvas.height) / canvas.width);
    image.height = h + pad * 4.8;
    c.fillStyle = '#fff0d1';
    c.fillRect(0, 0, w, image.height);
    c.drawImage(canvas, pad, pad, w - 2 * pad, h);
    c.strokeStyle = '#b57b42';
    c.lineWidth = w * 0.002;
    c.strokeRect(pad * 0.55, pad * 0.55, w - pad * 1.1, image.height - pad * 1.1);
    c.textAlign = 'center';
    c.fillStyle = '#982c38';
    c.font = 'bold ' + w * 0.045 + 'px "Dancing Script",serif';
    c.fillText('Nest · 2026', w / 2, h + pad * 3.38);
    c.fillStyle = '#195449';
    c.font = w * 0.035 + 'px serif';
    for (const x of [0.1, 0.9]) c.fillText('✧ ✦ ✧', w * x, h + pad * 3.29);
    const place = shopsView.active || builder.room?.label || (inside() ? 'Lodge' : zone(localActor.root.position));
    const names=Array.from(remoteAvatars.values())
      .filter(r=>r.actor.root.visible&&r.actor.root.position.distanceTo(localActor.root.position)<12)
      .map(r=>r.displayName);
    void memories.keep(image,place,names).then(saved=>{
      const button=el('openAlbum');
      button.textContent=saved?'Saved ✓':'Check album';
      window.setTimeout(()=>button.textContent='Memories',2100);
    });
    image.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.download = 'Nest 2026.png';
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
    audio.cue('card');
    net.sendEvent('card', localActor.root.position);
    lights.show('warmth', localActor.pose.point(0, 1.33, 0.42));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      canvas.animate([{ filter: 'sepia(.44) brightness(1.26)' }, { filter: 'none' }], {
        duration: 370,
      });
  };
  function makeAngel(actor: Actor, t: number) {
    const fall = T.MathUtils.smoothstep(t, 0, 0.51) * (1 - T.MathUtils.smoothstep(t, 2.19, 2.74)),
      arc = 0.5 - 0.5 * Math.cos(t * 7.5);
    actor.pose.tilt('Hips', -1.53 * fall);
    actor.pose.shift(0, -0.57 * fall, 0);
    for (const s of [-1, 1]) {
      actor.pose.tilt(s > 0 ? 'ThighL' : 'ThighR', 0, 0, s * fall * (0.09 + 0.61 * arc));
      actor.pose.tilt(s > 0 ? 'ArmL' : 'ArmR', 0, 0, s * fall * (0.41 + arc * 1.45));
    }
  }
  function handleSwing(ev: Extract<PlayMessage, { type: 'swing' }>) {
    if (ev.push) {
      if (ev.push === net.selfId) {
        swings.push(ev.index);
        audio.cue('rush');
        toast('A little help from a friend!');
      }
      return;
    }
    swing = ev.index;
    if (swing < 0) return toast('That swing is unavailable');
    velocity.set(0, 0);
    waving = warming = cheering = 0;
    pumpUntil = time + 0.49;
    toast(
      coarse.matches
        ? 'Push up to pump · Tap jump twice to fly'
        : 'W to pump · S to brake · Shift + Space to fly',
      3200,
    );
  }
  function leaveSwing() {
    if (swing >= 0) {
      net.play({ type: 'swing', index: -1 });
      lastPump = -1;
      if (!launch) localActor.step(0, swingX(swing), swingZ + 1.29, 0, 0, true);
      swing = -1;
    }
  }
  function resetPlay() {
    shopsView.leave();
    cabin.leave(localActor);
    range.stop();
    leaveSwing();
    if (playground.current) leaveRide();
    launch = undefined;
    angel = angelHold = spin = roasting = 0;
  }
  function guestbook(home: BuildRecord) {
    const book = el<HTMLDialogElement>('porchBook'),
      form = book.querySelector('form')!,
      field = form.querySelector('input')!,
      list = form.querySelector('div')!;
    const mine = builder.mine(home);
    field.hidden = form.querySelector('button')!.hidden = mine;
    field.value = '';
    list.replaceChildren();
    if (!home.notes?.length) list.textContent = 'No notes yet.';
    for (const note of [...(home.notes ?? [])].reverse()) {
      const line = document.createElement('p');
      line.textContent = note.name + ' · ' + note.text;
      list.append(line);
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!mine && (e.submitter as HTMLButtonElement)?.value === 'sign') {
        const text = cleanLine(field.value, 80);
        if (!text) return;
        net.play({ type: 'porch', home: home.id, text });
        audio.cue('card');
      }
      closeAnyModal(book);
    };
    book.oncancel = (e) => {
      e.preventDefault();
      closeAnyModal(book);
    };
    openModal(book);
    if (!mine) field.focus();
  }
  function takeMug() {
    if (cabin.carrying) return toast('Your hands are full. Share your treat first.');
    cabin.takeCocoa();
    toast('Take the mug to someone by the fire.', 3200);
    audio.cue('cup');
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function frameRide(boarding: boolean) {
    if (manualOrbit || fixedCamera || reduceMotion.matches) return;
    const narrow = camera.aspect < 1;
    const slide = playground.current?.kind === 'slide';
    const r = slide ? 11 : playground.current?.kind === 'reindeer' ? 6.2 : 9;
    setOrbit(
      boarding ? r * (narrow ? 1.36 : 1) : 13.8,
      boarding ? 1.22 : 1.346,
      orbit.getAzimuthalAngle(),
      narrow ? 60 : 45,
      true,
    );
  }
  function leaveRide(landed = false) {
    playground.leave(localActor, landed);
    pumpUntil = 0;
    frameRide(false);
  }
  function playPrompt() {
    if (cafe.active) return;
    if (cafe.near(localActor.root.position) && canPlaySnow() && !jumping)
      return { label: 'Enter nestcafe', run: cafe.enter };
    const adventure=range.prompt();
    if(adventure)return adventure;
    if (playground.current) return { label: 'Get off', run: () => leaveRide() };
    if (swing >= 0) return { label: 'Stand up', run: leaveSwing };
    if (valley.seats[seatedId]?.zone === 'bonfire') {
      return {
        label: roasting ? 'Eat marshmallow' : 'Roast marshmallow',
        run: () => {
          if (roasting) {
            localActor.setSpeechBubble(
              roasting >= 6.2 ? 'Crunch…' : roasting >= 4 ? 'Perfect!' : 'Fluffy!',
              2,
            );
            roasting = 0;
          } else {
            roasting = 0.001;
            warming = cheering = waving = 0;
            audio.cue('woodStep');
          }
        },
      };
    }
    if (inside() || builder.active || seatedId >= 0 || encounter || angel || launch) return;
    const p = localActor.root.position;
    const door = builder.porchUse(p);
    if (door)
      return {
        label: door.book ? 'Porch guestbook' : 'Ring doorbell',
        run: () => {
          if (door.book) guestbook(door.record);
          else net.play({ type: 'porch', home: door.record.id });
        },
      };
    if (Math.hypot(p.x - 26, p.z - 28.25) < 1.44)
      return cabin.snack() ?? { label: 'Take hot cocoa', run: takeMug };
    const ride = playground.nearby(p, remoteAvatars);
    if (ride)
      return {
        label: ride.label,
        run: () => {
          input.release();
          velocity.set(0, 0);
          waving = cheering = warming = wishingAnim = angelHold = 0;
          framing = departure = 0;
          playground.enter(ride, p);
          frameRide(true);
          if (ride.kind !== 'slide') {
            const action =
              ride.kind === 'carousel'
                ? 'spin faster'
                : ride.kind === 'trampoline'
                  ? 'bounce higher'
                  : 'rock higher';
            toast((coarse.matches ? 'Tap jump to ' : 'W or Space to ') + action, 2200);
          }
        },
      };
    const index = Math.round((p.x - 25.5) / 2.12 + 1.5);
    if (index < 0 || index > 3 || Math.abs(p.z - swingZ) > 3.48) return;
    const rider = [...remoteAvatars.values()].find((v) => v.target.swing === index);
    if (rider && p.z > swingZ + 0.35)
      return {
        label: 'Push ' + rider.displayName,
        run: () => net.play({ type: 'swing', index, push: true }),
      };
    if (!rider && Math.hypot(p.x - swingX(index), p.z - swingZ) < 2.13)
      return {
        label: 'Sit on swing',
        run: () => {
          if (net.connected) net.play({ type: 'swing', index });
          else handleSwing({ type: 'swing', index });
        },
      };
  }
  function toggleEye() {
    if ((!inside() && !builder.room) || builder.active) return;
    takeCamera();
    offset
      .subVectors(camera.position, orbit.target)
      .setLength(orbit.getDistance() <= 0.85 ? 3.25 : 0.7);
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
  }
  el('eyeView').onclick = toggleEye;
  const input = controls({
    view: toggleEye,
    bonk,
    card: toggleCard,
    chat() {
      if (venues?.active || builder.active || photographing) return;
      input.release();
      chat.hidden = false;
      chat.focus();
      net.play({ type: 'typing', active: true });
    },
    cafeChoice(n) { if (cafe.active) cafe.press(n) },
    jump() {
      if (shopsView.active) return triggerInteract();
      if (cabin.resting) return cabin.leave(localActor);
      if (cafe.active) return cafe.press();
      if (games.active) return games.active.kind === 'piggyback' ? games.cancel() : games.press();
      if(range.locked)return range.jump();
      if (playground.current) {
        pumpUntil = time + 0.85;
        return;
      }
      if (swing >= 0) {
        const b = swings.bays[swing];
        if (
          (input.held('ShiftLeft') || input.held('ShiftRight') || time - lastPump < 0.34) &&
          Math.abs(b.a) + Math.abs(b.v) > 0.85
        ) {
          launch = {
            height: localActor.root.position.y - groundAtSwing,
            vy: 3.74 + Math.cos(b.a) * 0.95,
            vz: Math.sign(-b.v || -1) * 5.4,
          };
          leaveSwing();
        } else {
          lastPump = time;
          pumpUntil = time + 0.58;
        }
        return;
      }
      if (angel) return;
      if (
        isOnFrozenPond(localActor.root.position.x, localActor.root.position.z) &&
        velocity.length() > 2.55 &&
        !spin
      ) {
        spin = 0.001;
        audio.cue('chat');
        net.sendEvent('spin', localActor.root.position);
        return;
      }
      stopPair();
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
    },
    wave() {
      if (games.active || cafe.active || shopsView.active) return;
      if (jumping || encounter || taskMotion || swing >= 0 || playground.current || angel) return;
      input.release();
      velocity.set(0, 0);
      waving = 1.65;
      cheering = warming = 0;
      if (seatedId < 0) yaw = orbit.getAzimuthalAngle();
      flash('wave');
      audio.cue('wave');
      const p = localActor.root.position;
      net.sendEvent('wave', { x: p.x, y: p.y, z: p.z });
      const friend = nearbyPlayers()[0];
      if (friend) net.sendSocial({ phase: 'offer', kind: 'wave', to: friend.id });
    },
    interact: triggerInteract,
    alternate: () => {
      if (shopsView.active) return shopsView.leave();
      const alternate = el('alternateAction');
      if (!alternate.hidden) alternate.click();
    },
    snowball: () => throwSnow(),
    hug: () => personAction('hug'),
    special: () => personAction('five'),
    playTogether: games.shortcut,
    dance: () => personAction('dance'),
    twirl: () => personAction('twirl'),
    warmOrCheer() {
      if (games.active || cafe.active || shopsView.active) return;
      if (jumping || encounter || taskMotion || swing >= 0 || playground.current || angel) return;
      velocity.set(0, 0);
      const p = localActor.root.position;
      if (
        !inside() &&
        !builder.room &&
        !nearTrail(p.x, p.z, 1.16) &&
        !isOnFrozenPond(p.x, p.z) &&
        seatedId < 0 &&
        Math.hypot(p.x - 26, p.z - 25) > 7
      ) {
        angelHold = 0.001;
        return;
      }
      input.release();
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
      } else {
        cheering = 1.55;
        waving = warming = 0;
        audio.cue('cheer');
        yard.burst(p.x, p.y + 1.5, p.z, 28);
        net.sendEvent('cheer', { x: p.x, y: p.y, z: p.z });
      }
    },
    lantern() {
      flash('lanternBtn');
      triggerLanternRelease();
    },
    pause() {
      if (photographing) return toggleCard();
      if (shopsView.active) return shopsView.leave();
      if (cafe.active) return cafe.stop();
      if (games.menuOpen) return games.menu(false);
      if (games.active) return games.cancel();
      if(range.busy)return range.exit();
      if (pair) return stopPair();
      if (menu().open) closeAnyModal(menu());
      else if (!document.querySelector('dialog[open]')) {
        updateGuideName();
        el('goal').textContent = coarse.matches ? 'Stick to move · Drag to look' : 'WASD to move · Drag to look';
        el('soundLabel').textContent = audio.isMuted() ? 'Muted' : 'Sound on';
        el('tips').removeAttribute('open');
        openModal(menu());
      }
    },
    sound() {
      audio.setMuted(!audio.isMuted());
      el('soundLabel').textContent = audio.isMuted() ? 'Sound off' : 'Sound on';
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
      cameraAngle.phi = clamp(cameraAngle.phi + y, orbit.minPolarAngle, orbit.maxPolarAngle);
      camera.position.copy(orbit.target).add(offset.setFromSpherical(cameraAngle));
    },
  });

  el('interactBtn').onclick = triggerInteract;
  el('alternateAction').onclick = () => {
    if (jumping || taskMotion || snow.partner) return;
    const opt = findNearbyInteract();
    if (opt?.alt) {
      working();
      opt.alt.run();
    } else kickTree();
  };
  el('npcWaveBtn').onclick = () => personAction('wave');
  el('npcHugBtn').onclick = () => personAction('hug');
  el('npcSpecialBtn').onclick = () => personAction('five');
  el('playerDance').onclick = () => personAction('dance');
  el('playerTwirl').onclick = () => personAction('twirl');
  function leaveGuide() {
    closeAnyModal(menu());
    if (builder.active) setBuildMode(false);
  }
  el('wishBtn').onclick = () => {
    leaveGuide();
    void openWishingModal();
  };
  el('guideFriends').onclick = () => {
    leaveGuide();
    toggleQuestJournal();
  };
  el('guidePark').onclick = () => {
    leaveGuide();
    followTrail();
    if (inside()) toast('Step outside to follow the trail.');
  };
  el('guideFir').onclick = () => {
    leaveGuide();
    if (inside()) {
      toast('Step outside to find a red-banded fir.');
      return;
    }
    const p = localActor.root.position;
    const tree = builder.grove.nearest(p.x, p.z);
    if (!tree) return toast('The firs are growing back.');
    route = 'wood';
    mutedTrail = false;
  };
  const more = el('moreActions'),
    extras = el('extraActions');
  function setExtraActions(open: boolean) {
    extras.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
  }
  more.onclick = () => setExtraActions(extras.hidden);
  extras.onclick = () => setExtraActions(false);
  document.addEventListener('pointerdown', (event) => {
    if (!extras.hidden && event.target instanceof Element && !event.target.closest('.buttons'))
      setExtraActions(false);
  });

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
  let venues:
    Awaited<ReturnType<typeof import('./games/district').createActivityVenues>> | undefined;
  let cup: ReturnType<typeof import('./cup').openCup> | undefined;
  let openingCup = false;
  const cupButton = el('cupBtn');
  cupButton.toggleAttribute('data-festival', festival() && !hudHidden);
  cupButton.onclick = () => void enterCup();
  window.addEventListener('keydown', (e) => {
    if (
      e.code !== 'KeyO' ||
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      venues?.active ||
      document.querySelector('dialog[open]')
    )
      return;
    void enterCup();
  });
  async function enterCup(initial?: 'rush' | 'hockey') {
    if (cup || openingCup || enteringVenue || document.querySelector('dialog[open]')) return;
    if (
      !venues?.active &&
      (games.active ||
        cafe.active ||
        builder.active ||
        range.busy ||
        photographing ||
        fireworks.watching ||
        shopsView.active ||
        builder.room)
    ) {
      toast('Finish this activity to enter Northstar.');
      return;
    }
    openingCup = true;
    try {
      const { openCup } = await import('./cup');
      if (
        document.querySelector('dialog[open]') ||
        enteringVenue ||
        (venues?.active && !venues.canOpenCup)
      )
        return;
      input.release();
      velocity.set(0, 0);
      stopPair();
      snow.cancel();
      orbit.enabled = false;
      if (venues?.active) venues.suspend();
      else {
        const { x, y, z } = localActor.root.position;
        net.sendState(
          {
            x,
            y,
            z,
            yaw: localActor.root.rotation.y,
            vx: 0,
            vz: 0,
            action: 'idle',
            seat: seatedId,
            inside: inside(),
            room: playerRoom(),
            busy: true,
          },
          undefined,
          true,
        );
      }
      cupButton.removeAttribute('data-festival');
      cup = openCup(
        {
          stage, worldCtx,
          net,
          audio,
          grant(n) {
            builder.spendAndRefund({ timber: n }, true);
            remember('Ananya', 'You finished a match on Northstar ice.');
          },
          exit(next) {
            cup = undefined;
            input.release();
            orbit.enabled = !venues?.active;
            if (next === 'fireworks') {
              if (venues?.active) venues.exitToVillage();
              travel('overlook');
              const seat = valley.seats.find(
                (s) =>
                  s.zone === 'overlook' &&
                  ![...remoteAvatars.values()].some((v) => v.target.seat === s.id),
              );
              if (seat) {
                seatedId = seat.id;
                yaw = seat.yaw;
                localActor.step(0, seat.x, seat.z, yaw, 0, true);
                fireworks.start(reader.wishes, reduce.matches, seat);
                framing = 1;
                focusBias.set(0, 0.52, -6.45);
                setOrbit(15.6, 1.306, 0, camera.aspect < 1 ? 63 : 49, true);
              } else toast('The bench is full. Enjoy the show from here.');
            } else if (next) {
              if (venues?.active) venues.switchSport(next);
              else void enterCottageActivity(next);
            }
          },
        },
        initial,
      );
    } catch (error) {
      orbit.enabled = !venues?.active;
      console.error(error);
      toast('Could not open the Cup. Try again.');
    } finally {
      openingCup = false;
    }
  }
  let enteringVenue = false;
  let doorCooldown = 0;
  async function enterCottageActivity(activity: CottageActivity) {
    if (cup || enteringVenue || venues?.active) return;
    resetPlay();
    stopPair();
    snow.cancel();
    if (builder.active) setBuildMode(false);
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
        friends.swing,
        (exitedSport) => {
          hud.hidden = hudHidden;
          orbit.enabled = true;
          input.release();
          velocity.set(0, 0);
          doorCooldown = 1.6;
          const door = cottage.cottageDoors.find((d) => d.activity === exitedSport);
          if (door) {
            yaw = door.outYaw;
            localActor.step(0, door.porchX, door.porchZ, yaw, 0, true);
            focusBias.set(0, 1.55, 0);
            framing = 0;
            manualOrbit = false;
            setOrbit(13.2, 1.32, door.outYaw, camera.aspect < 1 ? 60 : 45, false);
          }
          canvas.animate([{ opacity: 0.25 }, { opacity: 1 }], {
            duration: 420,
            easing: 'ease-out',
          });
          snapBoom = true;
        },
        (count) => {
          builder.spendAndRefund({ timber: count }, true);
          remember('Ananya', 'You finished a round at Games Park.');
        },
        () => void enterCup(),
      );
      input.release();
      if (document.querySelector('dialog[open]')) return;
      canvas.animate([{ opacity: 0.28 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
      venues.enter(activity, localActor.id);
      orbit.enabled = false;
      hud.hidden = true;
    } catch (error) {
      console.error(error);
      toast('Could not step inside right now. Try again.');
    } finally {
      enteringVenue = false;
    }
  }
  // -------------------------------------------------------------------------
  // Open-World Crafting, Decorating & Named Village House Builder
  // -------------------------------------------------------------------------
  let buildCategory: BuildCategory = 'houses';
  let saving = false,
    locked = false,
    paint = HOUSE_ACCENTS[0].hex;
  let plotTarget: { x: number; z: number } | undefined;
  let route: 'friend' | 'wood' | 'park' | 'home' | 'plot' | null = null,
    leg = 0;
  const routeHint = el('routeHint');
  const trail = buildTrail(builder.group);
  let mutedTrail = false;
  function atPlot() {
    const p = localActor.root.position;
    return !!plotTarget && Math.hypot(plotTarget.x - p.x, plotTarget.z - p.z) <= 9.7;
  }
  function findPlot() {
    const lot = builder.findClearing();
    if (!lot) return false;
    if (builder.active) setBuildMode(false);
    plotTarget = { x: lot.x, z: lot.z };
    route = 'plot';
    return true;
  }
  routeHint.onclick = () => {
    if (route === 'wood' || route === 'plot') mutedTrail = true;
    route = null;
    routeHint.hidden = true;
  };
  el('showTrail').onclick = followTrail;
  function goToMeadow() {
    travel('homes');
    const p = localActor.root.position;
    builder.update(0, time, p, false);
    if (builder.owned()) return;
    if (builder.meadowCount === lots.length) {
      toast('All plots are taken in Pine Meadow.');
      return;
    }
    if (!builder.canAfford('house_custom')) {
      route = 'wood';
      toast('Chop a marked fir');
    } else if (!findPlot()) toast('No open plots');
    else if (plotTarget && !atPlot()) {
      travel('homes', plotTarget);
      route = 'plot';
    }
  }
  function browsePlots() {
    if (saving) return;
    const before = builder.getGhostState();
    const next = builder.findClearing(before);
    if (!next || (next.x === before.x && next.z === before.z)) {
      toast('No other open plots');
      return;
    }
    travel('homes', next);
    builder.update(0, time, localActor.root.position, false);
    plotTarget = next;
    if (!builder.owned()) route = 'plot';
    setBuildMode(true);
    builder.previewAt(next.x, next.z);
    builder.rotate(before.yaw - builder.getGhostState().yaw);
    locked = true;
    updateBuildHint();
  }
  function followTrail() {
    closeAnyModal(mapModal());
    if (builder.active) setBuildMode(false);
    const p = localActor.root.position;
    leg = summitPath.reduce(
      (best, [x, z], i) =>
        Math.hypot(x - p.x, z - p.z) <
        Math.hypot(summitPath[best][0] - p.x, summitPath[best][1] - p.z)
          ? i
          : best,
      0,
    );
    route = 'park';
  }
  function guide() {
    framedTarget = undefined;
    trail.hide();
    const p = localActor.root.position;
    const home = builder.owned();
    if (route === 'plot' && home) route = null;
    if (route === 'plot' && !builder.active && !builder.canAfford('house_custom')) route = 'wood';
    const quiet =
      !!shopsView.active ||
      builder.active ||
      inside() ||
      !!builder.room ||
      builder.grove.busy ||
      !!encounter ||
      !!snow.partner ||
      !!taskMotion ||
      seatedId >= 0 ||
      hudHidden ||
      !!document.querySelector('dialog[open]');
    routeHint.hidden = !route || quiet;
    if (quiet || !route) return;
    const who = remoteAvatars.get(followId);
    const target =
      route === 'friend'
        ? who && friendGoal(who)
        : route === 'plot'
          ? plotTarget
          : route === 'home' && home
            ? builder.porch(home)
            : route === 'wood'
              ? builder.grove.nearest(p.x, p.z)?.pos
              : route === 'park'
                ? { x: summitPath[leg][0], z: summitPath[leg][1] }
                : builder.owned();
    if (!target) {
      routeHint.hidden = true;
      route = null;
      return;
    }
    // Steer a first-time builder around West Lane and through the gate.
    // A direct line from the lodge would run into the archery cottage.
    let aimPoint = target;
    if (route === 'plot' && p.x > -44 && p.x < 10 && p.z > -13 && p.z < 24) {
      const turn = meadowApproach.find(([x]) => p.x > x + 0.8);
      if (turn) aimPoint = { x: turn[0], z: turn[1] };
    }
    const dx = aimPoint.x - p.x,
      dz = aimPoint.z - p.z,
      d = Math.hypot(dx, dz);
    if (route !== 'park' && route !== 'friend') {
      if (route === 'plot' || (route === 'wood' && stage.camera.aspect < 0.9))
        framedTarget = target;
      trail.show(route, target, p, time, false, aimPoint);
      if (route === 'wood' && d < 2.45) {
        routeHint.hidden = true;
        return;
      }
    }
    if (route !== 'plot' && d < (route === 'home' ? 1.5 : 2.22)) {
      if (route === 'park' && leg < summitPath.length - 1) {
        leg++;
        return;
      }
      trail.hide();
      if (route === 'park') {
        audio.cue('bell');
        toast('Games Park');
      }
      route = null;
      return;
    }
    const a = Math.atan2(dx, -dz) + orbit.getAzimuthalAngle();
    routeHint.querySelector('span')!.style.transform = 'rotate(' + a + 'rad)';
    // Point to the next bend but show the distance to the actual destination.
    let remaining = d + Math.hypot(aimPoint.x - target.x, aimPoint.z - target.z);
    if (route === 'park') {
      for (let i = leg + 1; i < summitPath.length; i++) {
        const [x, z] = summitPath[i - 1];
        remaining += Math.hypot(summitPath[i][0] - x, summitPath[i][1] - z);
      }
    }
    const label =
      (route === 'friend'
        ? who?.displayName
        : route === 'wood'
          ? 'Fir tree'
          : route === 'park'
            ? 'Games Park'
            : route === 'plot'
              ? 'Homes ' + (lotAt(target.x, target.z)?.name ?? '')
              : 'Home') +
      '  ·  ' +
      Math.round(remaining) +
      ' m';
    if (routeHint.querySelector('b')!.textContent !== label)
      routeHint.querySelector('b')!.textContent = label;
  }
  const houseName = el<HTMLInputElement>('houseNameInput'),
    author = el<HTMLInputElement>('houseBuilderInput');
  const recycle = el<HTMLDialogElement>('recycleModal');
  const tools = el('buildItems');
  const roomEditor = createRoomEditor(
    builder,
    net,
    renderer,
    stage.camera,
    () => setBuildMode(false),
    () => audio.cue('craft'),
  );
  function decorate(home: BuildRecord, index?: number, outside = false) {
    if (saving) return;
    input.release();
    velocity.set(0, 0);
    locked = true;
    roomEditor.open(home, index, outside);
  }
  function chooseAccent(hex: string) {
    paint = hex;
    el('houseAccentRow').replaceChildren();
    for (const acc of HOUSE_ACCENTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wish-gem' + (paint === acc.hex ? ' active' : '');
      btn.style.setProperty('--c', acc.hex);
      btn.title = acc.name;
      btn.setAttribute('aria-label', acc.name);
      btn.setAttribute('aria-pressed', String(paint === acc.hex));
      btn.onclick = () => chooseAccent(acc.hex);
      el('houseAccentRow').append(btn);
    }
  }
  function action(label: string, fn: () => void, cost?: string) {
    const btn = document.createElement('button');
    btn.className = 'build-card';
    btn.onclick = fn;
    btn.type = 'button';
    const name = document.createElement('span');
    name.className = 'build-card-name';
    name.textContent = label;
    btn.append(name);
    if (cost) {
      const sub = document.createElement('span');
      sub.className = 'build-card-cost';
      sub.textContent = cost;
      btn.append(sub);
    }
    tools.append(btn);
    return btn;
  }
  function pickKind(kind: string) {
    builder.selectKind(kind);
    locked = false;
    const p = localActor.root.position;
    builder.updateGhostFromPlayer(p.x, p.z, yaw);
    if (getSpec(kind).isHouse && !builder.getGhostState().valid) locked = builder.suggest();
    renderBuildDock();
  }
  function edit(selection: Pick) {
    if (!builder.mine(selection.record)) {
      toast('You can only edit your own creations.');
      return;
    }
    const { record: r, index } = selection;
    if (index !== undefined) return decorate(r, index);
    const item = r;
    buildCategory = getSpec(item.kind).category;
    builder.selectKind(item.kind, selection);
    locked = true;
    renderBuildDock();
  }
  function myHome() {
    const r = builder.owned();
    if (!r) return;
    buildCategory = 'houses';
    edit({ record: r });
  }
  function tab(cat: BuildCategory) {
    buildCategory = cat;
    if (cat === 'houses' && builder.owned()) {
      myHome();
      return;
    }
    pickKind(BUILD_CATALOG.find((c) => c.category === cat)!.kind);
  }
  const design = createPlanEditor(openModal, closeAnyModal, () => audio.cue('woodStep'));
  function drawPlan(existing?: BuildRecord) {
    if (saving) return;
    design(existing, builder.draft, builder.inventory.timber, (layout) => {
      if (existing) {
        if (builder.getRecord(existing.id) !== existing) {
          toast('Home changed. Reopen your layout.');
          return;
        }
        const { id, kind, x, z, yaw, label, builderName, accent } = existing;
        const credit = existing.layout ? timber(existing.layout) : getSpec(kind).cost.timber!;
        void save(
          { kind, x, z, yaw, label, builderName, accent, layout, replaceId: id },
          credit - timber(layout),
          'Layout updated',
        );
      } else {
        builder.setDraft(layout);
        const previous = builder.getGhostState();
        builder.selectKind('house_custom');
        builder.rotate(previous.yaw);
        const st = builder.getGhostState();
        locked =
          st.valid ||
          (route === 'plot' && atPlot() && st.reason === 'Step clear of the preview') ||
          builder.suggest();
        renderBuildDock();
      }
    });
  }
  function renderBuildDock() {
    if (!builder.active) return;
    const resources = el('buildResources');
    resources.textContent = String(builder.inventory.timber);
    resources.parentElement!.title = builder.inventory.timber + ' timber';
    resources.setAttribute('aria-label', resources.parentElement!.title);
    const editPick = builder.editing,
      spec = getSpec(builder.selectedKind);
    const selecting = builder.removeMode;
    el('buildRemoveBtn').hidden = !builder.placedCount;
    el('buildRemoveBtn').classList.toggle('active', selecting);
    el('buildRemoveBtn').textContent = selecting ? 'Cancel' : 'Edit';
    const houseTab = document.querySelector<HTMLButtonElement>('[data-bcat="houses"]')!;
    houseTab.textContent = builder.owned() ? 'My home' : 'Houses';
    const newHouse = !!spec.isHouse && !editPick;
    el('buildPlaceBtn').hidden = el('buildRotateBtn').hidden =
      selecting || (newHouse && !builder.draft);
    el('buildPlaceBtn').textContent = editPick ? 'Move' : spec.isHouse ? 'Build' : 'Craft';
    el('findPlot').hidden =
      selecting ||
      !spec.isHouse ||
      (!editPick && (!builder.draft || !builder.canAfford('house_custom')));
    el('findPlot').textContent = editPick ? 'Next plot' : 'Find plot';
    el('buildGatherBtn').hidden = !!editPick || !el('findPlot').hidden;
    tools.replaceChildren();
    tools.classList.toggle('home-tools', !!editPick && !!spec.isHouse);
    document
      .querySelectorAll<HTMLButtonElement>('.build-tab')
      .forEach((btn) =>
        btn.setAttribute('aria-pressed', String(!selecting && btn.dataset.bcat === buildCategory)),
      );
    if (selecting) {
      if (builder.owned()) action(builder.owned()!.label || 'My home', myHome, 'Edit home');
      builder
        .owned()
        ?.room?.forEach((item, index) =>
          action(getSpec(item.kind).name, () => edit({ record: builder.owned()!, index }), 'Room'),
        );
    } else if (editPick) {
      const r = editPick.record;
      if (spec.isHouse) {
        action('Decorate', () => decorate(r)).classList.add('selected');
        action('Outside', () => decorate(r, undefined, true)).id = 'decorateOutside';
        action('Name & paint', () => openHouse(true));
        action('Find home', () => {
          setBuildMode(false);
          route = 'home';
        });
        action('Layout', () => drawPlan(r));
      }
      action(
        'Recycle',
        () => {
          const n = editPick.index === undefined ? costOf(r).timber : spec.cost.timber;
          el('recycleText').textContent =
            (spec.isHouse ? 'The house and all its furniture' : 'This item') +
            ' will be removed. You’ll get ' +
            n +
            ' timber back.';
          openModal(recycle);
        },
        '+' + (editPick.index === undefined ? costOf(r).timber : spec.cost.timber) + ' timber',
      ).classList.add('reclaim');
      if (!spec.isHouse)
        action('Cancel', () => {
          builder.setRemoveMode(true);
          renderBuildDock();
        });
    } else if (spec.isHouse) {
      const plan = builder.draft;
      const btn = action(
        plan ? 'Edit layout' : 'Draw layout',
        () => drawPlan(),
        plan ? timber(plan) + ' timber' : undefined,
      );
      btn.id = 'designHouse';
      if (plan || builder.inventory.timber) btn.classList.add('selected');
      if (!inMeadow(localActor.root.position.x, localActor.root.position.z)) {
        if (el('findPlot').hidden) action('Homes', goToMeadow);
      } else if (plan) action('Next plot', browsePlots);
    } else {
      const home = builder.owned();
      if (buildCategory === 'furniture' && home)
        action('Decorate home', () => decorate(home), 'Open room').classList.add('selected');
      for (const item of BUILD_CATALOG.filter((c) => c.category === buildCategory)) {
        const card = action(item.name, () => pickKind(item.kind), formatCost(item.cost));
        card.classList.toggle('selected', spec.kind === item.kind);
        card.classList.toggle('locked', !builder.canAfford(item.kind));
      }
    }
    updateBuildHint();
  }
  function updateBuildHint() {
    if (!builder.active || builder.decorating) return;
    const st = builder.getGhostState(),
      editPick = builder.editing;
    const hint = el('buildStatusHint'),
      spec = getSpec(builder.selectedKind);
    const noPlan = spec.isHouse && !editPick && !builder.draft;
    const short = !editPick && !builder.canAfford(spec.kind);
    const unchangedHouse =
      spec.isHouse &&
      editPick &&
      st.x === editPick.record.x &&
      st.z === editPick.record.z &&
      st.yaw === editPick.record.yaw;
    const label = saving
      ? 'Saving…'
      : builder.removeMode
        ? 'Choose an item to edit'
        : noPlan
          ? short
            ? 'One fir gives ' + timberPerFir + ' timber'
            : ''
          : short
            ? 'Need ' + (builder.price(spec.kind) - builder.inventory.timber) + ' more timber'
            : unchangedHouse
              ? 'Choose Decorate to arrange your room'
              : st.reason || (spec.isHouse && !editPick ? (lotAt(st.x, st.z)?.name ?? '') : '');
    hint.hidden = !label;
    const first = !!spec.isHouse && !editPick && !builder.removeMode && !saving;
    el('buildGatherBtn').classList.toggle('suggested', first && short);
    el('designHouse')?.classList.toggle('suggested', !!(first && noPlan && !short));
    el('buildPlaceBtn').classList.toggle('suggested', !!(first && !noPlan && !short && st.valid));
    if (hint.textContent !== label) hint.textContent = label;
    hint.classList.toggle(
      'bad',
      !unchangedHouse && !noPlan && !builder.removeMode && !saving && (short || !st.valid),
    );
    el<HTMLButtonElement>('buildPlaceBtn').disabled =
      !!unchangedHouse || !!noPlan || saving || short || !st.valid;
  }
  function setBuildMode(next: boolean) {
    if (
      next &&
      (shopsView.active || cafe.active || games.active || swing >= 0 ||
        range.busy || playground.current ||
        angel ||
        photographing ||
        inside() ||
        builder.grove.busy ||
        taskMotion ||
        encounter ||
        jumping ||
        seatedId >= 0)
    ) {
      toast('Finish your action and step outside to build.');
      return;
    }
    if (!next && builder.decorating) {
      if (!roomEditor.close()) return;
      localActor.shade.visible = localActor.penumbra.visible = true;
    }
    builder.setActive(next);
    el('hud').classList.toggle('building', next);
    el('buildBtn').setAttribute('aria-pressed', String(next));
    el('buildBtn').classList.toggle('active', next);
    el('buildDock').hidden = !next;
    if (next) {
      setExtraActions(false);
      const lot =
        route === 'plot' && atPlot() && !builder.owned() && !builder.room ? plotTarget : undefined;
      if (route !== 'plot') route = null;
      if (builder.room && builder.mine(builder.room)) return decorate(builder.room);
      tab(builder.room ? 'furniture' : 'houses');
      if (lot) {
        builder.previewAt(lot.x, lot.z);
        locked = true;
        updateBuildHint();
      }
    }
  }
  type Payload = Parameters<typeof net.placeBuild>[0];
  let houseDraft: Payload | undefined;
  function openHouse(renaming: boolean) {
    const r = builder.editing?.record,
      st = builder.getGhostState();
    if (renaming && !r) return;
    houseDraft =
      renaming && r
        ? { kind: r.kind, x: r.x, z: r.z, yaw: r.yaw, replaceId: r.id }
        : { kind: builder.selectedKind, layout: builder.draft, x: st.x, z: st.z, yaw: st.yaw };
    houseName.value = r?.label ?? '';
    author.value = r?.builderName ?? net.getSession().displayName;
    el('houseError').textContent = '';
    el('houseModalTitle').textContent = r ? 'Edit your home' : 'Name your home';
    el('houseSubmitBtn').textContent = r
      ? 'Save changes'
      : 'Build · ' + builder.price(builder.selectedKind) + ' timber';
    chooseAccent(r?.accent ?? HOUSE_ACCENTS[0].hex);
    openModal(houseModal());
  }
  async function save(payload: Payload, delta: number, msg: string) {
    if (saving || builder.inventory.timber + delta < 0) return;
    saving = true;
    updateBuildHint();
    try {
      const res = await net.placeBuild(payload);
      if (!res.ok) {
        if (houseModal().open) el('houseError').textContent = res.message;
        else toast(res.message);
        return;
      }
      closeAnyModal(houseModal());
      builder.spendAndRefund({ timber: Math.abs(delta) }, delta > 0);
      builder.addRecord(res.build, !payload.replaceId);
      audio.cue('craft');
      yard.burst(payload.x, terrainHeightAt(payload.x, payload.z) + 1, payload.z, 23);
      toast(msg);
      if (!payload.replaceId && getSpec(payload.kind).isHouse) {
        builder.setDraft();
        mutedTrail = true;
        plotTarget = undefined;
        route = 'home';
      }
      if (getSpec(payload.kind).isHouse && payload.room === undefined) setBuildMode(false);
      else if (builder.active) tab(buildCategory);
    } finally {
      saving = false;
      renderBuildDock();
    }
  }
  async function confirmPlaceAtGhost() {
    if (saving || builder.removeMode || !builder.active) return;
    const spec = getSpec(builder.selectedKind),
      e = builder.editing;
    if (spec.isHouse && !e && !builder.draft) {
      drawPlan();
      return;
    }
    const st = builder.getGhostState();
    if (!st.valid || (!e && !builder.canAfford(spec.kind))) {
      updateBuildHint();
      return;
    }
    if (spec.isHouse && !e) {
      openHouse(false);
      return;
    }
    const delta = e ? 0 : -spec.cost.timber!;
    if (st.roomId) {
      const r = builder.getRecord(st.roomId)!;
      const room = [...(r.room ?? [])];
      room[e?.index ?? room.length] = { kind: spec.kind, x: st.u, z: st.v, yaw: st.yaw - r.yaw };
      await save(
        { ...r, room, replaceId: r.id },
        delta,
        e ? 'Furniture moved' : 'Added to your room',
      );
    } else
      await save(
        {
          kind: spec.kind,
          x: st.x,
          z: st.z,
          yaw: st.yaw,
          replaceId: e?.record.id,
          label: e?.record.label,
          builderName: e?.record.builderName,
          accent: e?.record.accent,
        },
        delta,
        e ? 'Moved ' + spec.name : 'Crafted ' + spec.name,
      );
  }
  el('buildBtn').onclick = () => setBuildMode(!builder.active);
  el('buildCloseBtn').onclick = () => setBuildMode(false);
  el('buildRotateBtn').onclick = () => {
    builder.rotate(Math.PI / 12);
    updateBuildHint();
  };
  el('buildRemoveBtn').onclick = () => {
    if (builder.removeMode) tab(buildCategory);
    else {
      builder.setRemoveMode(true);
      renderBuildDock();
    }
  };
  el('buildPlaceBtn').onclick = () => void confirmPlaceAtGhost();
  el('findPlot').onclick = () => {
    if (builder.editing) browsePlots();
    else goToMeadow();
  };
  el('buildGatherBtn').onclick = () => {
    setBuildMode(false);
    const p = localActor.root.position,
      tree = builder.grove.nearest(p.x, p.z);
    if (!tree) {
      toast('The firs are growing back.');
      return;
    }
    mutedTrail = false;
    route = 'wood';
    if (tree.d < 2.4) startChop(tree.id);
  };
  document
    .querySelectorAll<HTMLButtonElement>('.build-tab')
    .forEach((btn) => (btn.onclick = () => tab(btn.dataset.bcat as BuildCategory)));
  el('keepBuild').onclick = () => closeAnyModal(recycle);
  recycle.oncancel = (e) => {
    e.preventDefault();
    closeAnyModal(recycle);
  };
  el('recycleBuild').onclick = async () => {
    if (saving) return;
    closeAnyModal(recycle);
    const e = builder.editing;
    if (!e) return;
    const r = e.record;
    if (e.index !== undefined) {
      const room = [...(r.room ?? [])],
        item = room.splice(e.index, 1)[0];
      return save(
        { ...r, replaceId: r.id, room },
        getSpec(item.kind).cost.timber!,
        'Recycled furniture',
      );
    }
    saving = true;
    try {
      const res = await net.removeBuild(r.id);
      if (!res.ok) {
        toast(res.message ?? 'Could not recycle.');
        return;
      }
      builder.removeRecord(r.id);
      builder.spendAndRefund(costOf(r), true);
      audio.cue('craft');
      setBuildMode(false);
      toast('Recycled · +' + costOf(r).timber + ' timber');
    } finally {
      saving = false;
    }
  };
  el('closeHouseModal').onclick = () => closeAnyModal(houseModal());
  houseModal().oncancel = (e) => {
    e.preventDefault();
    closeAnyModal(houseModal());
  };
  el<HTMLFormElement>('houseForm').onsubmit = (e) => {
    e.preventDefault();
    if (!houseDraft) return;
    const label = houseName.value.replace(/[<>]/g, '').trim(),
      builderName = author.value.replace(/[<>]/g, '').trim();
    if (label.length < 2 || !builderName) {
      el('houseError').textContent = 'Add a house name and builder name.';
      return;
    }
    void save(
      { ...houseDraft, label, builderName, accent: paint },
      houseDraft.replaceId ? 0 : -builder.price(houseDraft.kind),
      houseDraft.replaceId ? 'Home updated' : 'Welcome to ' + label + '!',
    );
  };
  function startChop(id: number) {
    if (builder.grove.busy || jumping || taskMotion || encounter || playground.current) return;
    input.release();
    velocity.set(0, 0);
    builder.grove.begin(id, localActor);
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        venues?.active
      )
        return;
      if (document.querySelector('dialog[open]')) return;
      if (e.code === 'KeyB' && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setBuildMode(!builder.active);
        return;
      }
      if (!builder.active) return;
      if (e.code === 'KeyQ') {
        e.preventDefault();
        e.stopImmediatePropagation();
        builder.rotate(-Math.PI / 12);
        updateBuildHint();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        e.stopImmediatePropagation();
        builder.rotate(Math.PI / 12);
        updateBuildHint();
      } else if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setBuildMode(false);
      } else if ((e.code === 'Enter' || e.code === 'KeyF') && !e.repeat && !builder.removeMode) {
        e.preventDefault();
        e.stopImmediatePropagation();
        void confirmPlaceAtGhost();
      }
    },
    true,
  );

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
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        canvas.animate([{ opacity: 0.22 }, { opacity: 1 }], { duration: 530, easing: 'ease-out' });
      if (zone === 'homes') goToMeadow();
      else travel(zone);
    };
  });

  orbit.enableDamping = true;

  function takeCamera() {
    manualOrbit = true;
    cameraTransition = 0;
    if (framing === 1) {
      framing = 0;
      departure = 1;
    }
  }
  canvas.addEventListener('wheel', takeCamera, { passive: true });

  // Raycast clicking on 3D landmarks & framed interior photos!
  const ray = new T.Raycaster();
  const point = new T.Vector2();
  let downX = 0;
  let downY = 0;
  function aimAt(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    point.set(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
    ray.setFromCamera(point, stage.camera);
  }
  // A drag begun on your yard decoration moves the piece. Starting on
  // open snow still belongs to OrbitControls.
  let yardDrag: { pointer: number; dx: number; dy: number } | undefined;
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!builder.active || builder.decorating || saving || e.button !== 0 || !e.isPrimary) return;
      aimAt(e.clientX, e.clientY);
      if (getSpec(builder.selectedKind).isHouse || !builder.hitPreview(ray)) {
        const pick = builder.pickPlaced(ray);
        if (!pick || !builder.mine(pick.record) || getSpec(pick.record.kind).isHouse) return;
        edit(pick);
      }
      const st = builder.getGhostState();
      const base = new T.Vector3(st.x, terrainHeightAt(st.x, st.z), st.z).project(stage.camera);
      const rect = canvas.getBoundingClientRect();
      downX = e.clientX;
      downY = e.clientY;
      yardDrag = {
        pointer: e.pointerId,
        dx: rect.left + (base.x + 1) * 0.5 * rect.width - downX,
        dy: rect.top + (1 - base.y) * 0.5 * rect.height - downY,
      };
      locked = true;
      canvas.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
    },
    true,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (yardDrag?.pointer !== e.pointerId) return;
      e.stopImmediatePropagation();
      if (!builder.active || Math.hypot(e.clientX - downX, e.clientY - downY) < 4) return;
      aimAt(e.clientX + yardDrag.dx, e.clientY + yardDrag.dy);
      builder.updateGhostFromRay(ray);
      canvas.style.cursor = 'grabbing';
      updateBuildHint();
    },
    true,
  );
  function dropDecoration(e: PointerEvent) {
    if (yardDrag?.pointer !== e.pointerId) return;
    e.stopImmediatePropagation();
    yardDrag = undefined;
    canvas.style.cursor = '';
  }
  canvas.addEventListener('pointerup', dropDecoration, true);
  canvas.addEventListener('pointercancel', dropDecoration, true);
  canvas.addEventListener('lostpointercapture', dropDecoration, true);

  function hitTarget(e: PointerEvent): {
    kind:
      | 'cocoa'
      | 'trail'
      | 'door'
      | 'cottageDoor'
      | 'owl'
      | 'card'
      | 'wish'
      | 'bell'
      | 'lantern'
      | 'photo';
    activity?: CottageUse;
    photo?: CottagePhotoFrame;
    wishId?: string;
  } | null {
    aimAt(e.clientX, e.clientY);
    if (inside()) {
      for (const frame of cottage.photoFrames) {
        if (frame.mesh.visible && ray.intersectObject(frame.mesh, true).length > 0) {
          return { kind: 'photo', photo: frame };
        }
      }
      return null;
    }
    const print = secrets.pick(ray, localActor.root.position);
    if (print) return { kind:'photo', photo:print };
    if (ray.intersectObject(valley.cocoaStump, true).length) return { kind: 'cocoa' };
    if (trail.hit(ray)) return { kind: 'trail' };
    // Owl's screen-sized label and speech sprites overlap the branches.
    const treeHit = ray.intersectObject(valley.wishingTreeRoot, true)[0];
    const owlHit = ray.intersectObject(cast.owl.model, true)[0];
    if (owlHit && (!treeHit || owlHit.distance < treeHit.distance)) return { kind: 'owl' };
    if (ray.intersectObject(valley.card.interactive, true).length > 0) return { kind: 'card' };
    if (treeHit) return { kind: 'wish', wishId: treeHit.object.userData.wishId };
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
    if (shopsView.active) {
      aimAt(e.clientX, e.clientY);
      canvas.style.cursor = shopsView.pick(ray.ray) ? 'pointer' : '';
      return;
    }
    if (e.buttons && Math.hypot(e.clientX - downX, e.clientY - downY) > 4) takeCamera();
    if (builder.active) {
      canvas.style.cursor = e.buttons ? 'grabbing' : builder.removeMode ? 'pointer' : 'crosshair';
      return;
    }
    canvas.style.cursor = e.buttons ? 'grabbing' : hitTarget(e) ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerup', (e) => {
    canvas.style.cursor = '';
    if (games.active || cafe.active) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    aimAt(e.clientX, e.clientY);
    if (shopsView.active) {
      shopsView.pick(ray.ray, true);
      return;
    }
    if (builder.active) {
      if (builder.removeMode) {
        const picked = builder.pickPlaced(ray);
        if (picked) edit(picked);
        else toast('Select a house or item you built.');
      } else {
        locked = true;
        builder.updateGhostFromRay(ray);
        updateBuildHint();
      }
      return;
    }
    const tree = builder.grove.nearest(localActor.root.position.x, localActor.root.position.z);
    if (trail.hit(ray)) {
      if (route === 'plot') {
        if (atPlot()) triggerInteract();
        else toast('Walk closer to the clearing.', 1300);
      } else if (route === 'wood' || !route) {
        if (tree && tree.d <= 2.45) startChop(tree.id);
        else route = 'wood';
      }
      return;
    }
    if (
      seatedId < 0 &&
      tree &&
      tree.d <= 2.45 &&
      ray.intersectObject(builder.grove.trees[tree.id].pivot, true).length
    ) {
      startChop(tree.id);
      return;
    }
    const hit = hitTarget(e);
    if (!hit) {
      if (e.button === 0 && e.isPrimary) throwSnow(ray.ray);
      return;
    }
    if (hit.kind === 'cocoa') {
      const p = localActor.root.position;
      if (Math.hypot(p.x - 26, p.z - 28.25) < 2.65 && seatedId < 0 && swing < 0) takeMug();
      else toast('Step up to the cocoa stump', 1400);
    } else if (hit.kind === 'photo' && hit.photo) openPhotoViewer(hit.photo);
    else if (hit.kind === 'owl') {
      cast.emoteNpc('Owl', 'Cheer', 1.5);
      audio.cue('owl');
    } else if (hit.kind === 'door') visit();
    else if (hit.kind === 'cottageDoor' && hit.activity) {
      if (isSport(hit.activity)) void enterCottageActivity(hit.activity);
      else {
        const shop = shopAt(localActor.root.position);
        if (shop?.activity !== hit.activity) toast('Walk up to the ' + hit.activity);
        else if (activities.giftTarget(localActor.root.position)) triggerInteract();
        else if (!busyForPlayers() && !pair) shopsView.enter(shop);
      }
    } else if (hit.kind === 'card') openCardReader();
    else if (hit.kind === 'wish') openWishingModal(hit.wishId);
    else if (hit.kind === 'bell') {
      const spot = localActor.root.position;
      if (taskMotion || jumping || encounter || seatedId >= 0) return;
      if (Math.hypot(spot.x - landmarks.bell.x, spot.z - landmarks.bell.z) < 2.3) return ring();
      toast('Walk up to the bell to pull the cord.', 1700);
    } else if (hit.kind === 'lantern') triggerLanternRelease();
  });

  const valleySnow = stage.scene.getObjectByName('Valley snowfall');
  function update(dt: number) {
    if (cup) {
      cup.update(dt);
      return false;
    }
    if (venues?.active) {
      venues.update(dt);
      return false;
    }
    const { direction, run } = input.read(dt);
    if (builder.decorating || (games.active && !games.carrier)) direction.set(0, 0);
    if (menu().open || nameDialog.open) return false;

    time += dt;
    if (mapModal().open && (mapTick -= dt) <= 0) {
      mapTick = 0.15;
      liveMap();
    }
    lanternCooldown = Math.max(0, lanternCooldown - dt);
    doorCooldown = Math.max(0, doorCooldown - dt);

    if (fireworks.age >= 0) {
      fireworks.update(
        valley.seats[seatedId]?.zone !== 'overlook' ||
          direction.lengthSq() > 0.001 || !!document.querySelector('dialog[open]'),
        reduce.matches,
        !inside() && !builder.room && !cafe.active && !shopsView.active,
        localActor.root.position,
      );
    }
    const ceremonyAurora = ceremony.update(dt, time);
    flight.update(dt, localActor.root.position, direction.lengthSq() > 0.01, reduce.matches);
    const p = localActor.root.position;
    range.tick(dt);
    secrets.tick(dt, time, p, !inside() && !builder.room && !cafe.active && !shopsView.active);
    memories.tick(p);
    const overlookBonus =
      !inside() &&
      Math.hypot(p.x - VALLEY_LANDMARKS.overlook.x, p.z - VALLEY_LANDMARKS.overlook.z) < 12.0
        ? 0.36
        : 0;
    env.setAuroraBoost?.(
      Math.max(ceremonyAurora, overlookBonus, flight.glow, fireworks.twilight * 0.6),
      Math.max(flight.glow / 1.45, fireworks.twilight),
      fireworks.twilight,
    );
    el('hud').toggleAttribute('data-flight', flight.age >= 0 || fireworks.watching);
    el('hud').toggleAttribute('data-fireworks', fireworks.watching);

    if (!net.connected) mischief = heat(offline);
    else {
      const now = performance.now(),
        ms = now - heatAt;
      heatAt = now;
      for (const k of ['timeout', 'crown', 'cloud'] as const)
        mischief[k] = Math.max(0, mischief[k] - ms);
    }
    if (angelHold) {
      angelHold += dt;
      if (angelHold > 0.39) {
        angel = 0.001;
        angelHold = 0;
        net.sendEvent('angel', p);
      } else if (!input.held('KeyR') && !coarse.matches) {
        angelHold = 0;
        cheering = 1.55;
      }
    }
    const pump = direction.y < -0.18,
      brake = direction.y > 0.18;
    if (angel || swing >= 0 || playground.current) direction.set(0, 0);
    if (seatedId < 0) roasting = 0;
    let actionName = 'idle';
    let jumpHeight: number | undefined;
    if (
      seatedId === valley.seats.length &&
      (!craftedSeat || builder.getRecord(craftedSeat.record.id) !== craftedSeat.record)
    )
      seatedId = -1;
    if (cabin.resting && (direction.lengthSq() > 0.001 || cabin.invalid || builder.active))
      cabin.leave(localActor);
    if (pair && busyForPlayers()) stopPair();
    if (direction.lengthSq() > 0.001) {
      chosenTarget = undefined;
      if (pair?.active) stopPair();
      if (seatedId >= 0) {
        seatedId = -1;
        warming = 0;
      }
      encounter = null;
      taskMotion = null;
      waving = cheering = warming = wishingAnim = 0;
    }

    if (
      snow.partner &&
      (!canPlaySnow() ||
        waving ||
        cheering ||
        warming ||
        (snow.windingUp && (direction.lengthSq() > 0.001 || jumping)) ||
        p.distanceTo(snow.partner.actor.root.position) > 11)
    )
      snow.cancel();
    const onIce = isOnFrozenPond(p.x, p.z);
    const onBridge =
      builder.floor(p.x, p.z) !== null ||
      valley.bridgeDeckHeight(p.x, p.z) !== null ||
      lodgeFloor(p.x, p.z) !== null;

    if (direction.lengthSq() > 0.01 && builder.grove.busy) builder.grove.cancel();
    const procedural = !!taskMotion || !!encounter || builder.grove.busy || !!snow.partner;
    const pumping = pump || input.held('Space') || time < pumpUntil;
    playground.tick(dt, p, pumping, remoteAvatars);
    if (shopsView.active) {
      velocity.set(0, 0);
      actionName = shopsView.move(dt, direction);
      yaw = localActor.root.rotation.y;
    } else if (cafe.active) {
      velocity.set(0, 0);
      actionName = cafe.move(dt, direction, orbit.getAzimuthalAngle());
      yaw = localActor.root.rotation.y;
    } else if (cabin.resting) {
      actionName = cabin.pose(dt, time, localActor);
      yaw = localActor.root.rotation.y;
    } else if (games.active && !games.carrier) {
      velocity.set(0, 0);
      localActor.play('Idle');
      localActor.step(dt, p.x, p.z, yaw);
      actionName = games.active.kind;
    } else if (range.locked) {
      velocity.set(0,0);
      actionName=range.move(dt,localActor,direction);
      yaw=localActor.root.rotation.y;
    } else if (playground.current) {
      const ride = playground.current;
      playground.pose(localActor, ride, dt);
      yaw = localActor.root.rotation.y;
      actionName = ride.kind;
      if (ride.kind === 'slide' && ride.phase >= slideDuration) leaveRide(true);
    } else if (swing >= 0) {
      swings.ride(swing, localActor, dt, pumping, brake);
      actionName = 'swing';
      yaw = Math.PI;
    } else if (angel) {
      angel += dt;
      actionName = 'angel';
      localActor.play('Idle');
      localActor.step(dt, p.x, p.z, yaw);
      makeAngel(localActor, angel);
      if (angel > 2.75) {
        angelPrint(p, yaw);
        angel = 0;
        yard.burst(p.x, p.y + 0.22, p.z, 36);
      }
    } else if (builder.grove.busy) {
      yaw = builder.grove.chop(localActor, dt, audio, () => {
        builder.spendAndRefund({ timber: timberPerFir }, true);
        if (route === 'wood') route = null;
        if (!route && !builder.owned() && !mutedTrail) {
          if (builder.canAfford('house_custom')) {
            if (!findPlot()) toast('All plots are taken in Pine Meadow.');
          } else route = 'wood';
        }
        toast('+' + timberPerFir + ' timber', 2200);
        if (learning) finishTips();
      });
    } else if (taskMotion) {
      const task = taskMotion;
      yaw = task.update(localActor, dt, seatedId >= 0);
      actionName = task.walking ? 'walk' : task.job;
      if (task.done) taskMotion = null;
    } else if (encounter) {
      if (pair?.active) advancePair(encounter, pair);
      else yaw = encounter.move(dt);
      actionName = encounter.progress ? encounter.kind : pair?.incoming ? 'idle' : 'walk';
      if (actionName === 'hug' && encounter.name === 'Dori') actionName = 'hugDori';
    } else if (seatedId >= 0) {
      const seat = valley.seats[seatedId] ?? craftedSeat!;
      if (roasting) {
        roasting += dt;
        if (roasting >= 4 && roasting - dt < 4) {
          toast(coarse.matches ? 'Golden! Tap Eat marshmallow.' : 'Golden! Press F for a bite.');
          audio.cue('win');
          lights.show('glint', new T.Vector3(26, 1.39, 25));
        }
        if (roasting >= 6.2 && roasting - dt < 6.2) {
          toast('A tiny lump of coal.');
          audio.cue('bonk');
          yard.burst(26, 1.35, 25, 18);
        }
      }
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
      const blend = reduce.matches ? 1 : 1 - Math.exp(-dt * 13);
      localActor.step(
        dt,
        p.x + (seat.x - p.x) * blend,
        p.z + (seat.z - p.z) * blend,
        seat.yaw,
        0,
        false,
        p.y + (seat.y - p.y) * blend,
      );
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
      const topSpeed =
        (onIce ? lerp(3.4, 6.4, runBlend) : lerp(1.9, 4.65, runBlend)) *
        (mischief.cloud ? 1 - 0.15 * runBlend : 1) * (games.carrier ? .82 : 1);
      if (!games.active && mischief.crown && runBlend > 0.76 && time > skidCooldown) {
        slip = 0.001;
        skidCooldown = time + 5;
        audio.cue('rush');
        yard.burst(p.x, p.y + 0.12, p.z, 23);
      }
      direction.set(sx * Math.cos(az) + sz * Math.sin(az), sz * Math.cos(az) - sx * Math.sin(az));

      if (onIce) {
        skate(velocity, direction, topSpeed, dt);
        if (velocity.lengthSq() > 9) skid = 0.48;
      } else {
        if (velocity.lengthSq() > 11 && (!hasInput || direction.dot(velocity) < 0)) skid = 0.32;
        const response = skid > 0 ? 4.5 : hasInput ? 9.5 : 10.5;
        velocity.lerp(direction.multiplyScalar(topSpeed), 1 - Math.exp(-dt * response));
      }
      skid = Math.max(0, skid - dt);
      if (velocity.length() < 0.03) velocity.set(0, 0);

      if (launch) velocity.set(0, launch.vz);
      let x = clamp(p.x + velocity.x * dt, bounds.west, bounds.east);
      let z = clamp(p.z + velocity.y * dt, bounds.north, bounds.south);
      [x, z] = resolveWalls(x, z, localActor.upstairs,cottage.workshop.attic.passable);
      if (!inside()) [x, z] = builder.resolveCollisions(x, z);
      // Only the stair connects the two walkable surfaces at this X,Z.
      if (!inLodge(x, z, true)) localActor.upstairs = false;
      else if (x >= 5.72) localActor.upstairs = z <= -20.5;

      function collide(bx: number, bz: number, r: number, other?: Actor) {
        const dx = x - bx;
        const dz = z - bz;
        const d = Math.hypot(dx, dz);
        if (d < r && d > 0.001) {
          x = bx + (dx * r) / d;
          z = bz + (dz * r) / d;
          if (onIce && !jumping && bounce(velocity, dx, dz) > 1.52 && !slip) {
            slip = 0.001;
            audio.cue('rush');
            if (other) say(other, 'Whoa!');
            yard.burst(x, p.y + 0.13, z, 12);
          }
        }
      }
      for (const [bx, bz, r] of allBlocks) collide(bx, bz, r);
      if (onIce && !jumping && !games.active) {
        for (const other of nearActors) {
          const q = other.root.position;
          if (other !== localActor && !other.isFlying && Math.abs(p.y - q.y) < 0.7)
            collide(q.x, q.z, 0.82, other);
        }
      }

      nearbyForest(x, z, (a, b, s) => {
        const dx = x - a,
          dz = z - b,
          r = 0.32 + s * 0.24,
          d2 = dx * dx + dz * dz;
        if (d2 < r * r && d2 > 0) {
          const shift = r / Math.sqrt(d2);
          x = a + dx * shift;
          z = b + dz * shift;
        }
      });
      [x,z]=range.resolve(p,x,z);
      const distMoved = Math.hypot(x - p.x, z - p.z);
      if (
        !onIce &&
        !onBridge &&
        !jumping &&
        !launch &&
        !builder.room &&
        !inside() &&
        !cafe.active &&
        distMoved < 0.85
      ) {
        if ((skid > 0 || slip) && distMoved > 0.01)
          powderPlay.trail(p.x, p.z, x - p.x, z - p.z, 0.185);
        powderPlay.roll(dt, p, velocity);
      }
      const spd = distMoved / Math.max(0.001, dt);
      if (velocity.length() > 0.14 && waving <= 0 && wishingAnim <= 0) {
        yaw = Math.atan2(velocity.x, velocity.y);
      }

      if (launch) {
        launch.vy -= 12 * dt;
        launch.height += launch.vy * dt;
        jumpHeight = Math.max(0, launch.height);
        actionName = 'jump';
        localActor.play('Jump');
        localActor.step(dt, x, z, yaw, jumpHeight, true);
        if (!jumpHeight) {
          launch = undefined;
          yard.burst(x, p.y + 0.2, z, 63);
          audio.cue('snowLand');
          velocity.set(0, 0);
        }
      } else if (jumping) {
        jumping += dt;
        const k = Math.min(1, jumping / 0.72);
        localActor.play('Jump', 0.78 / 0.72, 0.065);
        const flight = clamp((k - 0.145) / 0.68, 0, 1);
        jumpHeight = 4 * flight * (1 - flight) * 0.77;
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
            if (!onBridge && !cafe.active && !localActor.isFlying && !skid) tracks.stamp(x, z, yaw);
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

    range.throwing(localActor);
    if (!cafe.active && cafe.near(p) && canPlaySnow() && !jumping &&
        Math.abs(p.x + 13) < .88 && p.z < 10.58 && velocity.y < -.2) cafe.enter();
    if (games.carrier && inLodge(p.x, p.z, false)) games.cancel();
    if (!fixedCamera && (!games.active || games.carrier) && inLodge(p.x, p.z, inside()) !== inside()) {
      director.followMode(inside() ? 'exterior' : 'floor1');
    }
    cottage.showLevel(inside() ? p.y : 0);
    if (localActor.upstairs && miniatureRevision !== builder.homeRevision) {
      cottage.workshop.setHomes(builder.homes());
      miniatureRevision = builder.homeRevision;
    }
    cottage.workshop.update(dt);
    cottage.approachDoor(p.x, p.z, false);
    // Walking through a shop door reveals the room on the same foundation.
    if (
      !inside() &&
      !enteringVenue && !shopsView.active && !builder.active && !jumping && !taskMotion && !pair &&
      doorCooldown <= 0 &&
      !activities.status.delivery && !games.active &&
      !document.querySelector('dialog[open]') &&
      direction.lengthSq() > 0.04
    ) {
      for (const cd of cottage.cottageDoors) {
        if (Math.hypot(p.x - cd.doorX, p.z - cd.doorZ) < 0.86) {
          if (isSport(cd.activity)) void enterCottageActivity(cd.activity);
          else if (velocity.x * Math.sin(cd.outYaw) + velocity.y * Math.cos(cd.outYaw) < -0.1) {
            const shop = shopAt(p);
            if (shop && shop.activity === cd.activity && !busyForPlayers()) shopsView.enter(shop);
          }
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
    const taken = new Set<number>([swing]);
    let remoteHug: number | null = null;
    for (const r of remoteAvatars.values()) {
      r.actor.upstairs = r.target.inside && r.target.y > 3.4;
      const sameRoom =
        (r.target.x - p.x) ** 2 + (r.target.z - p.z) ** 2 < 48 ** 2 &&
        r.target.inside === inside() &&
        r.target.room === playerRoom() &&
        (!inside() || Math.abs(r.target.y - p.y) < 2.65);
      r.actor.setVisible(sameRoom);
      r.actor.updateShadow(p);
      if (!sameRoom) continue;
      cabin.showCover(r.actor, r.target.action === 'blanket');
      r.actor.showName(games.participating(r.id) || (pair?.active && pair.peer === r) ? r.actor.root.position : p, stage.camera);
      if (r.target.ride) {
        playground.pose(r.actor, r.target.ride, dt);
        r.curX = r.actor.root.position.x;
        r.curY = r.actor.root.position.y;
        r.curZ = r.actor.root.position.z;
        r.curYaw = r.actor.root.rotation.y;
        continue;
      }
      if (r.target.swing !== undefined) {
        taken.add(r.target.swing);
        swings.ride(r.target.swing, r.actor, dt, false, false, r.target);
        continue;
      }
      if (pair?.active && pair.peer === r) {
        const position = r.actor.root.position;
        r.curX = position.x;
        r.curY = position.y;
        r.curZ = position.z;
        r.curYaw = r.actor.root.rotation.y;
        continue;
      }
      const jumped = Math.hypot(r.curX - r.target.x, r.curZ - r.target.z) > 8;
      const blend = jumped ? 1 : 1 - Math.exp(-dt * 12);
      r.curX = lerp(r.curX, r.target.x, blend);
      r.curY = lerp(r.curY, r.target.y, blend);
      r.curZ = lerp(r.curZ, r.target.z, blend);
      const dYaw = Math.atan2(Math.sin(r.target.yaw - r.curYaw), Math.cos(r.target.yaw - r.curYaw));
      r.curYaw += dYaw * blend;
      if (['bed', 'blanket', 'rock'].includes(r.target.action)) {
        const bed = r.target.action !== 'rock';
        r.actor.play(bed ? 'Idle' : 'Sit');
        r.actor.step(dt, r.curX, r.curZ, r.curYaw, 0, true, r.curY);
        if (bed) recline(r.actor, time);
        else r.actor.model.rotation.x = reduce.matches ? 0 : Math.sin(time * 2.75) * 0.132;
        continue;
      }
      if(range.remote(dt,r.id,r.actor,r.target.action,r.curX,r.curY,r.curZ,r.curYaw))continue;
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
          (shopsView.active || r.target.room === 'juniper') ? 2.95 : Math.max(0.7, spd),
          r.target.action === 'run',
          r.target.action === 'skate',
        );
        if (shopsView.active || r.target.room === 'juniper') r.actor.root.position.y = r.curY;
      } else {
        r.actor.play(
          clipMap[r.target.action] || (r.target.seat >= 0 ? 'Sit' : 'Idle'),
          1,
          0.18,
          r.target.seat >= 0,
        );
        const seatOverride = shopsView.active || r.target.room === 'juniper' ? r.curY :
          r.target.seat >= 0 ? valley.seats[r.target.seat]?.y : undefined;
        r.actor.step(dt, r.curX, r.curZ, r.curYaw, r.target.lift ?? 0, false, seatOverride);
        if (r.target.pose) r.actor.pose.applySnapshot(r.target.pose);
      }
      range.throwing(r.actor,r.id);
    }

    games.update(dt);
    const snowPartner = snow.partner?.id ? undefined : snow.partner?.name;
    const atPlay = playmates.update(
      dt,
      p,
      inside() || !!builder.room,
      taken,
      remoteAvatars,
      encounter?.name,
      snowPartner,
    );
    swings.idle(taken, dt);
    activities.update(
      document.querySelector('dialog[open]') ? 0 : dt,
      time,
      p,
      inside(),
      (point, win) => {
        yard.burst(point.x, point.y, point.z, win ? 55 : 17);
        audio.cue(win ? 'win' : 'gift');
        if (win) {
          toast(win, 3400);
          remember('Ananya', 'You skated all six stars on the lake.');
        }
      },
    );

    if (activities.status.step >= 3) {
      activities.sneak(dt, p, remoteAvatars.values(), !!taskMotion);
      snowmanBlock[0] = activities.friend.x;
      snowmanBlock[1] = activities.friend.z;
    }
    const visitors = breaks.update(
      dt,
      p,
      inside(),
      encounter?.name ?? null,
      taskMotion?.job,
      snowPartner,
    );
    winter.update(dt, time, taskMotion, inside());
    const withDori = encounter?.name === 'Dori';
    if (withDori || remoteHug !== null) remotePush = false;
    if (remotePush && friends.swing.ready()) {
      remotePush = false;
      friends.swing.push();
      lights.show('frost', friends.swing.handle(0));
    }
    friends.update(
      dt,
      time,
      p,
      inside(),
      localActor.upstairs,
      !!document.querySelector('dialog[open]') || taskMotion?.job === 'reel',
      toast,
      encounter?.name ?? null,
      withDori ? (encounter?.kind === 'hug' ? encounter.squeeze : null) : remoteHug,
      localActor,
      atPlay.size ? new Set([...visitors, ...atPlay]) : visitors,
      snowPartner,
    );

    // Update contextual Interact button or 1-click Character Action Bar (Wave / Hug / Special)
    const interactPrompt = el<HTMLButtonElement>('interactBtn');
    const npcBar = el('npcActions');
    const nearby = findNearbyInteract();
    updateTip(nearby, p);
    const target =
      canPlaySnow() &&
      !snow.partner &&
      !jumping &&
      !hudHidden &&
      !document.querySelector('dialog[open]')
        ? snow.suggest(dt, localActor, nearby?.peer?.id ?? nearby?.npcName)
        : undefined;
    snowButton.hidden = !target;
    if (target && snowTarget.textContent !== target) {
      snowTarget.textContent = target;
      snowButton.setAttribute('aria-label', 'Throw a snowball at ' + target);
    }
    const showControls =
      nearby &&
      !snow.partner &&
      !taskMotion &&
      !builder.grove.busy &&
      !builder.active &&
      !hudHidden &&
      !document.querySelector('dialog[open]');
    const alt = el('alternateAction');
    const byFir =
      showControls &&
      (nearby.peer || nearby.npcName) &&
      !inside() &&
      !builder.room &&
      !encounter &&
      !jumping &&
      powderPlay.treeAt(p.x, p.z, 2.25);
    alt.hidden = !(showControls && (nearby.kind === 'gather' || nearby.alt || byFir));
    alt.classList.toggle('above-friends', !!byFir);
    if (!alt.hidden) {
      const label = nearby?.alt?.label ?? 'Kick tree',
        span = alt.querySelector('span')!;
      if (span.textContent !== label) span.textContent = label;
    }
    const cycle = el('nextTarget');
    const people = nearby?.peer || nearby?.npcName;
    const free = time < revengeEnd && nearby?.peer?.id === revenge;
    const mitten = el<HTMLButtonElement>('bonk');
    mitten.hidden = nearby?.npcName === 'Dori' || nearby?.peer?.target.swing !== undefined;
    mitten.disabled = !!mischief.timeout || !!encounter || !!nearby?.peer?.target.busy;
    mitten.classList.toggle('revenge', free);
    snowButton.classList.toggle('revenge', free);
    const canCycle =
      showControls &&
      !encounter &&
      seatedId < 0 &&
      swing < 0 &&
      !range.busy && !playground.current && !nearby.run &&
      remoteAvatars.size > 0 &&
      nearbyPlayers().length + (nearby?.peer ? Number(!!(playPrompt() || worldInteraction())) : 1) >
        1;
    cycle.hidden = !canCycle;
    const bar = people ? npcBar : el('interactGroup');
    if (canCycle && cycle.parentElement !== bar) bar.prepend(cycle);
    if (showControls && people) {
      interactPrompt.hidden = true;
      npcBar.hidden = false;
      const nameTag = el('npcNameTag');
      if (nameTag.textContent !== nearby.label) nameTag.textContent = nearby.label;
      npcBar.classList.toggle('live-player', !!nearby.peer);
      el('playerDance').hidden = el('playerTwirl').hidden = !nearby.peer;
      el('playTogether').hidden = !nearby.peer || inside() || !!builder.room;
      if (games.menuOpen && el('playTogether').hidden) games.menu(false);
      const spec = nearby.peer ? 'High five' : SPECIAL_ACTIONS[nearby.npcName!];
      const specBtn = el('npcSpecialBtn');
      specBtn.hidden = !spec;
      if (spec && specBtn.getAttribute('aria-label') !== spec) {
        specBtn.setAttribute('aria-label', spec);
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
      if (interactPrompt.disabled !== !!nearby.waiting) interactPrompt.disabled = !!nearby.waiting;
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
      dt,
      time,
      ceremony.isActive(),
      controlledIds,
      p,
      (sx, sy, sz, n = 1) => {
        yard.burst(sx, sy, sz, n);
      },
      encounter?.name ?? null,
      snowPartner,
    );
    snow.update(dt, localActor);
    encounter?.pose();
    if (encounter?.done) {
      if (pair?.active) stopPair('done');
      encounter = null;
    }
    for (const [actor, push] of nudge) {
      const at = actor.root.position,
        d = Math.min(push.left, dt * 4.8);
      const [x, z] = builder.resolveCollisions(
        ...resolveWalls(at.x + d * push.x, at.z + d * push.z, actor.upstairs),
      );
      at.x = x;
      at.z = z;
      if ((push.left -= d) <= 0) nudge.delete(actor);
    }
    if (slip) {
      slip += dt;
      const flail = Math.sin(slip * 5.1);
      localActor.pose.tilt('Hips', -flail * 1.22, 0, 0.27 * flail);
      localActor.pose.tilt('ArmR', 0.44 * flail, 0, -flail * (1.6 + 0.41 * Math.sin(slip * 29)));
      localActor.pose.tilt('ArmL', -0.6 * flail, 0, flail * (1.6 - 0.41 * Math.sin(slip * 29)));
      localActor.pose.tilt('ThighL', -0.75 * flail);
      localActor.pose.crouch(0.26 * Math.max(0, Math.sin(slip * 5.1)));
      if (slip > 0.61) slip = 0;
    }
    if (spin) {
      spin += dt;
      localActor.root.rotation.y = yaw + Math.PI * 2 * Math.min(1, spin / 0.83);
      actionName = 'spin';
      if (Math.floor(spin * 14) !== Math.floor((spin - dt) * 14))
        lights.show('frost', localActor.pose.point(0.49, spin, 0));
      if (spin > 0.83) spin = 0;
    }
    if (roasting) actionName = 'roast';
    cafe.tick(dt, time, stage.camera);
    shopsView.tick(dt, time);
    const outsideLane = !inside() && !builder.room && !cafe.active && !range.busy && !games.active;
    lane.tick(dt, time, localActor, outsideLane && !shopsView.active, stage.camera,
      outsideLane && !builder.active && !playground.current && !procedural && seatedId < 0 && swing < 0);
    fun.update(
      localActor,
      time,
      mischief,
      cabin.carrying === 'chocolate' &&
        !cabin.resting && !cafe.active && !playground.current && !games.active,
      actionName === 'idle',
      roasting,
    );
    cabin.tick(
      dt,
      time,
      localActor,
      !cafe.active &&
        !builder.active &&
        !cabin.resting &&
        !procedural &&
        !games.active &&
        !playground.current &&
        !range.busy,
    );
    for (const entry of npcList) if (entry.actor.root.visible) fun.update(entry.actor, time);
    for (const v of remoteAvatars.values())
      if (v.actor.root.visible) {
        if (v.target.action === 'roast') v.actor.play('Sit');
        if (v.target.action === 'angel')
          makeAngel(v.actor, Math.max(0, time - (angelStarts.get(v.id) ?? time)));
        fun.update(
          v.actor,
          time,
          v.target,
          v.target.cocoa && !cafe.active && !v.target.ride && !games.participating(v.id),
          v.target.action === 'idle',
          v.target.action === 'roast' ? time - (roastStarts.get(v.id) ?? time) : 0,
        );
      }
    nearActors.length = 0;
    nearActors.push(localActor);
    const consider = (a: Actor) => {
      if (a && a !== localActor && a.root.visible && a.root.position.distanceToSquared(p) < 144)
        nearActors.push(a);
    };
    if (cafe.active) cafe.villagers.forEach(consider);
    else for (const {actor} of npcList)
      if (actor.upstairs === localActor.upstairs && (!inside() || actor.upstairs)) consider(actor);
    for (const peer of remoteAvatars.values()) consider(peer.actor);
    let company: T.Vector3 | undefined;
    for (const a of nearActors) {
      const q = a.root.position;
      const free = a === localActor ? !cabin.resting && !procedural && !games.active && !range.busy &&
        !playground.current && swing < 0 && !slip && !spin : a.canLook;
      gestures.update(a, nearActors, dt, free && !cafe.holds(a) && !cafe.working &&
        (a !== localActor || (!cabin.carrying && actionName === 'idle')), free);
      if (a === localActor || cafe.active) continue;
      if (a.pose.arms && a.resting && (!company || q.distanceToSquared(p) < company.distanceToSquared(p))) company = q;
      if (inside() || builder.room || a.isFlying || q.distanceToSquared(p) > 64) continue;
      let last = steps.get(a);
      if (!last) {
        last = {x:q.x,z:q.z,stride:0}; steps.set(a,last);
      }
      const walked = Math.hypot(last.x - q.x, last.z - q.z);
      last.x=q.x;last.z=q.z;
      if (walked < .5) last.stride += walked;
      if (last.stride > .84) {
        last.stride = 0;
        if (!isOnFrozenPond(q.x,q.z)) audio.crunch?.(q.x,q.z);
      }
    }
    powderPlay.shower(dt, nearActors, localActor, toast);
    shafts(p, inside(), cafe.active, time);
    const facing = stage.camera.matrixWorld.elements;
    audio.listen?.(p, Math.atan2(-facing[2], facing[0]), inside() || !!builder.room || cafe.active || !!shopsView.active, cafe.active, company);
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
        ride: playground.current,
        cocoa: cabin.carrying === 'chocolate' && !cabin.resting,
        swing: swing >= 0 ? swing : undefined,
        swingAngle: swings.bays[swing]?.a,
        swingVelocity: swings.bays[swing]?.v,
        inside: inside(),
        room: playerRoom(),
        busy: !games.active && busyForPlayers(),
      },
      procedural || !!slip || !!spin ? () => localActor.pose.snapshot() : undefined,
    );

    lights.update(dt);
    if (actionName === 'wave' && waving < 1.04 && waving + dt >= 1.04)
      lights.show('glint', localActor.pose.palm(-1));
    if (actionName === 'warm' && Math.floor(warming) !== Math.floor(warming + dt))
      lights.show('warmth', localActor.pose.palm(1));

    for (const actor of cast.actors) {
      const isPlayerModel = actor === cast.girl || actor === cast.boy;
      actor.setVisible(
        actor === localActor ||
          (!isPlayerModel && !inside() && actor.root.position.distanceToSquared(p) < 50 ** 2),
      );
      actor.updateShadow(p);
      actor.showName(p, stage.camera);
    }

    for (const w of friends.workers) w.actor.updateShadow(p);

    const dBonfire = Math.hypot(p.x - VALLEY_LANDMARKS.bonfire.x, p.z - VALLEY_LANDMARKS.bonfire.z);
    const dWish = Math.hypot(
      p.x - VALLEY_LANDMARKS.wishingTree.x,
      p.z - VALLEY_LANDMARKS.wishingTree.z,
    );
    const totalBonfireWarmth = Math.max(serverBonfireFriends, dBonfire < 7.0 ? 1 : 0);
    valley.setBonfireWarmth(totalBonfireWarmth);
    valley.update(dt, time, p.x, p.z);
    areas.update(p);
    fairGames.update(dt);
    if (builder.active && !builder.removeMode && velocity.lengthSq() > 0.001) {
      if (!locked) builder.updateGhostFromPlayer(p.x, p.z, yaw);
      updateBuildHint();
    }
    builder.update(dt, time, p, inside());
    if (!inside()) view(builder.room ? 'floor1' : 'exterior');
    const indoors = inside() || !!builder.room;
    orbit.minDistance = indoors ? 0.68 : photographing ? 1.2 : 4.4;
    orbit.maxDistance = indoors ? 5 : 42;
    orbit.minPolarAngle = indoors ? 0.436 : 0.18;
    orbit.maxPolarAngle = indoors ? 2.79 : Math.PI * 0.52;
    if (valleySnow) valleySnow.visible = !shopsView.active && !cafe.active && !builder.room && !inside();
    audio.setInside(indoors || cafe.active || !!shopsView.active);
    guide();
    audio.setSpatialMix?.(
      builder.room && !builder.room.layout ? 0.83 : clamp(1 - dBonfire / 20, 0, 1),
      clamp(1 - dWish / 18, 0, 1),
      [...remoteAvatars.values()].some(
        (v) =>
          samePlace(v) &&
          ((dBonfire < 11 && Math.hypot(v.target.x - 26, v.target.z - 25) < 11) ||
            (actionName === 'dance' &&
              v.target.action === 'dance' &&
              p.distanceTo(v.actor.root.position) < 6)),
      )
        ? 2
        : 0,
    );

    yard.fill.position.set(p.x, p.y + 3.7, p.z + 2.8);
    tracks.update(dt);
    yard.update(dt, time);
    sleigh.update(dt, inside() || ceremony.isActive() || fixedCamera);
    return true;
  }

  if (import.meta.env.DEV) {
    Object.defineProperty(window, '__nest', {
      configurable: true,
      get: () => ({
        player: [localActor.root.position.x, localActor.root.position.z],
        range: range.status,
        setClock: range.setClock,
        place(x: number, z: number, upper = false, angle = 0) {
          resetPlay();
          working();
          encounter = null;
          taskMotion = null;
          seatedId = -1;
          localActor.upstairs = upper;
          localActor.step(0, x, z, angle, 0, true);
          const indoor = inLodge(x, z);
          director.followMode(indoor ? 'floor1' : 'exterior');
          focusBias.set(0, 1.3, 0);
          framing = 0;
          snapBoom = true;
          setOrbit(indoor ? 3.05 : 6.2, 1.16, angle, 57, false);
        },
        cup: cup?.status,
        games: venues?.active ? venues.status : null,
        cafe: cafe.status,
        gaze: gestures.status(localActor),

        snowGame: games.active ?? null,
        taskMotion: taskMotion?.job,
        interaction: encounter && {
          name: encounter.name,
          kind: encounter.kind,
          time: encounter.progress,
          queue: encounter.pushes,
        },
        camera: stage.camera.position.toArray(),
        zoom: orbit.getDistance(),
        first: !localActor.model.visible,
        santa: sleigh.status,
        upstairs: localActor.upstairs,
        workshop: cottage.workshop.status,
        hearth: cabin.status,
        lane: { ...lane.status, ...shopsView.status },
        secrets: secrets.status,
        snowman: { ...activities.friend },
        nap: friends.workers.some((w) => w.napping),
        decorations:
          valley.wishingTreeRoot.getObjectByName('Community baubles') instanceof T.InstancedMesh
            ? (valley.wishingTreeRoot.getObjectByName('Community baubles') as T.InstancedMesh).count
            : 0,
        friends: friends.status,
        quests: quests.status,
        night: { ...night.status, flight: flight.age, lead: walk.target, trailOpacity: walk.opacity },
        nearby: cast.actors.filter((a) => a.nameShown).map((a) => a.name),
        interactLabel: findNearbyInteract()?.label ?? null,
        activity: activities.status,
        winter: winter.status,
        fair: fairGames.state,
        outings: breaks.status,
        playground: playmates.status,
        snowball: snow.status,
        roof: cottage.roof.visible && !!cottage.roof.parent,
        height: localActor.root.position.y,
        inside: inside(),
        speed: velocity.length(),
        runBlend,
        moveHoldTime,
        ceremony: ceremony.isActive(),
        wishAge: ceremony.age,
        renderer: stage.stats,
        azimuth: orbit.getAzimuthalAngle(),
        tracks: tracks.count,
        balls: powderPlay.positions,
        falling: powderPlay.falling,
        slip,
        onIce: isOnFrozenPond(localActor.root.position.x, localActor.root.position.z),
        seat: seatedId,
        ride: playground.current,
        cocoa: cabin.carrying === 'chocolate',
        swing: swing >= 0 ? swing : undefined,
        swingAngle: swings.bays[swing]?.a,
        swingVelocity: swings.bays[swing]?.v,
        photos: cottage.photoFrames.map((f) =>
          f.mesh.getWorldPosition(new T.Vector3()).project(stage.camera).toArray(),
        ),
        character: localActor.id,
        wishStar(id: string) {
          const star = valley.wishingTreeRoot.getObjectByName('WishStarOrnaments')
            ?.children.find((obj) => obj.userData.wishId === id);
          return star?.getWorldPosition(new T.Vector3()).project(stage.camera).toArray();
        },
        wishes: reader.wishes.length,
        fireworks: fireworks.age,
        watching: fireworks.watching,
        mischief,
        roasting,
        angel,
        spin,
        launch,
        online: remoteAvatars.size + 1,
        speech: localActor.speaking,
        peers: [...remoteAvatars.values()].map((v) => ({
          name: v.displayName,
          speech: v.actor.speaking,
          ...v.target,
        })),
        builds: {
          active: builder.active,
          home: builder.owned(),
          room: builder.room?.id,
          chopping: builder.grove.busy,
          firs: builder.grove.trees.map((t) => ({
            x: t.x,
            z: t.z,
            visible: t.pivot.visible,
            scale: t.pivot.scale.x,
            fall: t.fall,
          })),
          ghost: builder.active ? builder.getGhostState() : null,
          route,
          plotTarget,
          leg,
          placed: builder.placedCount,
          houses: builder.houseCount,
          inventory: { ...builder.inventory },
        },
      }),
    });
  }

  view(director.getViewMode());
  if (!fixedCamera) travel('cottage');
  return {
    update, present, view, toast, initOpenWorld, openCardReader, openWishingModal,
    get staticView() {
      return !!cup || menu().open || nameDialog.open || !!venues?.paused;
    },
  };
}
