import { createSnowGames, gameKinds } from './snowGames.mjs';
import { heat, strike } from './play.mjs';
// Transient, authenticated player interactions. Only the public visitor IDs go on the wire.
export function createSocialHub(players, broadcast) {
  let sequence = 0;
  const npcImmunity = new Map();
  function forgive(p) {
    if (!heat(p).mischief && !p.state.crown && !p.state.cloud) return;
    p.heat = undefined;
    broadcast({ type: 'social', phase: 'nice', from: p.id, ...heat(p) });
  }
  function bonk(p, msg) {
    const now = Date.now(),
      target = [...players.values()].find((t) => t.id === msg.to);
    if (p.pair || !ready(p) || heat(p, now).timeout || now - (p.lastBonk ?? 0) < 550) return;
    let to = msg.to,
      b;
    if (target) {
      if (
        target === p ||
        target.pair ||
        !ready(target) ||
        !near(p.state, target.state, 2.6) ||
        target.safeUntil > now
      )
        return;
      b = position(target);
    } else {
      // Villagers follow local job simulations. NPC reports never address a socket.
      if (
        typeof msg.npc !== 'string' ||
        !/^[- a-zA-Z0-9]{1,32}$/.test(msg.npc) ||
        msg.npc === 'Dori' ||
        p.state.room
      )
        return;
      to = 'npc:' + msg.npc;
      if (
        npcImmunity.get(to) > now ||
        ![msg.x, msg.y, msg.z].every(Number.isFinite) ||
        !near(p.state, { ...msg, inside: p.state.inside, room: undefined }, 2.6)
      )
        return;
      b = { x: msg.x, y: msg.y, z: msg.z, yaw: 0 };
      for (const [id, end] of npcImmunity) if (end <= now) npcImmunity.delete(id);
      npcImmunity.set(to, now + 4000);
    }
    p.lastBonk = now;
    const revenge = p.revenge === to && p.until > now;
    if (revenge) p.until = 0;
    if (target) {
      target.safeUntil = now + 4000;
      if (!revenge) {
        target.revenge = p.id;
        target.until = now + 6000;
      }
    }
    broadcast({
      type: 'social',
      phase: 'bonk',
      from: p.id,
      to,
      a: position(p),
      b,
      revenge,
      ...strike(p, revenge, now),
    });
  }
  const send = (p, data) => {
    if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ type: 'social', ...data }));
  };
  const near = (a, b, r) =>
    a.inside === b.inside &&
    a.room === b.room &&
    Math.abs(a.y - b.y) < 1.45 &&
    Math.hypot(a.x - b.x, a.z - b.z) <= r;
  const ready = (p) =>
    !p.venue && p.state.swing === undefined && !p.state.busy && p.state.seat < 0 && !p.state.lift;
  const games = createSnowGames(broadcast, send, ready, near);
  function close(pair, reason) {
    if (pair?.members) return games.end(pair, reason);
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
    if (pair?.members) return games.watch(p);
    if (pair && gameKinds.includes(pair.kind) && (p.state.inside || p.state.room))
      return close(pair, 'cancel');
    if (pair && (!near(pair.a.state, pair.b.state, 3.85) || !ready(pair.a) || !ready(pair.b)))
      close(pair, 'cancel');
  }
  function receive(p, msg) {
    const pair = p.pair;
    if (msg.phase === 'joinTug') return games.join(p, msg.token);
    if (msg.phase === 'effort') return games.pull(p, msg);
    if (msg.phase === 'cancel' || msg.phase === 'accept') {
      if (!pair || msg.token !== pair.token) return;
      if (msg.phase === 'cancel')
        return close(pair, pair.b === p && !pair.started ? 'declined' : 'cancel');
      if (pair.b !== p || pair.started) return;
      watch(p);
      if (!p.pair) return;
      if (pair.kind === 'hug') {
        forgive(pair.a);
        forgive(pair.b);
      }
      pair.started = true;
      clearTimeout(pair.timeout);
      if (gameKinds.includes(pair.kind)) return games.start(pair);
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
      if (!pair?.members && pair?.started && msg.token === pair.token) close(pair, 'done');
      return;
    }
    if (msg.phase === 'bonk') return bonk(p, msg);
    if (msg.phase !== 'offer') return;
    const now = Date.now();
    // Keep a greeting independent of the invitation that often follows it.
    const throttle = msg.kind === 'wave' ? 'lastWave' : 'lastSocial';
    if (now - (p[throttle] || 0) < (msg.kind === 'wave' ? 1000 : 300)) return;
    p[throttle] = now;
    const target = [...players.values()].find((q) => q.id === msg.to);
    const { kind } = msg;
    if (!['wave', 'snow', 'hug', 'five', 'dance', 'twirl', ...gameKinds].includes(kind)) return;
    if (!target || target === p || !near(p.state, target.state, kind === 'snow' ? 7.2 : 3.65)) {
      send(p, { phase: 'unavailable' });
      return;
    }
    if (kind === 'wave') {
      forgive(p);
      send(target, { phase: 'wave', from: p.id });
      return;
    }
    if (gameKinds.includes(kind) && (p.state.inside || p.state.room))
      return send(p, { phase: 'unavailable' });
    if (pair || target.pair || !ready(p) || !ready(target)) {
      send(p, { phase: 'unavailable' });
      return;
    }
    if (kind === 'snow') {
      if (p.state.inside || p.state.room || now - (p.lastSnow || 0) < 1100) return;
      p.lastSnow = now;
      const revenge = p.revenge === target.id && p.until > now;
      if (revenge) p.until = 0;
      broadcast({
        type: 'social',
        phase: 'snow',
        revenge,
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
    publish: games.publish,
    leave(p) {
      close(p.pair, 'left');
    },
  };
}
