import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, meadow, lots, lotAt, streets, siteError } from '../server/valley.mjs';

test('All marked homes fit the district with room for the full rotated footprint', () => {
  assert.equal(lots.length, 24);
  assert.equal(new Set(lots.map((p) => p.name)).size, 24);
  const radius = 3.125 * Math.SQRT2;
  for (const { x, z, name } of lots) {
    assert.equal(lotAt(x + 1, z - 1).name, name);
    assert.ok(x - radius > meadow.west && x + radius < meadow.east);
    assert.ok(streets.every((s) => Math.abs(s - z) > radius + 1.25));
    assert.equal(siteError('house_custom', x, z), '');
    for (const other of lots)
      if (other.name !== name) assert.ok(Math.hypot(other.x - x, other.z - z) > radius * 2 + 2);
  }
  assert.ok((bounds.east - bounds.west) * (bounds.south - bounds.north) > 2 * 124 * 97);
});
test('New homes and moves cannot leave their plots, across every house type', () => {
  for (const kind of ['house_custom', 'house_cottage', 'house_cabin', 'house_aframe']) {
    const old = { kind, x: -17.75, z: 8.95 };
    assert.equal(siteError(kind, old.x, old.z, old), '');
    for (const [x, z] of [
      [old.x, old.z],
      [0, 0],
      [81, -29],
      [-51, 10],
      [-51.01, 3.5],
      [-110, 15],
    ]) {
      assert.match(siteError(kind, x, z), /Pine Meadow/);
      assert.match(siteError(kind, x, z, { kind, x: -51, z: 3.5 }), /Pine Meadow/);
    }
    assert.equal(siteError(kind, -51, 3.5, old), '');
  }
  assert.ok(siteError('bench', -51, 3.5));
  assert.equal(siteError('bench', -20, 8), '');
  assert.ok(siteError('arch', -55.8, 3.5));
  assert.ok(siteError('bench', -78.5, 7));
  assert.equal(siteError('lantern_post', -54.5, 6.8), '');
});
