import { get, put, BlobPreconditionFailedError } from '@vercel/blob';

// Keep public stars and anonymous one-wish markers apart from account and device data.
const path = 'wishing-tree/v1.json';
export const privateArchive = {
  async read() {
    const result = await get(path, { access: 'private', useCache: false });
    if (!result) return { wishes: [], wishedHashes: [] };
    if (!result.blob.etag || !result.stream) throw new Error('Missing archive version');
    return {
      ...(await new Response(result.stream).json()),
      etag: result.blob.etag,
    };
  },
  async write(data, etag) {
    try {
      await put(path, JSON.stringify(data), {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: false,
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
      });
      return true;
    } catch (err) {
      if (err instanceof BlobPreconditionFailedError) return false;
      throw err;
    }
  },
};

function check(data) {
  if (
    !Array.isArray(data.wishes) ||
    !Array.isArray(data.wishedHashes) ||
    data.wishes.some((w) => !w?.id || typeof w.text !== 'string')
  ) {
    throw new Error('Unreadable wish data. Refusing to overwrite it.');
  }
}

export async function openTree(state, saveSync, archive) {
  check(state);
  // Serialize submissions on this server. During a rolling deploy two servers can
  // overlap, so also require the exact remote version we read before appending.
  async function append(wish, hash) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = archive ? await archive.read() : state;
      check(remote);
      const wishes = remote.wishes.slice();
      const ids = new Set(wishes.map((w) => w.id));
      const hashes = new Set([...remote.wishedHashes, ...state.wishedHashes]);
      for (const w of state.wishes) {
        if (!ids.has(w.id)) {
          wishes.push(w);
          ids.add(w.id);
        }
      }
      const accepted = wish && !hashes.has(hash);
      if (accepted) {
        wish.slot = wishes.length;
        wishes.push(wish);
        hashes.add(hash);
      }
      const next = { wishes, wishedHashes: [...hashes] };
      const changed =
        wishes.length > remote.wishes.length || hashes.size > remote.wishedHashes.length;
      if (archive && changed && !(await archive.write(next, remote.etag))) continue;
      const previous = {
        wishes: state.wishes,
        wishedHashes: state.wishedHashes,
      };
      Object.assign(state, next);
      try {
        saveSync();
      } catch (err) {
        if (!archive) {
          Object.assign(state, previous);
          throw err;
        }
        console.error('[wishes] Private archive saved, local copy unavailable.');
      }
      return !!accepted;
    }
    throw new Error('Wish archive changed during save');
  }
  if (archive) await append();
  let queue = Promise.resolve();
  return (wish, hash) => {
    const result = queue.then(() => append(wish, hash));
    queue = result.catch(() => {});
    return result;
  };
}
