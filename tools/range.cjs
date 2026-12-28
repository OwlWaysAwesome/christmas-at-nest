// Run alongside the Vite dev server. No claims or saves touch the main database.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = '.stageblock/range';
fs.mkdirSync(out, { recursive: true });
const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
assert(['localhost', '127.0.0.1'].includes(url.hostname));
const mode = process.argv[2] || 'tour';
const port =
  mode === 'solo'
    ? '3072'
    : mode === 'tour'
      ? '3068'
      : mode === 'pair'
        ? '3070'
        : mode === 'ice'
          ? '3071'
          : '3069';
url.searchParams.set('server', 'http://127.0.0.1:' + port);
const db = fs.mkdtempSync(out + '/games-db-');
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, NEST_BIND: '127.0.0.1', PORT: port, DATA_DIR: db },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
const pages = [];
const pair = mode === 'pair';
url.searchParams.set('place', pair ? 'fort' : mode === 'tour' ? 'rail' : mode);
const shot = (page, name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 86 });
const errors = [];
const state = (page) =>
  page.evaluate(() => {
    return window.__nest?.range;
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
    for (const name of pair ? ['Mira', 'Jules'] : ['Mira']) {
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
        if (m.type() === 'error') {
          console.log(m.text().slice(0, 600));
          errors.push(m.text().slice(0, 150));
        }
      });
      await page.routeWebSocket(
        (ws) => ws.host === url.host,
        () => {},
      );
      const entry = new URL(url);
      if (mode === 'solo') {
        entry.searchParams.delete('place');
        await page.route('**/api/auth/claim', (r) => r.fulfill({ json: { ok: false } }));
      }
      await page.goto(entry.href, { timeout: 40000 });
      await page.fill('#playerName', name, { timeout: 45000 });
      await page.click('#saveName');
      if (mode === 'solo') await page.waitForSelector('#hud:visible', { timeout: 50000 });
      else await wait(page, () => window.__nest?.player[0] > 100, 50000);
    }
    const [a, b] = pages;
    const pause = (ms = 850) => a.waitForTimeout(ms);
    async function snap(place) {
      await pause();
      console.log(
        place,
        await a.evaluate(() => [
          window.__nest.player,
          window.__nest.range.prompt,
          document.querySelector('#interactLabel').innerText,
          window.__nest.range.weather.clock,
          window.__nest.range.weather.label,
        ]),
      );
      await shot(a, 'range-' + place);
    }
    const go = async (p, id) => {
      await p.keyboard.press('Tab');
      await p.waitForSelector('#mapModal[open]');
      if ((await p.isVisible('#mapModal .pin[data-waypoint="ice"]')) === false)
        await p.click('#rangeSheet');
      await p.click('#mapModal .pin[data-waypoint="' + id + '"]');
      await p.waitForSelector('#mapModal', { state: 'hidden' });
    };
    if (mode === 'solo') {
      await snap('village');
      await a.keyboard.press('Tab');
      await snap('west');
      await a.keyboard.press('Tab');
      await go(a, 'fort');
      await pause();
      await a.click('#interactBtn');
      await wait(a, () => window.__nest.range.state.fighters.some((f) => f.bot));
      await pause(400);
      await a.keyboard.press('f');
      await wait(a, () => window.__nest.range.state.scores[0] > 0);
      await snap('practice');
      await go(a, 'sled');
      const sky = async (ms) =>
        a.evaluate((time) => {
          window.__nest.setClock(time);
        }, ms);
      await sky(1200000);
      await pause(350);
      await snap('noon');
      await sky(350000);
      await pause(350);
      await snap('sunset');
      await sky(25000);
      await pause(350);
      await snap('night');
      const conditions = await a.evaluate(async () => {
        const { weatherAt } = await import('/src/game/range/climate.ts');
        return [...new Set(Array.from({ length: 1440 }, (_, i) => weatherAt(i * 1000).label))];
      });
      console.log(conditions);
      assert(
        conditions.includes('Northern lights') &&
          conditions.includes('Blizzard') &&
          conditions.includes('Sunset'),
      );
    } else if (mode === 'tour') {
      await snap('rail');
      await a.keyboard.press('Tab');
      await snap('map');
      await a.keyboard.press('Tab');
      for (const id of ['ice', 'fort', 'sled']) {
        await go(a, id);
        await snap(id);
      }
      await a.keyboard.press('f');
      await pause(1900);
      await snap('down');
      await wait(a, () => window.__nest.range.prompt === 'Ride again', 25000);
      await snap('finish');
    } else if (mode === 'ice') {
      await pause();
      await a.keyboard.press('f');
      await pause(550);
      await snap('casting');
      await wait(a, () => window.__nest.range.prompt === 'Hook!');
      await a.keyboard.press('f');
      for (let i = 0; i < 3; i++) {
        await pause(350);
        await a.keyboard.press('f');
      }
      await wait(a, () => !!window.__nest.range.records.fish);
      await snap('catch');
      await a.keyboard.press('c');
      await a.click('#snapCard');
      await a.waitForFunction(() =>
        document.querySelector('#openAlbum').textContent.includes('Saved'),
      );
      await a.click('#openAlbum');
      await a.click('.memory-grid button');
      await a.fill('.memory-detail input', 'The ice was singing');
      await a.getByText('Save', { exact: true }).click();
      await a.getByText('Porch', { exact: true }).click();
      await snap('album');
      await a.reload({ timeout: 45000 });
      await wait(a, () => window.__nest?.player[0] > 100, 45000);
      await a.keyboard.press('c');
      await a.click('#openAlbum');
      await a.getByText('★ The ice was singing').waitFor();
      await snap('saved');
    } else if (pair) {
      await pause(800);
      await a.click('#interactBtn');
      await wait(b, () => window.__nest.range.state.fighters.length === 2);
      await b.click('#interactBtn');
      await both((p) =>
        wait(p, () => window.__nest.range.state.fighters.filter((f) => !f.bot).length === 2),
      );
      await snap('battle');
      await shot(b, 'mobile');
      await b.click('#makeWall');
      await wait(a, () => window.__nest.range.state.walls.length > 0);
      await a.keyboard.press('f');
      await wait(b, () => window.__nest.range.state.walls[0]?.hp === 1);
      await pause(1300);
      await a.keyboard.press('f');
      await wait(a, () => !window.__nest.range.state.walls.length);
      await pause(1300);
      await a.keyboard.press('f');
      await wait(b, () => window.__nest.range.state.scores[0] === 1);
      console.log('paired battle passed');
      await both((p) => go(p, 'rail'));
      await pause();
      await pause(800);
      await both((p) => p.click('#interactBtn'));
      await both((p) => wait(p, () => window.__nest.range.state.riders.length === 2, 29000));
      await snap('aboard');
      await shot(b, 'passenger');
      const seats = (await state(a)).state.riders;
      assert.equal(seats[0].train, seats[1].train);
      assert.notEqual(seats[0].seat, seats[1].seat);
      await wait(a, () => window.__nest.player[0] > 153);
      await snap('moving');
      await pause(800);
      await both((p) => p.click('#interactBtn'));
      await wait(a, () => !window.__nest.range.state.riders.length, 26000);
      await snap('stop');
      assert(Math.abs((await a.evaluate(() => window.__nest.player[1])) - 71.4) < 0.2);
      console.log('shared rail passed');
    } else await snap(mode);
    assert.deepEqual(errors, []);
    console.log('PASS', mode);
  } catch (e) {
    console.error(e);
    for (const [i, p] of pages.entries())
      if (!p.isClosed()) {
        console.log(await p.evaluate(() => window.__nest?.player).catch(() => null));
        await shot(p, 'err-' + mode + i).catch(() => {});
      }
    process.exitCode = 1;
  } finally {
    server.kill();
    await browser?.close();
    fs.rmSync(db, { recursive: true, force: true });
  }
})();
