import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lanternNight } from '../src/game/lanternNight.ts';
import { createQuestManager } from '../src/game/quests.ts';

function storage(t, initial = {}) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => initial[k],
      setItem: (k, v) => {
        initial[k] = v;
      },
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
}
test('The first memory sticks, visits can be out of order, and only the bell completes the night', (t) => {
  storage(t);
  const a = lanternNight();
  assert.equal(a.ring(), false);
  assert(a.light('Ananya', 'Skated'));
  assert(!a.light('Ananya', 'Fished'));
  assert.equal(a.status.count, 1);
  assert(a.light('Dori', 'Danced'));
  const b = lanternNight();
  assert(!b.ring());
  assert(b.light('Chai', 'Shared'));
  assert(b.status.ready);
  assert(!b.status.celebrated);
  assert(b.ring());
  const c = lanternNight();
  assert(c.status.celebrated);
  assert(c.ring());
  assert.equal(c.status.memories.Ananya, 'Skated');
});
test('Legacy friends survive. Old unfinished errands never count as a meeting or a lantern.', (t) => {
  storage(t, {
    nest_christmas_quests_v1: JSON.stringify({
      dori: { status: 'completed' },
      luna: { status: 'active' },
      billu: { status: 'ready' },
    }),
  });
  const book = createQuestManager();
  assert.deepEqual(book.getCounts(), { completed: 1, total: 25 });
  assert(!book.markCompleted('Dori'));
  assert(book.markCompleted('Billu'));
  assert(!book.markCompleted('unknown'));
  assert.equal(createQuestManager().status.completed, 2);
  assert.equal(lanternNight().status.count, 0);
});
test('Missing or malformed saves never skip the festival', (t) => {
  storage(t, { 'nest.lanternNight.v1': '{"memories":{"Dori":[],"Chai":" "},"celebrated":true}' });
  const night = lanternNight();
  assert.equal(night.status.count, 0);
  assert(!night.status.celebrated);
  assert(!night.ring());
});
