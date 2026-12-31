import * as T from 'three';
import { landmarks } from './layout';
import { parcelNames, type districts } from './districts';
import { terrainHeightAt } from '../world/env';
import { element as el } from './controls';
import type { AudioModule } from '../world/types';
import './fair.css';

const games = {
  market: {
    title: 'Parcel Rush',
    intro: 'Match each color. A miss costs 2 seconds.',
  },
  curling: {
    title: 'Curling',
    intro: 'Aim for the center. Release in the gold band.',
  },
  bells: {
    title: 'Bell Echo',
    intro: 'Tap the bells in the order they light up.',
  },
};
type Game = keyof typeof games;
type Phase = 'ready' | 'play' | 'listen' | 'slide' | 'rest' | 'done';
type Area = ReturnType<typeof districts>;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function fair(
  areas: Area,
  camera: T.PerspectiveCamera,
  audio: AudioModule,
  open: (dlg: HTMLDialogElement) => void,
  close: (dlg: HTMLDialogElement) => void,
  burst: (x: number, y: number, z: number, count: number) => void,
  onScore: (game: string) => void,
) {
  const dialog = el<HTMLDialogElement>('fair');
  const title = el('fairTitle'),
    note = el('fairNote'),
    tally = el('fairTally'),
    status = el('fairStatus');
  const start = el<HTMLButtonElement>('fairStart'),
    keys = el('fairKeys'),
    rink = el('fairAim');
  const aim = el<HTMLInputElement>('fairSlider'),
    release = el<HTMLButtonElement>('fairRelease');
  const pointer = el('fairPointer');
  const buttons = Array.from(keys.querySelectorAll('button'));
  const { ice, bells, parcels } = areas;
  let game: Game = 'market',
    phase: Phase = 'ready',
    score = 0,
    best = 0,
    clock = 0,
    step = 0,
    order = 0;
  let power = 0,
    shot = 0,
    throwX = 0,
    throwZ = 0,
    drift = 0;
  const sequence: number[] = [];
  const glow = [0, 0, 0];
  const spot = new T.Vector3();

  const names = ['Left', 'Middle', 'Right'];
  const bestKey = () => 'nest:fair:' + game;
  function nearby(p: T.Vector3): Game | undefined {
    if (Math.abs(p.x - landmarks.market.x) < 7.5 && Math.abs(p.z - landmarks.market.z - 2) < 3.1)
      return 'market';
    if (Math.hypot(p.x - landmarks.curling.x, p.z - landmarks.curling.z - 7.4) < 3.4)
      return 'curling';
    if (Math.hypot(p.x - landmarks.bells.x, p.z - landmarks.bells.z - 1.4) < 3.6) return 'bells';
  }
  function updateTally() {
    const text =
      game === 'market'
        ? 'Packed ' + score + ' · ' + Math.ceil(Math.max(clock, 0)) + 's'
        : game === 'curling'
          ? 'Stone ' + (shot + 1) + '/3 · ' + score + ' pts'
          : 'Round ' + Math.min(5, score + 1) + '/5';
    if (phase === 'done') tally.textContent = '';
    else if (tally.textContent !== text) tally.textContent = text;
  }
  function announce(message: string, detail = '') {
    status.textContent = message;
    note.textContent = detail;
    updateTally();
  }
  function finish(message: string) {
    phase = 'done';
    const record = score > best;
    if (record) {
      best = score;
      try {
        localStorage.setItem(bestKey(), String(score));
      } catch {}
    }
    keys.hidden = rink.hidden = true;
    ice.guide.visible = false;
    start.hidden = false;
    start.textContent = 'Play again';
    announce(message, record ? 'New personal best!' : best ? 'Best · ' + best : '');
    if (score) {
      onScore(games[game].title);
      audio.cue('win');
      burst(spot.x, spot.y + 2, spot.z + (game === 'curling' ? -5.7 : 1), 36);
    }
  }
  function pickOrder() {
    order = (order + 1 + Math.floor(Math.random() * 2)) % 3;
    announce('Pack ' + parcelNames[order]);
  }
  function nextPattern() {
    phase = 'listen';
    clock = 0.55;
    step = 0;
    while (sequence.length < score + 3) sequence.push(Math.floor(Math.random() * 3));
    announce('Watch the bells', sequence.length + ' rings');
    buttons.forEach((b) => (b.disabled = true));
  }
  function light(i: number) {
    glow[i] = 0.46;
    audio.cue(game === 'bells' ? 'bell' : 'gift');
  }
  function nextStone() {
    phase = 'play';
    clock = 0;
    aim.value = '0';
    drift = [0, 1.5, -1.8][shot];
    ice.stone.position.set(0, 0.08, 6);
    ice.guide.visible = true;
    aim.disabled = release.disabled = false;
    announce(
      ['Straight shot', 'Curls right · Aim left', 'Curls left · Aim right'][shot],
      'Release in the gold band.',
    );
  }
  function begin() {
    start.hidden = true;
    clock = 25;
    step = score = shot = 0;
    sequence.length = 0;
    phase = 'play';
    keys.hidden = game === 'curling';
    rink.hidden = game !== 'curling';
    if (game === 'curling') nextStone();
    else if (game === 'market') pickOrder();
    else nextPattern();
  }
  function send() {
    if (game !== 'curling' || phase !== 'play') return;
    throwX = (Number(aim.value) / 100) * 3;
    throwZ = 7.2 + 7.8 * power;
    clock = 0;
    phase = 'slide';
    ice.guide.visible = false;
    aim.disabled = release.disabled = true;
    audio.cue('iceGlide');
  }
  function choose(i: number) {
    if (phase !== 'play' || game === 'curling') return;
    if (game === 'market') {
      if (i === order) {
        light(i);
        score++;
        pickOrder();
      } else {
        clock -= 2;
        audio.cue('woodStep');
        announce('Pack ' + parcelNames[order], '2 seconds lost');
      }
    } else {
      light(i);
      if (i !== sequence[step])
        return finish(
          'Missed ' + names[sequence[step]].toLowerCase() + ' · ' + score + '/5 rounds',
        );
      if (++step === sequence.length) {
        score++;
        if (score === 5) return finish('Perfect echo · 5/5 rounds');
        nextPattern();
      } else announce('Your turn', step + ' of ' + sequence.length + ' rings');
    }
  }
  function update(dt: number) {
    if (!dialog.open) return;
    // Frame the real stalls, bells and ice while the native dialog owns input.
    const lane = game === 'curling';
    const narrow = camera.aspect < 1;
    const width = game === 'market' ? 18.5 : 10;
    const height = lane
      ? Math.max(23, 9 / camera.aspect)
      : Math.max(game === 'market' ? 10 : 10.6, width / camera.aspect);
    const distance = height / (2 * Math.tan(T.MathUtils.degToRad(camera.fov * 0.5)));
    const elevation = lane ? 0.98 : narrow ? 0.43 : 0.32;
    const targetY = spot.y + (lane ? 0 : game === 'market' ? 1.82 : 1.75);
    const targetZ = spot.z + (lane ? 1.6 : 1);
    camera.position.set(
      spot.x,
      targetY + distance * Math.sin(elevation),
      targetZ + distance * Math.cos(elevation),
    );
    camera.lookAt(spot.x, targetY, targetZ);
    camera.updateMatrixWorld();
    if (document.hidden) return;
    for (let i = 0; i < 3; i++) {
      glow[i] = Math.max(0, glow[i] - dt);
      const strength = glow[i] / 0.46;
      buttons[i].classList.toggle('lit', strength > 0.17);
      if (game === 'bells') {
        const { pivot, brass, glow: halo } = bells[i];
        pivot.rotation.z = reduced.matches ? 0 : Math.sin(strength * 8) * strength * 0.34;
        brass.emissiveIntensity = 0.26 + strength * 2.5;
        halo.material.opacity = strength;
      } else if (game === 'market') {
        parcels[i].position.y = 1.74 + (reduced.matches ? 0 : Math.sin(strength * Math.PI) * 0.47);
      }
    }
    if (phase === 'ready' || phase === 'done') return;
    if (game === 'market') {
      clock -= dt;
      if (clock <= 0) finish(score + ' parcels packed');
      else updateTally();
    } else if (game === 'bells' && phase === 'listen') {
      clock -= dt;
      if (clock > 0) return;
      if (step < sequence.length) {
        const i = sequence[step++];
        light(i);
        announce(names[i], 'Watch · ' + step + ' of ' + sequence.length);
        clock = step === sequence.length ? 0.92 : 0.76;
      } else {
        phase = 'play';
        step = 0;
        buttons.forEach((b) => (b.disabled = false));
        announce('Your turn', 'Repeat ' + sequence.length + ' rings');
      }
    } else if (game === 'curling') {
      clock += dt;
      if (phase === 'play') {
        power = 0.5 - 0.5 * Math.cos(clock * (reduced.matches ? 1.3 : 2.35));
        pointer.style.transform = 'translateX(' + power * 100 + '%)';
        ice.guide.rotation.y = -Math.atan((Number(aim.value) * 0.03) / 11.7);
      } else if (phase === 'slide') {
        const t = Math.min(1, clock / 2.15),
          s = t * (2 - t);
        const x = throwX * s + drift * s * s;
        ice.stone.position.set(T.MathUtils.clamp(x, -3.24, 3.24), 0.14, 6 - throwZ * s);
        ice.stone.rotation.y = s * 9;
        if (t === 1) {
          const radius = Math.hypot(x, throwZ - 11.7);
          const pts =
            radius < 0.46 ? 5 : radius < 1.07 ? 3 : radius < 1.69 ? 2 : radius < 2.35 ? 1 : 0;
          score += pts;
          audio.cue(pts ? 'targetHit' : 'pinHit');
          if (pts) burst(spot.x + x, spot.y + 0.3, spot.z + 6 - throwZ, 12);
          announce(
            pts ? '+' + pts + ' points' : 'Outside the rings',
            radius.toFixed(2) + ' m from center',
          );
          phase = 'rest';
          clock = 0;
        }
      } else if (phase === 'rest' && clock > 1.45) {
        if (shot === 2) finish(score + ' of 15 points');
        else {
          shot++;
          nextStone();
        }
      }
    }
  }
  function leave() {
    for (const [i, b] of bells.entries()) {
      b.brass.emissiveIntensity = 0.26;
      b.glow.material.opacity = b.pivot.rotation.z = 0;
      parcels[i].position.y = 1.74;
      buttons[i].classList.remove('lit');
    }
    glow.fill(0);
    ice.stone.position.set(0, 0.08, 6);
    ice.guide.visible = false;
    close(dialog);
  }
  function play(p: T.Vector3) {
    const place = nearby(p);
    if (!place) return;
    game = place;
    phase = 'ready';
    const { x, z } = landmarks[game];
    spot.set(x, terrainHeightAt(x, z), z);

    best = 0;
    try {
      best = Number(localStorage.getItem(bestKey())) || 0;
    } catch {}
    dialog.dataset.game = game;
    keys.hidden = rink.hidden = true;
    buttons.forEach((b, i) => {
      b.disabled = false;
      b.querySelector('span')!.textContent = game === 'market' ? parcelNames[i] : names[i];
    });
    title.textContent = games[game].title;
    tally.textContent = best ? 'Best · ' + best : '';
    status.textContent =
      game === 'market' ? '25 seconds' : game === 'bells' ? '5 rounds' : '3 stones';
    note.textContent = games[game].intro;
    start.textContent = 'Start';
    start.hidden = false;
    open(dialog);
    start.focus();
  }
  start.onclick = begin;
  release.onclick = send;
  buttons.forEach((b, i) => (b.onclick = () => choose(i)));
  el('fairClose').onclick = leave;
  dialog.oncancel = (e) => {
    e.preventDefault();
    leave();
  };
  window.addEventListener('keydown', (e) => {
    if (!dialog.open) return;
    const action = e.code === 'Space' || e.code === 'KeyF';
    if (e.code === 'Escape' || e.code === 'Tab' || e.altKey || e.metaKey || e.ctrlKey) return;
    if (
      e.code === 'Space' &&
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible')
    )
      return;
    if (action || /^Digit[123]$/.test(e.code)) {
      e.preventDefault();
      if (e.repeat) return;
      if (action) {
        if (!start.hidden) begin();
        else send();
      } else choose(Number(e.code.at(-1)) - 1);
    } else if (
      game === 'curling' &&
      phase === 'play' &&
      ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)
    ) {
      e.preventDefault();
      aim.value = String(Number(aim.value) + (['ArrowLeft', 'KeyA'].includes(e.code) ? -5 : 5));
    }
  });
  return {
    play,
    update,
    label(p: T.Vector3) {
      const k = nearby(p);
      return k && 'Play ' + games[k].title;
    },
    get state() {
      return dialog.open ? { game, phase, score, step, order, sequence, shot, power, best } : null;
    },
  };
}
