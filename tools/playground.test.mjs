import test from 'node:test';
import assert from 'node:assert/strict';
import { playground, rideState } from '../server/play.mjs';
import { siteError } from '../server/valley.mjs';

test('Each seat can be shared by the group, but only one rider can use it at a time', () => {
  for (const [kind, { x, z, seats }] of Object.entries(playground)) {
    const visitors = [];
    for (let seat = 0; seat < seats; seat++) {
      const player = { state: { x, z, seat: -1 } };
      visitors.push(player);
      const ride = { kind, seat, phase: 1.3, pump: true };
      player.state.ride = rideState(player, ride, visitors);
      assert.deepEqual(player.state.ride, ride);
      assert.deepEqual(rideState(player, ride, visitors), ride);
      const friend = { state: { x, z, seat: -1 } };
      assert.equal(rideState(friend, ride, visitors), undefined);
      assert.deepEqual(rideState(friend, ride, visitors.slice(0, -1)), ride);
    }
    assert.equal(rideState(visitors[0], { kind, seat: seats, phase: 0 }, visitors), undefined);
  }
});

test('Only nearby, outdoor players can ride and the server discards invalid poses', () => {
  const player = { state: { x: 32, z: 38, seat: -1 } };
  const ride = { kind: 'carousel', seat: 2, phase: 0.2 };
  for (const override of [
    { kind: 'constructor' },
    { kind: {} },
    { seat: 0.5 },
    { seat: -1 },
    { phase: Infinity },
    { phase: -1 },
  ]) {
    assert.equal(rideState(player, { ...ride, ...override }, []), undefined);
  }
  for (const override of [
    { x: 0 },
    { inside: true },
    { room: 'home' },
    { seat: 0 },
    { swing: 0 },
  ]) {
    assert.equal(rideState({ state: { ...player.state, ...override } }, ride, []), undefined);
  }
});

test('The builder keeps the playground clear, including both slide exits', () => {
  for (const { x, z } of Object.values(playground))
    assert.match(siteError('bench', x, z), /playground/);
  for (const x of [20.8, 21.9]) assert.match(siteError('tree_pine', x, 42.6), /playground/);
  assert.equal(siteError('bench', 39, 39), '');
});
