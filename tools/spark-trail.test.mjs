import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sparkTrail } from '../src/game/sparkTrail.ts';

const start = { x: 0, z: 0 };

test('Reading the clue and pausing briefly keeps the trail, then an idle trail fades out', () => {
  const trail = sparkTrail();
  for (let i = 0; i < 75; i++) assert.equal(trail.update(0.1, start, 6), 1);
  for (let i = 0; i < 8; i++) trail.update(0.1, start, 6);
  assert(trail.opacity > 0 && trail.opacity < 1);
  for (let i = 0; i < 8; i++) trail.update(0.1, start, 6);
  assert.equal(trail.opacity, 0);
});

test('Following a bend or stepping around an obstacle keeps the trail alive', () => {
  const trail = sparkTrail();
  for (let i = 0; i < 10; i++) {
    const p = { x: Math.min(5, i), z: Math.max(0, i - 5) };
    assert.equal(trail.update(1, p, 10 - i), 1);
    assert.equal(trail.update(1, { x: p.x + 1, z: p.z }, 11 - i), 1);
  }
  trail.beginLeg();
  assert.equal(trail.update(0.1, start, 21), 1);
});

test('Walking away, cutting across a path or leaving the network stays quiet until requested', () => {
  for (const [point, steps] of [
    [{ x: -4, z: 0 }, 10],
    [{ x: 0, z: 4 }, 6],
    [start, Infinity],
  ]) {
    const trail = sparkTrail();
    trail.update(0.1, start, 6);
    trail.update(0.1, point, steps);
    assert(trail.quiet);
    assert.equal(trail.update(1, start, 4), 0);
    trail.beginLeg();
    assert.equal(trail.update(1, start, 2), 0);
    trail.beginLeg(true);
    assert.equal(trail.update(0.1, start, 3), 1);
  }
});
