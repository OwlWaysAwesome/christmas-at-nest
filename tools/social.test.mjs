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
