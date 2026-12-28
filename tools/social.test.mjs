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
