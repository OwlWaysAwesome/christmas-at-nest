import { rinkHub } from './rinkHub.mjs';
import { lookoutShow } from './lookout.mjs';
import { cafeService, inCafe } from './cafe.mjs';
import {createAdventures} from './adventures.mjs';
import { speak, cleanLine, heat, swingX, swingZ, porchNear, rideState } from './play.mjs';
import { bounds, siteError } from './valley.mjs';
import { createMatchHub } from './matches.mjs';
import { createSocialHub } from './social.mjs';
import {
  validExterior,
  decorError,
  mount,
  planError,
  halfSpan,
  roomLimit,
  itemRadius,
  migrateBuild,
} from './plan.mjs';
import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import {
  SPECIAL_ROSTER,
  CHARACTER_LABELS,
  normalizeUid,
  isValidUid,
  getSpecialEntry,
  assignGuestCharacter,
  deriveInviteKey,
  verifyInviteKey,
  generateDeviceToken,
  hashDeviceToken,
  hashWishVoter,
} from './roster.mjs';
import { createStore } from './store.mjs';

const PORT = Number(process.env.PORT || 3001);
const NEST_SECRET = process.env.NEST_SECRET || 'nest-local-dev-secret-change-in-render';
const ADMIN_SECRET = process.env.ADMIN_SECRET || NEST_SECRET;
const FRONTEND_URL = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const store = await createStore();

function logStorageError(scope, err) {
  console.error(`[${scope}] Failed to confirm storage:`, {
    name: err?.name,
    code: err?.code,
    message: err?.message,
  });
}

const WISH_COLORS = ['#ffd875', '#ff9eb5', '#9ee6ff', '#c9ff9e', '#e1b8ff', '#ffb870'];

// Bonfire Hill center for computing group warmth
const BONFIRE_X = 26.0;
const BONFIRE_Z = 25.0;

// Live multiplayer sessions: uid -> { ws, id, uid, characterId, displayName, state, lastMsg }
const livePlayers = new Map();
const fireworks = lookoutShow();
const returning = new Map();
function remember(p) {
  returning.set(p.uid, {
    heat: p.heat,
    lastChat: p.lastChat,
    lastBonk: p.lastBonk,
    revenge: p.revenge,
    until: p.until,
    safeUntil: p.safeUntil,
    lastGuest: p.lastGuest,
    lastBell: p.lastBell,
    expires: Date.now() + 140000,
  });
}
// Unlike solo sports, these boards only receive scores from the live simulation.
const rink = rinkHub((sport, player, score) => {
  void store.recordScore(sport, {
    id: player.id,
    name: player.displayName,
    score,
    updatedAt: new Date().toISOString(),
  }).catch((err) => logStorageError('leaderboards', err));
});
const games = createMatchHub(livePlayers, broadcast, computeBonfireCount);
const social = createSocialHub(livePlayers, broadcast);
const cafe = cafeService((state) => {
  const packet = JSON.stringify(state);
  for (const p of livePlayers.values())
    if (p.state.room === 'juniper' && p.ws.readyState === 1) p.ws.send(packet);
});
setInterval(() => cafe.tick(Date.now()), 125).unref();
const adventures=createAdventures(livePlayers,(p,msg)=>{
  if(p.ws.readyState===1)p.ws.send(JSON.stringify(msg));
});
setInterval(()=>adventures.tick(Date.now()),60).unref();

function corsHeaders(req) {
  const origin = req.headers.origin;
  let allow = '*';
  if (!ALLOWED_ORIGINS.includes('*')) {
    allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] || '*';
  } else if (origin) {
    allow = origin;
  }
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-admin-secret',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function sendJson(req, res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...corsHeaders(req),
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sanitizeDisplayName(name, characterId) {
  const cleaned = String(name ?? '')
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 22);
  return cleaned || CHARACTER_LABELS[characterId] || 'Friend';
}

function sanitizeWishText(text) {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 220);
}

function computeBonfireCount() {
  let n = 0;
  for (const p of livePlayers.values()) {
    if (p.venue) continue;
    const d = Math.hypot(p.state.x - BONFIRE_X, p.state.z - BONFIRE_Z);
    if (d < 5.8 || p.state.action === 'sit' || p.state.action === 'warm') n++;
  }
  return n;
}

function serializePlayer(p) {
  return {
    id: p.id,
    characterId: p.characterId,
    displayName: p.displayName,
    state: p.state,
  };
}

function broadcast(payload, excludeUid = null) {
  const msg = JSON.stringify(payload);
  for (const [uid, p] of livePlayers.entries()) {
    if (uid === excludeUid) continue;
    if (p.ws.readyState === 1) {
      p.ws.send(msg);
    }
  }
}

