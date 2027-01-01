// Canonical ice coordinates. Portrait displays turn the pitch, never the physics.
export const W = 900,
  H = 540,
  STEP = 1 / 120,
  R = 33,
  PUCK = 16,
  GOAL = 107,
  CROSSBAR = 68,
  COOLDOWN = 1.65;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function random(s) {
  s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}
function skater(i) {
  return {
    x: i ? 744 : 156,
    y: H / 2,
    vx: 0,
    vy: 0,
    dash: 0,
    cool: 0,
    stun: 0,
    points: 0,
    chain: 0,
    window: 0,
    best: 0,
    hits: 0,
  };
}
export function createRink(game, seed = Date.now()) {
  const s = {
    game,
    seed: seed >>> 0,
    players: [skater(0), skater(1)],
    puck: { x: 450, y: 270, vx: 0, vy: 0, height: 0, lift: 0 },
    tick: 0,
    ready: 288,
    left: game === 'hockey' ? 7200 : 4200,
    over: false,
    serve: 0,
    rally: 0,
    bank: false,
    last: -1,
    drops: [],
    next: 0,
    spawned: 0,
    serial: 0,
    events: [],
  };
  s.serve = random(s) < 0.5 ? -1 : 1;
  if (game === 'rush') {
    for (const x of [250, 650])
      for (const y of [130, 410]) s.drops.push({ x, y, kind: 'star', ttl: 6 });
    s.drops.push({ x: 450, y: 270, kind: 'gold', ttl: 6 });
  }
  return s;
}
function fx(s, kind, i, x, y, n = 0) {
  s.events.push({ id: ++s.serial, kind, i, x, y, n });
}
function move(s, i, input) {
  const p = s.players[i];
  let { x, y } = input;
  const d = Math.hypot(x, y);
  if (d > 1) {
    x /= d;
    y /= d;
  }
  p.cool = Math.max(0, p.cool - STEP);
  p.stun = Math.max(0, p.stun - STEP);
  p.window = Math.max(0, p.window - STEP);
  if (!p.window) p.chain = 0;
  if (input.dash && !p.cool && !p.stun) {
    p.cool = COOLDOWN;
    p.dash = 0.145;
    const len = Math.hypot(x, y);
    // Allow a standing jump directly below a comet, including a stationary
    // touch target. Otherwise an idle dash travels toward the opposite end.
    const standing =
      s.game === 'rush' &&
      len < 0.16 &&
      s.drops.some((d) => d.kind === 'comet' && Math.hypot(p.x - d.x, p.y - d.y) < 49);
    p.vx = standing ? 0 : (len ? x / len : i ? -1 : 1) * 890;
    p.vy = standing ? 0 : (len ? y / len : 0) * 890;
    fx(s, 'dash', i, p.x, p.y);
  }
  if (p.dash > 0) p.dash = Math.max(0, p.dash - STEP);
  else {
    const speed = p.stun ? 55 : 355;
    p.vx += (x * speed - p.vx) * 0.154;
    p.vy += (y * speed - p.vy) * 0.154;
  }
  const split = s.game === 'hockey';
  p.x = clamp(p.x + p.vx * STEP, split && i ? W / 2 + R : R, split && !i ? W / 2 - R : W - R);
  p.y = clamp(p.y + p.vy * STEP, R, H - R);
}
// A rush dash launches a short hop. Derive height from the authoritative
// cooldown so a late snapshot never needs an extra jump timer.
export function vault(cool) {
  const t = clamp((COOLDOWN - cool) / 0.3, 0, 1);
  return 4 * t * (1 - t) * 62;
}
function strike(b, power) {
  b.lift = power ? 650 : 0;
  if (!power) b.height = 0;
}
function hockey(s) {
  const b = s.puck;
  if (b.lift || b.height) {
    b.lift -= 2400 * STEP;
    b.height += b.lift * STEP;
    if (b.height <= 0) {
      b.height = 0;
      b.lift = b.lift < -185 ? -b.lift * 0.26 : 0;
    }
  }
  b.x += b.vx * STEP;
  b.y += b.vy * STEP;
  for (const [i, p] of s.players.entries()) {
    const dx = b.x - p.x,
      dy = b.y - p.y,
      d = Math.hypot(dx, dy);
    // Dashing raises the stick to intercept a high shot.
    if (d >= R + PUCK || b.height > (p.dash ? 112 : 60)) continue;
    const nx = d ? dx / d : i ? -1 : 1,
      ny = d ? dy / d : 0;
    b.x = p.x + nx * (R + PUCK + 0.1);
    b.y = p.y + ny * (R + PUCK + 0.1);
    // A skater can close the gap to a rail or the other defender.
    // Eject along the open tangent instead of ping-ponging in that gap.
    const other = s.players[1 - i];
    const pinched = Math.hypot(b.x - other.x, b.y - other.y) < R + PUCK;
    const side = (b.x < PUCK || b.x > W - PUCK) && Math.abs(b.y - H / 2) > GOAL;
    if (side || pinched || b.y < PUCK || b.y > H - PUCK) {
      const speed = p.dash ? 915 : 575;
      const signX = i ? -1 : 1,
        signY = p.y > H / 2 ? -1 : 1;
      if (side || pinched) {
        b.x = pinched ? W / 2 : p.x;
        b.y = p.y + signY * (R + PUCK + 1);
        b.vx = signX * speed * 0.6;
        b.vy = signY * speed * 0.8;
      } else {
        b.x = p.x + signX * (R + PUCK + 1);
        b.y = p.y;
        b.vx = signX * speed * 0.8;
        b.vy = signY * speed * 0.6;
      }
      strike(b, p.dash > 0);
      s.last = i;
      s.bank = false;
      s.rally++;
      p.hits++;
      fx(s, p.dash ? 'smash' : 'hit', i, b.x, b.y, s.rally);
      break;
    }
    const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
    if (rel >= 0) continue;
    const power = p.dash > 0;
    const speed = power
      ? 915
      : Math.min(780, 430 + 26 * s.rally + Math.max(0, p.vx * nx + p.vy * ny) * 0.45);
    let vx = b.vx - rel * 1.8 * nx + p.vx * 0.27,
      vy = b.vy - rel * 1.8 * ny + p.vy * 0.27;
    const length = Math.hypot(vx, vy) || 1;
    vx = clamp(vx / length, -1, 1);
    if (Math.abs(vx) < 0.38) vx = i ? -0.38 : 0.38;
    strike(b, power);
    b.vx = vx * speed;
    b.vy = (vy < 0 ? -1 : 1) * Math.sqrt(1 - vx * vx) * speed;
    s.last = i;
    s.bank = false;
    s.rally++;
    p.hits++;
    fx(s, power ? 'smash' : 'hit', i, b.x, b.y, s.rally);
  }
  if (b.y < PUCK || b.y > H - PUCK) {
    b.y = clamp(b.y, PUCK, H - PUCK);
    b.vy = Math.abs(b.vy) * (b.y === PUCK ? 1 : -1);
    s.bank = true;
    fx(s, 'rail', -1, b.x, b.y);
  }
  if (b.x >= PUCK && b.x <= W - PUCK) return;
  if (Math.abs(b.y - H / 2) > GOAL || b.height > CROSSBAR) {
    if (b.height > CROSSBAR) b.lift = -Math.abs(b.lift);
    b.x = clamp(b.x, PUCK, W - PUCK);
    b.vx = Math.abs(b.vx) * (b.x === PUCK ? 1 : -1);
    fx(s, 'rail', -1, b.x, b.y);
    return;
  }
  const i = b.x > W / 2 ? 0 : 1;
  s.players[i].points++;
  fx(s, s.bank && s.last === i ? 'bank' : 'goal', i, b.x, b.y, s.rally);
  s.ready = 174;
  s.serve = i ? -1 : 1;
  s.over = s.players[i].points === 5 || s.left <= 0;
}
function rush(s) {
  if (--s.next <= 0) {
    const fast = s.left <= 1200;
    s.next = fast ? 29 : 46;
    const kind =
      ++s.spawned % 7 === 0
        ? 'comet'
        : s.spawned % 4 === 0
          ? 'bomb'
          : s.spawned % 5 === 0
            ? 'gold'
            : 'star';
    for (let tries = 0; tries < 12; tries++) {
      const x = 52 + random(s) * (W - 104),
        y = 52 + random(s) * (H - 104);
      if ([...s.drops, ...s.players].some((p) => Math.hypot(p.x - x, p.y - y) < 105)) continue;
      s.drops.push({ x, y, kind, ttl: kind === 'bomb' ? 5 : 3.4 });
      break;
    }
  }
  for (let j = s.drops.length - 1; j >= 0; j--) {
    const item = s.drops[j];
    if ((item.ttl -= STEP) <= 0) {
      s.drops.splice(j, 1);
      continue;
    }
    const bomb = item.kind === 'bomb';
    let best = bomb ? 49 : 56,
      who = -1;
    for (let i = 0; i < 2; i++) {
      const p = s.players[i];
      const height = vault(p.cool);
      const gap = item.kind === 'comet' ? Math.max(0, 78 - height) : bomb && !p.dash ? height : 0;
      const d = Math.hypot(p.x - item.x, p.y - item.y, gap);
      if (!p.stun && d < best) {
        who = i;
        best = d;
      }
    }
    if (who < 0) continue;
    s.drops.splice(j, 1);
    const p = s.players[who];
    if (bomb && !p.dash) {
      p.chain = 0;
      p.stun = 0.56;
      p.points = Math.max(0, p.points - 3);
      fx(s, 'ouch', who, item.x, item.y);
    } else {
      p.window = 1.85;
      p.chain = Math.min(5, p.chain + 1);
      p.best = Math.max(p.best, p.chain);
      const gain = p.chain * (item.kind === 'star' ? 1 : 3);
      p.points += gain;
      p.hits++;
      fx(s, bomb ? 'break' : item.kind === 'comet' ? 'comet' : 'star', who, item.x, item.y, gain);
    }
  }
}
export function stepRink(s, inputs) {
  if (s.over) return;
  s.tick++;
  s.events.length = 0;
  if (s.ready > 0) {
    if (--s.ready === 105) {
      s.players.forEach((p, i) =>
        Object.assign(p, { x: i ? 744 : 156, y: 270, vx: 0, vy: 0, cool: 0, dash: 0 }),
      );
      Object.assign(s.puck, { x: 450, y: 270, vx: 0, vy: 0, height: 0, lift: 0 });
      s.rally = 0;
      s.bank = false;
      s.last = -1;
    }
    if (s.ready === 0) {
      s.puck.vx = s.serve * 355;
      s.puck.vy = (random(s) - 0.5) * 340;
      fx(s, 'go', -1, 450, 270);
    }
    return;
  }
  move(s, 0, inputs[0]);
  move(s, 1, inputs[1]);
  if (s.game === 'hockey') hockey(s);
  else rush(s);
  s.left--;
  if (s.left <= 0) {
    if (s.players[0].points !== s.players[1].points || s.left <= -1800) s.over = true;
    else if (s.left === 0) fx(s, 'overtime', -1, 450, 270);
  }
}
// Read the rink at a limited cadence. The rival never sees the player's controls.
export function rival(s, level) {
  const p = s.players[1],
    b = s.puck;
  let x = 774,
    y = 270,
    dash = false;
  if (s.game === 'hockey') {
    const attack = b.x > 461 && (b.vx < 0 || b.x > 635);
    x = attack ? b.x + 24 : b.vx > 0 ? 792 : 685;
    const travel = b.vx > 0 ? clamp((x - b.x) / b.vx, 0, 0.52) : 0;
    const t = b.y + b.vy * travel * (level ? 0.96 : 0.62);
    y = (t < 0 ? -t : t > H ? 2 * H - t : t) + Math.sin(s.tick * 0.032) * (level ? 30 : 83);
    dash = !!level && attack && p.x > b.x + 60 && p.x < b.x + 155 && Math.abs(p.y - b.y) < 64;
  } else {
    // On easy, Pip takes half a second to choose another star after a catch.
    if (!level && p.window > 1.35) return { x: 0, y: 0, dash: false };
    let min = Infinity;
    let comet = false;
    for (const d of s.drops) {
      if (d.kind === 'bomb') continue;
      const distance = Math.hypot(d.x - p.x, d.y - p.y);
      if (d.kind === 'comet' && (!level || p.cool || distance < 70)) continue;
      const cost = distance / (d.kind === 'gold' && level ? 1.6 : 1);
      if (cost < min) {
        x = d.x;
        y = d.y;
        min = cost;
        comet = d.kind === 'comet';
      }
    }
    dash = !!level && (comet ? min < 158 : min > 220 && min < 420);
  }
  const speed = s.game === 'rush' ? (level ? 0.82 : 0.46) : level ? 0.91 : 0.61;
  const dx = x - p.x,
    dy = y - p.y,
    factor = speed / Math.max(55, Math.hypot(dx, dy));
  return { x: dx * factor, y: dy * factor, dash };
}

