import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdventures } from '../server/adventures.mjs';
import { railPoint, trainAt, stations, railDistance, leg, circuit } from '../server/range.mjs';

function village() {
  const players = new Map(),
    events = [];
  function visitor(id, x, z) {
    const p = { id, state: { x, z } };
    players.set(id, p);
    return p;
  }
  const host = createAdventures(players, (p, e) =>
    events.push({ player: p.id, ...structuredClone(e) }),
  );
  function act(p, op, t, index) {
    host.receive(p, { op, index }, t);
  }
  function walk(p, [x, z]) {
    Object.assign(p.state, { x, z });
  }
  return { host, visitor, act, walk, events };
}

test('all four trains stay on the same continuous railway, including the return arc', () => {
  for (let d = -1; d < circuit + 2; d += 0.5) {
    const p = railPoint(d),
      q = railPoint(d + 0.5);
    assert(railDistance(p.x, p.z) < 1e-5);
    assert(Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - 0.5) < 0.001);
  }
  for (let i = 0; i < 4; i++) {
    const t = trainAt(0, leg * i);
    const { x, z } = railPoint(t.d);
    assert(t.waiting);
    assert.equal(t.stop, i);
    assert(Math.hypot(x - stations[i].x, z - stations[i].z) < 0.001);
    assert(!trainAt(i, leg * i + 10000).waiting);
  }
});

test('boarding checks distance, departure, duplicate riders, indoor exit and coach capacity', () => {
  const { host, visitor, act, walk } = village();
  const p = visitor('m', 0, 0);
  act(p, 'train', 120, 0);
  walk(p, [136, 71]);
  act(p, 'train', 12000, 0);
  assert.equal(host.state().riders.length, 0);
  act(p, 'train', leg * 4, 0);
  act(p, 'train', leg * 4 + 200, 0);
  assert.equal(host.state().riders.length, 1);
  for (let i = 0; i < 10; i++) act(visitor('visitor' + i, 136, 72), 'train', leg * 4 + 800, 0);
  assert.equal(new Set(host.state().riders.map((r) => r.seat)).size, 8);
  assert.equal(host.state().riders.length, 8);
  host.leave(p);
  assert.equal(host.state().riders.length, 7);
  const v0 = visitor('indoors', 136, 71);
  act(v0, 'train', leg * 4 + 1200, 0);
  assert.equal(host.state().riders.length, 8);
  v0.state.inside = true;
  host.tick(leg * 4 + 1400);
  assert.equal(host.state().riders.length, 7);
});

test('defenders can jump shots, build breakable cover and finish a five point round', () => {
  const { host, visitor, act, events } = village();
  const a = visitor('a', 218, 27),
    b = visitor('b', 240, 27);
  act(a, 'join', 1000);
  assert(host.state().fighters.some((f) => f.bot));
  act(b, 'join', 2000);
  assert.deepEqual(
    host.state().fighters.map((f) => f.side),
    [0, 1],
  );
  act(b, 'wall', 2400);
  const fire = (t) => {
    act(a, 'throw', t);
    act(a, 'throw', t + 200);
    assert.equal(host.state().shots.length, 1);
    host.tick(t + 1100);
  };
  fire(3000);
  assert.equal(host.state().walls[0].hp, 1);
  fire(5000);
  assert.equal(host.state().walls.length, 0);
  b.state.lift = 0.65;
  fire(7000);
  assert.equal(host.state().scores[0], 0);
  b.state.lift = 0;
  for (let i = 0; i < 5; i++) fire(9000 + i * 3000);
  assert.equal(host.state().scores[0], 5);
  assert(host.state().result > 0);
  assert.deepEqual(
    events.filter((e) => e.timber).map((e) => e.timber),
    [5, 2],
  );
  host.tick(30000);
  assert.equal(host.state().fighters.length, 0);
});

test('the fort replaces a departed opponent and releases the last player', () => {
  const { host, visitor, act } = village();
  const a = visitor('a', 218, 27),
    b = visitor('b', 240, 27);
  act(a, 'join', 5);
  act(b, 'join', 35);
  host.leave(b);
  host.tick(9000);
  assert(host.state().fighters.some((f) => f.bot));
  host.leave(a);
  assert.equal(host.state().ends, 0);
});
