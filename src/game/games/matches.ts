import { lane, slotFor } from '../../../server/park.mjs';
import type { ParkMessage } from '../net';
import type { Actor } from '../cast';
import type { createNestNetwork, Contest, Contender, SportMessage } from '../net';
import type { Sport, Venue } from './events';

const rules = {
  Bowling: 'Five frames on parallel lanes. Bowl at your own pace.',
  Archery: 'Nine arrows each. Same wind. Highest score wins.',
  Skiing: 'First across 450 m wins. Get back up after a fall.',
};
export const colors = ['#ffd476', '#84e8d2', '#ffa4bd', '#a8caff'];
type Sample = { data: number[]; at: number };
type Handlers = {
  venue: () => Venue | null;
  spawn: (id: Contender['avatar']) => Promise<Actor>;
  clear: () => void;
  park: (msg: ParkMessage | { phase: 'connection'; online: boolean }) => void;
  note: (msg: string) => void;
  bell: () => void;
  reward: (sport: Sport, score: number) => string;
  switchSport: (sport: Sport) => void;
};
// Frame the full row at rest. Allow room for a bowler to step sideways,
// including on portrait phones where the horizontal field of view is small.
export function lineup(match: Matches, aspect: number, fov: number) {
  const { sport, entries } = match.table!;
  const first = lane(sport, slotFor(0, entries.length));
  const last = lane(sport, slotFor(entries.length - 1, entries.length));
  const bowling = sport === 'Bowling';
  const half = (last - first) / 2 + (bowling ? 1.36 : 1.02);
  const depth = half / (Math.tan((fov * Math.PI) / 360) * aspect);
  const x = (first + last) / 2 - lane(sport, match.slot) - (bowling ? 0.3 : 0.34);
  const z = Math.max(bowling ? 8.25 : 8.5, (bowling ? 1.52 : 0.35) + depth);
  return { x, z, y: Math.max(3.15, 0.7 + z * 0.28) };
}
export type Matches = ReturnType<typeof createMatches>;

