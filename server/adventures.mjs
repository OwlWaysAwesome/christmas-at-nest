import { stations, trainAt, inFort, fort } from './range.mjs';

// Both local practice and the village server use this same ruleset. Commands
// contain intentions only. Hits, team assignment and train seats use the host clock.
export function createAdventures(players, send) {
  let riders = [],
    fighters = [],
    walls = [],
    shots = [],
    scores = [0, 0],
    ends = 0,
    result = 0;

  const byId = (id) => {
    for (const p of players.values()) if (p.id === id) return p;
  };
  const present = (p) => p && !p.venue && !p.state.room && !p.state.inside;
  const near = (p, x, z, r) => present(p) && Math.hypot(p.state.x - x, p.state.z - z) < r;
  const arena = (p) => present(p) && inFort(p.state.x, p.state.z);
  const state = () => ({
    riders,
    fighters,
    walls,
    shots,
    scores,
    ends,
    result,
  });

  function notify(p, note, timber = 0) {
    send(p, { type: 'range', note, timber });
  }
  function publish(only) {
    const msg = { type: 'range', state: state() };
    if (only) send(only, msg);
    else for (const p of players.values()) if (!p.venue) send(p, msg);
  }
  function resetFort() {
    fighters = [];
    walls = [];
    shots = [];
    scores = [0, 0];
    ends = result = 0;
  }
  function leave(p) {
    const total = riders.length + fighters.length;
    riders = riders.filter((e) => e.id !== p.id);
    fighters = fighters.filter((e) => e.id !== p.id);
    if (!fighters.some((f) => !f.bot)) resetFort();
    if (total !== riders.length + fighters.length) publish();
  }
  function position(e) {
    return e.bot ? e : byId(e.id)?.state;
  }
  function toss(f, now) {
    const start = position(f);
    if (!start || f.ready > now || f.safe > now || !ends || now >= ends) return false;
    const sorted = fighters
      .filter((t) => t.side !== f.side && t.safe <= now && position(t))
      .map((t) => position(t))
      .sort(
        (a, b) =>
          Math.hypot(start.x - a.x, start.z - a.z) - Math.hypot(start.x - b.x, start.z - b.z),
      );
    const target = sorted[0];
    if (!target) return false;
    const x = start.x,
      z = start.z;
    let tx = target.x,
      tz = target.z;
    const dx = tx - x,
      dz = tz - z;
    let obstruction,
      cut = 1;
    for (const w of walls) {
      if (w.side === f.side) continue;
      const u = ((w.x - x) * dx + (w.z - z) * dz) / Math.max(0.001, dx * dx + dz * dz);
      if (u > 0 && u < cut && Math.hypot(x + dx * u - w.x, z + dz * u - w.z) < 1.85) {
        cut = u;
        obstruction = w.id;
      }
    }
    tx = x + dx * cut;
    tz = z + dz * cut;
    const duration = 360 + Math.hypot(tx - x, tz - z) * 30;
    shots.push({
      x,
      z,
      tx,
      tz,
      at: now,
      hit: now + duration,
      side: f.side,
      wall: obstruction,
      by: f.id,
    });
    f.ready = now + (f.bot ? 3150 : 1150);
    return true;
  }
  function tick(now) {
    let dirty = false;
    if (result && now >= result) {
      resetFort();
      dirty = true;
    }
    if (riders.length) {
      const prevRiders = riders.length;
      riders = riders.filter((r) => present(byId(r.id)));
      if (riders.length !== prevRiders) dirty = true;
    }
    if (ends) {
      fighters = fighters.filter((f) => {
        if (f.bot || arena(byId(f.id))) return true;
        dirty = true;
        return false;
      });
      const people = fighters.filter((f) => !f.bot);
      if (!people.length) {
        resetFort();
        dirty = true;
      } else {
        if (!fighters.some((f) => f.bot) && people.every((f) => f.side === people[0].side)) {
          fighters.push({
            id: 'snow-guard',
            bot: true,
            x: fort.x + (people[0].side ? -11 : 11),
            z: fort.z,
            side: 1 - people[0].side,
            ready: now + 3300,
            safe: 0,
            build: 0,
          });
          dirty = true;
        }
        for (const f of fighters.filter((f) => f.bot)) if (toss(f, now)) dirty = true;
        for (const shot of shots) {
          if (shot.hit > now) continue;
          dirty = true;
          if (shot.wall) {
            const wall = walls.find((w) => w.id === shot.wall);
            if (wall && --wall.hp <= 0) walls = walls.filter((w) => w !== wall);
            continue;
          }
          const victim = fighters.find((f) => {
            const p = position(f);
            return (
              p &&
              f.side !== shot.side &&
              now >= f.safe &&
              Math.hypot(p.x - shot.tx, p.z - shot.tz) < 1.65 &&
              !(p.lift > 0.5)
            );
          });
          if (victim) {
            victim.safe = now + 1450;
            scores[shot.side]++;
          }
        }
        shots = shots.filter((s) => s.hit > now);
        if (Math.max(...scores) >= 5 || now >= ends) {
          result = now + 6500;
          ends = 0;
          shots = [];
          for (const f of people) {
            const player = byId(f.id);
            const win = scores[f.side] > scores[1 - f.side];
            notify(
              player,
              scores[0] === scores[1] ? 'Draw' : win ? 'You won!' : 'Round over',
              win ? 5 : 2,
            );
          }
          dirty = true;
        }
      }
    }
    if (dirty) publish();
  }
  function receive(p, msg, now) {
    if (msg.op === 'leave') return leave(p);
    if (!present(p) || now - (p.lastRange ?? -Infinity) < 100) return;
    p.lastRange = now;
    const i = msg.index;
    if (msg.op === 'train') {
      if (!Number.isInteger(i) || !stations[i] || riders.some((r) => r.id === p.id)) return;
      const { x, z } = stations[i];
      if (!near(p, x, z, 11)) return;
      const id = [0, 1, 2, 3].find((id) => {
        const t = trainAt(id, now);
        return t.stop === i && t.waiting;
      });
      if (id === undefined) return notify(p, 'Train on the way');
      const seat = [0, 3, 2, 1, 4, 7, 6, 5].find(
        (j) => !riders.some((r) => r.train === id && r.seat === j),
      );
      if (seat === undefined) return notify(p, 'Train full');
      riders.push({ id: p.id, train: id, seat });
    } else if (msg.op === 'join') {
      if (
        riders.some((r) => r.id === p.id) ||
        !arena(p) ||
        result ||
        fighters.some((f) => f.id === p.id) ||
        fighters.length >= 10
      )
        return;
      const solo = fighters.find((f) => f.bot);
      const n = fighters.filter((f) => !f.bot && f.side === 0).length;
      const side = solo ? solo.side : Number(n * 2 > fighters.length);
      if (solo) {
        fighters = fighters.filter((f) => !f.bot);
        shots = [];
        walls = [];
        scores = [0, 0];
        ends = 0;
      }
      if (!ends) ends = now + 75000;
      fighters.push({ id: p.id, side, ready: 0, safe: 0, build: 0 });
      if (fighters.length === 1)
        fighters.push({
          id: 'snow-guard',
          bot: true,
          x: fort.x + 11,
          z: fort.z,
          side: 1,
          ready: now + 3300,
          safe: 0,
          build: 0,
        });
      notify(p, (side ? 'Blue' : 'Red') + ' team');
    } else {
      if (!arena(p) || !ends || now >= ends) return;
      const f = fighters.find((f) => f.id === p.id);
      if (!f) return;
      if (msg.op === 'throw') {
        if (!toss(f, now)) return;
      } else if (msg.op === 'wall' && now >= f.build) {
        const x = p.state.x + (f.side ? -2.4 : 2.4),
          z = p.state.z;
        if (!inFort(x, z) || walls.some((w) => Math.hypot(w.x - x, w.z - z) < 2.4)) return;
        const owned = walls.filter((w) => w.owner === p.id);
        if (owned.length >= 3) walls = walls.filter((w) => w !== owned[0]);
        walls.push({ id: p.id + now, owner: p.id, x, z, side: f.side, hp: 2 });
        f.build = now + 3000;
      } else return;
    }
    publish();
  }
  return { state, receive, tick, leave, publish };
}
