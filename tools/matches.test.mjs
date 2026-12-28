import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatchHub } from '../server/matches.mjs';

function setup(t, sport, count = 2) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100000 });
  const all = new Map();
  const hub = createMatchHub(all, () => {});
  function join(id, venue = sport) {
    const inbox = [];
    const p = {
      id,
      state: {},
      displayName: 'Player ' + id,
      inbox,
      ws: { readyState: 1, send: (data) => inbox.push(JSON.parse(data)) },
    };
    all.set(id, p);
    p.send = (phase, data = {}) => hub.receive(p, { phase, id: p.match?.id, ...data });
    p.send('watch', { sport: venue });
    p.send('join', { sport: venue, name: 'Sam' });
    return p;
  }
  const players = Array.from({ length: count }, (_, i) => join(String(i)));
  const tick = (ms) => t.mock.timers.tick(ms);
  const start = () => {
    players[0].send('start');
    tick(3400);
  };
  return { players, hub, start, join, tick };
}
function latest(p) {
  return p.inbox.findLast((msg) => msg.entries);
}
test('Players share the same wind, but only the host can launch. Tables and scores are isolated.', (t) => {
  const {
    players: [a, b],
    start,
    join,
  } = setup(t, 'Archery');
  const other = join('c', 'Bowling');
  b.send('start');
  assert.equal(latest(a).start, 0);
  start();
  assert.deepEqual(latest(a).wind, latest(b).wind);
  assert.equal(latest(other).entries.length, 1);
  const later = join('d');
  assert.notEqual(latest(later).id, latest(a).id);
  for (let index = 0; index < 9; index++) {
    a.send('score', { index, x: 0, y: 0 });
    a.send('score', { index, x: 0, y: 0 });
    b.send('score', { index, x: 2, y: 2 });
  }
  assert.equal(latest(b).phase, 'result');
  assert.deepEqual(
    latest(a).entries.map((e) => e.score),
    [300, 0],
  );
  assert.deepEqual(latest(a), latest(b));
});
test('Independent lanes accept simultaneous rolls, reject bad totals and award frame bonuses', (t) => {
  const {
    players: [a, b],
    start,
  } = setup(t, 'Bowling');
  start();
  const roll = (p, pins) =>
    p.send('score', { pins, index: latest(p).entries.find((e) => e.id === p.id).count });
  for (let i = 0; i < 5; i++) {
    roll(b, 7);
    roll(b, 5);
    assert.equal(latest(a).entries[1].count, 2 * i + 1);
    roll(a, 10);
    roll(b, 3);
  }
  roll(a, 10);
  roll(a, 10);
  assert.equal(latest(b).entries[0].done, true);
  assert.equal(latest(b).phase, 'state');
  roll(b, 7);
  assert.equal(latest(a).phase, 'result');
  assert.deepEqual(
    latest(a).entries.map((e) => e.score),
    [180, 85],
  );
  assert.deepEqual(latest(a), latest(b));
});
test('Four lanes handle host handoff, independent poses and a dropped bowler', (t) => {
  const {
    players: [a, b, c, d],
    join,
    hub,
    tick,
  } = setup(t, 'Bowling', 4);
  const extra = join('five');
  assert.equal(extra.inbox.at(-1).reason, 'Table full');
  hub.exit(a);
  assert.equal(latest(b).entries[0].id, b.id);
  b.send('start');
  tick(3500);
  const data = Array(94).fill(0);
  c.send('sample', { data });
  assert.equal(d.inbox.at(-1).from, c.id);
  b.send('sample', { data });
  assert.equal(d.inbox.at(-1).from, b.id);
  hub.exit(b);
  assert.equal(latest(c).entries[0].left, true);
  tick(300000);
  assert(!c.match && !d.match);
  assert.equal(latest(d).entries[2].timedOut, true);
});
test('Archery shares bounded positions and draw power with competitors only', (t) => {
  const {
    players: [a, b],
    start,
    join,
  } = setup(t, 'Archery');
  start();
  const spectator = join('c', 'Skiing');
  const data = [1, 1, 2, 0.6, 1, -2, 3, -5];
  a.send('sample', { data: [3, ...data.slice(1)] });
  assert(!b.inbox.some((m) => m.phase === 'sample'));
  a.send('sample', { data });
  assert.deepEqual(b.inbox.at(-1).data, data);
  assert(!spectator.inbox.some((m) => m.phase === 'sample'));
});
test('Park visitors can meet across stations, chat and opt into nearby interactions', (t) => {
  const {
    players: [a, b, c],
    hub,
    tick,
  } = setup(t, 'Skiing', 3);
  for (const p of [a, b, c]) p.send('leave');
  hub.exit(c);
  a.displayName = 'Mira';
  b.send('watch', { sport: 'Archery' });
  b.send('join', { sport: 'Archery', name: 'Fake Name' });
  assert.equal(a.inbox.at(-1).sport, 'Archery');
  assert.equal(a.inbox.at(-1).count, 1);
  assert.equal(latest(b).entries[0].name, b.displayName);
  b.send('leave');
  const move = { x: 1, z: 12, lift: 0, yaw: 0, action: 'Wave', name: 'Imposter', from: c.id };
  a.send('walk', { ...move, x: 99 });
  assert(!b.inbox.some((m) => m.phase === 'walk'));
  a.send('walk', move);
  const packet = b.inbox.at(-1);
  assert.equal(packet.from, a.id);
  assert.equal(packet.name, 'Mira');
  assert.equal(packet.action, 'Wave');
  a.send('say', { text: ' <Hi!> ' });
  assert.equal(b.inbox.at(-1).text, 'Hi!');
  assert(!c.inbox.some((m) => m.phase === 'walk' || m.phase === 'say'));
  b.send('walk', { ...move, x: 28 });
  const offer = () => a.send('social', { action: 'offer', kind: 'five', to: b.id });
  offer();
  assert(!b.parkPair);
  tick(70);
  b.send('walk', { ...move, x: 2.5 });
  offer();
  const { token } = b.inbox.at(-1);
  assert.equal(b.inbox.at(-1).action, 'offer');
  a.send('social', { action: 'accept', token });
  assert.equal(b.inbox.at(-1).action, 'offer');
  b.send('social', { action: 'accept', token });
  assert.equal(a.inbox.at(-1).action, 'start');
  b.send('social', { action: 'cancel', token });
  assert.equal(a.inbox.at(-1).action, 'end');
  offer();
  hub.exit(a);
  assert(!b.parkPair);
  assert.equal(b.inbox.at(-1).phase, 'gone');
});
test('Racing uses server elapsed time, a real finish and a cutoff for stalled racers', (t) => {
  const {
    players: [a, b, c],
    start,
    tick,
  } = setup(t, 'Skiing', 3);
  start();
  const finish = (p) => {
    p.send('sample', { data: [449, 0, 0, 0, 25, 0] });
    p.send('score', { index: 0 });
  };
  finish(a);
  assert.equal(latest(b).entries[0].done, false);
  tick(20500);
  finish(b);
  tick(1800);
  finish(a);
  assert(latest(b).entries[0].score > latest(b).entries[1].score);
  tick(105000);
  assert.equal(latest(c).phase, 'result');
  assert.equal(latest(c).entries[2].timedOut, true);
  assert.deepEqual(latest(a), latest(c));
});