// Self-contained snapshots let a slow connection skip a frame without losing
// a spawn or a score. Only the display copy is rounded, never the simulation.
const tenth = (n) => Math.round(n * 10) / 10;
const hundredth = (n) => Math.round(n * 100) / 100;
const motion = (p) => [tenth(p.x), tenth(p.y), Math.round(p.vx), Math.round(p.vy)];
const body = ([x, y, vx, vy]) => ({ x, y, vx, vy });
export function packRink(s, events = s.events) {
  const { game, tick, ready, left, over, rally } = s;
  return {
    game,
    tick,
    ready,
    left,
    over,
    rally,
    events,
    puck: [...motion(s.puck), tenth(s.puck.height), tenth(s.puck.lift)],
    players: s.players.map((p) => [
      ...motion(p),
      hundredth(p.cool),
      hundredth(p.dash),
      hundredth(p.stun),
      p.chain,
      hundredth(p.window),
      p.best,
      p.hits,
      p.points,
    ]),
    drops: s.drops.map((d) => [tenth(d.x), tenth(d.y), d.kind, hundredth(d.ttl)]),
  };
}
export function unpackRink(s) {
  return {
    ...s,
    puck: { ...body(s.puck), height: s.puck[4] ?? 0, lift: s.puck[5] ?? 0 },
    players: s.players.map((p) => {
      const [, , , , cool, dash, stun, chain, window, best, hits, points] = p;
      return { ...body(p), cool, dash, stun, chain, window, best, hits, points };
    }),
    drops: s.drops.map(([x, y, kind, ttl]) => ({ x, y, kind, ttl })),
  };
}
