import { speak } from './play.mjs';

// A single concourse connects all three competitions. Positions here never
// overwrite the saved village position or enter the village's proximity tests.
export const centres = { Bowling: -28, Skiing: 0, Archery: 28 };
export const bounds = { left: -42, right: 42, front: 3.4, back: 34 };
export const lane = (sport, slot) => (slot - 1.5) * (sport === 'Bowling' ? 4.5 : 5.8);
export const slotFor = (i, n) => (n <= 2 ? i + 1 : i);
const actions = ['Idle', 'Walk', 'Run', 'Jump', 'Wave', 'Cheer'];
const kinds = ['hug', 'five', 'dance', 'twirl'];
export function parkHub(players, send) {
  let serial = 0;
  function relay(msg, omit) {
    for (const p of players.values()) if (p.venue && p !== omit) send(p, msg);
  }
  function cancel(p) {
    const pair = p.parkPair;
    if (!pair) return;
    for (const player of [pair.from, pair.to]) {
      player.parkPair = undefined;
      send(player, { phase: 'social', action: 'end', token: pair.token });
    }
  }
  function enter(p) {
    if (p.park) return;
    const slots = new Set();
    for (const other of players.values()) if (other.park) slots.add(other.park.slot);
    let slot = 0;
    while (slots.has(slot)) slot++;
    const x = centres[p.venue] + [0, 2.15, -2.15, 4.3, -4.3][slot % 5];
    const z = 14 + Math.min(6, Math.floor(slot / 5)) * 2;
    p.park = { slot, x, z, yaw: Math.PI, lift: 0, action: 'Idle', playing: false, last: 0 };
    send(p, { phase: 'arrival', x, z });
  }
  function leave(p) {
    cancel(p);
    p.park = undefined;
    relay({ phase: 'gone', from: p.id }, p);
  }
  function receive(p, msg, now) {
    const s = p.park;
    if (!s) return;
    if (p.parkPair?.until < now) cancel(p);
    if (msg.phase === 'walk') {
      const { x, z, yaw, lift, action } = msg;
      if (
        now - s.last < 38 ||
        ![x, z, yaw, lift].every(Number.isFinite) ||
        !actions.includes(action) ||
        x < bounds.left ||
        x > bounds.right ||
        z < bounds.front ||
        z > bounds.back ||
        lift < 0 ||
        lift > 3 ||
        Math.abs(yaw) > 7
      )
        return;
      const playing = !!msg.playing || !!p.match?.start;
      if (playing && p.parkPair) cancel(p);
      Object.assign(s, { x, z, yaw, lift, action, playing, last: now });
      relay(
        {
          phase: 'walk',
          from: p.id,
          name: p.displayName,
          avatar: p.characterId === 'boy_striped' ? 'boy_striped' : 'girl_pigtails',
          sport: p.venue,
          x,
          z,
          yaw,
          lift,
          action,
          playing,
        },
        p,
      );
    } else if (msg.phase === 'say') {
      const message = speak(p, msg.text, now);
      if (message) relay({ phase: 'say', from: p.id, text: message.text });
    } else if (msg.phase === 'social') {
      if (msg.action === 'cancel' && p.parkPair?.token === msg.token) return cancel(p);
      if (p.match || s.playing) return;
      if (msg.action === 'offer') {
        const to = [...players.values()].find((v) => v.id === msg.to);
        if (
          !to?.park ||
          to === p ||
          to.match ||
          to.park.playing ||
          to.parkPair ||
          p.parkPair ||
          !kinds.includes(msg.kind) ||
          Math.hypot(s.x - to.park.x, s.z - to.park.z) > 4.5
        )
          return;
        p.parkPair = to.parkPair = {
          from: p,
          to,
          kind: msg.kind,
          until: now + 10000,
          token: ++serial,
        };
      } else if (
        msg.action === 'accept' &&
        p.parkPair?.to === p &&
        msg.token === p.parkPair.token &&
        !p.parkPair.active
      ) {
        const { from } = p.parkPair;
        if (Math.hypot(s.x - from.park.x, s.z - from.park.z) > 4.5) return cancel(p);
        p.parkPair.active = true;
        p.parkPair.until = now + 6500;
      } else return;
      const { from, to, kind, token, active } = p.parkPair;
      for (const v of [from, to])
        send(v, {
          phase: 'social',
          action: active ? 'start' : 'offer',
          token,
          kind,
          from: from.id,
          to: to.id,
          a: [from.park.x, from.park.z],
          b: [to.park.x, to.park.z],
        });
    }
  }
  return { enter, leave, receive, cancel };
}
