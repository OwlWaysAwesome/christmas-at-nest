const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');

(async () => {
  const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  const mobile = process.argv.includes('mobile');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 850 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/auth/claim', (r) => r.fulfill({ status: 503, json: { ok: false } }));
    await page.routeWebSocket(
      () => true,
      () => {},
    );
    await page.goto(url.href);
    await page.click('#skipName', { timeout: 60000 });
    await page.click('#mapBtn');
    await page.locator('[data-waypoint="bonfire"]:visible').first().click();
    await page.waitForFunction(() => window.__nest?.player[1] > 28);

    // Observe a full turn, including a camper walking back to work. Use game
    // time so a slower GPU does not cut the visit short.
    const samples = await page.evaluate(async () => {
      const frames = [];
      const start = window.__nest.outings.clock;
      while (window.__nest.outings.clock - start < 30 && frames.length < 1100) {
        frames.push(window.__nest.playground);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return frames;
    });
    const moved = new Set();
    const first = new Map();
    const tours = new Map();
    for (const sample of samples) {
      const occupied = new Set();
      for (const { name, state, kind, seat, position } of sample) {
        assert.ok(position.every(Number.isFinite));
        if (!tours.has(name)) tours.set(name, new Set());
        tours.get(name).add(state);
        if (state !== 'ride') continue;
        const key = kind + seat;
        assert.ok(!occupied.has(key), 'Shared seat ' + key);
        occupied.add(key);
        const id = name + key;
        if (!first.has(id)) first.set(id, position);
        // The reindeer pivots near the saddle. Its rider travels only a few
        // centimetres on each axis with reduced motion enabled.
        const travel = Math.hypot(...position.map((n, i) => n - first.get(id)[i]));
        const minimum = kind === 'trampoline' ? 0.85 : kind === 'reindeer' ? 0.02 : 0.05;
        if (travel > minimum) moved.add(kind);
      }
    }
    assert.deepEqual(
      moved,
      new Set(['swing', 'slide', 'seesaw', 'carousel', 'trampoline', 'reindeer']),
    );
    assert.ok(
      ['Chai', 'Ofey'].some((name) =>
        ['walk', 'ride', 'return'].every((s) => tours.get(name)?.has(s)),
      ),
    );
    await page.keyboard.down('s');
    try {
      await page.waitForFunction(() => window.__nest.interactLabel === 'Sit on swing', null, {
        timeout: 6000,
      });
    } finally {
      await page.keyboard.up('s');
    }
    const use = () => (mobile ? page.tap('#interactBtn') : page.keyboard.press('f'));
    await use();
    await page.waitForFunction(() => window.__nest.swing >= 0);
    await page.waitForTimeout(650);
    const { swing, playground } = await page.evaluate(() => window.__nest);
    assert.ok(swing >= 0);
    assert.ok(
      !playground.some((r) => r.kind === 'swing' && r.seat === swing && r.state === 'ride'),
    );
    await use();
    await page.waitForFunction(() => window.__nest.swing === undefined);
    assert.deepEqual(errors, []);
    console.log('Passed all six rides, seat ownership, camper return and player swing controls');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
