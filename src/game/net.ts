import type { WishRecord } from './valley';

export type CharacterId =
  | 'girl_pigtails'
  | 'boy_striped'
  | 'grandpa'
  | 'kitten'
  | 'fairy_spring'
  | 'fairy_autumn'
  | 'phoenix_chick'
  | 'owl';

export const CHARACTER_DISPLAY: Record<CharacterId, string> = {
  girl_pigtails: 'Winter Wanderer',
  boy_striped: 'Winter Wanderer',
  kitten: 'Cat',
  owl: 'Owl',
  phoenix_chick: 'Phoenix',
  fairy_spring: 'Lemon Fairy',
  grandpa: 'Old Man',
  fairy_autumn: 'Autumn Fairy',
};

export interface PlayerNetState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  action: string;
  pose?: number[];
  lift?: number;
  seat: number;
  inside: boolean;
}

export interface RemotePlayerRecord {
  id: string;
  characterId: CharacterId;
  displayName: string;
  state: PlayerNetState;
}

export interface NestSession {
  uid: string;
  deviceToken: string;
  characterId: CharacterId;
  displayName: string;
  hasWished: boolean;
  offline?: boolean;
}

export interface WorldNetEvent {
  id: string;
  characterId: CharacterId;
  kind: 'lantern' | 'cheer' | 'bell' | 'pet' | 'cocoa' | 'wave' | 'push';
  x: number;
  y: number;
  z: number;
  color?: string;
}

export interface NetCallbacks {
  onStatus(online: boolean, onlineCount: number): void;
  onSnapshot(players: RemotePlayerRecord[], wishes: WishRecord[], bonfireCount: number): void;
  onPlayerJoin(player: RemotePlayerRecord, bonfireCount: number): void;
  onPlayerLeave(id: string, bonfireCount: number): void;
  onPlayerState(id: string, state: PlayerNetState, bonfireCount: number): void;
  onWishCeremony(wish: WishRecord, origin: { x: number; y: number; z: number }): void;
  onEvent(ev: WorldNetEvent): void;
}

const VISITOR_KEY = 'nest_open_visitor_v2';
const LOCAL_WISHES_KEY = 'nest_christmas_local_wishes_v1';
const LOCAL_SCORES_KEY = 'nest_village_leaderboards_v1';

export type ActivitySport = 'Bowling' | 'Archery' | 'Skiing';

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  updatedAt: string;
}

export type LeaderboardsMap = Record<ActivitySport, LeaderboardEntry[]>;

function emptyLeaderboards(): LeaderboardsMap {
  return { Bowling: [], Archery: [], Skiing: [] };
}

function loadLocalLeaderboards(): LeaderboardsMap {
  try {
    const raw = localStorage.getItem(LOCAL_SCORES_KEY);
    if (!raw) return emptyLeaderboards();
    const parsed = JSON.parse(raw) as Partial<LeaderboardsMap>;
    return {
      Bowling: Array.isArray(parsed.Bowling) ? parsed.Bowling : [],
      Archery: Array.isArray(parsed.Archery) ? parsed.Archery : [],
      Skiing: Array.isArray(parsed.Skiing) ? parsed.Skiing : [],
    };
  } catch {
    return emptyLeaderboards();
  }
}

function saveLocalLeaderboards(lb: LeaderboardsMap) {
  try {
    localStorage.setItem(LOCAL_SCORES_KEY, JSON.stringify(lb));
  } catch {
    // ignore
  }
}

export function resolveServerUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const override = params.get('server');
  if (override) return override.replace(/\/+$/, '');
  const envUrl = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    return `${location.protocol}//${location.hostname}:3001`;
  }
  return '';
}

function loadOrCreateVisitor(): NestSession {
  try {
    const raw = localStorage.getItem(VISITOR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NestSession>;
      if (parsed.uid && (parsed.deviceToken || parsed.offline) && parsed.characterId) {
        return parsed as NestSession;
      }
    }
  } catch {
    // ignore
  }
  const randHex = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const uid = `nest_${randHex}`;
  const characterId: CharacterId =
    parseInt(randHex[0], 16) % 2 === 0 ? 'girl_pigtails' : 'boy_striped';
  const fresh: NestSession = {
    uid,
    deviceToken: '',
    characterId,
    displayName: 'Nest Friend',
    hasWished: false,
    offline: true,
  };
  saveVisitor(fresh);
  return fresh;
}

