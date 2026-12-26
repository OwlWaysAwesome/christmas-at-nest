// Transient, authenticated player interactions. Only the public visitor IDs go on the wire.
export function createSocialHub(players, broadcast) {
  let sequence = 0;
  const send = (p, data) => {
    if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ type: 'social', ...data }));
  };
  const near = (a, b, r) =>
    a.inside === b.inside &&
    a.room === b.room &&
    Math.abs(a.y - b.y) < 1.45 &&
    Math.hypot(a.x - b.x, a.z - b.z) <= r;
  const ready = (p) => !p.state.busy && p.state.seat < 0 && !p.state.lift;
  function close(pair, reason) {
    if (!pair) return;
    clearTimeout(pair.timeout);
    for (const p of [pair.a, pair.b]) {
      if (p.pair !== pair) continue;
      p.pair = null;
      send(p, { phase: 'end', token: pair.token, reason });
    }
  }
  function watch(p) {
    const pair = p.pair;
    if (pair && (!near(pair.a.state, pair.b.state, 3.85) || !ready(pair.a) || !ready(pair.b)))
      close(pair, 'cancel');
  }
  function receive(p, msg) {
    const pair = p.pair;
    if (msg.phase === 'cancel' || msg.phase === 'accept') {
      if (!pair || msg.token !== pair.token) return;
      if (msg.phase === 'cancel')
        return close(pair, pair.b === p && !pair.started ? 'declined' : 'cancel');
      if (pair.b !== p || pair.started) return;
      watch(p);
      if (!p.pair) return;
      pair.started = true;
      clearTimeout(pair.timeout);
      pair.timeout = setTimeout(() => close(pair, 'timeout'), 9000);
      for (const who of [pair.a, pair.b])
        send(who, {
          phase: 'start',
          token: pair.token,
          kind: pair.kind,
          from: pair.a.id,
          to: pair.b.id,
          a: position(pair.a),
          b: position(pair.b),
        });
      return;
    }
    if (msg.phase === 'done') {
      if (pair?.started && msg.token === pair.token) close(pair, 'done');
      return;
    }
    if (msg.phase !== 'offer') return;
    const now = Date.now();
    // Keep a greeting independent of the invitation that often follows it.
    const throttle = msg.kind === 'wave' ? 'lastWave' : 'lastSocial';
    if (now - (p[throttle] || 0) < (msg.kind === 'wave' ? 1000 : 300)) return;
    p[throttle] = now;
    const target = [...players.values()].find((q) => q.id === msg.to);
    const { kind } = msg;
    if (!['wave', 'snow', 'hug', 'five', 'dance', 'twirl'].includes(kind)) return;
    if (!target || target === p || !near(p.state, target.state, kind === 'snow' ? 7.2 : 3.65)) {
      send(p, { phase: 'unavailable' });
      return;
    }
    if (kind === 'wave') {
      send(target, { phase: 'wave', from: p.id });
      return;
    }
    if (pair || target.pair || !ready(p) || !ready(target)) {
      send(p, { phase: 'unavailable' });
      return;
    }
    if (kind === 'snow') {
      if (p.state.inside || p.state.room || now - (p.lastSnow || 0) < 1100) return;
      p.lastSnow = now;
      broadcast({
        type: 'social',
        phase: 'snow',
        from: p.id,
        to: target.id,
        a: position(p),
        b: position(target),
      });
      return;
    }
    const next = { a: p, b: target, token: ++sequence, kind, started: false };
    p.pair = target.pair = next;
    next.timeout = setTimeout(() => close(next, 'expired'), 11000);
    for (const who of [p, target])
      send(who, { phase: 'invite', from: p.id, to: target.id, kind, token: next.token });
  }
  function position({ state: { x, y, z, yaw } }) {
    return { x, y, z, yaw };
  }
  return {
    receive,
    watch,
    leave(p) {
      close(p.pair, 'left');
    },
  };
}
