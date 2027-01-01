const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const dir = '.stageblock/cup';
fs.mkdirSync(dir, { recursive: true });
const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5184/');
assert(['localhost', '127.0.0.1'].includes(url.hostname));
url.searchParams.set('server', 'http://127.0.0.1:3072');
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: {
    ...process.env,
    NEST_BIND: '127.0.0.1',
    PORT: '3072',
    DATA_DIR: fs.mkdtempSync(dir + '/db-'),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
const errors = [];
const act = (p, a) => p.click('[data-act="' + a + '"]');
const screen = (p, key) =>
  p.waitForSelector('#northstar[data-screen=' + key + ']', { timeout: 18000 });
const shot = async (p, n) => {
  await p.waitForTimeout(420);
  await p.screenshot({ path: dir + '/' + n + '.jpg', quality: 90 });
};
async function visit(mobile) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 760 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  });
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 140));
  });
  p.setDefaultTimeout(15000);
  await p.routeWebSocket(
    (ws) => ws.host === url.host,
    () => {},
  );
  await p.goto(url.href);
  await p.fill('#playerName', mobile ? 'Jules' : 'Mira', { timeout: 45000 });
  await p.click('#saveName');
  await p.waitForTimeout(800);
  await p.click('#cupBtn');
  await screen(p, 'home');
  await shot(p, mobile ? 'phone' : 'desktop');
  return p;
}
(async () => {
  try {
    await new Promise((resolve, reject) => {
      server.stdout.on('data', (d) => {
        if (String(d).includes('running on port')) resolve();
      });
      server.on('exit', () => reject(Error('server exited')));
    });
    browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: [
        '--ignore-gpu-blocklist',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
      ],
    });
    const a = await visit(false);
    await act(a, 'hockey');
    await shot(a, 'rules');
    await act(a, 'solo');
    await screen(a, 'play');
    const measure = async (p) =>
      p.evaluate(async () => {
        const r = window.__BENCH_RENDERER__,
          start = r.info.render.frame,
          t = performance.now();
        for (let i = 0; i < 70; i++) await new Promise(requestAnimationFrame);
        return {
          fps: 70000 / (performance.now() - t),
          webGLFrames: r.info.render.frame - start,
          calls: r.info.render.calls,
          triangles: r.info.render.triangles,
        };
      });
    const stats = await measure(a);
    console.log('rink', stats);
    assert(stats.webGLFrames >= 65);
    await a.waitForTimeout(1550);
    await a.keyboard.down('d');
    await a.keyboard.press('Space');
    await shot(a, 'hockey');
    await a.keyboard.up('d');
    await a.keyboard.press('v');
    assert.equal(await a.textContent('[data-act=view]'), 'Goal');
    await shot(a, 'goal-camera');
    await a.keyboard.down('w');
    await a.waitForFunction(() => window.__nest.cup.state.players[0].x > 305);
    await a.keyboard.up('w');
    await act(a, 'view');
    assert.equal(await a.textContent('[data-act=view]'), 'High');
    await shot(a, 'high-camera');
    await act(a, 'view');
    await a.mouse.move(334, 263);
    await a.mouse.down();
    await a.waitForFunction(() => window.__nest.cup.state.players[0].y < 185);
    await a.mouse.up();
    await a.keyboard.press('Escape');
    await screen(a, 'paused');
    assert.equal((await measure(a)).webGLFrames, 0);
    await act(a, 'resume');
    await a.keyboard.press('Escape');
    await act(a, 'home');
    await act(a, 'rush');
    await act(a, 'couch');
    await a.waitForTimeout(2600);
    await a.keyboard.down('ArrowUp');
    await a.keyboard.down('s');
    await a.waitForTimeout(260);
    const players = await a.evaluate(() => window.__nest.cup.state.players);
    assert(players[0].y > 290 && players[1].y < 250);
    await a.keyboard.up('s');
    await a.keyboard.up('ArrowUp');
    await shot(a, 'rush');
    await a.waitForFunction(() => window.__nest.cup.state.drops.some((d) => d.kind === 'comet'));
    await shot(a, 'comet');
    await act(a, 'back');
    await act(a, 'home');
    const b = await visit(true);
    const both = (fn) => Promise.all([a, b].map(fn));
    await both((p) => act(p, 'rush'));
    await shot(b, 'phone-rules');
    await both((p) => act(p, 'online'));
    await both((p) => screen(p, 'play'));
    await b.waitForTimeout(2650);
    await b.tap('[data-act=dash]');
    await shot(b, 'phone-rush');
    const side = await a.evaluate(() => (window.__nest.cup.seat ? 'a' : 'd'));
    await a.keyboard.down('w');
    await a.keyboard.down(side);
    await a.waitForTimeout(470);
    await a.keyboard.up('w');
    await a.keyboard.up(side);
    const values = await both((p) => p.evaluate(() => window.__nest.cup));
    console.log(values.map((v) => [v.seat, v.state.tick, v.state.players.map((p) => p.y)]));
    assert.notEqual(values[0].seat, values[1].seat);
    assert(
      values.every(
        (v) =>
          v.state.players[values[0].seat].y < 240 && v.state.players[values[0].seat].points > 0,
      ),
    );
    if (!process.argv.includes('--quick')) {
      await both((p) => p.waitForSelector('#northstar[data-screen=result]', { timeout: 58000 }));
      const scores = await both((p) => p.textContent('.final-score'));
      assert.equal(scores[0], scores[1]);
      console.log(scores);
      await shot(a, 'results');
      await both((p) => act(p, 'again'));
      await both((p) => screen(p, 'play'));
    }
    await act(a, 'back');
    await screen(b, 'error');
    await act(b, 'rules');
    await act(b, 'back');
    if (!process.argv.includes('--quick')) {
      await act(a, 'rush');
      await act(a, 'records');
      await a.waitForSelector('.cup-standings li.mine');
      console.log('records', await a.locator('.cup-standings').innerText());
      await shot(a, 'standings');
      await act(a, 'back');
      await act(a, 'back');
    }
    await both((p) => act(p, 'hockey'));
    await both((p) => act(p, 'friend'));
    await both((p) => p.fill('#northstar input', '2027'));
    await shot(b, 'friend');
    await both((p) => p.click('#northstar [type=submit]'));
    await both((p) => screen(p, 'play'));
    await b.waitForTimeout(2980);
    await shot(b, 'phone-hockey');
    // Hold a touch point to the right in the rotated view.
    const touch = await b.context().newCDPSession(b);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 310, y: 440 }],
    });
    await b.waitForFunction(() => window.__nest.cup.state.players[window.__nest.cup.seat].y > 350);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await b.tap('[data-act=view]');
    await shot(b, 'phone-goal');
    await b.tap('[data-act=view]');
    await b.tap('[data-act=view]');
    await b.setViewportSize({ width: 844, height: 390 });
    await shot(b, 'landscape');
    await b.tap('[data-act=view]');
    assert.equal(await b.textContent('[data-act=view]'), 'Goal');
    await shot(b, 'land-goal');
    await b.close();
    await screen(a, 'error');
    await act(a, 'rules');
    await act(a, 'back');
    if (await a.locator('[data-act=fireworks]').count()) {
      await act(a, 'fireworks');
      await a.waitForFunction(() => window.__nest.watching);
      await a.waitForTimeout(4300);
      await shot(a, 'fireworks');
      await a.keyboard.down('w');
      await a.waitForTimeout(350);
      await a.keyboard.up('w');
      await a.click('#cupBtn');
    }
    await act(a, 'Archery');
    await a.waitForSelector('#vCup:visible');
    await shot(a, 'park');
    await a.click('#vCup');
    await screen(a, 'home');
    await act(a, 'back');
    assert(await a.locator('#world canvas').count());
    await a.click('#vVillage');
    await a.waitForSelector('#cupBtn:visible');
    await a.keyboard.press('Escape');
    await a.waitForSelector('#menu[open]');
    const paused = await measure(a);
    console.log('paused', paused);
    assert.equal(paused.webGLFrames, 0);
    assert.deepEqual(errors, []);
    console.log('Northstar checks passed');
  } finally {
    await browser?.close();
    server.kill();
  }
})();
