import { entrance } from './plan.mjs';

export function cleanLine(text, max = 90) {
  return typeof text === 'string'
    ? [...text.replace(/[<>\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim()].slice(0, max).join('')
    : '';
}
export function speak(p, text, now = Date.now()) {
  const line = cleanLine(text);
  if (!line || now - (p.lastChat ?? -Infinity) < 1200) return;
  p.lastChat = now;
  return { type: 'chat', id: p.id, text: line, at: now };
}
export const swingX = (i) => 25.5 + (i - 1.5) * 2.12;
export const swingZ = 32;
// Centres, yaw and available seats are shared by the renderer and the village.
export const playground = {
  slide: { x: 18.35, z: 36.65, yaw: 0.48, seats: 2 },
  carousel: { x: 32.35, z: 38.45, yaw: 0, seats: 4 },
  seesaw: { x: 26.1, z: 41.65, yaw: 0.19, seats: 2 },
  reindeer: { x: 23.45, z: 37.65, yaw: 1.26, seats: 1 },
  trampoline: { x: 27.9, z: 37.55, yaw: -0.35, seats: 1 },
};

export function rideState(player, ride, visitors) {
  const s = player.state;
  if (!ride || typeof ride.kind !== 'string' || !Object.hasOwn(playground, ride.kind)) return;
  const { kind, seat, phase } = ride;
  const site = playground[kind];
  if (
    s.inside ||
    s.room ||
    s.swing !== undefined ||
    s.seat >= 0 ||
    player.pair ||
    player.venue ||
    !Number.isInteger(seat) ||
    seat < 0 ||
    seat >= site.seats ||
    !Number.isFinite(phase) ||
    phase < 0 ||
    phase > Math.PI * 2 ||
    Math.hypot(s.x - site.x, s.z - site.z) > (kind === 'slide' ? 6.7 : 2.5)
  )
    return;
  for (const peer of visitors) {
    const other = peer.state.ride;
    if (peer !== player && other?.kind === kind && other.seat === seat) return;
  }
  return { kind, seat, phase, pump: !!ride.pump };
}
export function porchNear(p, home) {
  if (!home?.kind.startsWith('house_') || p.state.inside || p.state.room) return false;
  const e = home.layout ? entrance(home.layout) : { x: 0, z: 2.8, yaw: 0 };
  const x = e.x + Math.sin(e.yaw) * 1.48,
    z = e.z + Math.cos(e.yaw) * 1.48;
  const c = Math.cos(home.yaw),
    s = Math.sin(home.yaw);
  return Math.hypot(home.x + x * c + z * s - p.state.x, home.z - x * s + z * c - p.state.z) < 2.65;
}
export function heat(p, now = Date.now()) {
  const h = (p.heat ??= { level: 0, next: 0, cloud: 0, crown: 0, timeout: 0 });
  while (h.level && h.next <= now) {
    h.level--;
    h.next += 45000;
  }
  const state = {
    mischief: h.level,
    cloud: Math.max(0, h.cloud - now),
    crown: Math.max(0, h.crown - now),
    timeout: Math.max(0, h.timeout - now),
  };
  Object.assign(p.state, state);
  return state;
}
export function strike(p, free, now = Date.now()) {
  heat(p, now);
  const h = p.heat;
  if (!free) {
    h.level = Math.min(3, h.level + 1);
    h.next = now + 45000;
    if (h.level === 2) h.cloud = now + 25000;
    if (h.level === 3) {
      h.crown = now + 30000;
      h.timeout = now + 25000;
      h.cloud = 0;
    }
  }
  return heat(p, now);
}