test('The range rewards the right stage bonus and breaks combos on misses', (t) => {
  const {
    players: [a],
    start,
  } = setup(t, 'Archery');
  start();
  const shot = (index, bonus) => a.send('score', { index, x: 2, y: 2, bonus, perfect: true });
  shot(0, 12);
  shot(1, 12);
  shot(2, 25);
  shot(3, 15);
  assert.equal(latest(a).entries[0].score, 14 + 29 + 18);
});
test('Race snowballs go to the nearest rider ahead, with an eight second cooldown', (t) => {
  const {
    players: [a, b, c],
    start,
    tick,
  } = setup(t, 'Skiing', 3);
  start();
  tick(1050);
  function positions() {
    [a, b, c].forEach((p, i) => p.send('sample', { data: [5 + i * 9, 0, 0, 0, 16, 0] }));
  }
  positions();
  c.send('dust');
  a.send('dust', { to: c.id });
  a.send('dust');
  const hits = () => b.inbox.filter((m) => m.phase === 'dust');
  assert.equal(hits().length, 1);
  assert.equal(hits()[0].to, b.id);
  tick(7999);
  positions();
  a.send('dust');
  assert.equal(hits().length, 1);
  tick(1);
  a.send('dust');
  assert.equal(hits().length, 2);
});
