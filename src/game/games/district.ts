import { record, dailyReward } from '../cup/passport';
import { centres, lane } from '../../../server/park.mjs';
import { parkWalk } from './parkWalk';
import type { Swing } from '../swing';
import { createMatches } from './matches';
import * as T from 'three';
import type { Actor, loadCast } from '../cast';
import type { AudioModule, WorldBuildContext } from '../../world/types';
import type { createNestNetwork, LeaderboardsMap } from '../net';
import { createBowlingVenue } from './bowling';
import { createArcheryVenue } from './archery';
import { createSkiingVenue } from './skiing';
import { createVenueBurst } from './worldKit';
import { createVenueHud, icon, renderLeaderboardRows } from './hud';
import { type Sport, type Venue, type VenueContext } from './events';

export async function createActivityVenues(
  world: WorldBuildContext,
  shadowMap: T.Texture,
  cast: Awaited<ReturnType<typeof loadCast>>,
  audio: AudioModule,
  net: ReturnType<typeof createNestNetwork>,
  swing: Swing,
  onExit: (sport: Sport) => void,
  grant: (amount: number) => void,
  openCup: () => void,
) {
  const { scene, camera } = world;
  const ui = createVenueHud();
  const nodes = new Map<string, HTMLElement>();
  const el = <E extends HTMLElement = HTMLElement>(q: string) => {
    if (!nodes.has(q)) nodes.set(q, ui.querySelector<HTMLElement>(q)!);
    return nodes.get(q) as E;
  };

  const setText = (q: string, value: string) => {
    const node = el(q);
    if (node.textContent !== value) node.textContent = value;
  };

  // Dedicated player avatars inside venues (matching current village character)
  const avatars = new Map<string, Actor>();
  for (const id of ['girl_pigtails', 'boy_striped'] as const) {
    const a = await cast.spawnExtraActor(id, '');
    a.village = false;
    a.setVisible(false);
    avatars.set(id, a);
  }

  let activeVenue: Venue | null = null;
  let active = false;
  let elapsed = 0;
  let noticeTimer = 0;
  let modalOpen = false;
  let finishedModal = false;
  let savedFog: T.Scene['fog'] = null;
  let savedChildren: T.Object3D[] = [];
  const savedCamera = camera.clone();

  let leaderboards: LeaderboardsMap = { Bowling: [], Archery: [], Skiing: [] };
  let canStart = false;

  const venues: Partial<Record<Sport, Venue>> = {};
  const bursts: Partial<Record<Sport, ReturnType<typeof createVenueBurst>>> = {};

  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const touch = matchMedia('(pointer:coarse)').matches;
  const keys = new Set<string>();
  const analog = new T.Vector2();
  const axes = new T.Vector2();
  let pointer: T.Vector2 | null = null;
  let pointerDown = false;
  let dragId: number | undefined;
  let stickId: number | undefined;
  let downX = 0;
  let downY = 0;
  const clickRay = new T.Raycaster();
  const clickNdc = new T.Vector2();

  function reward(sport: Sport, score: number, progress = score) {
    const amount = Math.min(
      8,
      2 + Math.floor(score / { Bowling: 18, Archery: 36, Skiing: 110 }[sport]),
    );
    const extra = dailyReward(sport, progress);
    grant(amount + extra);
    const award = record(sport, progress);
    return (
      ' +' + amount + ' timber' + (extra ? ' · Daily bonus +7' : '') + (award ? ' · ' + award : '')
    );
  }
  const matches = createMatches(ui, net, {
    venue: () => activeVenue,
    spawn: async (id) => {
      const a = await cast.spawnExtraActor(id, '');
      a.village = false;
      return a;
    },
    park: (msg) => walk.receive(msg),
    clear: clearInput,
    note: (label) => ctx.note(label),
    reward,
    switchSport,
    bell: () => audio.cue('bell'),
  });
  const ctx: VenueContext = {
    matches,
    world,
    shadowMap,
    camera,
    audio,
    player: avatars.get('girl_pigtails')!,
    view(eye, focus, fov) {
      camera.position.copy(eye);
      camera.lookAt(focus);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
    },
    hud(opts) {
      const playing = activeVenue?.isPlaying() ?? false;
      ui.classList.toggle('playing', playing && activeVenue?.sport !== 'Skiing');
      ui.classList.toggle('skiing', playing && activeVenue?.sport === 'Skiing');
      el('#vStepBack').hidden = !playing;
      el('#vBalls').hidden = !playing || activeVenue?.sport !== 'Bowling' || !matches.ready;
      el('#vBoost').hidden = !playing || activeVenue?.sport !== 'Skiing' || !matches.ready;
      if (ui.dataset.game !== activeVenue?.sport) ui.dataset.game = activeVenue?.sport;
      ui.classList.toggle('overdrive', !!opts.rushing);
      if (opts.boost !== undefined) {
        el('#vBoost').classList.toggle('charged', opts.boost >= 1);
        setText(
          '#vBoost',
          opts.rushing
            ? 'Aurora!'
            : opts.boost >= 1
              ? 'Boost ↑'
              : 'Boost ' + Math.floor(100 * opts.boost) + '%',
        );
      }
      el('#vTouchStick').hidden = !touch || (playing && activeVenue?.sport === 'Skiing');
      el('#vJumpBtn').hidden = !opts.showJump;

      const hasScore = Boolean(opts.badge || opts.primary);
      el('#vScorePill').hidden = !hasScore;
      if (hasScore) {
        setText('#vProgress', opts.badge ?? '');
        setText('#vPrimary', opts.primary ?? '');
        el('#vSecondary').hidden = !opts.secondary;
        setText('#vSecondary', opts.secondary ?? '');
      }

      if (opts.wind) {
        el('#vWind').hidden = false;
        const spd = opts.wind.speed;
        el('#vWindArrow').style.transform = opts.wind.dir >= 0 ? 'rotate(0deg)' : 'rotate(180deg)';
        setText('#vWindText', spd < 0.4 ? 'Calm air' : `Wind ${spd.toFixed(1)} m/s`);
      } else {
        el('#vWind').hidden = true;
      }

      const promptBtn = el('#vPrompt');
      canStart = !!opts.prompt;
      promptBtn.hidden = !canStart;
      if (opts.prompt) setText('#vPrompt', opts.prompt);

      const showHelp = Boolean(opts.hint || opts.tactics) || opts.power !== undefined;
      el('#vTactics').hidden = !opts.tactics;
      if (opts.tactics) setText('#vTactics', opts.tactics);
      el('#vPower').classList.toggle('sweet', !!opts.sweet);
      el('#vHelp').hidden = !showHelp;
      if (showHelp) {
        setText('#vHintText', opts.hint ?? '');
        el('#vPower').hidden = opts.power === undefined;
        if (opts.power !== undefined) {
          el('#vPower i').style.transform = `scaleX(${T.MathUtils.clamp(opts.power, 0, 1)})`;
        }
      }
    },
    note(label, accent = 'gold') {
      const n = el('#vNote');
      n.textContent = label;
      n.className = accent;
      n.hidden = false;
      if (!reduced.matches) {
        for (const motion of n.getAnimations()) motion.cancel();
        n.animate(
          [
            { transform: 'translateY(7px) scale(.84)', opacity: 0.3 },
            { transform: 'translateY(-2px) scale(1.08)', offset: 0.58 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 215, easing: 'ease-out' },
        );
      }
      noticeTimer = 1.45;
    },
    burst(pos, color, count = 65) {
      if (!activeVenue) return;
      bursts[activeVenue.sport]?.burst(pos, color, count);
    },
    checkpoint(sport, progress) {
      const bonus = dailyReward(sport, progress);
      if (!bonus) return;
      grant(bonus);
      ctx.note('Daily bonus · +7 timber', 'gold');
    },
    finish(score, headline, detail, progress) {
      if (!activeVenue || matches.locked) return;
      const sport = activeVenue.sport;
      clearInput();
      audio.cue('win');
      const summary = detail + ' ·' + reward(sport, score, progress);
      openModal(sport, headline, summary, true);
      const played = activeVenue;
      void net.submitScore(sport, score).then((res) => {
        if (activeVenue !== played || !finishedModal) return;
        leaderboards = res.leaderboards;
        const title = res.isRecord ? `${headline} · New Best!` : headline;
        setText('#vModalTitle', title);
        renderLeaderboardRows(
          el('#vLeaderboard'),
          sport,
          leaderboards[sport] || [],
          net.getSession().displayName,
        );
      });
    },
    getLeaderboards() {
      return leaderboards;
    },
    getPlayerName() {
      return net.getSession().displayName;
    },
  };

  const walk = parkWalk(ctx, net, ui, cast, swing, clearInput, select);
  const { park } = walk;
  el('#vCup').onclick = openCup;
  const shortcuts = ui.querySelectorAll<HTMLButtonElement>('#vStations [data-sport]');
  shortcuts.forEach(
    (button) => (button.onclick = () => switchSport(button.dataset.sport as Sport)),
  );
  let playing = false;
  function select(sport: Sport) {
    activeVenue = getOrBuildVenue(sport);
    setText('#vPlace', 'Northstar Park');
    shortcuts.forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.sport === sport)),
    );
    if (active) matches.select(sport);
  }
  function frameVenue() {
    if (!activeVenue) return;
    playing = activeVenue.isPlaying();
    const sport = activeVenue.sport;
    const skiing = playing && sport === 'Skiing';
    park.root.visible = !skiing;
    if (venues.Skiing) venues.Skiing.root.visible = skiing;
    const x = playing && !skiing ? centres[sport] + lane(sport, matches.slot) : 0;
    park.grounds.position.x = -x;
    for (const s of ['Bowling', 'Archery'] as const) {
      const v = venues[s]!;
      const slot = playing && s === sport ? matches.slot : 1;
      v.root.position.x = centres[s] + lane(s, slot) - x;
      park.gates.get(s)!.visible = !playing || s !== sport;
    }
    ui.classList.toggle('roaming', !playing);
    if (playing) {
      const a = ctx.player;
      activeVenue.root.add(a.root, a.shade, a.penumbra);
      a.setVisible(true);
      a.setSpeechBubble(null);
      a.root.rotation.set(0, 0, 0);
    } else {
      activeVenue.enter(ctx.player);
      clearInput();
    }
    scene.fog = new T.FogExp2('#8daac9', skiing ? 0.008 : 0.0067);
    camera.updateMatrixWorld(true);
    park.root.updateMatrixWorld(true);
  }

  function getOrBuildVenue(sport: Sport): Venue {
    if (!venues[sport]) {
      const v =
        sport === 'Bowling'
          ? createBowlingVenue(ctx)
          : sport === 'Archery'
            ? createArcheryVenue(ctx)
            : createSkiingVenue(ctx);
      venues[sport] = v;
      if (sport !== 'Skiing') park.root.add(v.root);
      else {
        v.root.visible = false;
        if (active && savedChildren.length) scene.add(v.root);
      }
      bursts[sport] = createVenueBurst(v.root);
    }
    return venues[sport]!;
  }

  function clearInput() {
    keys.clear();
    analog.set(0, 0);
    axes.set(0, 0);
    pointer = null;
    pointerDown = false;
    dragId = stickId = undefined;
    el('#vTouchStick i').style.transform = '';
  }

  function openModal(sport: Sport, title: string, subtitle: string, fromFinish: boolean) {
    clearInput();
    modalOpen = true;
    finishedModal = fromFinish;
    el('#vModal').hidden = false;
    el('#vModalIcon').innerHTML = icon(sport);
    el('#vModalTitle').textContent = title;
    el('#vModalSub').textContent = subtitle;

    const nameInput = el<HTMLInputElement>('#vNameInput');
    nameInput.value = net.getSession().displayName;
    renderLeaderboardRows(el('#vLeaderboard'), sport, leaderboards[sport] || [], nameInput.value);

    el('#vChoices').hidden = true;
    el('#vSwitch').hidden = el('#vPlayAgain').hidden = !fromFinish;
    el('#vWalkDoor').textContent = fromFinish ? 'Back to park' : 'Close';
    if (fromFinish) el('#vPlayAgain').focus({ preventScroll: true });
    else el('#vWalkDoor').focus({ preventScroll: true });
  }

  function closeModal() {
    modalOpen = false;
    finishedModal = false;
    el('#vModal').hidden = true;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function enter(sport: Sport, avatarId: string) {
    if (active) return;
    clearInput();
    closeModal();

    const player = avatars.get(avatarId) ?? avatars.get('girl_pigtails')!;
    ctx.player = player;
    for (const a of avatars.values()) a.setVisible(false);
    getOrBuildVenue('Bowling').enter(player);
    getOrBuildVenue('Archery').enter(player);
    select(sport);

    // Keep the village intact while the park owns the scene and camera.
    savedCamera.copy(camera);
    savedFog = scene.fog;
    savedChildren = scene.children.slice();
    scene.remove(...savedChildren);
    scene.add(park.root);
    if (venues.Skiing) scene.add(venues.Skiing.root);
    camera.far = 480;
    camera.updateProjectionMatrix();
    ui.hidden = false;
    el('#vSound').innerHTML = icon(audio.isMuted() ? 'mute' : 'volume');
    el('#vNote').hidden = true;
    audio.setInside(false);
    audio.setSpatialMix?.(0.15, 0, 0);
    audio.cue('bell');
    frameVenue();
    walk.arrive(centres[sport], 14, true);
    active = true;
    matches.enter(sport);
    void net.fetchLeaderboards().then((lb) => {
      leaderboards = lb;
    });
  }

  function exitToVillage() {
    if (!active || !activeVenue) return;
    const sport = activeVenue.sport;
    clearInput();
    closeModal();
    matches.exit();
    activeVenue.leave();

    active = false;
    ui.hidden = true;
    walk.clearAll();
    scene.remove(park.root);
    venues.Skiing?.root.removeFromParent();
    scene.add(...savedChildren);
    savedChildren = [];
    scene.fog = savedFog;

    camera.position.copy(savedCamera.position);
    camera.quaternion.copy(savedCamera.quaternion);
    camera.far = savedCamera.far;
    camera.fov = savedCamera.fov;
    camera.updateProjectionMatrix();

    audio.setInside(false);
    audio.cue('woodStep');
    activeVenue = null;
    onExit(sport);
  }

  // -------------------------------------------------------------------------
  // UI Button Handlers
  // -------------------------------------------------------------------------
  el('#vVillage').onclick = exitToVillage;
  el('#vStepBack').onclick = () => {
    if (!activeVenue) return;
    if (matches.locked) return matches.leave();
    clearInput();
    activeVenue.stepBack();
  };

  el('#vBoardBtn').onclick = () => {
    if (!activeVenue) return;
    const current = activeVenue;
    openModal(current.sport, current.title + ' Board', 'Village personal bests & friends', false);
    void net.fetchLeaderboards().then((lb) => {
      leaderboards = lb;
      if (activeVenue === current && modalOpen && !finishedModal && !matches.locked) {
        renderLeaderboardRows(
          el('#vLeaderboard'),
          current.sport,
          lb[current.sport] || [],
          nameInput.value,
        );
      }
    });
  };

  el('#vSound').onclick = () => {
    document.getElementById('sound')?.click();
    el('#vSound').innerHTML = icon(audio.isMuted() ? 'mute' : 'volume');
  };

  el('#vPrompt').onclick = () => {
    if (!activeVenue) return;
    if (matches.locked) return;
    if (canStart) activeVenue.startActivity();
  };

  el('#vJumpBtn').onpointerdown = (e) => {
    e.preventDefault();
    if (matches.ready) {
      if (activeVenue?.isPlaying()) activeVenue.jump();
      else walk.jump();
    }
  };

  el('#vWalkDoor').onclick = () => {
    const wasFinished = finishedModal;
    closeModal();
    if (wasFinished && activeVenue) {
      activeVenue.stepBack();
    }
  };

  el('#vExitVillage').onclick = () => {
    exitToVillage();
  };

  function switchSport(sport: Sport) {
    if (!activeVenue || matches.locked) return;
    clearInput();
    closeModal();
    activeVenue.leave();
    el('#vNote').hidden = true;
    select(sport);
    frameVenue();
    walk.travel(sport);
    ctx.audio.cue('woodStep');
  }
  el('#vSwitch').onclick = () => {
    const choices = el('#vChoices');
    choices.replaceChildren();
    for (const sport of ['Bowling', 'Archery', 'Skiing'] as const)
      if (sport !== activeVenue?.sport) {
        const button = document.createElement('button');
        button.innerHTML = icon(sport) + sport;
        button.onclick = () => switchSport(sport);
        choices.append(button);
      }
    choices.hidden = !choices.hidden;
  };
  el('#vBoost').onclick = () => activeVenue?.key?.('ShiftLeft');
  ui.querySelectorAll<HTMLButtonElement>('#vBalls button').forEach(
    (b, i) => (b.onclick = () => activeVenue?.key?.('Digit' + (i + 1))),
  );
  el('#vPlayAgain').onclick = () => {
    closeModal();
    activeVenue?.startActivity();
  };

  const nameInput = el<HTMLInputElement>('#vNameInput');
  nameInput.onchange = () => {
    const cleaned = net.setDisplayName(nameInput.value);
    nameInput.value = cleaned;
    if (activeVenue) {
      renderLeaderboardRows(
        el('#vLeaderboard'),
        activeVenue.sport,
        leaderboards[activeVenue.sport] || [],
        cleaned,
      );
    }
  };

  // -------------------------------------------------------------------------
  // Keyboard, Pointer & Touch Input
  // -------------------------------------------------------------------------
  function onKey(e: KeyboardEvent) {
    if (document.getElementById('northstar')) return;
    if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!modalOpen && walk.key(e)) return;
    if (modalOpen) {
      if (document.activeElement === nameInput && e.code !== 'Escape') return;
      if (e.code === 'Escape' && e.type === 'keydown' && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        el('#vWalkDoor').click();
      }
      return;
    }

    e.stopImmediatePropagation();
    if (matches.locked) {
      if (e.code === 'Escape' && e.type === 'keydown' && !e.repeat) {
        e.preventDefault();
        matches.leave();
        return;
      }
      if (!matches.ready) return;
    }
    if (e.type === 'keydown' && !e.repeat && e.code === 'KeyP' && !matches.locked) {
      el('#vTogether').click();
      return;
    }
    if (e.type === 'keyup') {
      keys.delete(e.code);
      if ((e.code === 'Space' || e.code === 'Enter') && activeVenue?.isPlaying()) {
        activeVenue.release();
      }
      return;
    }

    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      if (activeVenue?.isPlaying()) {
        clearInput();
        activeVenue.stepBack();
      } else {
        exitToVillage();
      }
      return;
    }

    keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'KeyM') {
      e.preventDefault();
      el('#vSound').click();
      return;
    }

    if (!activeVenue) return;

    if (!activeVenue.isPlaying()) {
      if (e.code === 'KeyF' || e.code === 'Enter') {
        e.preventDefault();
        if (canStart) activeVenue.startActivity();
      }
      return;
    }

    activeVenue.key?.(e.code);
    // Active play keys
    if (e.code === 'Space') {
      e.preventDefault();
      if (activeVenue.sport === 'Skiing') activeVenue.jump();
      else activeVenue.press();
    } else if (e.code === 'Enter') {
      e.preventDefault();
      activeVenue.press();
    }
  }

  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  window.addEventListener('blur', () => {
    if (active) {
      clearInput();
      if (matches.ready) activeVenue?.release();
    }
  });

  const field = el('#vField');
  const stick = el('#vTouchStick');

  function updatePointerNdc(e: PointerEvent) {
    pointer = new T.Vector2(
      (e.clientX / window.innerWidth) * 2 - 1,
      1 - (e.clientY / window.innerHeight) * 2,
    );
  }

  field.onwheel = (e) => {
    if (!playing && !modalOpen) walk.zoom(e.deltaY);
  };
  field.oncontextmenu = (e) => e.preventDefault();
  field.onpointerdown = (e) => {
    if (!matches.ready || !activeVenue || modalOpen || dragId !== undefined) return;
    if (e.button === 2 && playing && activeVenue.sport === 'Skiing') {
      activeVenue.key?.('ShiftLeft');
      return;
    }
    field.setPointerCapture(e.pointerId);
    dragId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    pointerDown = true;

    if (activeVenue.isPlaying()) {
      updatePointerNdc(e);
      if (activeVenue.sport === 'Bowling') {
        clickRay.setFromCamera(pointer!, ctx.camera);
        if (activeVenue.onClickWorld(clickRay) === 'start') return;
      }
      if (activeVenue.sport !== 'Skiing') activeVenue.press(pointer);
    }
  };

  field.onpointermove = (e) => {
    if (!matches.ready || !activeVenue || modalOpen) return;
    if (!activeVenue.isPlaying() && e.pointerId === dragId) walk.rotate(e.movementX, e.movementY);
    if (activeVenue.isPlaying()) {
      if (e.pointerId === dragId || (activeVenue.sport !== 'Skiing' && e.pointerType === 'mouse')) {
        updatePointerNdc(e);
      }
    }
  };

  field.onpointerup = field.onpointercancel = (e) => {
    if (e.pointerId !== dragId) return;
    dragId = undefined;
    pointerDown = false;

    if (!matches.ready || !activeVenue || modalOpen) return;

    if (activeVenue.isPlaying()) {
      activeVenue.release();
      if (
        activeVenue.sport === 'Skiing' ||
        (e.pointerType === 'touch' && activeVenue.sport === 'Bowling')
      )
        pointer = null;
      return;
    }

    // A short tap on a sign travels to that station or starts the selected sport.
    if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 8) {
      clickNdc.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        1 - (e.clientY / window.innerHeight) * 2,
      );
      clickRay.setFromCamera(clickNdc, camera);
      for (const [sport, gate] of park.gates) {
        if (clickRay.intersectObject(gate, true).length) {
          if (activeVenue.sport !== sport) switchSport(sport);
          else activeVenue.startActivity();
          return;
        }
      }
      if (activeVenue.onClickWorld(clickRay) === 'start') activeVenue.startActivity();
    }
  };

  function handleStick(e: PointerEvent) {
    if (stickId !== e.pointerId) return;
    const b = stick.getBoundingClientRect();
    analog
      .set((e.clientX - b.left) / b.width - 0.5, (e.clientY - b.top) / b.height - 0.5)
      .multiplyScalar(2.3)
      .clampLength(0, 1);
    el('#vTouchStick i').style.transform = `translate(${analog.x * 72}%, ${analog.y * 72}%)`;
  }

  stick.onpointerdown = (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(stickId);
    handleStick(e);
  };
  stick.onpointermove = handleStick;
  stick.onlostpointercapture = () => {
    analog.set(0, 0);
    stickId = undefined;
    el('#vTouchStick i').style.transform = '';
  };

  function update(dt: number) {
    if (!active || !activeVenue || modalOpen) return;
    const run = matches.tick();
    if (playing !== activeVenue.isPlaying()) frameVenue();
    if (!run) {
      walk.publish(playing);
      return;
    }
    elapsed += dt;

    const axis = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    axes
      .set(
        axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft'),
        axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp'),
      )
      .clampLength(0, 1);
    if (analog.lengthSq() > 0.002) axes.copy(analog);
    if (axes.lengthSq() > 0.01 && !pointerDown) pointer = null;

    const input = {
      axes,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      pointer,
      pointerDown,
    };
    if (!playing) walk.update(dt, input, activeVenue.sport);
    else if (matches.staging) activeVenue.update(0, elapsed, input);
    else if (activeVenue.sport === 'Skiing') {
      // Keep collision steps small even when the render thread skips a frame.
      let remaining = matches.playing ? matches.raceStep() : dt;
      while (remaining > 0.00001 && activeVenue.isPlaying()) {
        const step = remaining < 0.018 ? remaining : Math.min(remaining, 1 / 60);
        activeVenue.update(step, elapsed, input);
        remaining -= step;
      }
    } else activeVenue.update(dt, elapsed, input);
    if (matches.playing && !matches.ready) {
      el('#vHelp').hidden = el('#vTouchStick').hidden = el('#vJumpBtn').hidden = true;
    }

    if (park.root.visible) park.update(elapsed);
    walk.publish(playing);
    bursts[activeVenue.sport]?.tick(dt);

    if (noticeTimer > 0) {
      noticeTimer -= dt;
      if (noticeTimer <= 0) el('#vNote').hidden = true;
    }
  }

  return {
    get active() {
      return active;
    },
    enter,
    switchSport,
    suspend() {
      clearInput();
      walk.publish(true);
    },
    get canOpenCup() {
      return !matches.locked && !activeVenue?.isPlaying() && !modalOpen;
    },
    get paused() {
      return active && (modalOpen || matches.table?.phase === 'result');
    },
    exitToVillage,
    update,
    get status() {
      return activeVenue
        ? {
            ...activeVenue.getStatus(),
            park: walk.status,
            slot: matches.slot,
            received: matches.samples.size,
            match: matches.table,
            ready: matches.ready,
            guests: [...matches.guests.values()].filter((a) => a.root.visible).length,
          }
        : null;
    },
  };
}
