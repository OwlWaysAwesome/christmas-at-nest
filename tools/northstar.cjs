// Run alongside the Vite dev server. No claims or saves touch the main database.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = '.stageblock/homes';
fs.mkdirSync(out, { recursive: true });
const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
assert(['localhost', '127.0.0.1'].includes(url.hostname));
const sport = process.argv[2] || 'Archery';
assert(['Archery', 'Bowling', 'Skiing'].includes(sport));
const port = String(3058 + ['Archery', 'Bowling', 'Skiing'].indexOf(sport));
url.searchParams.set('server', 'http://127.0.0.1:' + port);
const db = fs.mkdtempSync(out + '/games-db-');
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, NEST_BIND: '127.0.0.1', PORT: port, DATA_DIR: db },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
const pages = [];

url.searchParams.set('activity', sport);
const shot = (page, name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 85 });
const errors = [];
const state = (page) =>
  page.evaluate(() => {
    return window.__nest?.games;
  });
const wait = (page, fn, timeout = 12000) => page.waitForFunction(fn, null, { timeout });
const both = (fn) => Promise.all(pages.map(fn));
(async () => {
  try {
    await new Promise((ok, bad) => {
      server.stdout.on('data', (chunk) => {
        if (String(chunk).includes('running on port')) ok();
      });
      server.on('exit', () => bad(new Error('server exited')));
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
    for (const mobile of [false, true]) {
      const page = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 960, height: 660 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      pages.push(page);
      page.setDefaultTimeout(9000);
      page.on('pageerror', (e) => {
        console.error(e);
        errors.push(e.message);
      });
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 180));
      });
      page.on('websocket', (ws) =>
        ws.on('framereceived', ({ payload }) => {
          if (!String(payload).includes('"sport"')) return;
          const msg = JSON.parse(payload);
          if (!mobile && msg.entries)
            console.log(msg.phase, msg.turn, ...msg.entries.map((e) => [e.count, e.score, e.done]));
        }),
      );
      await page.routeWebSocket(
        (ws) => ws.host === url.host,
        () => {},
      );
      await page.goto(url.href, { timeout: 40000 });
      await page.fill('#playerName', mobile ? 'Jules' : 'Mira', { timeout: 45000 });
      await page.click('#saveName');
      await page.waitForSelector('#vTogether:visible', { timeout: 45000 });
    }
    const [a, b] = pages;
    await a.click('#vTogether');
    await b.waitForFunction(() =>
      document.querySelector('#vTogetherLabel').textContent.includes('Join'),
    );
    await b.tap('#vTogether');
    await a.waitForSelector('#vStartMatch:enabled');
    await shot(b, sport + '-table');
    await a.click('#vStartMatch');
    if (process.argv.includes('--preview')) {
      await both((p) => p.waitForSelector('#vStandings:visible', { timeout: 18000 }));
      await a.keyboard.press('Escape');
      await both((p) => p.waitForSelector('#vTogether:visible'));
      await a.keyboard.down('w');
      await a.waitForSelector('#vPrompt:visible', { timeout: 14000 });
      await a.keyboard.up('w');
      if (!(await a.isVisible('#vStepBack'))) await a.keyboard.press('f');
      await a.waitForSelector('#vStepBack:visible');
      assert(!(await a.isVisible('#vStandings')));
      await a.keyboard.press('Escape');
      await a.waitForSelector('#vTogether:visible');
      assert.deepEqual(errors, []);
      console.log('PASS built match, cancel, solo start and return', sport);
      return;
    }
    await both((p) => wait(p, () => window.__nest.games?.mode !== 'roam', 22000));
    if (sport === 'Archery') {
      for (let i = 0; i < 9; i++) {
        await both((p) => wait(p, () => window.__nest.games.canShoot && window.__nest.games.ready));
        await both((p) => p.keyboard.down('Space'));
        await both((p) => wait(p, () => window.__nest.games.drawPower > 0.94));
        if (i === 0) await shot(a, 'aim-match');
        await both((p) => p.keyboard.up('Space'));
        await both((p) =>
          p.waitForFunction((n) => window.__nest.games.match.entries.every((e) => e.count > n), i),
        );
        if (i === 3) {
          const [x, y] = await both(state);
          assert.equal(x.wind, y.wind);
          await shot(b, 'wind-match');
        }
      }
    } else if (sport === 'Bowling') {
      for (let i = 0; i < 22; i++) {
        const [x, y] = await both(state);
        if (x.match.phase === 'result') break;
        assert.notEqual(x.ready, y.ready);
        const [turn, other] = x.ready ? [a, b] : [b, a];
        const sum = x.match.entries.reduce((acc, e) => acc + e.count, 0);
        if (i === 0) {
          await other.keyboard.press('Space');
          assert.equal(await turn.evaluate(() => window.__nest.games.rollTime), -1);
        }
        await turn.keyboard.press('Space');
        await turn.keyboard.press('Space');
        await turn.keyboard.down('Space');
        await turn.waitForTimeout(970);
        await turn.keyboard.up('Space');
        if (i === 0) {
          await wait(
            other,
            () => window.__nest.games.rollTime > 0.18 && window.__nest.games.guests > 0,
          );
          await shot(other, 'watch-lane');
        }
        await both((p) =>
          p.waitForFunction(
            (n) => window.__nest.games.match.entries.reduce((acc, e) => acc + e.count, 0) > n,
            sum,
            { timeout: 35000 },
          ),
        );
        if (i === 3 && process.argv.includes('--short')) {
          await a.keyboard.press('Escape');
          await both((p) => p.waitForSelector('#vTogether:visible'));
          console.log('PASS turns and cancel');
          return;
        }
      }
    } else {
      await wait(a, () => window.__nest.games.guests > 0);
      await shot(b, 'ski-lineup');
      await wait(a, () => window.__nest.games.ready);
      await a.keyboard.down('w');
      await shot(b, 'ski-race');
      await b.tap('#vJumpBtn');
      await wait(a, () => window.__nest.games.distance > 395, 75000);
      await shot(a, 'finish-line');
      await a.keyboard.up('w');
    }
    await both((p) => wait(p, () => window.__nest.games.match?.phase === 'result', 40000));
    const [x, y] = await both(state);
    assert.deepEqual(x.match.entries, y.match.entries);
    assert(x.match.entries.every((e) => e.done));
    await shot(b, sport + '-results');
    await b.tap('#vMatchSwitch');
    assert.equal(await b.locator('#vMatchChoices button:visible').count(), 2);
    await b.tap('#vMatchSwitch');
    await a.click('#vStartMatch');
    await b.tap('#vStartMatch');
    await a.waitForSelector('#vStartMatch:enabled');
    await b.close();
    await a.waitForFunction(() => document.querySelector('#vStartMatch').disabled);
    await a.click('#vLeaveMatch');
    await a.waitForSelector('#vTogether:visible');
    await a.keyboard.press('Escape');
    await a.waitForSelector('#hud:visible');
    assert.deepEqual(errors, []);
    console.log('PASS', sport);
  } catch (e) {
    console.error(e);
    for (const [i, p] of pages.entries())
      if (!p.isClosed()) {
        console.log(await state(p).catch(() => null));
        await shot(p, 'err-' + sport + i).catch(() => {});
      }
    process.exitCode = 1;
  } finally {
    server.kill();
    await browser?.close();
    fs.rmSync(db, { recursive: true, force: true });
  }
})();
