import type { Packet, Command, Game } from '../../server/rink.mjs';
import type { CafeCommand, CafeState } from '../../server/cafe.mjs';
import type { SnowGameKind, SnowRound } from '../../server/snowGames.mjs';
import type {AdventureEvent,AdventureCommand} from '../../server/adventures.mjs';
import {syncTime} from './range/climate';
import { siteError } from '../../server/valley.mjs';
import type { Ride } from '../../server/play.mjs';
import {
  type Plan,
  type Exterior,
  validExterior,
  decorError,
  planError,
  migrateBuild,
  roomLimit,
} from '../../server/plan.mjs';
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
  room?: string;
  busy?: boolean;
  venue?: ActivitySport;
  swing?: number;
  swingAngle?: number;
  swingVelocity?: number;
  ride?: Ride;
  cocoa?: boolean;
  mischief?: number;
  cloud?: number;
  crown?: number;
  timeout?: number;
}

export type PairKind = 'hug' | 'five' | 'dance' | 'twirl';
type Location = Pick<PlayerNetState, 'x' | 'y' | 'z' | 'yaw'>;
type Pair = { token: number; kind: PairKind; from: string; to: string };
export type PlayMessage =
  | { type: 'rideUnavailable' }
  | ({ type: 'heat' } & HeatState)
  | { type: 'chat'; id: string; text: string; at: number }
  | { type: 'typing'; active: boolean; id: string }
  | { type: 'swing'; index: number; push?: string; id?: string }
  | { type: 'doorbell'; home: string; id: string; name: string };
export type HeatState = { mischief: number; cloud: number; crown: number; timeout: number };
export type SocialMessage =
  | ({
      phase: 'bonk';
      from: string;
      to: string;
      a: Location;
      b: Location;
      revenge: boolean;
    } & HeatState)
  | ({ phase: 'nice'; from: string } & HeatState)
  | SnowRound
  | { phase: 'roundEnd'; token: number; reason: string }
  | { phase: 'effort'; token: number; beat: number; power: number }
  | ({ phase: 'invite'; kind: PairKind | SnowGameKind } & Omit<Pair, 'kind'>)
  | ({ phase: 'start'; a: Location; b: Location } & Pair)
  | { phase: 'wave'; from: string }
  | { phase: 'snow'; revenge?: boolean; from: string; to: string; a: Location; b: Location }
  | { phase: 'end'; token: number; reason: string }
  | { phase: 'unavailable' };
type SocialRequest =
  | { phase: 'bonk'; to?: string; npc?: string; x?: number; y?: number; z?: number }
  | { phase: 'joinTug'; token: number }
  | { phase: 'effort'; token: number; beat: number }
  | { phase: 'offer'; kind: PairKind | SnowGameKind | 'wave' | 'snow'; to: string }
  | { phase: 'accept' | 'done' | 'cancel'; token: number };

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
  nameChosen?: boolean;
  hasWished: boolean;
  offline?: boolean;
  ownerId?: string;
}

export interface WorldNetEvent {
  to?: string;
  id: string;
  characterId: CharacterId;
  kind:
    | 'lantern'
    | 'cheer'
    | 'bell'
    | 'pet'
    | 'cocoa'
    | 'wave'
    | 'push'
    | 'card'
    | 'spin'
    | 'angel'
    | 'fir'
    | 'cookies'
    | 'chocolate';
  x: number;
  y: number;
  z: number;
  color?: string;
}

export interface RoomItem {
  kind: string;
  x: number;
  z: number;
  yaw: number;
}
export interface BuildRecord {
  notes?: { name: string; text: string }[];
  layout?: Plan;
  exterior?: Exterior;
  room?: RoomItem[];
  id: string;
  kind: string;
  x: number;
  z: number;
  yaw: number;
  label?: string;
  builderName: string;
  ownerId: string;
  accent?: string;
  createdAt: string;
}

export interface NetCallbacks {
  onPlay(message: PlayMessage): void;
  onSocial(message: SocialMessage): void;
  onSpawn(position: Pick<Location, 'x' | 'z'>): void;
  onStatus(online: boolean, onlineCount: number): void;
  onSnapshot(
    players: RemotePlayerRecord[],
    wishes: WishRecord[],
    bonfireCount: number,
    builds?: BuildRecord[],
  ): void;
  onPlayerJoin(player: RemotePlayerRecord, bonfireCount: number): void;
  onPlayerName(id: string, displayName: string): void;
  onPlayerLeave(id: string, bonfireCount: number): void;
  onPlayerState(id: string, state: PlayerNetState, bonfireCount: number): void;
  onFireworks(elapsedMs: number, colors: string[]): void;
  onWishCeremony(wish: WishRecord, origin: { x: number; y: number; z: number }): void;
  onEvent(ev: WorldNetEvent): void;
  onBuildPlace?(build: BuildRecord): void;
  onBuildRemove?(id: string): void;
}

