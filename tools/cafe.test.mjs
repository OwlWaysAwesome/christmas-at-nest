import test from 'node:test';
import assert from 'node:assert/strict';
import { cafeService, pourMs, inCafe, shop } from '../server/cafe.mjs';

function setup() {
  let now = 34000;
  const service = cafeService(
    () => {},
    () => 0.47,
  );
  const state = service.snapshot;
  const send = (id, op, n, ticket = state().ticket?.id) =>
    service.receive(id, { op, n, ticket }, now);
  const wait = (ms) => service.tick((now += ms));
  return { send, state, wait, leave: (id) => service.leave(id, now) };
}
test('Café boundaries, shared seats and an exclusive counter', () => {
  const { send, state, leave } = setup();
  assert.ok(inCafe(shop.x, shop.z));
  assert.ok(!inCafe(shop.x, shop.z + 4.01));
  send('A', 'sit', 2);
  send('B', 'sit', 2);
  send('A', 'staff');
  assert.equal(state().staff, null);
  send('B', 'staff');
  send('C', 'staff');
  assert.equal(state().staff, 'B');
  assert.deepEqual(state().chairs, [null, null, 'A', null]);
  leave('A');
  leave('B');
  assert.ok(!state().staff && !state().ticket && !state().chairs.some(Boolean));
});
test('A friend can take over a ticket, remake a mistake, and serve it only once', () => {
  const { send, state, wait } = setup();
  send('A', 'order', 2);
  send('A', 'order', 0);
  send('B', 'staff');
  send('C', 'pour', 0);
  assert.equal(state().ticket.base, -1);
  send('B', 'pour', 0);
  send('B', 'top', 2);
  assert.equal(state().ticket.finish, -1);
  wait(pourMs);
  send('B', 'top', 2);
  send('B', 'serve');
  assert.equal(state().served, 0);
  send('B', 'clear');
  send('B', 'pour', 2);
  wait(pourMs);
  send('B', 'top', 2);
  const old = state().ticket.id;
  send('B', 'serve');
  send('B', 'serve');
  assert.equal(state().served, 1);
  assert.deepEqual(state().cups, [['A', 2]]);
  wait(2500);
  send('B', 'pour', 2, old);
  assert.equal(state().ticket.guest, null);
  assert.equal(state().ticket.base, -1);
});
test('A shift ending or a guest leaving cannot strand a pending order', () => {
  const { send, state, wait, leave } = setup();
  send('A', 'staff');
  send('B', 'order', 0);
  send('C', 'order', 1);
  leave('B');
  wait(150);
  assert.equal(state().ticket.guest, 'C');
  leave('A');
  wait(3600);
  assert.deepEqual(state().cups, [['C', 1]]);
  leave('C');
  assert.deepEqual(state().cups, []);
});
test('Regulars, real visitors and the fallback barista share one queue', () => {
  const { send, state, wait } = setup();
  send('A', 'staff');
  send('A', 'pour', 1);
  send('B', 'order', 0);
  wait(32100);
  assert.equal(state().ticket.guest, 'B');
  wait(32100);
  assert.deepEqual(state().cups, [['B', 0]]);
  assert.equal(state().stars, 0);
  wait(2500);
  assert.equal(state().ticket.guest, null);
});

test('Only seated cup owners can sip and the shared state clears when they leave', () => {
  const { send, state, wait, leave } = setup();
  send('A', 'order', 1);
  send('B', 'order', 0);
  assert.deepEqual(state().queue, ['B']);
  wait(3600);
  const [first] = state().sips;
  wait(2000);
  send('A', 'sip');
  send('B', 'sit', 0);
  send('B', 'sip');
  assert.deepEqual(state().sips, [first]);
  send('A', 'sit', 1);
  send('A', 'sip');
  assert.ok(state().sips[0][1] > first[1]);
  leave('A');
  leave('B');
  assert.deepEqual(state().sips, []);
  assert.deepEqual(state().queue, []);
});
