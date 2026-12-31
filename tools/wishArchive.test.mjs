import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openTree } from '../server/wishArchive.mjs';

const empty = () => ({ wishes: [], wishedHashes: [] });
const star = (id) => ({ id, text: 'Wish ' + id, slot: 0 });
const save = () => {};
function storage() {
  let tree = empty(),
    version = 1;
  return {
    async read() {
      return { ...structuredClone(tree), etag: version };
    },
    async write(next, etag) {
      if (etag !== version) return false;
      version++;
      tree = structuredClone(next);
      return true;
    },
  };
}

test('migrate stars, keep old wishes intact and restore on a new server', async () => {
  const remote = storage();
  const first = { wishes: [star('before')], wishedHashes: ['one'], claims: { private: true } };
  const submit = await openTree(first, save, remote);
  assert(await submit(star('next'), 'two'));
  const fresh = empty();
  const send = await openTree(fresh, save, remote);
  assert.deepEqual(fresh.wishes, [star('before'), { ...star('next'), slot: 1 }]);
  assert.equal(await send(star('duplicate'), 'one'), false);
  assert.equal((await remote.read()).claims, undefined);
  assert.deepEqual(fresh.wishedHashes, ['one', 'two']);
});

test('overlapping servers and concurrent sends keep both stars and reject a duplicate', async () => {
  const remote = storage();
  const a = await openTree(empty(), save, remote);
  const b = await openTree(empty(), save, remote);
  const results = await Promise.all([a(star('a'), '1'), b(star('b'), '2'), a(star('c'), '1')]);
  assert.deepEqual(results, [true, true, false]);
  assert.deepEqual(
    (await remote.read()).wishes.map((w) => w.slot),
    [0, 1],
  );
});

test('failed storage leaves the tree unchanged and permits retry', async () => {
  const remote = storage();
  const state = empty();
  const send = await openTree(state, save, remote);
  const write = remote.write;
  remote.write = async () => {
    throw new Error('unavailable');
  };
  await assert.rejects(send(star('a'), '1'), /unavailable/);
  assert.deepEqual(state, empty());
  remote.write = write;
  assert(await send(star('a'), '1'));
  const broken = { read: async () => ({}), write: () => assert.fail() };
  await assert.rejects(openTree(state, save, broken), /Unreadable/);
});
