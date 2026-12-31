import { get, head, put, BlobPreconditionFailedError } from '@vercel/blob';

// Keep public stars and anonymous one-wish markers apart from account and device data.
const path = 'wishing-tree/v1.json';
export const isWeakEtag = (etag) => typeof etag === 'string' && /^W\//i.test(etag);
const stripWeakPrefix = (etag) => (typeof etag === 'string' ? etag.replace(/^W\//i, '') : '');
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createPrivateArchive(
  sdk = { get, head, put },
  blobPath = path,
  empty = () => ({ wishes: [], wishedHashes: [] }),
) {
  const fetchBlob = () =>
    sdk.get(blobPath, {
      access: 'private',
      useCache: false,
      headers: { 'accept-encoding': 'identity' },
    });

  return {
    async read(forceHead = false) {
      const first = await fetchBlob();
      if (!first) return empty();
      if (!first.stream) throw new Error('Missing archive stream');
      const firstRaw = await new Response(first.stream).text();
      const firstEtag = first.blob.etag;
      if (!forceHead && firstEtag && !isWeakEtag(firstEtag)) {
        return { ...JSON.parse(firstRaw), etag: firstEtag };
      }

      // Compressed CDN responses (>= 1 KB JSON) weaken ETag to W/"...", which If-Match rejects.
      const meta = await sdk.head(first.blob.url);
      if (!meta?.etag || isWeakEtag(meta.etag)) {
        throw new Error('Missing strong archive version');
      }
      if (firstEtag && stripWeakPrefix(firstEtag) === meta.etag) {
        return { ...JSON.parse(firstRaw), etag: meta.etag };
      }

      const second = await fetchBlob();
      if (!second) return empty();
      if (!second.stream) throw new Error('Missing archive stream');
      const secondRaw = await new Response(second.stream).text();
      const after = await sdk.head(second.blob.url);
      const secondBytes = Buffer.byteLength(secondRaw, 'utf8');
      const matched =
        after?.etag &&
        !isWeakEtag(after.etag) &&
        after.etag === meta.etag &&
        (stripWeakPrefix(second.blob.etag) === after.etag || secondBytes === meta.size);
      if (!matched) {
        console.warn('[wishes] Archive version mismatch during read:', {
          etagKind: !second.blob.etag ? 'none' : isWeakEtag(second.blob.etag) ? 'weak' : 'strong',
          contentEncoding: second.headers?.get?.('content-encoding') || 'none',
          bytes: secondBytes,
          headSize: meta.size,
          headStable: after?.etag === meta.etag,
        });
        throw new Error('Archive version changed during read');
      }
      return { ...JSON.parse(secondRaw), etag: after.etag };
    },
    async write(data, etag) {
      try {
        await sdk.put(blobPath, JSON.stringify(data), {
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
}

export const privateArchive = createPrivateArchive();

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
    let forceHead = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = archive ? await archive.read(forceHead) : state;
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
      if (archive && changed && !(await archive.write(next, remote.etag))) {
        forceHead = true;
        console.warn('[wishes] Archive precondition mismatch; retrying.', {
          attempt: attempt + 1,
          etagKind: !remote.etag ? 'none' : isWeakEtag(remote.etag) ? 'weak' : 'strong',
        });
        await sleep(100 * (attempt + 1));
        continue;
      }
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
