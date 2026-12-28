import { parkHub } from './park.mjs';
import { computeBowlingScore } from './bowling.mjs';

const sports = ['Bowling', 'Archery', 'Skiing'];
const length = 450;
const valid = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const send = (p, msg) => {
  if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ type: 'sport', ...msg }));
};

// One open table per venue. Starting frees the lobby for the next group.
// Membership is tied to the authenticated socket, never a supplied player ID.
export function createMatchHub(players, broadcast, bonfireCount = () => 0) {
  const park = parkHub(players, send);
  const waiting = new Map();
  let sequence = 0;
  const remaining = (m) => m.entries.filter((e) => !e.left && !e.done);
  function advertise(sport, only) {
    const m = waiting.get(sport);
    for (const p of only ? [only] : players.values())
      if (p.venue) send(p, { phase: 'open', sport, count: m?.entries.length || 0 });
  }
  function publish(m, phase = 'state') {
    const entries = m.entries.map(
      ({ player, frames, lastSample, lastDistance, lastToss, ...stats }) => stats,
    );
    const data = {
      phase,
      id: m.id,
      sport: m.sport,
      entries,
      wind: m.wind,
      start: m.start,
      now: Date.now(),
      length,
    };
    for (const e of m.entries) if (!e.left) send(e.player, data);
  }
  function timer(m, ms, fn) {
    clearTimeout(m.timer);
    m.timer = setTimeout(fn, ms);
    m.timer.unref?.();
  }
  function close(m, reason) {
    clearTimeout(m.timer);
    if (waiting.get(m.sport) === m) waiting.delete(m.sport);
    if (!reason) publish(m, 'result');
    for (const e of m.entries)
      if (e.player.match === m) {
        e.player.match = null;
        if (reason) send(e.player, { phase: 'closed', reason, id: m.id });
      }
    advertise(m.sport);
  }
  function update(m) {
    if (!remaining(m).length) return close(m);
    publish(m);
  }
  function leave(p, reason = 'You left the match') {
    const m = p.match;
    if (!m) return;
    p.match = null;
    send(p, { phase: 'closed', reason, id: m.id });
    if (!m.start) {
      m.entries = m.entries.filter((e) => e.player !== p);
      if (!m.entries.length) return close(m, 'Empty table');
      publish(m);
      advertise(m.sport);
      return;
    }
    const e = m.entries.find((e) => e.player === p);
    e.left = true;
    if (m.entries.filter((x) => !x.left).length < 2 && !m.entries.some((x) => x.done))
      return close(m, 'Your opponent left');
    update(m);
  }
  function exit(p) {
    leave(p);
    if (!p.venue) return;
    park.leave(p);
    p.venue = null;
    delete p.state.venue;
    p.state.room = undefined;
    p.state.busy = false;
    broadcast(
      { type: 'player:state', id: p.id, state: p.state, bonfireCount: bonfireCount() },
      p.uid,
    );
  }
  function bowl(m, e, pins, golden) {
    if (!Number.isInteger(pins) || pins < 0) return;
    const f = e.frames.at(-1).rolls;
    const final = e.frames.length === 5;
    const fresh =
      !f.length ||
      (final && (f.at(-1) === 10 || (f.length === 2 && f[0] !== 10 && f[0] + f[1] === 10)));
    if (pins > (fresh ? 10 : 10 - f.at(-1))) return;
    f.push(pins);
    e.count++;
    e.last = pins;
    const rewardFrame = e.frames.length === 3 || e.frames.length === 5;
    if (
      rewardFrame &&
      pins > 0 &&
      (golden === true || pins === 10) &&
      !e.goldFrames.includes(e.frames.length)
    )
      e.goldFrames.push(e.frames.length);
    e.score = computeBowlingScore(e.frames).total + 15 * e.goldFrames.length;
    const advance = final
      ? f.length === 3 || (f.length === 2 && f[0] !== 10 && f[0] + f[1] < 10)
      : f[0] === 10 || f.length === 2;
    if (advance) {
      if (final) e.done = true;
      else e.frames.push({ rolls: [] });
    }
    e.frame = e.frames.length;
    update(m);
  }
  function receive(p, msg) {
    const { phase, sport } = msg;
    const now = Date.now();
    if (phase === 'watch' && sports.includes(sport)) {
      if (p.venue !== sport) {
        leave(p);
        p.venue = sport;
        p.state.venue = sport;
        delete p.state.swing;
        delete p.state.ride;
        p.state.room = 'northstar:' + sport;
        p.state.busy = true;
        broadcast(
          { type: 'player:state', id: p.id, state: p.state, bonfireCount: bonfireCount() },
          p.uid,
        );
      }
      park.enter(p);
      for (const event of sports) advertise(event, p);
      return;
    }
    if (phase === 'exit') return exit(p);
    if (!p.venue) return;
    if (['walk', 'say', 'social'].includes(phase)) return park.receive(p, msg, now);
    if (phase === 'clock' && Number.isFinite(msg.sent))
      return send(p, { phase: 'clock', sent: msg.sent, now });
    if (phase === 'join' && !p.match && sport === p.venue) {
      park.cancel(p);
      let m = waiting.get(sport);
      if (!m) {
        m = { sport, id: ++sequence, entries: [], start: 0, wind: [] };
        waiting.set(sport, m);
        timer(m, 180000, () => close(m, 'Lobby expired'));
      }
      if (m.entries.length >= 4) return send(p, { phase: 'closed', reason: 'Table full' });
      p.match = m;
      const name = String(p.displayName || '')
        .replace(/[<>\r\n]/g, '')
        .trim()
        .slice(0, 22);
      m.entries.push({
        player: p,
        id: p.id,
        name: !name || name === 'Nest Friend' ? 'Friend ' + p.id.slice(0, 3).toUpperCase() : name,
        avatar: p.characterId === 'boy_striped' ? 'boy_striped' : 'girl_pigtails',
        score: 0,
        count: 0,
        frame: 1,
        done: false,
        left: false,
        frames: [{ rolls: [] }],
        goldFrames: [],
        combo: 0,
        hits: [],
        lastDistance: 0,
        lastSample: 0,
      });
      publish(m);
      advertise(sport);
      return;
    }
    const m = p.match;
    if (!m || msg.id !== m.id) return;
    if (phase === 'leave') return leave(p);
    if (!m.start) {
      if (phase !== 'start' || m.entries[0].player !== p || m.entries.length < 2) return;
      waiting.delete(m.sport);
      m.start = now + 3200;
      const wind = (min, range) => (min + range * Math.random()) * (Math.random() < 0.5 ? -1 : 1);
      m.wind = [0, wind(1.4, 1.1), wind(2.2, 1.4)];
      timer(m, m.sport === 'Skiing' ? 105000 : 300000, () => {
        for (const e of remaining(m)) e.timedOut = true;
        close(m);
      });
      update(m);
      advertise(m.sport);
      return;
    }
    const e = m.entries.find((x) => x.player === p);
    if (e.done || now < m.start) return;
    const elapsed = now - m.start;
    if (phase === 'dust' && m.sport === 'Skiing') {
      if (now - e.lastSample > 650 || !e.lastSample || now - (e.lastToss ?? -Infinity) < 8000)
        return;
      const ahead = remaining(m)
        .filter(
          (r) =>
            now - r.lastSample <= 650 &&
            r.lastDistance > e.lastDistance &&
            r.lastDistance - e.lastDistance <= 30,
        )
        .sort((a, b) => a.lastDistance - b.lastDistance)[0];
      if (!ahead) return;
      e.lastToss = now;
      for (const rider of remaining(m))
        send(rider.player, { phase: 'dust', id: m.id, from: e.id, to: ahead.id });
      return;
    }
    if (phase === 'sample') {
      if (now - e.lastSample < 35) return;
      const v = msg.data;
      if (!Array.isArray(v) || v.length > 94 || !v.every((x) => valid(x, -1000, 1000))) return;
      if (m.sport === 'Bowling') {
        // Stance, aim, windup, power, release time, ball xyz, visibility,
        // then a visibility bit, position and quaternion for each pin.
        if (
          (v.length !== 89 &&
            (v.length !== 94 ||
              !Number.isInteger(v[89]) ||
              !valid(v[89], 0, 2) ||
              !valid(v[90], -1, 1))) ||
          !valid(v[0], -1, 1) ||
          !valid(v[1], -0.15, 0.15) ||
          !valid(v[4], -1, 5)
        )
          return;
      } else if (m.sport === 'Archery') {
        // Stage, aim, draw, arrow in flight and its world-space tip.
        if (
          v.length !== 8 ||
          !Number.isInteger(v[0]) ||
          !valid(v[0], 0, 2) ||
          !valid(v[1], -3.5, 3.5) ||
          !valid(v[2], 0, 5) ||
          !valid(v[3], 0, 1) ||
          !valid(v[4], 0, 1) ||
          !valid(v[5], -8, 8) ||
          !valid(v[6], 0, 8) ||
          !valid(v[7], -31, 2)
        )
          return;
      } else if (m.sport === 'Skiing') {
        if (
          (v.length !== 6 &&
            (v.length !== 9 || !valid(v[6], -7, 7) || !valid(v[7], -7, 7) || !valid(v[8], 0, 1))) ||
          !valid(v[0], e.lastDistance, Math.min(length, elapsed * 0.046 + 2)) ||
          !valid(v[1], -40, 40) ||
          !valid(v[2], 0, 6) ||
          !valid(v[3], -1, 1) ||
          !valid(v[4], 0, 46) ||
          !valid(v[5], 0, 1)
        )
          return;
        e.lastDistance = v[0];
      } else return;
      e.lastSample = now;
      for (const other of m.entries)
        if (other !== e && !other.left)
          send(other.player, { phase: 'sample', id: m.id, from: e.id, data: v, at: now });
      return;
    }
    if (phase !== 'score' || msg.index !== e.count) return;
    if (m.sport === 'Bowling') return bowl(m, e, msg.pins, msg.golden);
    if (m.sport === 'Archery') {
      const { x, y } = msg;
      if (!valid(x, -2, 2) || !valid(y, -2, 2)) return;
      const distance = Math.hypot(x, y);
      e.last = distance > 1 ? 0 : Math.max(1, 10 - Math.floor(distance * 10));
      const bonus = [12, 15, 25][Math.floor(e.count / 3)];
      if (msg.bonus === bonus && x === 2 && y === 2) e.last = bonus;
      e.combo = e.last >= 7 ? Math.min(4, e.combo + 1) : 0;
      e.last = Math.round(e.last * Math.max(1, e.combo) * (msg.perfect === true ? 1.2 : 1));
      e.score += e.last;
      e.hits.push([x, y]);
      e.done = ++e.count === 9;
    } else {
      // A congested connection can coalesce several samples with the finish.
      // Allow a final short segment, bounded by the recent reported speed limit.
      if (
        !e.lastSample ||
        length - e.lastDistance > 12 + (now - e.lastSample) * 0.046 ||
        elapsed < length / 0.046
      )
        return;
      e.score = elapsed;
      e.done = true;
    }
    update(m);
  }
  return { receive, exit };
}