const VISITOR_KEY = 'nest_open_visitor_v2';
const LOCAL_WISHES_KEY = 'nest_christmas_local_wishes_v1';
const LOCAL_SCORES_KEY = 'nest_village_leaderboards_v1';
const LOCAL_BUILDS_KEY = 'nest_village_builds_v1';

function loadLocalBuilds(): BuildRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_BUILDS_KEY);
    return raw ? (JSON.parse(raw) as BuildRecord[]).map(migrateBuild) : [];
  } catch {
    return [];
  }
}

function saveLocalBuilds(builds: BuildRecord[]) {
  try {
    localStorage.setItem(LOCAL_BUILDS_KEY, JSON.stringify(builds));
    return true;
  } catch {
    return false;
  }
}

export type ActivitySport = 'Bowling' | 'Archery' | 'Skiing';

export type Contender = {
  id: string;
  name: string;
  avatar: 'boy_striped' | 'girl_pigtails';
  score: number;
  count: number;
  last?: number;
  frame: number;
  goldFrames?: number[];
  done: boolean;
  left: boolean;
  timedOut?: boolean;
  hits: number[][];
};
export type Contest = {
  phase: 'state' | 'result';
  id: number;
  sport: ActivitySport;
  entries: Contender[];
  wind: number[];
  start: number;
  now: number;
  length: number;
};
export type ParkMove = {
  phase: 'walk';
  x: number;
  z: number;
  yaw: number;
  lift: number;
  action: string;
  playing: boolean;
};
export type ParkVisitor = ParkMove & {
  from: string;
  name: string;
  avatar: Contender['avatar'];
  sport: ActivitySport;
};
export type ParkMessage =
  | ParkVisitor
  | { phase: 'arrival'; x: number; z: number }
  | { phase: 'gone'; from: string }
  | { phase: 'say'; from: string; text: string }
  | { phase: 'social'; action: 'end'; token: number }
  | {
      phase: 'social';
      action: 'offer' | 'start';
      token: number;
      from: string;
      to: string;
      kind: PairKind;
      a: number[];
      b: number[];
    };
export type SportMessage =
  | ParkMessage
  | Contest
  | { phase: 'clock'; sent: number; now: number }
  | { phase: 'connection'; online: boolean }
  | { phase: 'dust'; id: number; from: string; to: string }
  | { phase: 'sample'; id: number; from: string; data: number[]; at: number }
  | { phase: 'open'; sport: ActivitySport; count: number }
  | { phase: 'closed'; id?: number; reason: string };
type SportCommand =
  | ParkMove
  | { phase: 'say'; text: string }
  | { phase: 'social'; action: 'offer'; kind: PairKind; to: string }
  | { phase: 'social'; action: 'cancel' | 'accept'; token: number }
  | { phase: 'watch'; sport: ActivitySport }
  | { phase: 'exit' }
  | { phase: 'clock'; sent: number }
  | { phase: 'join'; sport: ActivitySport }
  | { phase: 'leave' | 'start'; id: number }
  | { phase: 'dust'; id: number }
  | { phase: 'sample'; id: number; data: number[] }
  | {
      phase: 'score';
      id: number;
      index: number;
      golden?: boolean;
      bonus?: number;
      perfect?: boolean;
      pins?: number;
      x?: number;
      y?: number;
    };
export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  updatedAt: string;
}

export type LeaderboardsMap = Record<ActivitySport, LeaderboardEntry[]> &
  Partial<Record<Game, LeaderboardEntry[]>>;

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

export const guestName = 'Nest Friend';

export function cleanName(name: string) {
  return name
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 22);
}

