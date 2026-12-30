import test from 'node:test';
import assert from 'node:assert/strict';
import { createSocialHub } from '../server/social.mjs';

function village() {
  const players = new Map();
  const broadcasts = [];
  function join(id, x) {
    const inbox = [];
    const p = {
      id,
      displayName: 'Nest Friend',
      state: { x, y: 0, z: 0, yaw: 0, inside: false, seat: -1 },
      ws: { readyState: 1, send: (raw) => inbox.push(JSON.parse(raw)) },
      inbox,
    };
    players.set(id, p);
    return p;
  }
  const a = join('A', 0),
    b = join('B', 1),
    c = join('C', 2);
  const hub = createSocialHub(players, (msg) => broadcasts.push(msg));
  const offer = (kind = 'hug', from = a, to = b) =>
    hub.receive(from, { phase: 'offer', kind, to: to.id, from: 'C' });
  return { hub, a, b, c, broadcasts, offer };
}
test('Only the addressed player can accept, even with duplicate names', () => {
  const { hub, a, b, c, offer } = village();
  offer('wave');
  assert.equal(b.inbox.at(-1).from, a.id);
  offer();
  const { token } = b.inbox.at(-1);
  assert.equal(c.inbox.length, 0);
  assert.deepEqual(a.inbox.at(-1), b.inbox.at(-1));
  for (const p of [a, c]) hub.receive(p, { phase: 'accept', token });
  hub.receive(b, { phase: 'accept', token: token + 1 });
  assert.equal(b.inbox.at(-1).phase, 'invite');
  offer('five', c, b);
  assert.equal(c.inbox.at(-1).phase, 'unavailable');
  b.state.z = 1;
  hub.receive(b, { phase: 'accept', token });
  assert.equal(a.inbox.at(-1).phase, 'start');
  assert.equal(a.inbox.at(-1).b.z, 1);
  assert.deepEqual(a.inbox.at(-1), b.inbox.at(-1));
  hub.receive(a, { phase: 'done', token });
  assert.equal(b.inbox.at(-1).reason, 'done');
  assert(!a.pair && !b.pair);
});
test('Match location, floor and availability before a pair starts', () => {
  for (const state of [
    { inside: true },
    { room: 'cabin' },
    { y: 3.8 },
    { x: 5 },
    { lift: 0.2 },
    { seat: 1 },
    { busy: true },
  ]) {
    const { a, b, offer } = village();
    Object.assign(b.state, state);
    offer('dance');
    assert.equal(a.inbox.at(-1).phase, 'unavailable');
    assert.equal(b.inbox.length, 0);
  }
});
test('Travel, a disconnect or an expired invitation releases both players', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const action of ['travel', 'leave', 'expire']) {
    const { hub, a, b, offer } = village();
    offer('twirl');
    if (action === 'travel') {
      hub.receive(b, { phase: 'accept', token: b.inbox[0].token });
      b.state.x = 12;
      hub.watch(b);
    } else if (action === 'leave') hub.leave(a);
    else t.mock.timers.tick(12000);
    assert.equal(a.inbox.at(-1).phase, 'end');
    assert.deepEqual(a.inbox.at(-1), b.inbox.at(-1));
    assert(!a.pair && !b.pair);
  }
});
test('An outdoor snowball is a single directed throw, with no forced reply', () => {
  const { a, b, offer, broadcasts } = village();
  b.state.x = 6;
  offer('snow');
  assert.equal(broadcasts.length, 1);
  assert.equal(broadcasts[0].from, a.id);
  assert.equal(broadcasts[0].to, b.id);
  assert(!a.pair && !b.pair);
  a.state.inside = b.state.inside = true;
  offer('snow', b, a);
  assert.equal(broadcasts.length, 1);
});

