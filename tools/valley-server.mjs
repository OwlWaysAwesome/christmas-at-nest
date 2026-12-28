// Local integration check. Run with node tools/valley-server.mjs.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { lots } from '../server/valley.mjs';
import { seams, size, roomLimit } from '../server/plan.mjs';
const port = 3067;
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: {
    ...process.env,
    PORT: String(port),
    NEST_BIND: '127.0.0.1',
    DATA_DIR: mkdtempSync(join(tmpdir(), 'nest-valley-')),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const post = async (route, body) => {
  const res = await fetch('http://127.0.0.1:' + port + '/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
};
try {
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (chunk) => {
      if (String(chunk).includes('running on port')) resolve();
    });
    server.on('exit', () => reject(Error('Test server exited')));
  });
  for (const [i, lot] of lots.entries()) {
    const { uid, deviceToken } = await post('auth/claim', { uid: 'testbuilder' + i });
    if (!i) {
      const save = (layout, room, replaceId, exterior) =>
        post('builds', {
          uid,
          deviceToken,
          kind: 'house_custom',
          x: lot.x,
          z: lot.z,
          layout,
          room,
          replaceId,
          ...(exterior !== undefined ? { exterior } : {}),
        });
      const old = await save(
        { tiles: 's'.repeat(25), edges: '.'.repeat(27) + 'd' + '.'.repeat(32) },
        [{ kind: 'stool', x: 1.25, z: 0, yaw: 0 }],
      );
      assert.ok(old.ok, old.message);
      assert.equal(old.build.layout.tiles.length, 49);
      assert.equal(old.build.layout.edges[45], 'd');
      assert.equal(old.build.room[0].x, 1.5);
      const layout = {
        tiles: 'n'.repeat(size * size),
        edges: seams.map((e) => (e.i === 52 ? 'd' : e.a < 0 || e.b < 0 ? 'w' : '.')).join(''),
      };
      const shelf = { kind: 'wall_shelf', x: 0, z: -5.11, yaw: 0 };
      const globe = { kind: 'snow_globe', x: 0, z: -4.914, yaw: 0 };
      const decorated = await save(layout, [shelf, globe], old.build.id, {
        lights: true,
        garlands: true,
        wreath: true,
        style: 'frost',
      });
      assert.equal(decorated.ok, true, decorated.message);
      assert.deepEqual(decorated.build.room, [shelf, globe]);
      assert.deepEqual(decorated.build.exterior, {
        lights: true,
        garlands: true,
        wreath: true,
        style: 'frost',
      });
      assert.equal(
        (await save(layout, [shelf, globe], old.build.id, { lights: true, style: 'frost' })).ok,
        false,
      );
      assert.equal(
        (
          await post('builds', {
            uid,
            deviceToken,
            kind: 'snowman',
            x: 2,
            z: 8,
            exterior: { lights: true, garlands: false, wreath: false, style: 'classic' },
          })
        ).ok,
        false,
      );
      assert.equal((await save(layout, [globe], old.build.id)).ok, false);
      assert.equal((await save(layout, [shelf, globe, globe], old.build.id)).ok, false);
      const room = Array.from({ length: roomLimit }, (_, j) => ({
        kind: 'stool',
        x: (j % 7) * 1.4 - 4.2,
        z: Math.floor(j / 7) * 1.4 - 4.2,
        yaw: 0,
      }));
      const full = await save(layout, room, old.build.id);
      assert.ok(full.ok, full.message);
      assert.equal(full.build.room.length, roomLimit);
      assert.deepEqual(full.build.exterior, decorated.build.exterior);
      assert.equal(
        (await save(layout, [...room, { kind: 'rug', x: 0, z: 0, yaw: 0 }], old.build.id)).ok,
        false,
      );
      room[0].x = -5.2;
      assert.equal((await save(layout, room, old.build.id)).ok, false);
      continue;
    }
    const build = (x, z, replaceId) =>
      post('builds', { uid, deviceToken, kind: 'house_cabin', x, z, replaceId });
    assert.match((await build(0, 5)).message, /Pine Meadow/);
    if (i > 0) assert.equal((await build(lots[0].x, lots[0].z)).ok, false);
    const record = await build(lot.x, lot.z);
    assert.ok(record.ok, record.message);
    assert.match((await build(0, 5, record.build.id)).message, /Pine Meadow/);
    assert.ok((await build(lot.x, lot.z, record.build.id)).ok);
    assert.equal((await build(lot.x, lot.z)).ok, false);
  }
  console.log(
    'All 24 plots filled. Migration, 48 items, wall clearance, ownership, overlap and edits passed.',
  );
} finally {
  server.kill();
}
