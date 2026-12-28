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
const four = process.argv.includes('--four');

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
    for (const name of four ? ['Mira', 'Jules', 'Leo', 'Wren'] : ['Mira', 'Jules']) {
      const mobile = name === 'Jules' || name === 'Wren';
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
            console.log(msg.phase, ...msg.entries.map((e) => [e.count, e.score, e.done]));
        }),
      );
      await page.routeWebSocket(
        (ws) => ws.host === url.host,
        () => {},
      );
      const entry = new URL(url);
      if (four && pages.length === 4)
        entry.searchParams.set('activity', sport === 'Skiing' ? 'Archery' : 'Skiing');
      await page.goto(entry.href, { timeout: 40000 });
      await page.fill('#playerName', name, { timeout: 45000 });
      await page.click('#saveName');
      await page.waitForSelector('#vTogether:visible', { timeout: 45000 });
    }
    const [a, b] = pages;
    if (four) {
      await wait(a, () => window.__nest.games.park.peers.length === 3);
      assert((await state(a)).park.peers.some((p) => p.sport !== sport));
    } else if (!process.argv.includes('--preview')) {
      await both((p) => wait(p, () => window.__nest.games.park.nearby));
      await a.keyboard.press('e');
      await wait(b, () => window.__nest.games.park.peers.some((peer) => peer.action === 'Wave'));
      await a.keyboard.down('w');
      await wait(b, () => window.__nest.games.park.peers.some((peer) => peer.z < 13.6));
      await a.keyboard.up('w');
      await a.keyboard.press('Enter');
      await a.fill('#vMessage', 'Race you to the lift!');
      await a.keyboard.press('Enter');
      await a.waitForSelector('#vMessage', { state: 'hidden' });
      await shot(b, sport + '-park');
      await a.click('#vfive');
      await b.tap('#vAccept');
      await both((p) => wait(p, () => window.__nest.games.park.meeting === 'five'));
      await a.waitForTimeout(1100);
      await shot(a, sport + '-five');
      await a.keyboard.press('Escape');
      await both((p) => wait(p, () => !window.__nest.games.park.meeting));
    }
    await a.click('#vTogether');
    if (four) {
      await pages[3].waitForSelector('[data-sport="' + sport + '"][data-waiting="1/4"]');
      await pages[3].tap('[data-sport="' + sport + '"]');
      await wait(a, () =>
        window.__nest.games.park.peers.every((p) => p.sport === window.__nest.games.sport),
      );
    }
    await b.waitForFunction(() =>
      document.querySelector('#vTogetherLabel').textContent.includes('Join'),
    );
    await b.tap('#vTogether');
    if (four) {
      await pages[2].click('#vTogether');
      await pages[3].tap('#vTogether');
      await wait(a, () => window.__nest.games.match.entries.length === 4);
    }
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
    if (four) {
      await both((p) => wait(p, () => window.__nest.games.guests === 3));
      await both((p, i) => shot(p, sport + '-four' + i));
      await both((p) => wait(p, () => window.__nest.games.received === 3));
      assert.deepEqual((await both(state)).map((g) => g.slot).sort(), [0, 1, 2, 3]);
      await pages[2].close();
      await wait(a, () => window.__nest.games.match.entries.some((e) => e.left));
      assert.deepEqual(errors, []);
      console.log('PASS four live competitors, cross-park travel and disconnect', sport);
      return;
    }
    await both((p) => wait(p, () => window.__nest.games.guests === 1));
    await both((p, i) => shot(p, sport + '-lineup' + i));
    await both((p) => wait(p, () => window.__nest.games.ready && window.__nest.games.received > 0));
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
      await both(async (p, idx) => {
        for (let i = 0; i < (process.argv.includes('--short') ? 2 : 11); i++) {
          await p.waitForFunction(
            (k) => window.__nest.games.ready || window.__nest.games.match.entries[k].done,
            idx,
          );
          if ((await state(p)).match.entries[idx].done) break;
          await p.keyboard.press('Space');
          await p.keyboard.down('Space');
          await p.waitForTimeout(970);
          await p.keyboard.up('Space');
          if (i === 0) {
            await wait(
              p,
              () => window.__nest.games.rollTime > 0.18 && window.__nest.games.guests === 1,
            );
            await shot(p, 'watch-lane' + idx);
          }
          await p.waitForFunction(
            ([k, n]) => window.__nest.games.match.entries[k].count > n,
            [idx, i],
            { timeout: 35000 },
          );
        }
      });
      if (process.argv.includes('--short')) {
        await a.keyboard.press('Escape');
        await both((p) => p.waitForSelector('#vTogether:visible'));
        assert.deepEqual(errors, []);
        console.log('PASS simultaneous bowling and cancel');
        return;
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
      await wait(a, () => window.__nest.games.match.entries.some((e) => e.done));
      await shot(a, 'finish-watch');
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
