import {
  createRink,
  unpackRink,
  rival,
  stepRink,
  STEP,
  R,
  PUCK,
  W,
  H,
  type Rink,
  type Game,
  type Packet,
  type Control,
} from '../../../server/rink.mjs';
import type { StageHandle } from '../../stageblock/stage';
import type { AudioModule, WorldBuildContext } from '../../world/types';
import type { createNestNetwork } from '../net';
import type { Sport } from '../games/events';
import { book, daily, dailyReward, festival, games, record, targets } from './passport';
import { ice } from './ice';
import './cup.css';

type Mode = 'solo' | 'couch' | 'online';
type Screen =
  'home' | 'rules' | 'friend' | 'records' | 'queue' | 'play' | 'paused' | 'result' | 'error';
type Options = {
  stage: StageHandle;
  worldCtx: WorldBuildContext;
  net: ReturnType<typeof createNestNetwork>;
  audio: AudioModule;
  exit: (sport?: Sport | 'fireworks') => void;
  grant: (n: number) => void;
};
const glyphs = {
  hockey: '<path d="M21 2 10 19q-1 2-4 2H2v-4h7L19 2z"/><ellipse cx="18" cy="20" rx="4" ry="2"/>',
  rush: '<path d="m13 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/><path d="M2 19h2M1 15h3"/>',
  Bowling:
    '<circle cx="16" cy="16" r="6"/><path d="M7 21H3c-3-7 3-9 2-15S12 1 10 7q-1 3 1 5M5 9h4m5 5h.1m3 0h.1m-2 3h.1"/>',
  Archery:
    '<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="M11 13 22 2m-5 5V3l3-2v3h3l-2 3z"/>',
  Skiing:
    '<circle cx="15" cy="4" r="2"/><path d="M2 13l17 8 3-1M7 15l6-3-5-3 5-3 5 4 4-1M3 7l14 3"/>',
  cup: '<path d="M6 3h12v5c0 4-2.5 7-6 7S6 12 6 8zM6 5H2c0 5 2 6 5 6m11-6h4c0 5-2 6-5 6m-5 4v5m-4 1h8"/>',
  back: '<path d="m14 5-7 7 7 7"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
};
const icon = (id: keyof typeof glyphs) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true">' + glyphs[id] + '</svg>';
const idle = (): Control => ({ x: 0, y: 0, dash: false });
export function openCup({ stage, worldCtx, net, audio, exit, grant }: Options, initial?: Game) {
  const root = document.createElement('dialog');
  root.id = 'northstar';
  root.setAttribute('aria-label', 'Northstar Games');
  root.innerHTML = `
 <div class="cup-sky"></div>
 <div class="cup-tools"><button data-act="back" aria-label="Back">${icon('back')}<span>Back</span></button><button data-act="sound" aria-label="Sound"></button></div>
 <div class="cup-field" hidden>
 <div class="cup-score"><span><b></b><strong>0</strong></span><time></time><span><strong>0</strong><b></b></span></div>
 <div class="cup-input" role="application" aria-label="Northstar ice rink"></div>
 <div class="cup-foot"><button data-act="view" aria-label="Switch camera, current view Wide" title="Switch camera (V)">Wide</button><small></small><button data-act="dash">Dash</button></div>
 </div>
 <main></main>`;
  document.body.append(root);
  const el = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const main = el('main'),
    field = el('.cup-field'),
    inputSurface = el('.cup-input'),
    view = el('button[data-act=view]'),
    dash = el<HTMLButtonElement>('[data-act=dash]'),
    back = el('[data-act=back]'),
    sound = el('[data-act=sound]');
  const rink = ice(stage, worldCtx, root, field, audio);
  const keys = new Set<string>();
  const abort = new AbortController(),
    opts = { signal: abort.signal };
  const touch = matchMedia('(pointer:coarse)').matches;
  let screen: Screen = 'home',
    mode: Mode = 'solo',
    game: Game = initial || 'hockey',
    level = 0,
    seat = 0;
  let state: Rink,
    bot = idle(),
    lastSend = 0,
    carry = 0,
    dashes = [false, false],
    online = false,
    waiting = 0,
    deadline = 0;
  let sent: Control | undefined;
  let friendCode = '';
  let lastFrame = 0,
    finishDelay = 0,
    queued = false;
  let target: { x: number; y: number; id: number } | undefined;
  let names = ['You', 'Pip'],
    series = [0, 0],
    crowned = false;
  const scoreNodes = field.querySelectorAll('strong'),
    clock = el('time');
  function clear() {
    keys.clear();
    target = undefined;
    dashes = [false, false];
    lastSend = 0;
    sent = undefined;
  }
  function leave() {
    if (online) net.sendRink({ phase: 'leave' });
    online = queued = false;
    deadline = waiting = 0;
  }
  function close(sport?: Sport | 'fireworks') {
    leave();
    abort.abort();
    net.watchRink();
    rink.dispose();
    root.close();
    root.remove();
    exit(sport);
  }
  function show(next: Screen, html = '') {
    clear();
    screen = next;
    root.dataset.screen = next;
    main.hidden = next === 'play';
    field.hidden = next !== 'play' && next !== 'paused';
    main.innerHTML = html;
    back.innerHTML =
      next === 'play' && mode !== 'online'
        ? icon('pause') + '<span>Pause</span>'
        : icon('back') + '<span>' + (next === 'play' ? 'Leave' : 'Back') + '</span>';
    back.setAttribute('aria-label', back.textContent!);
    if (next === 'play') {
      rink.resize();
      inputSurface.tabIndex = -1;
      inputSurface.focus({ preventScroll: true });
    } else (main.querySelector('button') || back).focus({ preventScroll: true });
    main.scrollTop = 0;
  }
  function syncSound() {
    sound.innerHTML = icon(audio.isMuted() ? 'mute' : 'sound');
    sound.setAttribute('aria-pressed', String(!audio.isMuted()));
  }
  let tomorrow = Infinity;
  function home() {
    const date = new Date();
    tomorrow = date.setHours(24, 0, 0, 0);
    leave();
    const card = book(),
      holiday = festival(),
      task = daily();
    const choice = (id: keyof typeof games) =>
      `<button data-act="${id}" class="event">${icon(id)}<span>${games[id]}<small>${targets[id]}${id === 'hockey' ? ' goals' : id === 'Skiing' ? ' m' : ' pts'}</small></span><i class="${card.has(id) ? 'lit' : ''}">★</i></button>`;
    show(
      'home',
      `<section class="cup-home">
    <div class="cup-mark"><i></i>${icon('cup')}<i></i></div>
    <h1>Northstar</h1>
    <div class="cup-ribbon">${holiday ? 'New Year Cup · 2027' : 'Winter Games'}</div>
    <div class="cup-new">${choice('hockey')}${choice('rush')}</div>
    <div class="cup-classics">${choice('Bowling')}${choice('Skiing')}${choice('Archery')}</div>
    <p class="cup-progress"><strong>★ ${card.count}/5</strong> ${card.count < 3 ? 'Earn 3 stars for a gold crown' : card.count === 5 ? 'Every star earned!' : 'Gold crown unlocked!'}<br><small>${task ? (task.done ? 'Today’s bonus earned · +7 timber' : task.label + ' today for +7 timber') : 'Hit each target in a single round.'}</small></p>
    ${holiday ? '<button class="cup-show" data-act="fireworks">Watch fireworks · Through Jan 4</button>' : ''}
   </section>`,
    );
  }
  function rules() {
    leave();
    series = [0, 0];
    const hockey = game === 'hockey';
    show(
      'rules',
      `<section class="cup-panel">
   ${icon(game)}<h2>${games[game]}</h2>
   <p>${hockey ? 'Defend your half. Knock the puck into the other net. First to 5 or most goals in 60 seconds wins.' : 'Grab stars for 35 seconds. Chain up to ×5. Gold triples your catch. Dash through red mines or lose 3 points.'}</p>
   <p class="cup-controls">${touch ? 'Drag to skate · Tap Dash' : 'WASD or arrows · Space to dash'}<br>${hockey ? 'Dash to lift a shot or block a high puck.' : 'Dash to jump for purple stars worth triple.'}</p>
   <div class="cup-options"><button data-act="solo">Solo · Easy</button><button data-act="hard">Solo · Pro</button></div>
   <div class="cup-options"><button data-act="online" ${net.connected ? '' : 'disabled'}>${net.connected ? 'Quick match' : 'Offline'}</button>
   <button data-act="friend" ${net.connected ? '' : 'disabled'}>Friend code</button></div>
   <button data-act="couch">Two on one keyboard</button>
   <small>Best · ${book().best(game)} ${hockey ? 'goals' : 'pts'} &nbsp; ★ Target · ${targets[game]}</small>
   <button data-act="records">${icon('cup')}Online records</button>
   </section>`,
    );
  }
  async function records() {
    const hockey = game === 'hockey';
    show(
      'records',
      `<section class="cup-panel">${icon('cup')}<h2>${hockey ? 'Fastest five' : 'Star Rush'}</h2>
   <p>${hockey ? 'Time to score five goals on the match clock' : 'Highest score in one match'} · Online</p>
   <ol class="cup-standings" aria-live="polite">Loading…</ol>
   <button data-act="rules">Choose opponent</button></section>`,
    );
    const list = el('ol');
    const online = net.connected;
    const rows = (await net.fetchLeaderboards())[game];
    if (!list.isConnected) return;
    list.textContent = '';
    if (!online || !rows) {
      list.textContent = 'Online records unavailable.';
      return;
    }
    if (!rows.length) {
      list.textContent = hockey ? 'Be the first to score five goals!' : 'Set the first record!';
      return;
    }
    for (const [i, row] of rows.slice(0, 10).entries()) {
      const li = document.createElement('li');
      const name = document.createElement('span'),
        score = document.createElement('strong');
      name.textContent = row.name;
      if (row.id === net.selfId) li.className = 'mine';
      score.textContent = hockey
        ? (75 - row.score / 120).toFixed(2) + ' s'
        : row.score + (row.score === 1 ? ' pt' : ' pts');
      li.append(String(i + 1), name, score);
      list.append(li);
    }
  }
  function message(reason: string) {
    leave();
    show(
      'error',
      '<section class="cup-panel"><h2>Back on ice</h2><p role="status"></p><button data-act="rules">Choose opponent</button></section>',
    );
    el('[role=status]').textContent = reason;
  }
  function friend() {
    show(
      'friend',
      `<form class="cup-panel">${icon(game)}<h2>Friend code</h2>
   <p>Choose any four digits. Have your friend enter the same code in ${games[game]}.</p>
   <input aria-label="Four-digit friend code" type="text" required pattern="[0-9]{4}" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="0000">
   <button type="submit">Meet on the ice</button></form>`,
    );
    const input = el<HTMLInputElement>('input');
    input.focus();
    el<HTMLFormElement>('form').onsubmit = (e) => {
      e.preventDefault();
      queue(input.value);
    };
  }
  function queue(code = '') {
    if (code && !/^[0-9]{4}$/.test(code)) return;
    friendCode = code;
    if (!net.connected) return message('You’re offline. You can still play Pip or a friend here.');
    mode = 'online';
    online = true;
    waiting = performance.now() + 5500;
    show(
      'queue',
      `<section class="cup-panel">${icon(game)}<h2>${code ? 'Code ' + code : 'Finding a rival…'}</h2><p role="status">Connecting to the rink</p><button data-act="rules">Cancel search</button></section>`,
    );
    net.sendRink({ phase: 'join', game, code });
  }
  function begin(s: Rink) {
    state = s;
    carry = finishDelay = 0;
    queued = false;
    bot = idle();
    rink.reset();
    crowned = book().count >= 3;
    show('play');
    field
      .querySelectorAll('b')
      .forEach((n, i) => (n.textContent = mode !== 'couch' && i === seat ? 'You' : names[i]));
    el('.cup-foot small').textContent =
      mode === 'couch'
        ? 'Red · WASD + Space    /    Teal · Arrows + Enter'
        : touch
          ? 'Drag to skate · Tap to dash'
          : 'WASD / arrows · Space to dash';
    dash.hidden = mode === 'couch';
    audio.cue('bell');
    paint(0);
  }
  function local(kind: Mode, hard = 0) {
    leave();
    mode = kind;
    seat = 0;
    level = hard;
    names = kind === 'couch' ? ['Red', 'Teal'] : ['You', hard ? 'Pip Pro' : 'Pip'];
    begin(createRink(game));
  }
  function result() {
    if (screen !== 'play') return;
    const a = state.players[0].points,
      b = state.players[1].points;
    const winner = a === b ? -1 : a > b ? 0 : 1;
    if (winner >= 0) series[winner]++;
    const me = state.players[mode === 'couch' && winner >= 0 ? winner : seat];
    const value = mode === 'couch' ? Math.max(a, b) : me.points;
    const award = record(game, value);
    const earned = value > 0 ? (winner === seat || mode === 'couch' ? 5 : 2) : 0;
    const extra = dailyReward(game, value);
    if (earned) grant(earned + extra);
    const title =
      winner < 0
        ? 'Draw!'
        : mode === 'couch'
          ? names[winner] + ' wins!'
          : winner === seat
            ? 'You win!'
            : 'Rival wins!';
    audio.cue(winner === seat || mode === 'couch' ? 'win' : 'bell');
    show(
      'result',
      `<section class="cup-panel">
   ${icon('cup')}<h2>${title}</h2>
   <div class="cup-teams"><b></b><b></b></div>
   <strong class="final-score"><span>${a}</span> : <span>${b}</span></strong>
   <p class="cup-series"></p>
   <p>${game === 'hockey' ? me.hits + ' returns' : 'Best chain ×' + me.best} ${earned ? '· +' + earned + ' timber' : ''}${extra ? ' · Daily +7' : ''}<br><strong>${award || 'Best · ' + book().best(game) + (game === 'hockey' ? ' goals' : ' pts')}</strong></p>
   <button data-act="again">Rematch</button><button data-act="home">All games</button>
   </section>`,
    );
    el('.cup-teams')
      .querySelectorAll('b')
      .forEach((node, i) => {
        node.textContent = mode !== 'couch' && i === seat ? 'You' : names[i];
      });
    const time =
      game === 'hockey' && Math.max(a, b) === 5
        ? 'Five goals in ' + (60 - state.left / 120).toFixed(2) + ' s · '
        : '';
    el('.cup-series').textContent = time + 'Series ' + series.join(' to ');
  }
  function pause() {
    if (mode === 'online' || screen !== 'play' || state.over) return;
    show(
      'paused',
      '<section class="cup-panel"><h2>Time out</h2><button data-act="resume">Resume</button><button data-act="home">All games</button></section>',
    );
  }
  function goBack() {
    if (screen === 'home') close();
    else if (screen === 'play' && mode !== 'online') pause();
    else if (screen === 'paused') show('play');
    else if (screen === 'queue' || screen === 'friend' || screen === 'records') rules();
    else home();
  }
  root.oncancel = (e) => {
    e.preventDefault();
    goBack();
  };
  root.onclick = (e) => {
    const act = (e.target as Element).closest('button')?.dataset.act;
    if (!act) return;
    if (act === 'view' && screen === 'play') {
      view.textContent = rink.toggle();
      view.setAttribute('aria-label', 'Switch camera, current view ' + view.textContent);
      target = undefined;
      paint(0);
      inputSurface.focus({ preventScroll: true });
    }
    if (act === 'back') goBack();
    if (act === 'sound') {
      document.getElementById('sound')?.click();
      syncSound();
    }
    if (act === 'hockey' || act === 'rush') {
      game = act;
      rules();
    }
    if (act === 'Bowling' || act === 'Archery' || act === 'Skiing' || act === 'fireworks')
      close(act);
    if (act === 'home') home();
    if (act === 'rules') rules();
    if (act === 'solo' || act === 'hard') local('solo', Number(act === 'hard'));
    if (act === 'couch') local('couch');
    if (act === 'online') queue();
    if (act === 'friend') friend();
    if (act === 'records') void records();
    if (act === 'resume') show('play');
    if (act === 'again') {
      if (mode !== 'online') local(mode, level);
      else {
        net.sendRink({ phase: 'again' });
        queued = true;
        el<HTMLButtonElement>('[data-act=again]').disabled = true;
        el('[data-act=again]').textContent = 'Waiting for rival…';
      }
    }
  };
  net.watchRink((msg: Packet | null) => {
    if (!online) return;
    if (!msg || msg.phase === 'closed') {
      if (screen === 'result') {
        leave();
        el('[data-act=again]').replaceWith('Rival left the rink');
        return;
      }
      return message(msg?.reason || 'Connection lost. Try a local round.');
    }
    if (msg.phase === 'waiting' && screen === 'queue') {
      waiting = 0;
      deadline = performance.now() + 95000;
      el('[role=status]').textContent = friendCode
        ? 'Waiting for your friend in ' + games[game] + '…'
        : 'Looking for another ' + games[game] + ' player…';
    }
    if (msg.phase === 'vote' && screen === 'result' && !queued)
      el('[data-act=again]').textContent = 'Accept rematch';
    if (msg.phase === 'start') {
      waiting = 0;
      seat = msg.seat;
      names = msg.names;
      lastFrame = performance.now();
      deadline = lastFrame + 6500;
      begin(msg.state);
    }
    if (msg.phase === 'frame' && screen === 'play') {
      lastFrame = performance.now();
      deadline = msg.state.over ? 0 : lastFrame + 6500;
      state = unpackRink(msg.state);
      state.events.forEach(rink.fx);
      if (state.over) result();
    }
  });
  window.addEventListener(
    'blur',
    () => {
      clear();
      if (online && screen === 'play') net.sendRink({ phase: 'input', control: idle() });
      pause();
    },
    opts,
  );
  window.addEventListener(
    'resize',
    () => {
      rink.resize();
      if (screen === 'paused') paint(0);
    },
    opts,
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) goBack();
        return;
      }
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyM' && !e.repeat) {
        sound.click();
        return;
      }
      if (screen !== 'play') return;
      if (e.code === 'KeyV' && !e.repeat) {
        e.preventDefault();
        e.stopImmediatePropagation();
        view.click();
        return;
      }
      if (
        ![
          'Space',
          'Enter',
          'ArrowUp',
          'ArrowLeft',
          'ArrowDown',
          'ArrowRight',
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
        ].includes(e.code)
      )
        return;
      if (e.code === 'Enter' && document.activeElement instanceof HTMLButtonElement) return;
      e.preventDefault();
      keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'Space') dashes[seat] = true;
      if (e.code === 'Enter' && mode === 'couch') dashes[1] = true;
    },
    { ...opts, capture: true },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts);
  inputSurface.onpointerdown = (e) => {
    if (target || mode === 'couch' || screen !== 'play') return;
    inputSurface.setPointerCapture(e.pointerId);
    target = { ...rink.point(e.clientX, e.clientY), id: e.pointerId };
  };
  inputSurface.onpointermove = (e) => {
    if (target?.id === e.pointerId)
      target = { ...rink.point(e.clientX, e.clientY), id: e.pointerId };
  };
  inputSurface.onpointerup =
    inputSurface.onlostpointercapture =
    inputSurface.onpointercancel =
      (e) => {
        if (target?.id === e.pointerId) target = undefined;
      };
  dash.onpointerdown = (e) => {
    e.preventDefault();
    dashes[seat] = true;
  };
  dash.onclick = (e) => {
    if (!e.detail) dashes[seat] = true;
  };
  function control(i: number): Control {
    const pressed = (key: string, arrow: string) =>
      Number(
        ((!i || mode !== 'couch') && keys.has('Key' + key)) ||
          ((i === 1 || mode !== 'couch') && keys.has('Arrow' + arrow)),
      );
    const dx = pressed('D', 'Right') - pressed('A', 'Left'),
      dy = pressed('S', 'Down') - pressed('W', 'Up');
    let x = rink.end ? -dy * rink.end : dx,
      y = rink.end ? dx * rink.end : dy;
    if (target && i === seat) {
      const p = state.players[i];
      x = target.x - p.x;
      y = target.y - p.y;
      const dist = Math.max(44, Math.hypot(x, y));
      x /= dist;
      y /= dist;
    }
    const dash = dashes[i];
    dashes[i] = false;
    return { x, y, dash };
  }
  function paint(dt: number) {
    const set = (node: Element, v: string) => {
      if (node.textContent !== v) node.textContent = v;
    };
    scoreNodes.forEach((n, i) => set(n, String(state.players[i].points)));
    set(
      clock,
      state.left > 0 ? Math.ceil(state.left / 120) + 's' : 'OT ' + Math.ceil(15 + state.left / 120),
    );
    clock.classList.toggle('close', state.left <= 1200);
    const cool = state.players[seat].cool;
    set(dash, cool > 0 ? cool.toFixed(1) + 's' : 'Dash');
    dash.classList.toggle('charging', cool > 0);
    rink.draw(state, dt, mode === 'couch' ? -1 : seat, crowned, target);
  }
  function update(dt: number) {
    const now = performance.now();
    if (screen === 'home' && Date.now() >= tomorrow) return home();
    if (waiting && now > waiting)
      return message('This server hasn’t opened the rink yet. Try a local game.');
    if (deadline && now > deadline) return message('No reply from the rink. Try again.');
    if (screen === 'rules') {
      const btn = el<HTMLButtonElement>('[data-act=online]');
      if (btn.disabled === net.connected) {
        btn.disabled = el<HTMLButtonElement>('[data-act=friend]').disabled = !net.connected;
        btn.textContent = net.connected ? 'Quick match' : 'Offline';
      }
    }
    if (screen !== 'play') {
      if (screen !== 'paused') rink.lobby(dt, game === 'hockey');
      return;
    }
    if (online) {
      if (now - lastSend >= 32 || dashes[seat]) {
        const input = control(seat);
        if (
          input.dash ||
          !sent ||
          input.x !== sent.x ||
          input.y !== sent.y ||
          now - lastSend >= 500
        ) {
          net.sendRink({ phase: 'input', control: input });
          lastSend = now;
          sent = input;
        }
      }
      // Predict only to the next packet. Each authoritative frame replaces this copy.
      const ahead = Math.min(0.05, (now - lastFrame) / 1000);
      const base = state;
      if (!base.ready && ahead > 0) {
        state = { ...base, players: base.players.map((p) => ({ ...p })), puck: { ...base.puck } };
        state.players.forEach((p) => {
          p.cool = Math.max(0, p.cool - ahead);
          p.dash = Math.max(0, p.dash - ahead);
        });
        for (const p of [...state.players, ...(game === 'hockey' ? [state.puck] : [])]) {
          if (p === state.puck)
            state.puck.height = Math.max(
              0,
              (base.puck.height || 0) + (base.puck.lift || 0) * ahead - 1200 * ahead * ahead,
            );
          const r = p === state.puck ? PUCK : R;
          const min = game === 'hockey' && p === state.players[1] ? W / 2 + r : r;
          const max = game === 'hockey' && p === state.players[0] ? W / 2 - r : W - r;
          p.x = Math.max(min, Math.min(max, p.x + p.vx * ahead));
          p.y = Math.max(r, Math.min(H - r, p.y + p.vy * ahead));
        }
      }
      paint(dt);
      state = base;
      return;
    }
    carry += dt;
    while (carry >= STEP && !state.over) {
      if (mode === 'solo' && state.tick % (level ? 10 : 21) === 0) bot = rival(state, level);
      stepRink(state, [control(0), mode === 'solo' ? bot : control(1)]);
      bot.dash = false;
      state.events.forEach(rink.fx);
      carry -= STEP;
    }
    paint(dt);
    if (state.over && (finishDelay += dt) > 0.72) result();
  }
  root.showModal();
  syncSound();
  if (initial) rules();
  else home();
  return {
    update,
    get status() {
      return { screen, state, seat, mode };
    },
  };
}
