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
  onExit: (sport: Sport) => void,
  grant: (amount: number) => void,
) {
  const { scene, camera } = world;
  const ui = createVenueHud();
  const el = <E extends HTMLElement = HTMLElement>(q: string) => ui.querySelector<E>(q)!;

  const setText = (q: string, value: string) => {
    const node = el(q);
    if (node.textContent !== value) node.textContent = value;
  };

  // Dedicated player avatars inside venues (matching current village character)
  const avatars = new Map<string, Actor>();
  for (const id of ['girl_pigtails', 'boy_striped'] as const) {
    const a = await cast.spawnExtraActor(id, '');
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

  let leaderboards: LeaderboardsMap = await net.fetchLeaderboards();
  let currentPromptAction: 'exit' | 'start' | null = null;

  const venues: Partial<Record<Sport, Venue>> = {};
  const bursts: Partial<Record<Sport, ReturnType<typeof createVenueBurst>>> = {};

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

  function reward(sport: Sport, score: number) {
    const amount = Math.min(
      8,
      2 + Math.floor(score / { Bowling: 18, Archery: 36, Skiing: 110 }[sport]),
    );
    grant(amount);
    return ' +' + amount + ' timber';
  }
  const matches = createMatches(ui, net, {
    venue: () => activeVenue,
    player: () => ctx.player,
    spawn: (id) => cast.spawnExtraActor(id, ''),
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
      ui.dataset.game = activeVenue?.sport;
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
      if (opts.prompt) {
        promptBtn.hidden = false;
        setText('#vPrompt', opts.prompt);
        currentPromptAction =
          opts.prompt.toLowerCase().includes('exit') ||
          opts.prompt.toLowerCase().includes('village')
            ? 'exit'
            : 'start';
      } else {
        promptBtn.hidden = true;
        currentPromptAction = null;
      }

      const showHelp = Boolean(opts.hint) || opts.power !== undefined;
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
      noticeTimer = 1.45;
    },
    burst(pos, color, count = 65) {
      if (!activeVenue) return;
      bursts[activeVenue.sport]?.burst(pos, color, count);
    },
    finish(score, headline, detail) {
      if (!activeVenue || matches.locked) return;
      const sport = activeVenue.sport;
      clearInput();
      audio.cue('win');
      const summary = detail + ' ·' + reward(sport, score);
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
    requestExit() {
      exitToVillage();
    },
    getLeaderboards() {
      return leaderboards;
    },
    getPlayerName() {
      return net.getSession().displayName;
    },
  };

  function getOrBuildVenue(sport: Sport): Venue {
    if (!venues[sport]) {
      const v =
        sport === 'Bowling'
          ? createBowlingVenue(ctx)
          : sport === 'Archery'
            ? createArcheryVenue(ctx)
            : createSkiingVenue(ctx);
      venues[sport] = v;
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
    el('#vWalkDoor').textContent = fromFinish ? 'Back to Door' : 'Close';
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
    active = true;
    clearInput();
    closeModal();

    const venue = getOrBuildVenue(sport);
    activeVenue = venue;

    // Move chosen player avatar into this venue's scene graph
    for (const a of avatars.values()) a.setVisible(false);
    const player = avatars.get(avatarId) ?? avatars.get('girl_pigtails')!;
    ctx.player = player;
    venue.root.add(player.root, player.shade, player.penumbra);
    player.setVisible(true);

    // Preserve village scene state & swap cleanly into the cottage's venue
    savedCamera.copy(camera);
    savedFog = scene.fog;
    savedChildren = scene.children.slice();
    scene.remove(...savedChildren);
    scene.add(venue.root);

    camera.far = 480;
    camera.updateProjectionMatrix();
    scene.fog = new T.FogExp2('#7386ad', venue.indoors ? 0.0045 : 0.0092);

    ui.hidden = false;
    setText('#vPlace', venue.title);
    el('#vSound').innerHTML = icon(audio.isMuted() ? 'mute' : 'volume');
    el('#vNote').hidden = true;

    audio.setInside(venue.indoors);
    audio.setSpatialMix?.(venue.indoors ? 0.5 : 0.15, 0, 0);
    audio.cue('woodStep');

    venue.enter(player);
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
    scene.remove(activeVenue.root);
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
  el('#vStepBack').onclick = () => {
    if (!activeVenue) return;
    if (matches.locked) return matches.leave();
    clearInput();
    activeVenue.stepBack();
  };

  el('#vBoardBtn').onclick = () => {
    if (!activeVenue) return;
    void net.fetchLeaderboards().then((lb) => {
      leaderboards = lb;
      if (activeVenue && !matches.locked) {
        openModal(
          activeVenue.sport,
          `${activeVenue.title} Board`,
          'Village personal bests & friends',
          false,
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
    if (currentPromptAction === 'exit') exitToVillage();
    else activeVenue.startActivity();
  };

  el('#vJumpBtn').onpointerdown = (e) => {
    e.preventDefault();
    if (matches.ready) activeVenue?.jump();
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
    if (!activeVenue) return;
    clearInput();
    closeModal();
    matches.exit();
    activeVenue.leave();
    scene.remove(activeVenue.root);
    el('#vNote').hidden = true;
    noticeTimer = 0;
    activeVenue = getOrBuildVenue(sport);
    scene.add(activeVenue.root);
    activeVenue.root.add(ctx.player.root, ctx.player.shade, ctx.player.penumbra);
    ctx.player.setVisible(true);
    ctx.player.root.rotation.set(0, 0, 0);
    scene.fog = new T.FogExp2('#7386ad', activeVenue.indoors ? 0.0045 : 0.0092);
    audio.setInside(activeVenue.indoors);
    setText('#vPlace', activeVenue.title);
    activeVenue.enter(ctx.player);
    matches.enter(sport);
    activeVenue.startActivity();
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
    if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (modalOpen) {
      if (document.activeElement === nameInput) return;
      if (e.code === 'Escape' && e.type === 'keydown' && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeModal();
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
      if (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'KeyE') {
        e.preventDefault();
        if (currentPromptAction === 'exit') exitToVillage();
        else if (currentPromptAction === 'start') activeVenue.startActivity();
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

  field.oncontextmenu = (e) => e.preventDefault();
  field.onpointerdown = (e) => {
    if (!matches.ready || !activeVenue || modalOpen || dragId !== undefined) return;
    if (e.button === 2 && activeVenue.sport === 'Skiing') {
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

    // Click in 3D while roaming inside the venue (click the Exit Door or start station!)
    if (Math.hypot(e.clientX - downX, e.clientY - downY) <= 8) {
      clickNdc.set(
        (e.clientX / window.innerWidth) * 2 - 1,
        1 - (e.clientY / window.innerHeight) * 2,
      );
      clickRay.setFromCamera(clickNdc, camera);
      const hit = activeVenue.onClickWorld(clickRay);
      if (hit === 'exit') exitToVillage();
      else if (hit === 'start') activeVenue.startActivity();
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
    if (!matches.tick()) return;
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
    if (matches.staging) activeVenue.update(0, elapsed, input);
    else if (matches.playing && activeVenue.sport === 'Skiing') {
      // Keep collision steps small even when the render thread skips a frame.
      let remaining = matches.raceStep();
      while (remaining > 0.00001) {
        const step = Math.min(remaining, 1 / 60);
        activeVenue.update(step, elapsed, input);
        remaining -= step;
      }
    } else activeVenue.update(dt, elapsed, input);
    if (matches.playing && !matches.ready) {
      el('#vHelp').hidden = el('#vTouchStick').hidden = el('#vJumpBtn').hidden = true;
    }

    // activeVenue.update() may have triggered exitToVillage() via the Exit Door!
    if (!active || !activeVenue) return;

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
    exitToVillage,
    update,
    get status() {
      return activeVenue
        ? {
            ...activeVenue.getStatus(),
            match: matches.table,
            ready: matches.ready,
            guests: [...matches.guests.values()].filter((a) => a.root.visible).length,
          }
        : null;
    },
  };
}
