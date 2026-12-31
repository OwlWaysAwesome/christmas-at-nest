import test from 'node:test';
import assert from 'node:assert/strict';
import { lookoutSeats, lookoutShow, showSeconds } from '../server/lookout.mjs';

test('only a new sit at the Lookout starts fireworks', () => {
  const show = lookoutShow();
  const visitor = { x: -1.81, z: 34.46, seat: 8 };
  for (const patch of [{ seat: 1 }, { seat: -1 }, { room: 'home' }, { inside: true }, { x: 200 }]) {
    assert.equal(show.sit({ ...visitor, ...patch }, -1, [], 500), undefined);
  }
  assert.equal(show.current(500), undefined);
  for (const { x, z, id } of lookoutSeats) {
    const time = id * 30000;
    const start = show.sit({ x, z, seat: id }, -1, [], time);
    assert.deepEqual(start, { startedAt: time, colors: [] });
    assert.equal(show.sit({ x, z, seat: id }, id, [], time + 27000), undefined);
  }
});

test('late visitors get one shared clock and the original colors until the finale ends', () => {
  const show = lookoutShow();
  const visitor = { x: -1.81, z: 34.46, seat: 8 };
  const wishes = [{ color: '#fac863', text: 'private test fixture' }];
  const start = show.sit(visitor, -1, wishes, 1000);
  wishes.push({ color: '#afffff' });
  assert.deepEqual(start, { startedAt: 1000, colors: ['#fac863'] });
  assert.equal(show.sit({ ...visitor, seat: 9 }, -1, wishes, 5000), undefined);
  const end = 1000 + showSeconds * 1000;
  assert.equal(show.current(end - 1), start);
  assert.equal(show.current(end), undefined);
  assert.equal(show.sit(visitor, -1, wishes, end + 1).colors.length, 2);
});