function saveVisitor(s: NestSession) {
  try {
    localStorage.setItem(VISITOR_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

function loadLocalWishes(): WishRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_WISHES_KEY);
    return raw ? (JSON.parse(raw) as WishRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalWishes(wishes: WishRecord[]) {
  try {
    localStorage.setItem(LOCAL_WISHES_KEY, JSON.stringify(wishes));
  } catch {
    // ignore
  }
}

export function createNestNetwork(cb: NetCallbacks) {
  const serverUrl = resolveServerUrl();
  let session: NestSession = loadOrCreateVisitor();
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let lastSentAt = 0;
  let onlineCount = 1;
  let disposed = false;

  // Zero-friction silent auto-join! Drops friends straight into the open world with zero login wall.
  async function autoJoin(initialPos: {
    x: number;
    y: number;
    z: number;
    yaw: number;
  }): Promise<NestSession> {
    if (serverUrl) {
      try {
        const res = await fetch(`${serverUrl}/api/auth/claim`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: session.uid,
            deviceToken: session.deviceToken || '',
            displayName: session.displayName,
            preferredCharacter: session.characterId,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          deviceToken?: string;
          characterId?: CharacterId;
          hasWished?: boolean;
        };
        if (res.ok && data.ok && data.deviceToken) {
          session = {
            ...session,
            deviceToken: data.deviceToken,
            characterId: data.characterId || session.characterId,
            hasWished: Boolean(data.hasWished),
            offline: false,
          };
          saveVisitor(session);
          connectWs(initialPos);
          return session;
        }
      } catch {
        // Offline sanctuary fallback
      }
    }

    session.offline = true;
    cb.onStatus(false, 1);
    cb.onSnapshot([], loadLocalWishes(), 0);
    return session;
  }

  function connectWs(initialPos: { x: number; y: number; z: number; yaw: number }) {
    if (!serverUrl || session.offline) return;
    const wsUrl = serverUrl.replace(/^http/i, 'ws') + '/ws';
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      cb.onStatus(false, 1);
      return;
    }

    ws.onopen = () => {
      ws?.send(
        JSON.stringify({
          type: 'join',
          uid: session.uid,
          deviceToken: session.deviceToken,
          displayName: session.displayName,
          ...initialPos,
        }),
      );
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = msg.type;
      if (type === 'welcome') {
        const players = (msg.players as RemotePlayerRecord[]) || [];
        const wishes = (msg.wishes as WishRecord[]) || [];
        onlineCount = players.length + 1;
        cb.onStatus(true, onlineCount);
        cb.onSnapshot(players, wishes, Number(msg.bonfireCount || 0));
      } else if (type === 'player:join') {
        onlineCount++;
        cb.onStatus(true, onlineCount);
        cb.onPlayerJoin(msg.player as RemotePlayerRecord, Number(msg.bonfireCount || 0));
      } else if (type === 'player:leave') {
        onlineCount = Math.max(1, onlineCount - 1);
        cb.onStatus(true, onlineCount);
        cb.onPlayerLeave(String(msg.id), Number(msg.bonfireCount || 0));
      } else if (type === 'player:state') {
        cb.onPlayerState(
          String(msg.id),
          msg.state as PlayerNetState,
          Number(msg.bonfireCount || 0),
        );
      } else if (type === 'wish:ceremony') {
        cb.onWishCeremony(
          msg.wish as WishRecord,
          (msg.origin as { x: number; y: number; z: number }) || { x: -24, y: 0.4, z: 22 },
        );
      } else if (type === 'event') {
        cb.onEvent(msg as unknown as WorldNetEvent);
      }
    };

    ws.onclose = (ev) => {
      ws = null;
      cb.onStatus(false, 1);
      if (disposed || ev.code === 4001 || ev.code === 4003) return;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        if (!disposed) connectWs(initialPos);
      }, 3500);
    };
  }

  function sendState(state: PlayerNetState, snapshot?: () => number[] | undefined) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (now - lastSentAt < 50) return;
    lastSentAt = now;
    ws.send(JSON.stringify({ type: 'state', ...state, pose: snapshot?.() }));
  }

  function sendEvent(
    kind: WorldNetEvent['kind'],
    pos: { x: number; y: number; z: number },
    color?: string,
  ) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'event', kind, ...pos, color }));
  }

  async function fetchWishes(): Promise<WishRecord[]> {
    if (serverUrl && !session.offline) {
      try {
        const res = await fetch(`${serverUrl}/api/wishes`);
        const data = (await res.json()) as { ok?: boolean; wishes?: WishRecord[] };
        if (data.ok && Array.isArray(data.wishes)) return data.wishes;
      } catch {
        // fallback
      }
    }
    return loadLocalWishes();
  }

  async function submitWish(
    recipient: string,
    text: string,
    color: string,
  ): Promise<{ ok: true; wish: WishRecord } | { ok: false; message: string }> {
    if (session.hasWished) {
      return {
        ok: false,
        message: 'You have already hung your star on the Wishing Tree this year.',
      };
    }

    if (serverUrl && !session.offline) {
      try {
        const res = await fetch(`${serverUrl}/api/wishes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: session.uid,
            deviceToken: session.deviceToken,
            recipient,
            text,
            color,
          }),
        });
        const data = (await res.json()) as { ok: boolean; wish?: WishRecord; message?: string };
        if (!res.ok || !data.ok || !data.wish) {
          return { ok: false, message: data.message || 'Could not place your wish.' };
        }
        session.hasWished = true;
        saveVisitor(session);
        return { ok: true, wish: data.wish };
      } catch {
        return { ok: false, message: 'Could not reach the Wishing Tree right now.' };
      }
    }

    const wishes = loadLocalWishes();
    const wish: WishRecord = {
      id: `local-${Date.now()}`,
      recipient,
      text: text.trim().slice(0, 220),
      color,
      slot: wishes.length,
      createdAt: new Date().toISOString(),
    };
    wishes.push(wish);
    saveLocalWishes(wishes);
    session.hasWished = true;
    saveVisitor(session);
    return { ok: true, wish };
  }

  function toggleWanderer(): CharacterId {
    session.characterId = session.characterId === 'girl_pigtails' ? 'boy_striped' : 'girl_pigtails';
    saveVisitor(session);
    return session.characterId;
  }

  function setDisplayName(name: string) {
    const cleaned = name.replace(/[\r\n\t<>]/g, '').trim().slice(0, 22);
    if (!cleaned) return session.displayName;
    session.displayName = cleaned;
    saveVisitor(session);
    return session.displayName;
  }

  async function fetchLeaderboards(): Promise<LeaderboardsMap> {
    if (serverUrl && !session.offline) {
      try {
        const res = await fetch(`${serverUrl}/api/leaderboards`);
        const data = (await res.json()) as { ok?: boolean; leaderboards?: LeaderboardsMap };
        if (data.ok && data.leaderboards) return data.leaderboards;
      } catch {
        // fallback to local
      }
    }
    return loadLocalLeaderboards();
  }

  async function submitScore(
    sport: ActivitySport,
    score: number,
    displayName?: string,
  ): Promise<{ isRecord: boolean; entries: LeaderboardEntry[]; leaderboards: LeaderboardsMap }> {
    const name = displayName ? setDisplayName(displayName) : session.displayName;
    const rounded = Math.max(0, Math.round(score));

    // Always update local cache too so offline / instant feedback stays snappy
    const local = loadLocalLeaderboards();
    const list = local[sport];
    const id = session.uid;
    const existing = list.find((e) => e.id === id);
    let localRecord = false;
    if (existing) {
      existing.name = name;
      if (rounded > existing.score) {
        existing.score = rounded;
        existing.updatedAt = new Date().toISOString();
        localRecord = true;
      }
    } else {
      list.push({ id, name, score: rounded, updatedAt: new Date().toISOString() });
      localRecord = true;
    }
    list.sort((a, b) => b.score - a.score);
    if (list.length > 12) list.length = 12;
    saveLocalLeaderboards(local);

    if (serverUrl && !session.offline) {
      try {
        const res = await fetch(`${serverUrl}/api/leaderboards`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: session.uid,
            deviceToken: session.deviceToken,
            sport,
            score: rounded,
            displayName: name,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          isRecord?: boolean;
          entries?: LeaderboardEntry[];
          leaderboards?: LeaderboardsMap;
        };
        if (res.ok && data.ok && data.entries && data.leaderboards) {
          return {
            isRecord: Boolean(data.isRecord),
            entries: data.entries,
            leaderboards: data.leaderboards,
          };
        }
      } catch {
        // fallback to local result
      }
    }

    return { isRecord: localRecord, entries: local[sport], leaderboards: local };
  }

  return {
    getSession: () => session,
    autoJoin,
    sendState,
    sendEvent,
    fetchWishes,
    submitWish,
    toggleWanderer,
    setDisplayName,
    fetchLeaderboards,
    submitScore,
    dispose() {
      disposed = true;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      ws?.close();
    },
  };
}