function loadOrCreateVisitor(): NestSession {
  try {
    const raw = localStorage.getItem(VISITOR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NestSession>;
      if (parsed.uid && (parsed.deviceToken || parsed.offline) && parsed.characterId) {
        parsed.displayName = cleanName(String(parsed.displayName || '')) || guestName;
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
    displayName: guestName,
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

// Previous builds allowed private, offline wishes. Keep that storage read-only.
function deviceWishes(): WishRecord[] {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_WISHES_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((w) => typeof w?.text === 'string') : [];
  } catch {
    return [];
  }
}

export function createNestNetwork(cb: NetCallbacks) {
  const serverUrl = resolveServerUrl();
  let session: NestSession = loadOrCreateVisitor();
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let lastSentAt = 0;
  let lastIdlePacket = '';
  let onlineCount = 1;
  let selfId = '';
  let disposed = false;
  let connected = false;
  let sharedFireworks = false;
  let lastRange: AdventureEvent | null = null;
  let lastPos = { x: 0, y: 0, z: 0, yaw: 0 };
  let onRange: ((msg: AdventureEvent | null) => void) | undefined;
  let onCafe: ((state: CafeState | null) => void) | undefined;
  let onRink: ((msg: Packet | null) => void) | undefined;
  let onSport: ((msg: SportMessage) => void) | undefined;

  async function autoJoin(initialPos: {
    x: number;
    y: number;
    z: number;
    yaw: number;
  }, signal?: AbortSignal): Promise<NestSession> {
    if (serverUrl) {
      try {
        const res = await fetch(`${serverUrl}/api/auth/claim`, {
          signal,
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
          ownerId?: string;
          deviceToken?: string;
          characterId?: CharacterId;
          hasWished?: boolean;
        };
        if (res.ok && data.ok && data.deviceToken) {
          session = {
            ...session,
            deviceToken: data.deviceToken,
            ownerId: data.ownerId,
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
    cb.onSnapshot([], [], 0, loadLocalBuilds());
    return session;
  }

  function connectWs(initialPos: { x: number; y: number; z: number; yaw: number }) {
    lastPos = { ...initialPos };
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
          ...lastPos,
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
      if (type === 'welcome') sharedFireworks = 'fireworks' in msg;
      if ((type === 'welcome' || type === 'fireworks') && msg.fireworks) {
        const show = msg.fireworks as { startedAt: number; colors: string[] };
        cb.onFireworks(Number(msg.epoch) - show.startedAt, show.colors);
      }
      if (type === 'welcome') {
        if (!selfId && msg.spawn) cb.onSpawn(msg.spawn as Pick<Location, 'x' | 'z'>);
        syncTime(Number(msg.epoch));
        selfId = String(msg.selfId);
        connected = true;
        if (msg.heat) cb.onPlay({ type: 'heat', ...(msg.heat as HeatState) });
        if (msg.displayName !== session.displayName) sendName();
        lastIdlePacket = '';
        onSport?.({ phase: 'connection', online: true });
        const players = (msg.players as RemotePlayerRecord[]) || [];
        const wishes = (msg.wishes as WishRecord[]) || [];
        const builds = (msg.builds as BuildRecord[]) || [];
        onlineCount = players.length + 1;
        cb.onStatus(true, onlineCount);
        cb.onSnapshot(players, wishes, Number(msg.bonfireCount || 0), builds);
      } else if (
        ['chat', 'typing', 'swing', 'rideUnavailable', 'doorbell', 'heat'].includes(String(type))
      )
        cb.onPlay(msg as unknown as PlayMessage);
      else if (type === 'build:place') {
        cb.onBuildPlace?.(msg.build as BuildRecord);
      } else if (type === 'build:remove') {
        cb.onBuildRemove?.(String(msg.id));
      } else if (type === 'player:join') {
        onlineCount++;
        cb.onStatus(true, onlineCount);
        cb.onPlayerJoin(msg.player as RemotePlayerRecord, Number(msg.bonfireCount || 0));
      } else if (type === 'player:name') {
        cb.onPlayerName(String(msg.id), String(msg.displayName));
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
      } else if (type === 'cafe') {
        onCafe?.(msg as unknown as CafeState);
      } else if (type === 'range') {
        lastRange = msg as AdventureEvent;
        onRange?.(lastRange);
      } else if (type === 'rink') {
        onRink?.(msg as unknown as Packet);
      } else if (type === 'sport') {
        onSport?.(msg as unknown as SportMessage);
      } else if (type === 'social') {
        cb.onSocial(msg as unknown as SocialMessage);
      } else if (type === 'event') {
        cb.onEvent(msg as unknown as WorldNetEvent);
      }
    };

    ws.onclose = (ev) => {
      ws = null;
      connected = false;
      lastRange = null;
      onRange?.(null);
      onCafe?.(null);
      onRink?.(null);
      onSport?.({ phase: 'connection', online: false });
      cb.onStatus(false, 1);
      if (disposed || ev.code === 4001 || ev.code === 4003) return;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        if (!disposed) connectWs(lastPos);
      }, 3500);
    };
  }

  function sendState(state: PlayerNetState, snapshot?: () => number[] | undefined, force = false) {
    lastPos = { x: state.x, y: state.y, z: state.z, yaw: state.yaw };
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    if (!force && now - lastSentAt < 50) return;
    const packet = JSON.stringify({ type: 'state', ...state, pose: snapshot?.() });
    // Sleeping players still announce presence. Movement, poses and changes
    // to seats, busy state or inventory always use the responsive path.
    const idle = state.action === 'idle' && !snapshot && !state.ride && state.swing === undefined;
    if (!force && idle && packet === lastIdlePacket && now - lastSentAt < 600) return;
    lastSentAt = now;
    lastIdlePacket = idle ? packet : '';
    ws.send(packet);
  }
  function sendEvent(
    kind: WorldNetEvent['kind'],
    pos: { x: number; y: number; z: number },
    color?: string,
    to?: string,
  ) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'event', kind, ...pos, color, to }));
  }

  // Reading the public tree doesn't require a successful player claim.
  // A failed request must never masquerade as an empty snapshot.
  async function fetchWishes(): Promise<WishRecord[] | null> {
    if (!serverUrl) return null;
    try {
      const res = await fetch(`${serverUrl}/api/wishes`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.ok && Array.isArray(data.wishes) ? data.wishes : null;
    } catch {
      return null;
    }
  }

  async function submitWish(
    recipient: string,
    text: string,
    color: string,
  ): Promise<{ ok: true; wish: WishRecord } | { ok: false; message: string }> {
    const unavailable = 'Could not confirm delivery. Your draft is here. Try sending again.';
    if (!serverUrl || session.offline) return { ok: false, message: unavailable };
    if (session.hasWished) return { ok: false, message: 'Your wish is already on the tree.' };

    try {
      const res = await fetch(`${serverUrl}/api/wishes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ uid: session.uid, deviceToken: session.deviceToken, recipient, text, color }),
      });
      const data = await res.json();
      if (data.error === 'ALREADY_WISHED') {
        session.hasWished = true;
        saveVisitor(session);
      }
      if (!res.ok || !data.ok || !data.wish?.id) {
        return { ok: false, message: data.message || unavailable };
      }
      session.hasWished = true;
      saveVisitor(session);
      return { ok: true, wish: data.wish };
    } catch {
      return { ok: false, message: unavailable };
    }
  }

  function toggleWanderer(): CharacterId {
    session.characterId = session.characterId === 'girl_pigtails' ? 'boy_striped' : 'girl_pigtails';
    saveVisitor(session);
    return session.characterId;
  }

  function sendName() {
    if (connected && ws?.readyState === WebSocket.OPEN)
      ws.send(JSON.stringify({ type: 'player:name', displayName: session.displayName }));
  }

  function setDisplayName(name: string) {
    const cleaned = cleanName(name);
    if (!cleaned) return session.displayName;
    const changed = cleaned !== session.displayName;
    session.displayName = cleaned;
    session.nameChosen = true;
    saveVisitor(session);
    if (changed) sendName();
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

  async function placeBuild(payload: {
    replaceId?: string;
    layout?: Plan;
    exterior?: Exterior;
    room?: RoomItem[];
    kind: string;
    x: number;
    z: number;
    yaw: number;
    label?: string;
    builderName?: string;
    accent?: string;
  }): Promise<{ ok: true; build: BuildRecord } | { ok: false; message: string }> {
    const builderName = cleanName(payload.builderName || '') || session.displayName;

    if (serverUrl && !session.offline) {
      try {
        const res = await fetch(`${serverUrl}/api/builds`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: session.uid,
            deviceToken: session.deviceToken,
            ...payload,
            builderName,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; build?: BuildRecord; message?: string };
        if (!res.ok || !data.ok || !data.build) {
          return { ok: false, message: data.message || 'Could not place right now.' };
        }
        return { ok: true, build: data.build };
      } catch {
        return { ok: false, message: 'Could not save. Check the connection and retry.' };
      }
    }

    const builds = loadLocalBuilds();
    const prev = builds.find((b) => b.id === payload.replaceId);
    if (payload.replaceId && (!prev || prev.ownerId !== session.uid || prev.kind !== payload.kind))
      return { ok: false, message: 'You can only edit your own creations.' };
    if (
      !prev &&
      payload.kind.startsWith('house_') &&
      builds.some((b) => b.kind.startsWith('house_') && b.ownerId === session.uid)
    )
      return { ok: false, message: 'Edit your existing home instead.' };
    const problem = siteError(payload.kind, payload.x, payload.z, prev);
    if (problem) return { ok: false, message: problem };
    if (
      payload.kind.startsWith('house_') &&
      builds.some(
        (b) =>
          b !== prev &&
          b.kind.startsWith('house_') &&
          (!prev || prev.x !== payload.x || prev.z !== payload.z) &&
          Math.hypot(b.x - payload.x, b.z - payload.z) < 14.86,
      )
    )
      return { ok: false, message: 'That plot is already taken.' };
    if (!prev && builds.length >= 160) {
      return { ok: false, message: 'Village build limit reached.' };
    }
    if ((payload.room?.length ?? 0) > roomLimit) return { ok: false, message: 'Room full' };
    const layout = payload.layout ?? prev?.layout;
    const exterior = payload.exterior === undefined ? prev?.exterior : payload.exterior;
    if (exterior !== undefined && (!payload.kind.startsWith('house_') || !validExterior(exterior)))
      return { ok: false, message: 'Check the exterior decorations.' };
    const contents = payload.room ?? prev?.room;
    const message =
      layout || payload.kind === 'house_custom'
        ? planError(layout!, contents)
        : decorError(undefined, contents);
    if (message) return { ok: false, message };
    const build: BuildRecord = {
      notes: prev?.notes,
      exterior,
      layout,
      room: payload.room ?? prev?.room,
      id: prev?.id ?? `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: payload.kind,
      x: Math.round(payload.x * 100) / 100,
      z: Math.round(payload.z * 100) / 100,
      yaw: Math.round(payload.yaw * 1000) / 1000,
      label: payload.label,
      builderName,
      ownerId: session.uid,
      accent: payload.accent,
      createdAt: prev?.createdAt ?? new Date().toISOString(),
    };
    if (prev) builds[builds.indexOf(prev)] = build;
    else builds.push(build);
    if (!saveLocalBuilds(builds)) return { ok: false, message: 'Storage is full. Could not save.' };
    return { ok: true, build };
  }

  async function removeBuild(id: string): Promise<{ ok: boolean; message?: string }> {
    if (serverUrl && !session.offline && !id.startsWith('local-')) {
      try {
        const res = await fetch(`${serverUrl}/api/builds/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: session.uid,
            deviceToken: session.deviceToken,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; message?: string };
        if (!res.ok || !data.ok) {
          return { ok: false, message: data.message || 'Could not remove that item.' };
        }
        return { ok: true };
      } catch {
        return { ok: false, message: 'Could not reach the server.' };
      }
    }

    const builds = loadLocalBuilds();
    const idx = builds.findIndex((b) => b.id === id);
    if (idx < 0) return { ok: false, message: 'Not found.' };
    if (builds[idx].ownerId !== session.uid) {
      return { ok: false, message: 'You can only remove things you built.' };
    }
    builds.splice(idx, 1);
    if (!saveLocalBuilds(builds)) return { ok: false, message: 'Could not save.' };
    return { ok: true };
  }

  return {
    getSession: () => session,
    get selfId() {
      return selfId;
    },
    watchRink(fn?: (msg: Packet | null) => void) {
      onRink = fn;
    },
    sendRink(request: Command) {
      if (connected && ws?.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ type: 'rink', ...request }));
    },
    watchSports(fn: (msg: SportMessage) => void) {
      onSport = fn;
    },
    get sharedFireworks() {
      return sharedFireworks;
    },
    get connected() {
      return connected;
    },
    play(
      request:
        | { type: 'chat'; text: string }
        | { type: 'typing'; active: boolean }
        | { type: 'swing'; index: number; push?: boolean }
        | { type: 'porch'; home: string; text?: string },
    ) {
      if (connected && ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(request));
    },
    watchCafe(fn: (state: CafeState | null) => void) {
      onCafe = fn;
    },
    sendCafe(request: CafeCommand) {
      if (connected && ws?.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ type: 'cafe', ...request }));
    },
    watchRange(fn: (msg: AdventureEvent | null) => void) {
      onRange = fn;
      if (lastRange) fn(lastRange);
    },
    sendRange(request:AdventureCommand){if(connected && ws?.readyState===WebSocket.OPEN) ws.send(JSON.stringify({type:'range',...request}));},
    sendSport(request: SportCommand) {
      if (connected && ws?.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ type: 'sport', ...request }));
    },
    sendSocial(request: SocialRequest) {
      if (ws?.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ type: 'social', ...request }));
    },
    autoJoin,
    sendState,
    sendEvent,
    deviceWishes,
    fetchWishes,
    submitWish,
    toggleWanderer,
    setDisplayName,
    fetchLeaderboards,
    submitScore,
    placeBuild,
    removeBuild,
    dispose() {
      disposed = true;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      ws?.close();
    },
  };
}