import { cleanLine, speak, heat } from '../server/play.mjs';
test('Quick chat strips controls and brackets, counts Unicode and throttles per sender', () => {
  const { a, b } = village();
  assert.equal(speak(a, '\n<>', 0), undefined);
  assert.deepEqual(speak(a, '  Hoot!<>\u0000\t\n', 0), {
    type: 'chat',
    id: a.id,
    text: 'Hoot!',
    at: 0,
  });
  assert.equal(speak(a, 'spam', 1199), undefined);
  assert.equal(speak(b, 'hi', 1).text, 'hi');
  assert.equal(speak(a, '🎄'.repeat(94), 1200).text, '🎄'.repeat(90));
  assert.equal(cleanLine('a'.repeat(81), 80).length, 80);
  assert.equal(cleanLine({}), '');
});
test('Bonks require two nearby, available people on the same floor', () => {
  for (const change of [
    { busy: true },
    { x: 2.61 },
    { inside: true },
    { y: 2.7 },
    { room: 'elsewhere' },
    { seat: 0 },
    { swing: 0 },
    { lift: 0.2 },
    {},
  ]) {
    const { hub, a, b, broadcasts } = village();
    Object.assign(b.state, change);
    if (!Object.keys(change).length) a.venue = 'Archery';
    hub.receive(a, { phase: 'bonk', to: b.id });
    assert.equal(broadcasts.length, 0);
  }
  const { hub, a, b, broadcasts, offer } = village();
  offer();
  hub.receive(b, { phase: 'accept', token: a.pair.token });
  hub.receive(a, { phase: 'bonk', to: b.id });
  assert.equal(broadcasts.length, 0);
  hub.leave(a);
});
test('Four-second immunity, free revenge, cloud, coal cooldown and a friendly wave', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 100000 });
  const { a, b, c, hub, broadcasts, offer } = village();
  const hit = (p, q) => hub.receive(p, { phase: 'bonk', to: q.id });
  hit(a, b);
  assert.equal(broadcasts.at(-1).mischief, 1);
  hit(b, a);
  assert.equal(broadcasts.at(-1).revenge, true);
  assert.equal(heat(b).mischief, 0);
  t.mock.timers.tick(3999);
  hit(c, b);
  hit(a, b);
  assert.equal(broadcasts.length, 2);
  t.mock.timers.tick(1);
  hit(a, b);
  assert.equal(heat(a).cloud, 25000);
  t.mock.timers.tick(6001);
  hit(b, a);
  assert.equal(heat(b).mischief, 1);
  hit(a, c);
  assert.deepEqual(heat(a), { mischief: 3, crown: 30000, cloud: 0, timeout: 25000 });
  const count = broadcasts.length;
  t.mock.timers.tick(24999);
  hit(a, b);
  assert.equal(broadcasts.length, count);
  offer('wave', a, b);
  assert.equal(broadcasts.at(-1).phase, 'nice');
  assert.equal(heat(a).crown, 0);
  hit(a, b);
  t.mock.timers.tick(4000);
  hit(a, b);
  t.mock.timers.tick(45000);
  assert.equal(heat(a).mischief, 1);
  t.mock.timers.tick(45000);
  assert.equal(heat(a).mischief, 0);
});