const buildOwner = (uid) =>
  crypto.createHash('sha256').update(`pub:${uid}:${NEST_SECRET}`).digest('hex').slice(0, 12);
const indoorKinds = new Set(Object.keys(itemRadius));
const buildKinds = new Set([
  ...[...indoorKinds].filter((kind) => !mount(kind)),
  'house_custom',
  'house_cabin',
  'house_aframe',
  'house_cottage',
  'fence',
  'campfire',
  'lantern_post',
  'tree_pine',
  'snowman',
  'arch',
]);
function verifyClaimToken(uid, deviceToken) {
  const claim = store.getClaim(uid);
  if (!claim || !deviceToken || typeof deviceToken !== 'string') return null;
  const expected = Buffer.from(claim.deviceTokenHash, 'utf8');
  const actual = Buffer.from(hashDeviceToken(deviceToken), 'utf8');
  if (expected.length !== actual.length) return null;
  return crypto.timingSafeEqual(expected, actual) ? claim : null;
}

function authenticateAdmin(req, url) {
  const provided = String(req.headers['x-admin-secret'] || url.searchParams.get('secret') || '');
  if (!provided || !ADMIN_SECRET) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(ADMIN_SECRET, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders(req));
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    sendJson(req, res, 200, {
      ok: true,
      service: 'christmas-at-nest',
      onlinePlayers: livePlayers.size,
      wishArchive: store.archived,
      villageArchive: store.villageArchived,
      sharedFireworks: true,
      rink3D: true,
      wishes: store.getWishes().length,
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/wishes') {
    sendJson(req, res, 200, {
      ok: true,
      wishes: store.getWishes(),
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/builds') {
    sendJson(req, res, 200, {
      ok: true,
      builds: store.getBuilds(),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/builds') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(req, res, 400, { ok: false, error: 'INVALID_JSON' });
      return;
    }
    const uid = normalizeUid(body.uid);
    const deviceToken = typeof body.deviceToken === 'string' ? body.deviceToken : '';
    const claim = verifyClaimToken(uid, deviceToken);
    if (!claim) {
      sendJson(req, res, 401, { ok: false, error: 'UNAUTHORIZED' });
      return;
    }
    const current = store.getBuilds();
    const ownerId = buildOwner(uid);
    const previous = current.find((b) => b.id === body.replaceId);
    const reject = (message) => sendJson(req, res, 400, { ok: false, message });
    if (body.replaceId && (!previous || previous.ownerId !== ownerId)) {
      sendJson(req, res, 403, { ok: false, message: 'You can only edit your own creations.' });
      return;
    }
    const { kind, x, z, yaw = 0 } = body;
    if (
      !buildKinds.has(kind) ||
      ![x, z, yaw].every(Number.isFinite) ||
      x < bounds.west ||
      x > bounds.east ||
      z < bounds.north ||
      z > bounds.south
    )
      return reject('Invalid build or placement.');
    const site = siteError(kind, x, z, previous);
    if (site) return reject(site);
    const isHouse = kind.startsWith('house_');
    if (previous && previous.kind !== kind) return reject('Choose the original design.');
    if (
      isHouse &&
      !previous &&
      current.some((b) => b.ownerId === ownerId && b.kind.startsWith('house_'))
    )
      return reject('You already have a home. Edit or move it instead.');
    if (!previous && current.length >= 160) return reject('The village is full of creations.');
    const migrated = Array.isArray(body.room ?? []) ? migrateBuild(body) : body;
    const layout = migrated.layout ?? previous?.layout;
    if (layout && !isHouse) return reject('Only homes have floor plans.');
    const exterior = body.exterior === undefined ? previous?.exterior : body.exterior;
    if (exterior !== undefined && (!isHouse || !validExterior(exterior)))
      return reject('Check the exterior decorations.');
    const room = isHouse ? (migrated.room ?? previous?.room ?? []) : [];
    if (
      !Array.isArray(room) ||
      room.length > roomLimit ||
      room.some(
        (v) =>
          !v ||
          !indoorKinds.has(v.kind) ||
          ![v.x, v.z, v.yaw].every(Number.isFinite) ||
          Math.abs(v.x) > (layout ? halfSpan : 3.2 - itemRadius[v.kind] * 0.5) ||
          Math.abs(v.z) > (layout ? halfSpan : 2.8 - itemRadius[v.kind] * 0.5),
      )
    )
      return reject('Check the room layout.');
    if (layout !== undefined || kind === 'house_custom') {
      const reason = planError(layout, room);
      if (reason) return reject(reason);
    } else if (isHouse) {
      const reason = decorError(undefined, room);
      if (reason) return reject(reason);
    }
    if (
      current.some(
        (b) =>
          b.id !== previous?.id &&
          (isHouse || b.kind.startsWith('house_')) &&
          Math.hypot(x - b.x, z - b.z) < (isHouse && b.kind.startsWith('house_') ? 14.86 : 7.43),
      ) &&
      (!previous || previous.x !== x || previous.z !== z)
    )
      return reject('Keep clear of other creations.');
    const builderName = sanitizeDisplayName(
      body.builderName || claim.displayName,
      claim.characterId,
    );
    const label =
      typeof body.label === 'string'
        ? sanitizeWishText(body.label).replace(/[<>]/g, '').slice(0, 36)
        : '';
    const accent =
      typeof body.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accent)
        ? body.accent
        : '#b8323e';

    const record = {
      id: previous?.id ?? crypto.randomUUID(),
      notes: previous?.notes,
      layout: layout ? { tiles: layout.tiles, edges: layout.edges } : undefined,
      exterior,
      room: room.map(({ kind, x, z, yaw }) => ({ kind, x, z, yaw })),
      kind,
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      yaw: Math.round(yaw * 1000) / 1000,
      label: isHouse ? label || `${builderName}'s Cabin` : label,
      builderName,
      ownerId,
      accent,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
    };
    try {
      await store.saveBuild(record);
    } catch (err) {
      logStorageError('builds', err);
      sendJson(req, res, 503, { ok: false, message: 'Could not save right now. Try again.' });
      return;
    }
    broadcast({ type: 'build:place', build: record }, uid);
    sendJson(req, res, 200, { ok: true, build: record });
    return;
  }

  if (req.method === 'DELETE' && url.pathname.startsWith('/api/builds/')) {
    const id = url.pathname.slice('/api/builds/'.length);
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      body = {};
    }
    const uid = normalizeUid(body.uid);
    const deviceToken = typeof body.deviceToken === 'string' ? body.deviceToken : '';
    const claim = verifyClaimToken(uid, deviceToken);
    if (!claim) {
      sendJson(req, res, 401, { ok: false, error: 'UNAUTHORIZED' });
      return;
    }
    const ownerId = buildOwner(uid);
    let resDel;
    try {
      resDel = await store.removeBuild(id, ownerId);
    } catch (err) {
      logStorageError('builds', err);
      sendJson(req, res, 503, { ok: false, message: 'Could not save right now. Try again.' });
      return;
    }
    if (!resDel) {
      sendJson(req, res, 404, { ok: false, message: 'Not found.' });
      return;
    }
    if (resDel.forbidden) {
      sendJson(req, res, 403, { ok: false, message: 'You can only remove things you built.' });
      return;
    }
    broadcast({ type: 'build:remove', id }, uid);
    sendJson(req, res, 200, { ok: true, id });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/leaderboards') {
    sendJson(req, res, 200, {
      ok: true,
      leaderboards: store.getLeaderboards(),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/leaderboards') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(req, res, 400, { ok: false, error: 'INVALID_JSON' });
      return;
    }
    const sport = body.sport;
    if (!['Bowling', 'Archery', 'Skiing'].includes(sport)) {
      sendJson(req, res, 400, { ok: false, error: 'INVALID_SPORT' });
      return;
    }
    const score = Number(body.score);
    if (!Number.isFinite(score) || score < 0 || score > 100000) {
      sendJson(req, res, 400, { ok: false, error: 'INVALID_SCORE' });
      return;
    }
    const uid = normalizeUid(body.uid);
    const deviceToken = typeof body.deviceToken === 'string' ? body.deviceToken : '';
    const claim = verifyClaimToken(uid, deviceToken);
    if (!claim) {
      sendJson(req, res, 401, { ok: false, error: 'UNAUTHORIZED' });
      return;
    }
    const name = sanitizeDisplayName(body.displayName || claim.displayName, claim.characterId);
    let resRecord;
    try {
      if (name !== claim.displayName) {
        await store.setClaim(uid, { ...claim, displayName: name });
      }
      const publicId = crypto
        .createHash('sha256')
        .update(`pub:${uid}:${NEST_SECRET}`)
        .digest('hex')
        .slice(0, 12);
      const rounded = Math.round(score);
      resRecord = await store.recordScore(sport, {
        id: publicId,
        name,
        score: rounded,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      logStorageError('leaderboards', err);
      sendJson(req, res, 503, { ok: false, message: 'Could not save right now. Try again.' });
      return;
    }
    broadcast({ type: 'leaderboard:update', sport, entries: resRecord?.list || [] });
    sendJson(req, res, 200, {
      ok: true,
      isRecord: Boolean(resRecord?.isRecord),
      entries: resRecord?.list || [],
      leaderboards: store.getLeaderboards(),
    });
    return;
  }

  // Authenticate or claim a UID -> Character binding
  if (req.method === 'POST' && url.pathname === '/api/auth/claim') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(req, res, 400, { ok: false, error: 'INVALID_JSON', message: 'Invalid request.' });
      return;
    }

    const uid = normalizeUid(body.uid);
    if (!isValidUid(uid)) {
      sendJson(req, res, 400, {
        ok: false,
        error: 'INVALID_UID',
        message: 'Please enter a valid Discord User ID (numbers or letters, 3–32 characters).',
      });
      return;
    }

    const special = getSpecialEntry(uid);
    const existingClaim = store.getClaim(uid);
    const providedToken = typeof body.deviceToken === 'string' ? body.deviceToken : '';
    const providedKey = typeof body.inviteKey === 'string' ? body.inviteKey : '';
    const voterHash = hashWishVoter(uid, NEST_SECRET);

    // 1. Returning owner with valid cached deviceToken
    if (existingClaim) {
      const verified = verifyClaimToken(uid, providedToken);
      if (verified) {
        const displayName = body.displayName
          ? sanitizeDisplayName(body.displayName, verified.characterId)
          : verified.displayName;
        if (displayName !== verified.displayName) {
          try {
            await store.setClaim(uid, { ...verified, displayName });
          } catch (err) {
            logStorageError('claims', err);
            sendJson(req, res, 503, {
              ok: false,
              message: 'Could not save right now. Try again.',
            });
            return;
          }
        }
        sendJson(req, res, 200, {
          ok: true,
          uid,
          characterId: verified.characterId,
          characterLabel: CHARACTER_LABELS[verified.characterId],
          displayName,
          isSpecial: Boolean(special),
          hasWished: store.hasWished(voterHash),
          deviceToken: providedToken,
          ownerId: buildOwner(uid),
          returning: true,
        });
        return;
      }

      // Already claimed by another person/device — prevent impersonation!
      sendJson(req, res, 403, {
        ok: false,
        error: 'ALREADY_CLAIMED',
        message:
          'This User ID is already locked to its owner on another device. Use your own Discord ID to enter the Nest!',
      });
      return;
    }

    // 2. First-time claim for a special character UID -> MUST have valid HMAC invite key!
    if (special) {
      if (!verifyInviteKey(uid, providedKey, NEST_SECRET)) {
        sendJson(req, res, 403, {
          ok: false,
          error: 'INVITE_KEY_REQUIRED',
          message:
            'This User ID belongs to a special Nest character. Please open your personal invite link or enter your private invite key.',
        });
        return;
      }
    }

    // 3. Mint permanent device lock & save claim
    const characterId = special ? special.characterId : assignGuestCharacter(uid);
    const deviceToken = generateDeviceToken();
    const displayName = sanitizeDisplayName(body.displayName, characterId);

    try {
      await store.setClaim(uid, {
        characterId,
        deviceTokenHash: hashDeviceToken(deviceToken),
        displayName,
        claimedAt: new Date().toISOString(),
      });
    } catch (err) {
      logStorageError('claims', err);
      sendJson(req, res, 503, { ok: false, message: 'Could not save right now. Try again.' });
      return;
    }

    sendJson(req, res, 200, {
      ok: true,
      uid,
      characterId,
      characterLabel: CHARACTER_LABELS[characterId],
      displayName,
      isSpecial: Boolean(special),
      hasWished: store.hasWished(voterHash),
      deviceToken,
      ownerId: buildOwner(uid),
      returning: false,
    });
    return;
  }

  // Cast ONE anonymous wish on the Wishing Tree
  if (req.method === 'POST' && url.pathname === '/api/wishes') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(req, res, 400, { ok: false, error: 'INVALID_JSON', message: 'Invalid request.' });
      return;
    }

    const uid = normalizeUid(body.uid);
    const deviceToken = typeof body.deviceToken === 'string' ? body.deviceToken : '';
    const claim = verifyClaimToken(uid, deviceToken);
    if (!claim) {
      sendJson(req, res, 401, {
        ok: false,
        error: 'UNAUTHORIZED',
        message: 'Please sign in with your Nest character before making a wish.',
      });
      return;
    }

    const voterHash = hashWishVoter(uid, NEST_SECRET);
    if (store.hasWished(voterHash)) {
      sendJson(req, res, 409, {
        ok: false,
        error: 'ALREADY_WISHED',
        message: 'You have already hung your star on the Wishing Tree for this year.',
      });
      return;
    }

    const recipient =
      typeof body.recipient === 'string'
        ? sanitizeWishText(body.recipient).replace(/[<>]/g, '').trim().slice(0, 40)
        : '';
    if (!recipient) {
      sendJson(req, res, 400, {
        ok: false,
        error: 'MISSING_RECIPIENT',
        message: 'Choose someone for your wish.',
      });
      return;
    }
    const text = sanitizeWishText(body.text);
    if (text.length < 3) {
      sendJson(req, res, 400, {
        ok: false,
        error: 'WISH_TOO_SHORT',
        message: 'Write a warm wish of at least a few words for your friends.',
      });
      return;
    }

    const color = WISH_COLORS.includes(body.color)
      ? body.color
      : WISH_COLORS[store.getWishes().length % WISH_COLORS.length];

    // Store only the dedication. Never attach the sender to a star.
    const wish = {
      id: crypto.randomUUID(),
      recipient,
      text,
      color,
      slot: store.getWishes().length,
      createdAt: new Date().toISOString(),
    };

    try {
      if (!(await store.addWish(wish, voterHash))) {
        sendJson(req, res, 409, { ok: false, error: 'ALREADY_WISHED', message: 'Your wish is already on the tree.' });
        return;
      }
    } catch (err) {
      logStorageError('wishes', err);
      sendJson(req, res, 503, { ok: false, message: 'Could not confirm delivery. Try sending again.' });
      return;
    }

    // Other visitors see the star rise at the tree, never at the sender's position.
    broadcast(
      {
        type: 'wish:ceremony',
        wish,
        origin: { x: -24, y: 0.4, z: 27 },
        totalWishes: store.getWishes().length,
      },
      uid,
    );

    sendJson(req, res, 200, {
      ok: true,
      wish,
      totalWishes: store.getWishes().length,
    });
    return;
  }

  // Host-only endpoint to inspect personal invite links
  if (req.method === 'GET' && url.pathname === '/api/admin/invites') {
    if (!authenticateAdmin(req, url)) {
      sendJson(req, res, 401, { ok: false, error: 'UNAUTHORIZED' });
      return;
    }
    const base = (url.searchParams.get('frontend') || FRONTEND_URL).replace(/\/+$/, '');
    const invites = Object.entries(SPECIAL_ROSTER).map(([uid, info]) => {
      const key = deriveInviteKey(uid, NEST_SECRET);
      return {
        label: info.label,
        characterId: info.characterId,
        uid,
        inviteKey: key,
        claimed: Boolean(store.getClaim(uid)),
        link: `${base}/?uid=${encodeURIComponent(uid)}&key=${encodeURIComponent(key)}`,
      };
    });
    sendJson(req, res, 200, { ok: true, invites, claims: store.getAllClaimsSummary() });
    return;
  }

  // Host-only endpoint to unlock a UID if a friend switched device/cleared cache
  if (req.method === 'POST' && url.pathname === '/api/admin/reset-claim') {
    if (!authenticateAdmin(req, url)) {
      sendJson(req, res, 401, { ok: false, error: 'UNAUTHORIZED' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(req, res, 400, { ok: false, error: 'INVALID_JSON' });
      return;
    }
    const uid = normalizeUid(body.uid);
    let deleted;
    try {
      deleted = await store.deleteClaim(uid);
    } catch (err) {
      logStorageError('claims', err);
      sendJson(req, res, 503, { ok: false, message: 'Could not save right now. Try again.' });
      return;
    }
    const live = livePlayers.get(uid);
    if (live) {
      live.ws.close(4002, 'Claim reset by host');
      livePlayers.delete(uid);
    }
    sendJson(req, res, 200, { ok: true, uid, reset: deleted });
    return;
  }

  sendJson(req, res, 404, { ok: false, error: 'NOT_FOUND' });
});

// ---------------------------------------------------------------------------
// Real-time WebSocket Multiplayer Hub (/ws)
// ---------------------------------------------------------------------------
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  let authedUid = null;
  let lastStateAt = 0;

  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      if (authedUid) return;
      const uid = normalizeUid(msg.uid);
      const claim = verifyClaimToken(uid, msg.deviceToken);
      if (!claim) {
        ws.send(JSON.stringify({ type: 'error', error: 'UNAUTHORIZED' }));
        ws.close(4003, 'Unauthorized');
        return;
      }

      // Enforce 1 active live session per UID (hand over cleanly if same owner opens a new tab)
      const prev = livePlayers.get(uid);
      if (prev && prev.ws !== ws) {
        try {
          prev.ws.send(JSON.stringify({ type: 'kicked', reason: 'Opened in another tab' }));
          prev.ws.close(4001, 'Replaced by newer tab');
        } catch {
          // ignore
        }
        remember(prev);
        adventures.leave(prev);
        rink.leave(prev);
        games.exit(prev);
        social.leave(prev);
        cafe.leave(prev.id, Date.now());
        livePlayers.delete(uid);
        broadcast({ type: 'player:leave', id: prev.id, bonfireCount: computeBonfireCount() });
      }

      authedUid = uid;
      const publicId = crypto
        .createHash('sha256')
        .update(`pub:${uid}:${NEST_SECRET}`)
        .digest('hex')
        .slice(0, 12);
      const player = {
        ws,
        id: publicId,
        uid,
        characterId: claim.characterId,
        displayName: claim.displayName,
        state: {
          x: Number.isFinite(msg.x) ? msg.x : -0.22,
          y: Number.isFinite(msg.y) ? msg.y : 0,
          z: Number.isFinite(msg.z) ? msg.z : 5.3,
          yaw: Number.isFinite(msg.yaw) ? msg.yaw : -0.32,
          vx: 0,
          vz: 0,
          action: 'idle',
          seat: -1,
          inside: false,
        },
      };
      // Stagger arrivals on the green so new players can see each other.
      if (Math.hypot(player.state.x, player.state.z + 3.1) < 0.1) {
        for (const [x, z] of [
          [0, -3.1],
          [1.78, -3.1],
          [-1.78, -3.1],
          [0, -1.25],
          [1.78, -1.25],
          [-1.78, -1.25],
        ]) {
          if (
            [...livePlayers.values()].every(
              (q) => q.state.inside || Math.hypot(q.state.x - x, q.state.z - z) > 1.05,
            )
          ) {
            player.state.x = x;
            player.state.z = z;
            break;
          }
        }
      }
      Object.assign(player, returning.get(uid));
      returning.delete(uid);
      heat(player);
      livePlayers.set(uid, player);

      const bonfireCount = computeBonfireCount();
      const epoch = Date.now();
      ws.send(
        JSON.stringify({
          type: 'welcome',
          epoch,
          fireworks: fireworks.current(epoch) ?? null,
          selfId: publicId,
          heat: heat(player),
          spawn: { x: player.state.x, z: player.state.z },
          characterId: player.characterId,
          displayName: player.displayName,
          players: [...livePlayers.values()].filter((p) => p.uid !== uid).map(serializePlayer),
          wishes: store.getWishes(),
          builds: store.getBuilds(),
          bonfireCount,
        }),
      );

      adventures.publish(player);
      social.publish(player);
      broadcast({ type: 'player:join', player: serializePlayer(player), bonfireCount }, uid);
      return;
    }

    if (!authedUid) return;
    const player = livePlayers.get(authedUid);
    if (!player || player.ws !== ws) return;
    if (msg.type === 'player:name') {
      if (typeof msg.displayName !== 'string' || msg.displayName.length > 22) return;
      const displayName = sanitizeDisplayName(msg.displayName, player.characterId);
      if (player.displayName === displayName) return;
      player.displayName = displayName;
      void store.renamePlayer(authedUid, displayName).catch((err) => logStorageError('claims', err));
      broadcast({ type: 'player:name', id: player.id, displayName }, authedUid);
      return;
    }
    if (msg.type === 'rink') return rink.receive(player, msg);
    if (player.rink) return;
    if (msg.type === 'sport') {
      if (msg.phase === 'watch') {social.leave(player);adventures.leave(player);}
      games.receive(player, msg);
      if(msg.phase==='exit')adventures.publish(player);
      return;
    }
    if (player.venue) return;
    const at = Date.now();
    if (msg.type === 'cafe') {
      if (player.state.room !== 'juniper' || player.pair) return;
      // Allow a quick topping and handoff in the same frame.
      if (!player.cafeAt || at - player.cafeAt >= 1000) {
        player.cafeAt = at;
        player.cafeActions = 0;
      }
      if (++player.cafeActions <= 16) cafe.receive(player.id, msg, at);
      return;
    }
    if (msg.type === 'range' && (!player.pair?.members || msg.op === 'leave'))
      return adventures.receive(player, msg, at);
    if (msg.type === 'chat') {
      const line = speak(player, msg.text, at);
      if (line) broadcast(line);
      return;
    }
    if (msg.type === 'typing') {
      if (
        typeof msg.active !== 'boolean' ||
        msg.active === player.typing ||
        (msg.active && at - (player.lastTyping ?? 0) < 600)
      )
        return;
      player.typing = msg.active;
      if (msg.active) player.lastTyping = at;
      broadcast({ type: 'typing', id: player.id, active: msg.active }, authedUid);
      return;
    }
    if (msg.type === 'porch') {
      const home = store.getBuilds().find((b) => b.id === msg.home);
      const cooldown = msg.text === undefined ? 'lastBell' : 'lastGuest';
      if (
        !porchNear(player, home) ||
        home.ownerId === player.id ||
        at - (player[cooldown] ?? 0) < 3000
      )
        return;
      player[cooldown] = at;
      if (msg.text === undefined)
        broadcast({ type: 'doorbell', home: home.id, id: player.id, name: player.displayName });
      else {
        const text = cleanLine(msg.text, 80);
        if (!text) return;
        const build = {
          ...home,
          notes: [...(home.notes ?? []), { text, name: player.displayName }].slice(-50),
        };
        void store
          .saveBuild(build)
          .then((saved) => broadcast({ type: 'build:place', build: saved }))
          .catch((err) => logStorageError('builds', err));
      }
      return;
    }
    if (msg.type === 'swing') {
      const s = player.state,
        index = msg.index;
      const reply = (index) => ws.send(JSON.stringify({ type: 'swing', index }));
      if (index === -1) {
        delete s.swing;
        delete s.swingAngle;
        delete s.swingVelocity;
        return;
      }
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index > 3 ||
        s.inside ||
        s.room ||
        s.busy ||
        s.seat >= 0 ||
        player.pair ||
        s.swing !== undefined
      )
        return reply(-1);
      const rider = [...livePlayers.values()].find((p) => p.state.swing === index);
      const dx = s.x - swingX(index),
        dz = s.z - swingZ;
      if (msg.push) {
        if (
          rider &&
          Math.abs(dx) < 1.45 &&
          dz > 0.35 &&
          dz < 3.75 &&
          at - (rider.lastPush ?? 0) > 1100
        ) {
          rider.lastPush = at;
          broadcast({ type: 'swing', index, push: rider.id, id: player.id });
        }
        return;
      }
      if (rider || Math.hypot(dx, dz) > 2.45) return reply(-1);
      s.swing = index;
      reply(index);
      return;
    }
    if (msg.type === 'social') {
      social.receive(player, msg);
      return;
    }
    if (msg.type === 'state') {
      const now = Date.now();
      if (now - lastStateAt < 35) return; // cap ~28Hz per player
      lastStateAt = now;

      const s = player.state;
      if (Number.isFinite(msg.x)) s.x = Math.max(bounds.west, Math.min(bounds.east, msg.x));
      if (Number.isFinite(msg.y)) s.y = Math.max(-2, Math.min(32, msg.y));
      if (Number.isFinite(msg.z)) s.z = Math.max(bounds.north, Math.min(bounds.south, msg.z));
      if (Number.isFinite(msg.yaw)) s.yaw = msg.yaw;
      if (Number.isFinite(msg.vx)) s.vx = Math.max(-12, Math.min(12, msg.vx));
      if (Number.isFinite(msg.vz)) s.vz = Math.max(-12, Math.min(12, msg.vz));
      if (typeof msg.action === 'string') s.action = msg.action.slice(0, 20);
      // Three hip coordinates and fifteen joint quaternions, in thousandths.
      const pose = msg.pose;
      s.pose =
        Array.isArray(pose) &&
        pose.length === 63 &&
        pose.every((v) => Number.isInteger(v) && Math.abs(v) <= 1000)
          ? pose
          : undefined;
      s.lift = Number.isFinite(msg.lift) ? Math.max(0, Math.min(1, msg.lift)) : undefined;
      const previousSeat = s.seat;
      if (Number.isInteger(msg.seat)) s.seat = msg.seat;
      if (typeof msg.inside === 'boolean') s.inside = msg.inside;
      const wasInCafe = s.room === 'juniper';
      s.room = typeof msg.room === 'string' ? msg.room.slice(0, 80) : undefined;
      if (s.room === 'juniper' && !inCafe(s.x, s.z)) s.room = undefined;
      if (s.seat !== previousSeat && s.seat >= 0) {
        const show = fireworks.sit(s, previousSeat, store.getWishes(), now);
        if (show) broadcast({ type: 'fireworks', fireworks: show, epoch: now });
      }
      if (wasInCafe && s.room !== 'juniper') cafe.leave(player.id, now);
      if (!wasInCafe && s.room === 'juniper') ws.send(JSON.stringify(cafe.snapshot()));
      s.busy = msg.busy === true;
      if (s.swing !== undefined) {
        if (
          s.inside ||
          s.room ||
          s.seat >= 0 ||
          Math.abs(s.x - swingX(s.swing)) > 2.5 ||
          Math.abs(s.z - swingZ) > 3.6
        ) {
          delete s.swing;
          delete s.swingAngle;
          delete s.swingVelocity;
          ws.send(JSON.stringify({ type: 'swing', index: -1 }));
        } else {
          s.swingAngle = Number.isFinite(msg.swingAngle)
            ? Math.max(-1.36, Math.min(1.36, msg.swingAngle))
            : 0;
          s.swingVelocity = Number.isFinite(msg.swingVelocity)
            ? Math.max(-4, Math.min(4, msg.swingVelocity))
            : 0;
        }
      }
      s.ride = rideState(player, msg.ride, livePlayers.values());
      if (s.ride) s.busy = true;
      else if (msg.ride) ws.send(JSON.stringify({ type: 'rideUnavailable' }));
      s.cocoa = !!msg.cocoa;
      const previousLevel = s.mischief;
      const currentHeat = heat(player);
      if (previousLevel !== currentHeat.mischief)
        ws.send(JSON.stringify({ type: 'heat', ...currentHeat }));
      social.watch(player);

      broadcast(
        {
          type: 'player:state',
          id: player.id,
          state: s,
          bonfireCount: computeBonfireCount(),
        },
        authedUid,
      );
      return;
    }

    if (msg.type === 'event') {
      const kind = typeof msg.kind === 'string' ? msg.kind.slice(0, 24) : '';
      if (
        ![
          'lantern',
          'cheer',
          'bell',
          'pet',
          'cocoa',
          'wave',
          'push',
          'card',
          'angel',
          'fir',
          'cookies',
          'chocolate',
          'spin',
        ].includes(kind)
      )
        return;
      if (['fir', 'cookies', 'chocolate'].includes(kind)) {
        if (
          ![msg.x, msg.z].every(Number.isFinite) ||
          Math.hypot(msg.x - player.state.x, msg.z - player.state.z) > 3.8 ||
          (player.lastWinterEvent ?? 0) + 650 > Date.now()
        )
          return;
        player.lastWinterEvent = Date.now();
      }
      if (kind === 'cookies' || kind === 'chocolate') {
        const guest = [...livePlayers.values()].find((p) => p.id === msg.to);
        if (
          !guest ||
          guest === player ||
          guest.state.room !== player.state.room ||
          guest.state.inside !== player.state.inside ||
          Math.hypot(
            guest.state.x - player.state.x,
            guest.state.y - player.state.y,
            guest.state.z - player.state.z,
          ) > 3.85
        )
          return;
        guest.ws.send(JSON.stringify({ type: 'event', id: player.id, kind, to: guest.id }));
        return;
      }
      broadcast({
        type: 'event',
        id: player.id,
        characterId: player.characterId,
        kind,
        x: Number.isFinite(msg.x) ? msg.x : player.state.x,
        y: Number.isFinite(msg.y) ? msg.y : player.state.y,
        z: Number.isFinite(msg.z) ? msg.z : player.state.z,
        color: typeof msg.color === 'string' ? msg.color.slice(0, 16) : undefined,
      });
    }
  });

  ws.on('close', () => {
    if (!authedUid) return;
    const current = livePlayers.get(authedUid);
    if (current && current.ws === ws) {
      remember(current);
      adventures.leave(current);
      rink.leave(current);
      games.exit(current);
      social.leave(current);
      cafe.leave(current.id, Date.now());
      livePlayers.delete(authedUid);
      broadcast({
        type: 'player:leave',
        id: current.id,
        bonfireCount: computeBonfireCount(),
      });
    }
  });
});

// Heartbeat keepalive for Render proxy WebSockets
const heartbeat = setInterval(() => {
  for (const [uid, p] of returning) if (p.expires < Date.now()) returning.delete(uid);
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, process.env.NEST_BIND || '0.0.0.0', () => {
  console.log(`\n✨ Nest multiplayer server running on port ${PORT}`);
  if (!process.env.NEST_SECRET) {
    console.log(
      '⚠️  Using local dev NEST_SECRET. Set NEST_SECRET in Render env vars for production!',
    );
  }
  console.log(`   Health: http://localhost:${PORT}/health`);
  console.log(`   WS:     ws://localhost:${PORT}/ws\n`);
});
