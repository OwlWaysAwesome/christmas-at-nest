import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CatmullRomCurve3, Vector3 } from 'three';
import { destinations } from '../src/game/atlas.ts';
import {
  landmarks,
  resolveWalls,
  villageBuildings,
  cottages,
  northstar,
  isSport,
  shopAt,
  cottageDoorPose,
  trails,
  nearbyPines,
  timberFirs,
  postSites,
  forestSites,
} from '../src/game/layout.ts';
import { terrainHeightAt as height } from '../src/world/terrainHeight.ts';
import { stations, railPoint, circuit } from '../server/range.mjs';
import { lots } from '../server/valley.mjs';

test('West Lane serves the three shops and only Northstar opens sports', () => {
  assert.deepEqual(
    cottages.map((h) => h.activity),
    ['Bakery', 'Post Office', 'Bunny Hut'],
  );
  assert.deepEqual(
    northstar.map((h) => h.activity),
    ['Bowling', 'Archery', 'Skiing'],
  );
  for (const h of villageBuildings) {
    const sport = northstar.includes(h);
    assert.equal(isSport(h.activity), sport);
    const { porchX: x, porchZ: z } = cottageDoorPose(h);
    assert.equal(shopAt({ x, z }), sport ? undefined : h);
    assert.equal(shopAt(h), undefined);
    if (sport) continue;
    const c = Math.cos(h.angle),
      s = Math.sin(h.angle);
    const front = (v) => [h.x - 1.45 * h.doorSide * c + v * s, h.z + 1.45 * h.doorSide * s + v * c];
    const [wx, wz] = front(h.d / 2 + 2);
    assert.equal(shopAt({ x: wx, z: wz }), h);
    assert.deepEqual(resolveWalls(wx, wz), [wx, wz]);
    const display = front(h.d / 2 + 1.1);
    assert.notDeepEqual(resolveWalls(...display), display);
  }
});

function level(x, z, hw, hd, angle = 0, y = height(x, z)) {
  for (const a of [-hw, 0, hw])
    for (const b of [-hd, 0, hd]) {
      const u = x + a * Math.cos(angle) + b * Math.sin(angle),
        v = z - a * Math.sin(angle) + b * Math.cos(angle);
      assert.ok(
        Math.abs(height(u, v) - y) < 0.005,
        `Foundation at ${x},${z} changes height at ${u},${v}`,
      );
    }
}
test('Lodge, café, six porches, all home plots and fair attractions have level foundations', () => {
  level(0, -18, 8.2, 6, 0, 0);
  const { cafe, market, bells, curling, toss } = landmarks;
  level(cafe.x, cafe.z, cafe.halfWidth, cafe.halfDepth, 0, 0);
  for (const h of villageBuildings) {
    level(h.x, h.z, h.w / 2 + 0.15, h.d / 2 + 0.15, h.angle);
    const { porchX, porchZ } = cottageDoorPose(h);
    assert.deepEqual(resolveWalls(porchX, porchZ), [porchX, porchZ]);
    assert.ok(Math.abs(height(porchX, porchZ) - height(h.x, h.z)) < 0.025);
  }
  for (const { x, z } of lots) level(x, z, 7.43, 7.43, 0, 0.14);
  level(market.x, market.z + 1, 8.2, 2.8);
  level(bells.x, bells.z, 4, 1.2);
  level(curling.x, curling.z, 4, 10);
  level(toss.x, toss.z - 2, 2, 3);
  level(25.5, 37, 9.6, 7);
});
test('East Valley stations, crossings, gateways and rail bed sit at platform grade', () => {
  for (const { x, z } of stations) level(x, z - Math.sign(z) * 3.85, 8.2, 2.2, 0, 2.4);
  for (const [x, z] of [
    [92, 67],
    [94, 0],
  ])
    level(x, z, 1, 4, 0, 2.4);
  for (let d = 0; d < circuit; d += 1) {
    const { x, z } = railPoint(d);
    level(x, z, 1.6, 1.6, 0, 2.4);
  }
});
test('Map arrivals are clear of walls, posts and trees', () => {
  for (const {
    name,
    pose: [x, z],
  } of destinations) {
    assert.deepEqual(resolveWalls(x, z), [x, z], name);
    for (const [u, v] of [...nearbyPines, ...timberFirs, ...postSites, ...forestSites])
      assert.ok(Math.hypot(x - u, z - v) > 1.45, `${name} arrives at a post or tree`);
  }
});
test('Walk the painted curves without cutting through buildings, trunks or sudden terrain steps', () => {
  for (const path of trails) {
    const curve = new CatmullRomCurve3(
      path.map(([x, z]) => new Vector3(x, 0, z)),
      false,
      'catmullrom',
      0.5,
    );
    const points = curve.getSpacedPoints(Math.ceil(curve.getLength() * 3));
    let last = points[0];
    for (const q of points) {
      const { x, z } = q;
      const [u, v] = resolveWalls(x, z);
      assert.ok(Math.hypot(x - u, z - v) < 0.24, `Wall at ${x},${z}`);
      for (const [tx, tz] of [...nearbyPines, ...timberFirs, ...postSites])
        assert.ok(Math.hypot(x - tx, z - tz) > 1, `Path next to ${tx},${tz}`);
      assert.ok(Math.abs(height(x, z) - height(last.x, last.z)) < 0.2, `Terrain step at ${x},${z}`);
      last = q;
    }
  }
});
