import test from 'node:test';
import assert from 'node:assert/strict';
import { createRink, rival, stepRink, R, W, H, COOLDOWN } from '../server/rink.mjs';
import { rinkRecords, rinkHub } from '../server/rinkHub.mjs';
import { festival, daily, dailyReward, book, record } from '../src/game/cup/passport.ts';
const idle = { x: 0, y: 0, dash: false };
const tick = (s, a = idle, b = idle) => stepRink(s, [a, b]);
test('calendar covers New Year’s Eve through Jan 4, all day in local time', () => {
  assert.equal(festival(new Date(2026, 11, 30, 23, 59)), false);
  assert.equal(festival(new Date(2027, 0, 5)), false);
  const days = Array.from({ length: 5 }, (_, i) => new Date(2026, 11, 31 + i, 23, 59));
  assert.equal(new Set(days.map((d) => daily(d).id)).size, 5);
  assert.equal(daily(new Date(2027, 0, 1, 0, 1)).id, 'rush');
});
test('each target counts once, even if the next score is higher', () => {
  record('rush', 64);
  record('hockey', 3);
  record('hockey', 4);
  assert.equal(book().count, 1);
  record('Skiing', 450);
  assert.match(record('rush', 65), /crown/);
  assert.equal(book().count, 3);
});
test('opening faceoff, legal halves and dash cooldown', () => {
  const s = createRink('hockey', 524);
  for (let i = 0; i < 288; i++) tick(s, { ...idle, x: 1 });
  assert.equal(s.players[0].x, 156);
  tick(s, { ...idle, x: 1, dash: true });
  const p = s.players[0];
  assert.equal(p.cool, COOLDOWN);
  for (let i = 0; i < 110; i++) tick(s, { x: 1, y: 0, dash: true }, { x: -1, y: 0, dash: false });
  assert(p.cool < 1 && p.dash === 0);
  assert.equal(p.x, W / 2 - R);
  assert.equal(s.players[1].x, W / 2 + R);
});
test('the rail rebounds and a banked fifth goal locks the match', () => {
  const s = createRink('hockey');
  s.ready = 0;
  s.players[0].points = 4;
  s.last = 0;
  Object.assign(s.puck, { x: W - 19, y: 45, vx: 700, vy: 0 });
  tick(s);
  assert(s.puck.vx < 0);
  Object.assign(s.puck, { x: 400, y: 18, vx: 550, vy: -610 });
  tick(s);
  assert(s.puck.vy > 0);
  Object.assign(s.puck, { x: W - 19, y: H / 2, vx: 700, vy: 0 });
  tick(s);
  assert.equal(s.events[0].kind, 'bank');
  assert.equal(s.players[0].points, 5);
  assert(s.over);
  const time = s.tick;
  tick(s);
  assert.equal(s.tick, time);
});
test('star combos, mines, dash and sudden death', () => {
  const s = createRink('rush');
  s.ready = 0;
  s.next = 100;
  const a = s.players[0];
  function pickup(kind, dash = false) {
    s.drops = [{ x: a.x, y: a.y, kind, ttl: 1 }];
    tick(s, { ...idle, dash });
  }
  pickup('star');
  pickup('gold');
  assert.equal(a.points, 7);
  pickup('bomb');
  assert.equal(a.chain, 0);
  assert(a.stun > 0);
  assert.equal(a.points, 4);
  for (let i = 0; i < 70; i++) tick(s);
  pickup('bomb', true);
  assert.equal(a.points, 7);
  assert.equal(s.events.at(-1).kind, 'break');
  s.players[1].points = 7;
  s.left = 1;
  tick(s);
  assert.equal(s.events[0].kind, 'overtime');
  pickup('star');
  assert(s.over);
});
test('simulations are repeatable, finite and bounded across both bot levels', () => {
  function play(game, level, seed) {
    const s = createRink(game, seed);
    for (let i = 0; i < 13000 && !s.over; i++) {
      tick(s, { x: Math.sin(i / 54), y: Math.cos(i / 40), dash: i % 351 === 0 }, rival(s, level));
      for (const p of s.players) assert(p.x >= R && p.x <= W - R && p.y >= R && p.y <= H - R);
      assert(s.drops.length < 30);
    }
    assert(s.over);
    return s;
  }
  for (const g of ['hockey', 'rush'])
    for (const level of [0, 1]) assert.deepEqual(play(g, level, 42), play(g, level, 42));
});
test('queues separate sports, bind controls to the socket and free a disconnected rival', () => {
  const hub = rinkHub();
  const player = () => {
    const messages = [];
    return {
      displayName: 'Guest',
      messages,
      ws: { readyState: 1, send: (m) => messages.push(JSON.parse(m)) },
    };
  };
  const a = player(),
    b = player(),
    c = player();
  for (const p of [a, b, c]) hub.receive(p, { phase: 'join', game: p === b ? 'rush' : 'hockey' });
  assert.equal(a.rink, c.rink);
  assert.notEqual(a.rink, b.rink);
  assert.equal(b.messages[0].phase, 'waiting');
  assert.equal(c.messages[0].seat, 1);
  hub.receive(c, { phase: 'input', seat: 0, control: { x: 1, y: -1, dash: true } });
  assert.equal(a.rink.inputs[1].dash, true);
  assert.equal(a.rink.inputs[0].dash, false);
  hub.receive(a, { phase: 'input', control: { x: Infinity, y: 0, dash: true } });
  assert.deepEqual(a.rink.inputs[0], idle);
  hub.leave(c);
  assert(!a.rink);
  assert.equal(a.messages.at(-1).phase, 'closed');
  hub.leave(b);
  assert(!b.rink);
});
test('an ice hockey puck squeezed into the boards or between skaters comes free', () => {
  for (const center of [true, false]) {
    const s = createRink('hockey');
    s.ready = 0;
    if (center) {
      s.players[0].x = W / 2 - R;
      s.players[1].x = W / 2 + R;
    } else {
      s.players[0].y = R;
      Object.assign(s.puck, { x: s.players[0].x, y: 16, vy: 300 });
    }
    for (let i = 0; i < 12; i++) tick(s);
    assert.equal(s.rally, 1);
    assert(s.players.every((p) => Math.hypot(s.puck.x - p.x, s.puck.y - p.y) > R + 16));
  }
});
test('friend codes separate queues and preserve initial zeros', () => {
  const hub = rinkHub();
  const [a, b, c, d] = Array.from({ length: 4 }, () => ({ ws: { readyState: 1, send() {} } }));
  const join = (p, code) => hub.receive(p, { phase: 'join', game: 'rush', code });
  join(a, '0027');
  join(b);
  join(c, '2027');
  join(d, '27');
  assert.equal(d.rink, undefined);
  join(d, '0027');
  assert.equal(a.rink, d.rink);
  assert(a.rink.state);
  assert(!b.rink.state && !c.rink.state);
  hub.leave(a);
  hub.leave(b);
  hub.leave(c);
});
test('records require a complete game and five goals for the time trial', () => {
  const s = createRink('hockey');
  assert.deepEqual(rinkRecords(s), []);
  s.over = true;
  s.left = 0;
  s.players[0].points = 4;
  assert.deepEqual(rinkRecords(s), [0, 0]);
  s.left = 1200;
  s.players[0].points = 5;
  assert.deepEqual(rinkRecords(s), [3000, 0]);
  assert.equal(75 - rinkRecords(s)[0] / 120, 50);
  s.game = 'rush';
  s.players[1].points = 60;
  assert.deepEqual(rinkRecords(s), [5, 60]);
});
test('a compact snapshot stands alone, preserving the score, motion and active drops', async () => {
  const { packRink, unpackRink } = await import('../server/rink.mjs');
  const s = createRink('rush', 20);
  for (let i = 0; i < 1600; i++) tick(s, idle, rival(s, 1));
  const packed = JSON.stringify(packRink(s));
  const copy = unpackRink(JSON.parse(packed));
  assert.equal(copy.tick, s.tick);
  assert.equal(copy.players[1].points, s.players[1].points);
  assert.equal(copy.players[1].best, s.players[1].best);
  assert.equal(copy.drops.length, s.drops.length);
  assert(Math.abs(copy.players[1].x - s.players[1].x) < 0.051);
  assert(packed.length < 0.5 * JSON.stringify(s).length);
});
test('a daily bonus pays once per challenge and rolls over at local midnight', () => {
  const eve = new Date(2026, 11, 31, 23, 59);
  assert.equal(dailyReward('rush', 60, eve), 0);
  assert.equal(dailyReward('hockey', 0, eve), 0);
  assert.equal(dailyReward('hockey', 1, eve), 7);
  assert.equal(dailyReward('hockey', 4, eve), 0);
  assert.equal(dailyReward('rush', 40, new Date(2027, 0, 1)), 7);
  assert.equal(dailyReward('Bowling', 45, new Date(2027, 0, 5)), 0);
});
test('Pip pauses between catches on easy while Pro keeps chasing', () => {
  const s = createRink('rush', 10);
  s.players[1].window = 1.65;
  assert.deepEqual(rival(s, 0), idle);
  assert.notDeepEqual(rival(s, 1), idle);
  s.players[1].window = 1.25;
  assert.notDeepEqual(rival(s, 0), idle);
});

