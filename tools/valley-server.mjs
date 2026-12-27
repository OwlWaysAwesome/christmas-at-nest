// Local integration check. Run with node tools/valley-server.mjs.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { lots } from '../server/valley.mjs';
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
  console.log('All 24 plots filled. Ownership, overlap, edits and off-site rejection passed.');
} finally {
  server.kill();
}
