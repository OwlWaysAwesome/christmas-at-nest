import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateArchive, openTree } from '../server/wishArchive.mjs';
import { BlobPreconditionFailedError } from '../server/node_modules/@vercel/blob/dist/index.js';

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

function blobResponse(payload, etag, encoding) {
  const text = JSON.stringify(payload);
  return {
    stream: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    }),
    headers: new Headers(encoding ? { 'content-encoding': encoding } : {}),
    blob: {
      url: 'https://example.private.blob.vercel-storage.com/wishing-tree/v1.json',
      etag,
    },
  };
}

test('privateArchive resolves weak ETag via head() before conditional put()', async () => {
  const strongEtag = '"abc123"';
  const stored = { wishes: [star('one')], wishedHashes: ['h1'] };
  const putCalls = [];
  const headCalls = [];
  const getCalls = [];

  const archive = createPrivateArchive({
    async get(_path, opts) {
      getCalls.push(opts);
      return blobResponse(stored, `W/${strongEtag}`, 'br');
    },
    async head(url) {
      headCalls.push(url);
      return { etag: strongEtag, size: Buffer.byteLength(JSON.stringify(stored), 'utf8') };
    },
    async put(_path, body, opts) {
      putCalls.push(opts);
      if (opts.ifMatch !== strongEtag) throw new BlobPreconditionFailedError();
      Object.assign(stored, JSON.parse(body));
    },
  });

  const submit = await openTree(empty(), save, archive);
  assert.equal(await submit(star('two'), 'h2'), true);
  assert.equal(getCalls[0].headers['accept-encoding'], 'identity');
  assert.equal(headCalls.length, 2);
  assert.equal(putCalls[0].ifMatch, strongEtag);
});

test('openTree retries with forceHead when CDN returns a mismatched strong ETag', async () => {
  const strongEtag = '"origin-v2"';
  const cdnEtag = '"origin-v2-br"';
  const stored = { wishes: [star('one')], wishedHashes: ['h1'] };
  let readCount = 0;
  let putAttempts = 0;

  const archive = createPrivateArchive({
    async get() {
      readCount++;
      return blobResponse(stored, cdnEtag, 'br');
    },
    async head() {
      return { etag: strongEtag, size: Buffer.byteLength(JSON.stringify(stored), 'utf8') };
    },
    async put(_path, body, opts) {
      putAttempts++;
      if (opts.ifMatch !== strongEtag) throw new BlobPreconditionFailedError();
      Object.assign(stored, JSON.parse(body));
    },
  });

  const state = empty();
  const submit = await openTree(state, save, archive);
  assert.equal(await submit(star('two'), 'h2'), true);
  assert.equal(putAttempts, 2);
  assert.ok(readCount >= 3);
  assert.equal(state.wishes.length, 2);
});
