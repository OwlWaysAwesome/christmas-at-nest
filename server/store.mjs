import { openTree, privateArchive } from './wishArchive.mjs';
import { migrateBuild } from './plan.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'nest-state.json');

const DEFAULT_STATE = {
  version: 1,
  claims: {},
  wishes: [],
  wishedHashes: [],
  leaderboards: {
    Bowling: [],
    Archery: [],
    Skiing: [],
  },
  builds: [],
};

export async function createStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  let state = structuredClone(DEFAULT_STATE);
  if (fs.existsSync(STATE_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      for (const key of ['wishes', 'wishedHashes']) {
        if (key in parsed && !Array.isArray(parsed[key])) throw new Error('Invalid ' + key);
      }
      const lb = parsed.leaderboards && typeof parsed.leaderboards === 'object' ? parsed.leaderboards : {};
      state = {
        version: 1,
        claims: parsed.claims && typeof parsed.claims === 'object' ? parsed.claims : {},
        wishes: Array.isArray(parsed.wishes) ? parsed.wishes : [],
        wishedHashes: Array.isArray(parsed.wishedHashes) ? parsed.wishedHashes : [],
        leaderboards: {
          Bowling: Array.isArray(lb.Bowling) ? lb.Bowling : [],
          Archery: Array.isArray(lb.Archery) ? lb.Archery : [],
          Skiing: Array.isArray(lb.Skiing) ? lb.Skiing : [],
        },
        builds: Array.isArray(parsed.builds) ? parsed.builds.map(migrateBuild) : [],
      };
    } catch (err) {
      throw new Error('[store] Refusing to overwrite unreadable state', { cause: err });
    }
  }

  let flushTimer = null;
  function saveSync() {
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_FILE);
  }

  function scheduleSave() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      try {
        saveSync();
      } catch (err) {
        console.error('[store] Save failed:', err);
      }
    }, 80);
  }

  const archive = process.env.BLOB_READ_WRITE_TOKEN ? privateArchive : null;
  if (process.env.RENDER_SERVICE_NAME === 'christmas-at-nest-server' && !archive) {
    throw new Error('Missing private wish archive configuration');
  }
  const addWish = await openTree(state, saveSync, archive);
  return {
    archived: !!archive,
    addWish,
    getClaim(uid) {
      return state.claims[uid] ?? null;
    },
    setClaim(uid, claim) {
      state.claims[uid] = claim;
      saveSync();
    },
    renamePlayer(uid, displayName) {
      const claim = state.claims[uid];
      if (!claim || claim.displayName === displayName) return;
      claim.displayName = displayName;
      scheduleSave();
    },
    deleteClaim(uid) {
      if (state.claims[uid]) {
        delete state.claims[uid];
        saveSync();
        return true;
      }
      return false;
    },
    getAllClaimsSummary() {
      return Object.entries(state.claims).map(([uid, c]) => ({
        uid,
        characterId: c.characterId,
        displayName: c.displayName,
        claimedAt: c.claimedAt,
      }));
    },
    getWishes() {
      return state.wishes;
    },
    hasWished(voterHash) {
      return state.wishedHashes.includes(voterHash);
    },
    getLeaderboards() {
      return state.leaderboards;
    },
    recordScore(sport, entry) {
      if (!state.leaderboards[sport]) return null;
      const list = state.leaderboards[sport];
      const existing = list.find((e) => e.id === entry.id);
      let isRecord = false;
      if (existing) {
        existing.name = entry.name;
        if (entry.score > existing.score) {
          existing.score = entry.score;
          existing.updatedAt = entry.updatedAt;
          isRecord = true;
        }
      } else {
        list.push(entry);
        isRecord = true;
      }
      list.sort((a, b) => b.score - a.score);
      if (list.length > 25) list.length = 25;
      saveSync();
      return { isRecord, list: list.slice(0, 12) };
    },
    getBuilds() {
      return state.builds;
    },
    saveBuild(item) {
      const index = state.builds.findIndex(b => b.id === item.id);
      if (index === -1) state.builds.push(item);
      else state.builds[index] = item;
      saveSync();
      return item;
    },
    removeBuild(id, ownerId) {
      const idx = state.builds.findIndex((b) => b.id === id);
      if (idx < 0) return null;
      if (!ownerId || state.builds[idx].ownerId !== ownerId) {
        return { forbidden: true };
      }
      const [removed] = state.builds.splice(idx, 1);
      saveSync();
      return { removed };
    },
    flush() {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      saveSync();
    },
    scheduleSave,
  };
}