test('New activities require an outdoor invite and acceptance from the intended player', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  for (const kind of ['piggyback', 'wrestle', 'tug']) {
    const { a, b, c, hub, offer, broadcasts } = village();
    a.state.inside = b.state.inside = true;
    offer(kind);
    assert.equal(a.inbox.at(-1).phase, 'unavailable');
    a.state.inside = b.state.inside = false;
    t.mock.timers.tick(350);
    offer(kind);
    const token = a.pair.token;
    hub.receive(c, { phase: 'accept', token });
    assert.equal(broadcasts.length, 0);
    hub.receive(b, { phase: 'accept', token });
    const match = broadcasts.at(-1);
    assert.equal(match.kind, kind);
    assert.deepEqual(
      match.members.map((m) => m.id),
      ['A', 'B'],
    );
    hub.publish(c);
    assert.deepEqual(c.inbox.at(-1), match);
    hub.receive(a, { phase: 'done', token });
    assert.ok(a.pair);
    hub.receive(b, { phase: 'cancel', token });
    assert.equal(broadcasts.at(-1).phase, 'roundEnd');
    assert.ok(!a.pair && !b.pair);
    t.mock.timers.tick(190000);
    assert.equal(broadcasts.length, 2);
  }
});
test('Ride stays together while moving, ends on separation, travel or disconnect', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  for (const reason of ['distance', 'room', 'disconnect', 'timeout']) {
    const { a, b, hub, offer } = village();
    offer('piggyback');
    hub.receive(b, { phase: 'accept', token: a.pair.token });
    for (let x = 0; x < 25; x++) {
      a.state.x = x;
      hub.watch(a);
      b.state.x = x - 0.43;
      hub.watch(b);
    }
    assert.ok(a.pair && a.pair === b.pair);
    if (reason === 'room') a.state.room = 'house';
    if (reason === 'distance') a.state.z = 22;
    if (reason === 'disconnect') hub.leave(a);
    if (reason === 'timeout') t.mock.timers.tick(180000);
    hub.watch(a);
    assert.ok(!a.pair && !b.pair);
  }
});
test('Wrestling scores by server time, ignores duplicate and spoofed pushes, then releases both', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  const { a, b, c, hub, offer, broadcasts } = village();
  offer('wrestle');
  const token = a.pair.token;
  hub.receive(b, { phase: 'accept', token });
  const press = { phase: 'effort', token, beat: 0, power: 500 };
  hub.receive(b, press);
  t.mock.timers.tick(2825);
  for (const p of [c, a, a]) hub.receive(p, press);
  hub.receive(b, { ...press, token: 50 });
  t.mock.timers.tick(525);
  assert.equal(broadcasts.at(-1).score, 30);
  hub.receive(b, { ...press, beat: 1 });
  t.mock.timers.tick(1050);
  assert.equal(broadcasts.at(-1).score, 20);
  t.mock.timers.tick(1050);
  assert.ok(broadcasts.at(-1).finished);
  t.mock.timers.tick(3001);
  assert.ok(!a.pair && !b.pair);
});
test('Tug teams balance by count and average effort, reject distant or late joins', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  const { a, b, c, hub, offer, broadcasts } = village();
  offer('tug');
  const token = a.pair.token;
  hub.receive(b, { phase: 'accept', token });
  const join = { phase: 'joinTug', token };
  c.state.x = 20;
  hub.receive(c, join);
  assert.ok(!c.pair);
  c.state.x = 2;
  hub.receive(c, join);
  assert.deepEqual(
    broadcasts.at(-1).members.map((m) => m.team),
    [0, 1, 0],
  );
  t.mock.timers.tick(6525);
  const d = { ...c, id: 'D', pair: null };
  hub.receive(d, join);
  assert.ok(!d.pair);
  for (const p of [a, b, c]) hub.receive(p, { phase: 'effort', beat: 0, token });
  t.mock.timers.tick(525);
  assert.equal(broadcasts.at(-1).score, 0);
  hub.leave(b);
  assert.ok(!a.pair && !b.pair && !c.pair);
});

test('A piggyback sprint warns both players and lets them slow down before tumbling', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  const { a, b, hub, offer, broadcasts } = village();
  offer('piggyback');
  hub.receive(b, { phase: 'accept', token: a.pair.token });
  function run(ms) {
    Object.assign(a.state, { action: 'run', vx: 3.8, vz: 0 });
    for (let i = 0; i < ms; i += 100) {
      t.mock.timers.tick(100);
      a.state.x += 0.38;
      b.state.x = a.state.x - 0.42;
      hub.watch(a);
    }
  }
  run(3300);
  assert.ok(broadcasts.at(-1).warning);
  a.state.action = 'idle';
  hub.watch(a);
  assert.equal(broadcasts.at(-1).warning, 0);
  run(5300);
  assert.ok(broadcasts.at(-1).finished);
  t.mock.timers.tick(2400);
  assert.equal(broadcasts.at(-1).reason, 'done');
  assert.ok(!a.pair && !b.pair);
});

test('A full tug accepts six players and ends early when one side crosses the line', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 });
  const { a, b, c, hub, offer, broadcasts } = village();
  offer('tug');
  const token = a.pair.token;
  hub.receive(b, { phase: 'accept', token });
  const more = ['D', 'E', 'F', 'G'].map((id) => ({ ...c, id }));
  for (const p of [c, ...more]) hub.receive(p, { phase: 'joinTug', token });
  assert.equal(more[3].pair, undefined);
  assert.deepEqual(
    broadcasts.at(-1).members.map((m) => m.team),
    [0, 1, 0, 1, 0, 1],
  );
  t.mock.timers.tick(6000);
  for (let beat = 0; beat < 4; beat++) {
    t.mock.timers.tick(525);
    for (const p of [a, c, more[1]]) hub.receive(p, { phase: 'effort', beat, token });
    t.mock.timers.tick(525);
  }
  assert.equal(broadcasts.at(-1).score, 120);
  assert.ok(broadcasts.at(-1).finished);
  t.mock.timers.tick(3000);
  for (const p of [a, b, c, ...more]) assert.ok(!p.pair);
});
