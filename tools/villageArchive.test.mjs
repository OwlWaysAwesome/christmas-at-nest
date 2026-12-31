import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyVillage, openVillageState } from '../server/villageArchive.mjs';
import { createPrivateArchive } from '../server/wishArchive.mjs';
import { BlobPreconditionFailedError } from '../server/node_modules/@vercel/blob/dist/index.js';

const save = () => {};
const house = (id, ownerId, x = 0) => ({
  id,
  ownerId,
  kind: 'house_cabin',
  x,
  z: 0,
  yaw: 0,
  label: 'Cabin ' + id,
  room: [],
});

function storage(initial = emptyVillage()) {
  let doc = structuredClone(initial);
  let version = 1;
  let writes = 0;
  return {
    get writes() {
      return writes;
    },
    async read() {
      return { ...structuredClone(doc), etag: `"v${version}"` };
    },
    async write(next, etag) {
      if (etag !== `"v${version}"`) return false;
      version++;
      writes++;
      doc = structuredClone(next);
      return true;
    },
  };
}

test('startup restores remote builds, claims, and scores without writing when local is empty', async () => {
  const remote = storage({
    claims: { u1: { characterId: 'owl', displayName: 'Owl', deviceTokenHash: 'h1' } },
    builds: [house('b1', 'o1')],
    leaderboards: {
      Bowling: [{ id: 'p1', name: 'Owl', score: 150 }],
      Archery: [],
      Skiing: [],
    },
  });
  const fresh = emptyVillage();
  await openVillageState(fresh, save, remote);
  assert.equal(remote.writes, 0);
  assert.equal(fresh.builds.length, 1);
  assert.equal(fresh.builds[0].id, 'b1');
  assert.equal(fresh.claims.u1.displayName, 'Owl');
  assert.equal(fresh.leaderboards.Bowling[0].score, 150);
});

test('startup merges local additions into remote without overwriting existing remote records', async () => {
  const remote = storage({
    claims: { u1: { characterId: 'owl', displayName: 'RemoteName', deviceTokenHash: 'r1' } },
    builds: [house('b1', 'o1')],
    leaderboards: {
      Bowling: [{ id: 'p1', name: 'Owl', score: 180 }],
      Archery: [],
      Skiing: [],
    },
  });
  const local = {
    claims: {
      u1: { characterId: 'owl', displayName: 'LocalName', deviceTokenHash: 'l1' },
      u2: { characterId: 'kitten', displayName: 'Debs', deviceTokenHash: 'l2' },
    },
    builds: [house('b2', 'o2', 20)],
    leaderboards: {
      Bowling: [
        { id: 'p1', name: 'Owl', score: 120 },
        { id: 'p2', name: 'Debs', score: 200 },
      ],
      Archery: [],
      Skiing: [],
    },
  };
  await openVillageState(local, save, remote);
  assert.equal(remote.writes, 1);
  assert.equal(local.claims.u1.displayName, 'RemoteName');
  assert.equal(local.claims.u2.displayName, 'Debs');
  assert.deepEqual(
    local.builds.map((b) => b.id),
    ['b1', 'b2'],
  );
  assert.deepEqual(
    local.leaderboards.Bowling.map((e) => [e.id, e.score]),
    [
      ['p2', 200],
      ['p1', 180],
    ],
  );
});

test('overlapping servers preserve both houses on concurrent saves and handle removal ownership', async () => {
  const remote = storage();
  const stateA = emptyVillage();
  const stateB = emptyVillage();
  const updateA = await openVillageState(stateA, save, remote);
  const updateB = await openVillageState(stateB, save, remote);

  await Promise.all([
    updateA((d) => {
      d.builds.push(house('hA', 'ownerA', 10));
      return { changed: true, value: 'hA' };
    }),
    updateB((d) => {
      d.builds.push(house('hB', 'ownerB', 30));
      return { changed: true, value: 'hB' };
    }),
  ]);

  const saved = await remote.read();
  assert.deepEqual(
    saved.builds.map((b) => b.id).sort(),
    ['hA', 'hB'],
  );

  const forbidden = await updateA((d) => {
    const idx = d.builds.findIndex((b) => b.id === 'hB');
    if (d.builds[idx].ownerId !== 'ownerA') return { changed: false, value: 'forbidden' };
    d.builds.splice(idx, 1);
    return { changed: true, value: 'removed' };
  });
  assert.equal(forbidden, 'forbidden');
  assert.equal((await remote.read()).builds.length, 2);
});

test('failed storage leaves in-memory state unchanged and refuses unreadable data', async () => {
  const remote = storage();
  const state = emptyVillage();
  const update = await openVillageState(state, save, remote);
  remote.write = async () => {
    throw new Error('offline');
  };
  await assert.rejects(
    update((d) => {
      d.builds.push(house('h1', 'o1'));
      return { changed: true, value: true };
    }),
    /offline/,
  );
  assert.equal(state.builds.length, 0);

  const broken = { read: async () => ({ builds: 'bad' }), write: () => assert.fail() };
  await assert.rejects(openVillageState(state, save, broken), /Unreadable/);
});

test('private village archive resolves weak ETags on missing-blob boot and large overwrites', async () => {
  let stored = null;
  const strongEtag = '"village-v1"';
  const putIfMatches = [];
  const archive = createPrivateArchive(
    {
      async get() {
        if (!stored) return null;
        const text = JSON.stringify(stored);
        return {
          stream: new ReadableStream({
            start(c) {
              c.enqueue(new TextEncoder().encode(text));
              c.close();
            },
          }),
          headers: new Headers({ 'content-encoding': 'br' }),
          blob: {
            url: 'https://example.private.blob.vercel-storage.com/village-state/v1.json',
            etag: `W/${strongEtag}`,
          },
        };
      },
      async head() {
        return { etag: strongEtag, size: Buffer.byteLength(JSON.stringify(stored), 'utf8') };
      },
      async put(_path, body, opts) {
        putIfMatches.push(opts.ifMatch ?? null);
        if (stored && opts.ifMatch !== strongEtag) throw new BlobPreconditionFailedError();
        stored = JSON.parse(body);
      },
    },
    'village-state/v1.json',
    emptyVillage,
  );

  const state = emptyVillage();
  const update = await openVillageState(state, save, archive);
  await update((d) => {
    d.builds.push(house('first', 'o1'));
    return { changed: true };
  });
  await update((d) => {
    d.builds.push(house('second', 'o2', 20));
    return { changed: true };
  });
  assert.deepEqual(putIfMatches, [null, strongEtag]);
  assert.equal(state.builds.length, 2);
});

test('old village saves accept rink boards and keep them after a restart', async () => {
  const old = { claims: {}, builds: [], leaderboards: { Archery: [{ id: 'a', score: 80 }] } };
  const archive = storage(old);
  const village = emptyVillage();
  const update = await openVillageState(village, save, archive);
  await update((draft) => {
    draft.leaderboards.rush.push({ id: 'a', score: 124 });
    draft.leaderboards.hockey.push({ id: 'b', score: 2140 });
    return { changed: true };
  });
  const next = emptyVillage();
  await openVillageState(next, save, archive);
  assert.equal(next.leaderboards.Archery[0].score, 80);
  assert.equal(next.leaderboards.rush[0].score, 124);
  assert.equal(next.leaderboards.hockey[0].score, 2140);
});
