// All clients animate the same match from the server clock. Only the server
// counts inputs, picks teams and settles the score.
export const gameKinds = ['piggyback', 'wrestle', 'tug'];
export const beatMs = 1050;
export function timing(now, start) {
  const elapsed = (now - start) / beatMs;
  const beat = Math.floor(elapsed);
  const phase = elapsed - beat;
  return { beat, phase, power: Math.abs(phase - 0.5) <= 0.165 ? 3 : 1 };
}

export function createSnowGames(broadcast, send, ready, near) {
  const rounds = new Map();
  const outdoors = (p) => ready(p) && !p.state.inside && !p.state.room;
  const snapshot = (r) => ({
    type: 'social',
    phase: 'round',
    token: r.token,
    kind: r.kind,
    center: r.center,
    yaw: r.yaw,
    starts: r.starts,
    beats: r.beats,
    score: r.score,
    finished: r.finished,
    warning: r.warning,
    members: r.members.map(({ player, team, origin }) => ({ id: player.id, team, origin })),
  });
  function end(r, reason) {
    if (!rounds.delete(r.token)) return;
    clearTimeout(r.timeout);
    for (const m of r.members) if (m.player.pair === r) m.player.pair = null;
    broadcast({ type: 'social', phase: 'roundEnd', token: r.token, reason });
  }
  function settle(r) {
    if (!rounds.has(r.token)) return;
    // Take a team mean so a third visitor can play without deciding the outcome by joining.
    const power = (team) => {
      const members = r.members.filter((m) => m.team === team);
      return members.reduce((sum, m) => sum + m.power, 0) / members.length;
    };
    r.score += Math.round(10 * (power(0) - power(1)));
    for (const m of r.members) m.power = 0;
    r.beat++;
    if (r.beat === r.beats || (r.kind === 'tug' && Math.abs(r.score) >= 110)) {
      r.finished = Date.now();
      r.timeout = setTimeout(() => end(r, 'done'), 3000);
    } else schedule(r);
    broadcast(snapshot(r));
  }
  function schedule(r) {
    r.timeout = setTimeout(
      () => settle(r),
      Math.max(0, r.starts + (r.beat + 1) * beatMs - Date.now()),
    );
  }
  function add(r, p, team) {
    const { x, y, z, yaw } = p.state;
    r.members.push({ player: p, team, origin: { x, y, z, yaw }, power: 0 });
    p.pair = r;
  }
  function start(r) {
    const a = r.a.state,
      b = r.b.state;
    const tug = r.kind === 'tug',
      ride = r.kind === 'piggyback';
    Object.assign(r, {
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, inside: false },
      yaw: Math.hypot(b.x - a.x, b.z - a.z) < 0.2 ? Math.PI / 2 : Math.atan2(b.x - a.x, b.z - a.z),
      members: [],
      starts: Date.now() + (ride ? 0 : tug ? 6000 : 2300),
      beats: ride ? 0 : tug ? 8 : 3,
      beat: 0,
      score: 0,
      finished: 0,
      warning: 0,
    });
    add(r, r.a, 0);
    add(r, r.b, 1);
    rounds.set(r.token, r);
    if (ride) r.timeout = setTimeout(() => end(r, 'timeout'), 180000);
    else schedule(r);
    broadcast(snapshot(r));
  }
  function join(p, token) {
    const r = rounds.get(token);
    if (
      !r ||
      r.kind !== 'tug' ||
      p.pair ||
      !outdoors(p) ||
      !near(p.state, r.center, 7) ||
      Date.now() >= r.starts ||
      r.members.length >= 6
    )
      return send(p, { phase: 'unavailable' });
    const red = r.members.filter((m) => m.team === 0).length;
    add(r, p, red * 2 <= r.members.length ? 0 : 1);
    broadcast(snapshot(r));
  }
  function pull(p, msg) {
    const r = p.pair;
    if (!r?.members || r.token !== msg.token || !r.beats || r.finished) return;
    const { beat, power } = timing(Date.now(), r.starts);
    if (beat !== r.beat || msg.beat !== beat) return;
    const m = r.members.find((m) => m.player === p);
    if (!m || m.power) return;
    m.power = power;
    send(p, { phase: 'effort', token: r.token, beat, power });
  }
  // Only a sustained run counts. Stopping, walking or hitting a wall restores balance.
  function balance(r) {
    const { action, vx, vz, x, y, z, yaw } = r.a.state;
    const now = Date.now();
    const sprint = (action === 'run' || action === 'skate') && Math.hypot(vx, vz) >= 3.45;
    if (!sprint || now - r.lastRun > 500) {
      r.runSince = 0;
      if (r.warning) {
        r.warning = 0;
        broadcast(snapshot(r));
      }
    }
    if (!sprint) return;
    r.lastRun = now;
    r.runSince ||= now;
    if (!r.warning && now - r.runSince >= 3000) {
      r.warning = now;
      broadcast(snapshot(r));
    } else if (r.warning && now - r.warning >= 2200) {
      r.finished = now;
      r.center = { x, y, z, inside: false };
      r.yaw = yaw;
      clearTimeout(r.timeout);
      r.timeout = setTimeout(() => end(r, 'done'), 2400);
      broadcast(snapshot(r));
    }
  }
  function watch(p) {
    const r = p.pair;
    if (
      !outdoors(p) ||
      (r.kind === 'piggyback' ? !near(r.a.state, r.b.state, 5) : !near(p.state, r.center, 7.5))
    )
      return end(r, 'cancel');
    if (r.kind === 'piggyback' && p === r.a && !r.finished) balance(r);
  }
  return {
    start,
    join,
    pull,
    end,
    watch,
    publish(p) {
      for (const r of rounds.values()) send(p, snapshot(r));
    },
  };
}