test('a smash arcs over a standing defender, bounces and travels in snapshots', async () => {
  const { packRink, unpackRink } = await import('../server/rink.mjs');
  const s = createRink('hockey', 21);
  s.ready = 0;
  Object.assign(s.puck, { x: 208, y: 270, vx: -250 });
  s.players[1].x = 484;
  tick(s, { x: 1, y: 0, dash: true });
  assert.equal(s.events.at(-1).kind, 'smash');
  for (let i = 0; i < 33; i++) tick(s);
  assert(s.puck.height > 80);
  const copy = unpackRink(packRink(s));
  assert(Math.abs(copy.puck.height - s.puck.height) < 0.051);
  assert(Math.abs(copy.puck.lift - s.puck.lift) < 0.051);
  for (let i = 0; i < 36; i++) tick(s);
  assert.equal(s.players[1].hits, 0);
  assert(s.puck.x > 700 && s.puck.height < 8 && s.puck.lift > 0);
  for (let i = 0; i < 26; i++) tick(s);
  assert.equal(s.players[0].points, 1);
});
test('a high puck rebounds off the crossbar and a dash can return it', () => {
  const s = createRink('hockey', 2);
  s.ready = 0;
  Object.assign(s.puck, { x: 880, y: 270, vx: 900, height: 78, lift: 60 });
  tick(s);
  assert.equal(s.players[0].points, 0);
  assert(s.puck.vx < 0 && s.puck.lift < 0);
  Object.assign(s.puck, { x: 690, vx: 800, height: 78 });
  tick(s, idle, { x: -1, y: 0, dash: true });
  assert.equal(s.players[1].hits, 1);
  assert(s.puck.vx < 0);
});
test('purple stars require a dash jump and pay triple', () => {
  const s = createRink('rush', 2);
  s.ready = 0;
  s.next = 100;
  s.drops = [{ kind: 'comet', x: 156, y: 270, ttl: 3 }];
  tick(s);
  assert.equal(s.players[0].points, 0);
  s.drops[0].x = 282;
  tick(s, { x: 1, y: 0, dash: true });
  for (let i = 0; i < 18; i++) tick(s);
  assert.equal(s.players[0].points, 3);
  assert.equal(s.drops.length, 0);
});

test('a stationary jump can collect a comet directly above the skater', () => {
  const s = createRink('rush', 2);
  s.ready = 0;
  s.next = 100;
  s.drops = [{ kind: 'comet', x: 156, y: 270, ttl: 3 }];
  tick(s, { ...idle, dash: true });
  for (let i = 0; i < 12; i++) tick(s);
  assert.equal(s.players[0].x, 156);
  assert.equal(s.players[0].points, 3);
});