export function createMatches(
  ui: HTMLElement,
  net: ReturnType<typeof createNestNetwork>,
  h: Handlers,
) {
  const el = (id: string) => ui.querySelector<HTMLElement>('#' + id)!;
  const launch = el('vTogether'),
    panel = el('vTable'),
    board = el('vStandings'),
    signal = el('vCount');
  const start = el('vStartMatch') as HTMLButtonElement;
  let table: Contest | null = null;
  let watching: Sport | undefined,
    requested = false,
    staging = false,
    running = false,
    offset = 0,
    bestPing = Infinity;
  let lastSample = 0,
    lastBoard = 0,
    localDistance = 0,
    awaiting = false,
    clock = 0;
  let snow: { from: string; to: string } | undefined;
  const waiting: Record<Sport, number> = { Bowling: 0, Archery: 0, Skiing: 0 };
  function availability(sport: Sport, count: number) {
    waiting[sport] = count;
    const button = ui.querySelector<HTMLButtonElement>('#vStations [data-sport="' + sport + '"]')!;
    if (count) button.dataset.waiting = count + '/4';
    else delete button.dataset.waiting;
    button.setAttribute('aria-label', count ? sport + ', ' + count + ' of 4 waiting' : sport);
  }
  const samples = new Map<string, Sample>();
  const models = new Map<string, Actor>();
  const pool = new Map<string, Promise<Actor>>();
  const now = () => performance.now() + offset;
  const me = () => table?.entries.find((e) => e.id === net.selfId);
  const isResult = () => table?.phase === 'result';
  const canPlay = () =>
    !requested && (!table || (running && !awaiting && !isResult() && !me()?.done));
  const ping = () => net.sendSport({ phase: 'clock', sent: performance.now() });
  function watch() {
    if (!watching) return;
    bestPing = Infinity;
    net.sendSport({ phase: 'watch', sport: watching });
    ping();
  }
  function hideActors() {
    for (const a of models.values()) {
      a.setVisible(false);
      a.root.rotation.set(0, 0, 0);
    }
  }
  function reset() {
    el('vMatchSwitch').hidden = el('vMatchChoices').hidden = true;
    if (running || staging) h.venue()?.stepBack();
    hideActors();
    models.clear();
    samples.clear();
    snow = undefined;
    requested = staging = running = awaiting = false;
    table = null;
    localDistance = lastSample = lastBoard = clock = 0;
    h.clear();
    panel.hidden = signal.hidden = board.hidden = true;
    ui.classList.remove('matched');
    el('vBoardBtn').hidden = false;
    el('vStepBack').title = 'Step back to walk around (Esc)';
    el('vStepBack').querySelector('span')!.textContent = 'Step back';
    el('vStepBack').setAttribute('aria-label', 'Step back');
  }
  function leave() {
    if (table && !isResult()) net.sendSport({ phase: 'leave', id: table.id });
    reset();
  }
  function join() {
    if (requested || !watching || !net.connected || (!table && h.venue()?.isPlaying())) return;
    if (isResult()) reset();
    if (table) return;
    h.clear();
    requested = true;
    ping();
    net.sendSport({
      phase: 'join',
      sport: watching,
    });
  }
  launch.onclick = join;
  start.onclick = () => {
    if (isResult()) return join();
    if (table) net.sendSport({ phase: 'start', id: table.id });
  };
  el('vLeaveMatch').onclick = leave;
  function distance(e: Contender) {
    return e.done ? 450 : e === me() ? localDistance : (samples.get(e.id)?.data[0] ?? 0);
  }
  function label(e: Contender) {
    if (e.id === net.selfId) return 'You';
    return table!.entries.some((x) => x.id !== e.id && x.name === e.name)
      ? e.name + ' · ' + e.id.slice(0, 3)
      : e.name;
  }
  function format(e: Contender) {
    if (e.left) return 'Left';
    if (e.timedOut) return 'DNF';
    if (watching === 'Skiing')
      return e.done ? (e.score / 1000).toFixed(2) + ' s' : Math.floor(distance(e)) + ' m';
    if (watching === 'Archery') return e.score + ' pts · ' + e.count + '/9';
    return e.score + ' pts' + (e.done ? '' : ' · F' + e.frame);
  }
  function rows(node: HTMLElement, list: Contender[], lobby = false) {
    while (node.childElementCount > list.length) node.lastElementChild!.remove();
    list.forEach((e, i) => {
      let row = node.children[i] as HTMLElement;
      if (!row) {
        row = document.createElement('div');
        row.append(
          document.createElement('i'),
          document.createElement('span'),
          document.createElement('b'),
        );
        node.append(row);
      }
      const name = label(e),
        stats = lobby ? (i === 0 ? 'Host' : 'Ready') : format(e);
      const color = colors[table!.entries.indexOf(e)];
      if (row.style.getPropertyValue('--ribbon') !== color)
        row.style.setProperty('--ribbon', color);
      if (row.children[1].textContent !== name) row.children[1].textContent = name;
      if (row.children[2].textContent !== stats) row.children[2].textContent = stats;
    });
  }
  function showPanel() {
    const m = table!;
    const result = isResult();
    const host = m.entries[0].id === net.selfId;
    const ranking = [...m.entries].sort(
      (a, b) =>
        Number(b.done) - Number(a.done) ||
        (m.sport === 'Skiing' ? a.score - b.score : b.score - a.score),
    );
    const winner = ranking[0];
    const title = !winner.done
      ? 'Time’s up'
      : ranking[1]?.done && ranking[1].score === winner.score
        ? 'It’s a tie!'
        : winner.id === net.selfId
          ? 'You won!'
          : label(winner) + ' wins!';
    el('vTableTitle').textContent = result ? title : m.sport + ' · ' + m.entries.length + '/4';
    el('vRules').textContent = result
      ? m.sport === 'Skiing'
        ? '450 m · Finish times'
        : 'Final scores'
      : rules[m.sport];
    rows(el('vRoster'), result ? ranking : m.entries, !result);
    start.hidden = !result && !host;
    start.disabled = !result && m.entries.length < 2;
    start.textContent = result ? 'Play together again' : 'Start match';
    el('vLeaveMatch').textContent = result ? 'Back to park' : 'Leave';
    el('vWaiting').hidden = result;
    el('vWaiting').textContent =
      m.entries.length === 1
        ? 'Friends can join from the ' + m.sport + ' station.'
        : host
          ? 'Ready when you are.'
          : 'Waiting for the host to start…';
    panel.hidden = false;
    if (panel.contains(document.activeElement) === false)
      (start.disabled || start.hidden ? el('vLeaveMatch') : start).focus();
  }
  async function prepare(m: Contest) {
    const venue = h.venue()!;

    const guests = m.entries.filter((e) => e.id !== net.selfId);
    for (const [i, e] of guests.entries()) {
      const key = i + e.avatar;
      if (!pool.has(key)) pool.set(key, h.spawn(e.avatar));
      const actor = await pool.get(key)!;
      if (table?.id !== m.id || isResult()) return;
      actor.setVisible(false);
      actor.setLabel(label(e));
      venue.root.add(actor.root, actor.shade, actor.penumbra);
      models.set(e.id, actor);
    }
    // Put the entire team in view during the countdown.
    if (!running) {
      staging = true;
      venue.startActivity();
    }
  }
  function receive(msg: SportMessage) {
    if (!watching) return;
    if (
      msg.phase === 'walk' ||
      msg.phase === 'gone' ||
      msg.phase === 'arrival' ||
      msg.phase === 'say' ||
      msg.phase === 'social'
    )
      return h.park(msg);
    if (msg.phase === 'connection') {
      h.park(msg);
      if (msg.online) watch();
      else {
        if (table || requested) {
          reset();
          h.note('Disconnected · Match ended');
        }
        for (const sport of Object.keys(waiting) as Sport[]) availability(sport, 0);
      }
      return;
    }
    if (msg.phase === 'clock') {
      const t = performance.now(),
        rtt = t - msg.sent;
      if (rtt < bestPing) {
        bestPing = rtt;
        offset = msg.now - (t + msg.sent) / 2;
      }
      return;
    }
    if (msg.phase === 'open') {
      availability(msg.sport, msg.count);
      return;
    }
    if (msg.phase === 'closed') {
      if ((requested && !msg.id) || table?.id === msg.id) {
        reset();
        h.note(msg.reason);
      }
      return;
    }
    if (msg.phase === 'dust') {
      if (table?.id === msg.id && running) snow = msg;
      return;
    }
    if (msg.phase === 'sample') {
      if (table?.id === msg.id && !isResult()) samples.set(msg.from, msg);
      return;
    }
    if (msg.phase === 'state' && !msg.start && !requested && !table) {
      net.sendSport({ phase: 'leave', id: msg.id });
      return;
    }
    if (msg.sport !== watching || (!requested && table?.id !== msg.id)) return;
    const previous = table;
    table = msg;
    for (const entry of msg.entries) if (entry.left) models.get(entry.id)?.setVisible(false);
    requested = false;
    if (bestPing === Infinity) offset = msg.now - performance.now();
    ui.classList.add('matched');
    el('vBoardBtn').hidden = launch.hidden = true;
    if (msg.phase === 'result') {
      h.clear();
      h.bell();
      hideActors();
      board.hidden = signal.hidden = true;
      showPanel();
      const self = me();
      if (self?.done && previous?.phase !== 'result')
        el('vRules').textContent += h.reward(msg.sport, msg.sport === 'Skiing' ? 450 : self.score);
      const choice = el('vMatchSwitch');
      const alternatives = el('vMatchChoices');
      choice.hidden = false;
      choice.onclick = () => {
        alternatives.replaceChildren();
        for (const sport of ['Bowling', 'Archery', 'Skiing'] as const) {
          if (sport === msg.sport) continue;
          const button = document.createElement('button');
          button.textContent = sport;
          button.onclick = () => {
            reset();
            h.switchSport(sport);
          };
          alternatives.append(button);
        }
        alternatives.hidden = !alternatives.hidden;
      };
      return;
    }
    if (!msg.start) {
      showPanel();
      return;
    }
    if (!previous?.start) {
      panel.hidden = true;
      el('vStepBack').hidden = false;
      el('vStepBack').title = 'Leave match (Esc)';
      el('vStepBack').setAttribute('aria-label', 'Leave match');
      el('vStepBack').querySelector('span')!.textContent = 'Leave';
      h.clear();
      void prepare(msg);
      ping();
    }
    const old = previous?.entries.find((e) => e.id === net.selfId);
    if (old && me()!.count > old.count) awaiting = false;
    if (msg.sport !== 'Skiing' && running) {
      const shot = msg.entries.find(
        (e) =>
          e.id !== net.selfId &&
          e.count > (previous?.entries.find((x) => x.id === e.id)?.count ?? 0),
      );
      if (shot) h.note(label(shot) + (shot.last ? '  +' + shot.last : ' missed'));
    }
    lastBoard = 0;
  }
  net.watchSports(receive);
  function tick() {
    const m = table;
    launch.hidden = !!m || requested || !net.connected || !!h.venue()?.isPlaying();
    const open = watching ? waiting[watching] : 0;
    const text =
      open === 4 ? 'Table full' : open ? 'Join ' + watching + ' · ' + open + '/4' : 'Play together';
    if (el('vTogetherLabel').textContent !== text) el('vTogetherLabel').textContent = text;
    (launch as HTMLButtonElement).disabled = open === 4;
    if (!m) return !requested;
    if (!m.start || isResult()) return false;
    const t = now() - m.start;
    if (t < 0) {
      const n = String(Math.min(3, Math.ceil(-t / 1000)));
      if (signal.hidden || signal.textContent !== n) {
        signal.textContent = n;
        signal.hidden = false;
        h.bell();
      }
      return staging;
    }
    if (!running) {
      signal.hidden = true;
      running = true;
      h.clear();
      if (staging) {
        staging = false;
        h.bell();
        h.note(m.sport === 'Skiing' ? 'Go! · 450 m' : 'Go!');
      } else h.venue()!.startActivity();
    }
    if (performance.now() - lastBoard > 100 || !lastBoard) {
      lastBoard = performance.now();
      board.hidden = false;
      const text = me()?.done
        ? 'Waiting for the others'
        : m.sport === 'Skiing'
          ? '450 m · ' + (t / 1000).toFixed(1) + ' s'
          : m.sport === 'Bowling'
            ? 'Five frames'
            : 'Nine arrows';
      if (el('vTurn').textContent !== text) el('vTurn').textContent = text;
      rows(el('vLiveRows'), m.entries);
    }
    return true;
  }
  return {
    enter(sport: Sport) {
      watching = sport;
      for (const event of Object.keys(waiting) as Sport[]) availability(event, 0);
      watch();
    },
    select(sport: Sport) {
      if (watching === sport || table || requested) return;
      watching = sport;
      watch();
    },
    exit() {
      reset();
      net.sendSport({ phase: 'exit' });
      watching = undefined;
    },
    get locked() {
      return requested || !!table;
    },
    get staging() {
      return staging;
    },
    get playing() {
      return staging || running;
    },
    get table() {
      return table;
    },
    get self() {
      return me();
    },
    get time() {
      return table ? (now() - table.start) / 1000 : 0;
    },
    get slot() {
      return table ? slotFor(table.entries.indexOf(me()!), table.entries.length) : 1;
    },
    rival(slot: number) {
      const entry = table?.entries.find(
        (e, i) => !e.left && e.id !== net.selfId && slotFor(i, table!.entries.length) === slot,
      );
      if (!entry) return;
      const actor = models.get(entry.id);
      return actor && { actor, entry, data: samples.get(entry.id)?.data };
    },
    get guests() {
      return models;
    },
    get samples() {
      return samples;
    },
    get ready() {
      return canPlay();
    },
    get paused() {
      return awaiting;
    },
    raceStep() {
      const t = now() - table!.start;
      const dt = Math.max(0, Math.min(250, t - clock));
      clock = t;
      return dt / 1000;
    },
    toss() {
      if (running && canPlay()) net.sendSport({ phase: 'dust', id: table!.id });
    },
    takeToss() {
      const hit = snow;
      snow = undefined;
      return hit;
    },
    sample(data: number[]) {
      if (!running || !canPlay() || performance.now() - lastSample < 55) return;
      lastSample = performance.now();
      if (watching === 'Skiing') localDistance = data[0];
      net.sendSport({
        phase: 'sample',
        id: table!.id,
        data: data.map((x) => Math.round(Math.max(-999, Math.min(999, x)) * 1000) / 1000),
      });
    },
    report(event: {
      golden?: boolean;
      bonus?: number;
      perfect?: boolean;
      pins?: number;
      x?: number;
      y?: number;
    }) {
      if (!running || !canPlay()) return;
      awaiting = true;
      net.sendSport({ phase: 'score', id: table!.id, index: me()!.count, ...event });
    },
    tick,
    leave,
  };
}
