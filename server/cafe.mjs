// Positions are relative to the centre of the café, in metres.
export const shop = { x: -13, z: 6.2, floor: 0.28, halfWidth: 5.5, halfDepth: 4 };
export const drinks = ['Cocoa', 'Chai', 'Mint mocha'];
export const toppings = ['Cream', 'Marshmallows', 'Cinnamon'];
export const seats = [-1, 1].flatMap((side) =>
  [-1, 1].map((face) => ({ x: side * 3.36 + face * 1.02, z: 1.88, yaw: (-face * Math.PI) / 2 })),
);
export const inCafe = (x, z) =>
  Math.abs(x - shop.x) < shop.halfWidth && Math.abs(z - shop.z) < shop.halfDepth;
export const pourMs = 1750;
export function cafeService(publish, random = Math.random) {
  const chairs = seats.map(() => null),
    queue = [],
    sips = new Map(),
    cups = new Map();
  let staff = null,
    ticket = null,
    served = 0,
    streak = 0,
    stars = 0,
    last = null,
    serial = 0;
  const pick = () => Math.floor(random() * 3);
  const snapshot = () => ({
    type: 'cafe',
    staff,
    chairs: [...chairs],
    cups: [...cups],
    sips: [...sips],
    queue: queue.map((t) => t.guest),
    ticket,
    served,
    stars,
    streak,
    last,
  });
  const notify = () => publish(snapshot());
  function next(now) {
    const order = queue.shift() ?? (staff ? { guest: null, drink: pick(), top: pick() } : null);
    ticket = order && { ...order, id: ++serial, start: now, base: -1, finish: -1, poured: 0 };
  }
  function deliver(now, manual) {
    const { guest, drink, top, id, start } = ticket;
    if (guest) {
      cups.set(guest, drink);
      sips.set(guest, now);
    }
    let points = 0;
    if (manual) {
      served++;
      const fast = now - start < 24500;
      streak = fast ? streak + 1 : 0;
      points = 1 + Number(fast) + Number(streak >= 3);
      stars += points;
    }
    last = { guest, drink, top, id, time: now, points };
    ticket = null;
  }
  function tick(now) {
    if (ticket && ticket.guest && now - ticket.start > (staff ? 32000 : 3500)) {
      deliver(now, false);
      notify();
    } else if (!ticket && (staff || queue.length) && (!last || now - last.time > 2400)) {
      next(now);
      notify();
    } else if (ticket && !ticket.guest && queue.length && now - ticket.start > 32000) {
      next(now);
      notify();
    }
  }
  function leave(id, now) {
    let changed = cups.delete(id);
    sips.delete(id);
    const index = chairs.indexOf(id);
    if (index >= 0) {
      chairs[index] = null;
      changed = true;
    }
    const q = queue.findIndex((t) => t.guest === id);
    if (q >= 0) {
      queue.splice(q, 1);
      changed = true;
    }
    if (staff === id) {
      staff = null;
      ticket = ticket?.guest ? { ...ticket, start: now } : null;
      changed = true;
    }
    if (ticket?.guest === id) {
      ticket = null;
      changed = true;
    }
    if (changed) notify();
  }
  function receive(id, msg, now) {
    const { op, n } = msg;
    const seat = chairs.indexOf(id);
    const waiting = ticket?.guest === id || queue.some((t) => t.guest === id);
    if (op === 'leave') return leave(id, now);
    if (op === 'sit' && seats[n] && Number.isInteger(n) && staff !== id && !chairs[n]) {
      if (seat >= 0) chairs[seat] = null;
      chairs[n] = id;
    } else if (op === 'sip' && seat >= 0 && cups.has(id) && now - sips.get(id) >= 900) {
      sips.set(id, now);
    } else if (op === 'stand' && seat >= 0) chairs[seat] = null;
    else if (op === 'staff' && !staff && seat < 0 && !waiting) {
      staff = id;
      served = stars = streak = 0;
      cups.delete(id);
      sips.delete(id);
      if (!ticket) next(now);
    } else if (op === 'stop' && staff === id) return leave(id, now);
    else if (op === 'order' && staff !== id && !waiting && Number.isInteger(n) && drinks[n]) {
      cups.delete(id);
      sips.delete(id);
      queue.push({ guest: id, drink: n, top: n });
      if (!ticket || (!ticket.guest && ticket.base === -1)) next(now);
    } else if (staff === id && ticket && ticket.id === msg.ticket) {
      if (op === 'pour' && ticket.base === -1 && Number.isInteger(n) && drinks[n]) {
        ticket = { ...ticket, base: n, poured: now };
      } else if (
        op === 'top' &&
        ticket.base >= 0 &&
        Number.isInteger(n) &&
        toppings[n] &&
        now - ticket.poured >= pourMs
      ) {
        ticket = { ...ticket, finish: n };
      } else if (op === 'clear') {
        ticket = { ...ticket, base: -1, finish: -1, poured: 0 };
        streak = 0;
      } else if (op === 'serve' && ticket.base === ticket.drink && ticket.finish === ticket.top) {
        deliver(now, true);
      } else return;
    } else return;
    notify();
  }
  return { receive, leave, tick, snapshot };
}
