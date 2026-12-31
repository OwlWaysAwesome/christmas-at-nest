import { createRink, stepRink, packRink } from './rink.mjs';
function send(player, data) {
  if (player.ws.readyState === 1) player.ws.send(JSON.stringify({ type: 'rink', ...data }));
}
// Higher is better in the shared archive. For a five-goal win, store the
// match ticks remaining out of 75 seconds including potential overtime.
export function rinkRecords(state) {
  if (!state.over) return [];
  return state.players.map((p) =>
    state.game === 'rush' ? p.points : p.points === 5 ? state.left + 1800 : 0,
  );
}
export function rinkHub(onRecord = () => {}) {
  const queues = new Map();
  const idle = () => ({ x: 0, y: 0, dash: false });
  function leave(player, reason = 'Your rival left the rink') {
    close(player.rink, reason, player);
  }
  function close(match, reason, player) {
    if (!match) return;
    clearInterval(match.timer);
    clearTimeout(match.timeout);
    if (queues.get(match.key) === match) queues.delete(match.key);
    for (const p of match.players) {
      delete p.rink;
      if (p !== player) send(p, { phase: 'closed', reason });
    }
  }
  function timeout(match, ms) {
    clearTimeout(match.timeout);
    match.timeout = setTimeout(() => close(match, 'The rink closed. Queue again to play.'), ms);
    match.timeout.unref();
  }
  function start(match) {
    clearTimeout(match.timeout);
    const state = (match.state = createRink(match.game));
    match.inputs = [idle(), idle()];
    match.active = [false, false];
    match.votes = new Set();
    const names = match.players.map((p) => p.displayName);
    match.players.forEach((p, seat) => send(p, { phase: 'start', state, seat, names }));
    // Four simulation steps per snapshot. Only occupied rinks have a clock.
    const epoch = performance.now();
    let sent = 0;
    match.timer = setInterval(() => {
      const goal = Math.min(state.tick + 24, Math.floor((performance.now() - epoch) * 0.12));
      const events = [];
      while (!state.over && state.tick < goal) {
        stepRink(state, match.inputs);
        events.push(...state.events);
        for (const input of match.inputs) input.dash = false;
      }
      if (sent === state.tick) return;
      sent = state.tick;
      const frame = JSON.stringify({
        type: 'rink',
        phase: 'frame',
        state: packRink(state, events),
      });
      for (const p of match.players)
        if (p.ws.readyState === 1 && (state.over || p.ws.bufferedAmount < 16384)) p.ws.send(frame);
      if (state.over) {
        clearInterval(match.timer);
        timeout(match, 60000);
        if (match.active.every(Boolean))
          rinkRecords(state).forEach((score, i) => {
            if (score > 0) onRecord(match.game, match.players[i], score);
          });
      }
    }, 1000 / 30);
    match.timer.unref();
  }
  function receive(p, msg) {
    const m = p.rink;
    if (msg.phase === 'leave') return leave(p);
    if (msg.phase === 'join') {
      if (m || !['hockey', 'rush'].includes(msg.game)) return;
      if (p.match || p.parkPair || p.pair)
        return send(p, { phase: 'closed', reason: 'Finish your current activity first.' });
      const code = msg.code ?? '';
      if (typeof code !== 'string' || (code !== '' && !/^[0-9]{4}$/.test(code)))
        return send(p, { phase: 'closed', reason: 'Use a four-digit friend code.' });
      const key = msg.game + ':' + code;
      let match = queues.get(key);
      if (!match) {
        match = { key, game: msg.game, players: [p] };
        queues.set(key, match);
        p.rink = match;
        send(p, { phase: 'waiting' });
        timeout(match, 90000);
      } else {
        queues.delete(key);
        p.rink = match;
        match.players.push(p);
        start(match);
      }
      return;
    }
    if (!m?.state) return;
    const seat = m.players.indexOf(p);
    if (msg.phase === 'again' && m.state.over && !m.votes.has(p)) {
      m.votes.add(p);
      if (m.votes.size === 2) start(m);
      else send(m.players[1 - seat], { phase: 'vote' });
    }
    if (msg.phase !== 'input' || m.state.over) return;
    const { x, y, dash } = msg.control || {};
    if (![x, y].every((n) => Number.isFinite(n) && Math.abs(n) <= 1)) return;
    if (!m.state.ready && (x || y || dash === true)) m.active[seat] = true;
    const input = m.inputs[seat];
    input.x = x;
    input.y = y;
    input.dash ||= dash === true;
  }
  return { receive, leave };
}
