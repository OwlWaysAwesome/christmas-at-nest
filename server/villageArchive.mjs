import { createPrivateArchive, isWeakEtag, sleep } from './wishArchive.mjs';
import { migrateBuild } from './plan.mjs';

const VILLAGE_PATH = 'village-state/v1.json';
const SPORTS = ['Bowling', 'Archery', 'Skiing', 'hockey', 'rush'];

export const emptyVillage = () => ({
  claims: {},
  builds: [],
  leaderboards: normalizeBoards(),
});

export const villageArchive = createPrivateArchive(undefined, VILLAGE_PATH, emptyVillage);

function checkVillage(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Unreadable village data. Refusing to overwrite it.');
  }
  if ('claims' in data && (!data.claims || typeof data.claims !== 'object' || Array.isArray(data.claims))) {
    throw new Error('Unreadable village claims. Refusing to overwrite it.');
  }
  if ('builds' in data && !Array.isArray(data.builds)) {
    throw new Error('Unreadable village builds. Refusing to overwrite it.');
  }
  if (
    'leaderboards' in data &&
    (!data.leaderboards || typeof data.leaderboards !== 'object' || Array.isArray(data.leaderboards))
  ) {
    throw new Error('Unreadable village leaderboards. Refusing to overwrite it.');
  }
}

export function normalizeBoards(lb = {}) {
  const leaderboards = {};
  for (const sport of SPORTS) {
    leaderboards[sport] = Array.isArray(lb[sport]) ? structuredClone(lb[sport]) : [];
  }
  return leaderboards;
}

function normalizeVillage(data) {
  return {
    claims: data.claims ? structuredClone(data.claims) : {},
    builds: Array.isArray(data.builds) ? data.builds.map((b) => migrateBuild(structuredClone(b))) : [],
    leaderboards: normalizeBoards(data.leaderboards),
  };
}

function mergeVillage(remote, local) {
  let changed = false;
  const next = normalizeVillage(remote);

  for (const [uid, claim] of Object.entries(local.claims ?? {})) {
    if (!(uid in next.claims)) {
      next.claims[uid] = structuredClone(claim);
      changed = true;
    }
  }

  const buildIds = new Set(next.builds.map((b) => b.id));
  for (const b of local.builds ?? []) {
    if (b?.id && !buildIds.has(b.id)) {
      next.builds.push(migrateBuild(structuredClone(b)));
      buildIds.add(b.id);
      changed = true;
    }
  }

  for (const sport of SPORTS) {
    const map = new Map();
    for (const e of next.leaderboards[sport]) {
      if (e?.id) map.set(e.id, e);
    }
    for (const e of local.leaderboards?.[sport] ?? []) {
      if (!e?.id) continue;
      const existing = map.get(e.id);
      if (!existing || e.score > existing.score) {
        map.set(e.id, structuredClone(e));
        changed = true;
      }
    }
    next.leaderboards[sport] = [...map.values()].sort((a, b) => b.score - a.score).slice(0, 25);
  }

  return { next, changed };
}

export async function openVillageState(state, saveSync, archive) {
  checkVillage(state);

  async function commit(mutate, isStartup = false) {
    let forceHead = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = archive ? await archive.read(forceHead) : state;
      checkVillage(remote);
      let next;
      let changed;
      let value;
      if (isStartup) {
        const merged = mergeVillage(remote, state);
        next = merged.next;
        changed = merged.changed;
      } else {
        next = normalizeVillage(remote);
        const res = mutate(next);
        changed = res.changed;
        value = res.value;
      }

      if (archive && changed && !(await archive.write(next, remote.etag))) {
        forceHead = true;
        console.warn('[village] Archive precondition mismatch; retrying.', {
          attempt: attempt + 1,
          etagKind: !remote.etag ? 'none' : isWeakEtag(remote.etag) ? 'weak' : 'strong',
        });
        await sleep(100 * (attempt + 1));
        continue;
      }

      const previous = {
        claims: state.claims,
        builds: state.builds,
        leaderboards: state.leaderboards,
      };
      Object.assign(state, next);
      try {
        saveSync();
      } catch (err) {
        if (!archive) {
          Object.assign(state, previous);
          throw err;
        }
        console.error('[village] Private archive saved, local copy unavailable.');
      }
      return value;
    }
    throw new Error('Village archive changed during save');
  }

  if (archive) await commit(null, true);
  let queue = Promise.resolve();
  return (mutate) => {
    const result = queue.then(() => commit(mutate, false));
    queue = result.catch(() => {});
    return result;
  };
}
