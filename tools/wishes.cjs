// Run alongside Vite. Both players and all test wishes use a disposable local server.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const out = '.stageblock/wishes';
fs.mkdirSync(out, { recursive: true });
const base = process.env.NEST_TEST_URL || 'http://127.0.0.1:5194/';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const port = String(4100 + (process.pid % 900));
const db = fs.mkdtempSync(out + '/db-');
const file = db + '/nest-state.json';
const original = [
  {
    id: 'early',
    slot: 0,
    text: 'May the garden bloom again.',
    color: '#ffaabe',
    createdAt: '2025-12-24T00:00:00Z',
  },
  {
    id: 'newer',
    slot: 1,
    text: 'A warm home for every little bird.',
    recipient: 'Dori',
    color: '#88eeff',
    createdAt: '2026-12-24T00:00:00Z',
  },
];
const privateKey = 'nest_christmas_local_wishes_v1';
const local = [{ ...original[1], id: 'local-88', text: 'Let us meet by the old bridge again.' }];
fs.writeFileSync(
  file,
  JSON.stringify({ wishes: original, wishedHashes: ['existing-1', 'existing-2'] }),
);
const state = () => JSON.parse(fs.readFileSync(file));
function start() {
  return spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, NEST_BIND: '127.0.0.1', PORT: port, DATA_DIR: db },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
let server = start();
const url = base + '?place=wishing&server=http://127.0.0.1:' + port;
const errors = [];
const snap = (p, name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 88 });
async function open(p) {
  await p.keyboard.press('Escape');
  await p.click('#wishBtn', { timeout: 6000 });
  await p.waitForSelector('#wishModal:visible');
}
async function join(browser, phone) {
  const p = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1120, height: 700 },
    isMobile: phone,
    hasTouch: phone,
    timezoneId: 'Asia/Kolkata',
  });
  p.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) {
      console.error(m.text().slice(0, 600));
      errors.push(m.text().slice(0, 200));
    }
  });
  await p.routeWebSocket(
    (ws) => ws.host === new URL(base).host,
    () => {},
  );
  await p.clock.setFixedTime(new Date('2026-12-31T19:00:00+05:30'));
  if (phone)
    await p.addInitScript(
      ([key, list]) => localStorage.setItem(key, JSON.stringify(list)),
      [privateKey, local],
    );
  await p.goto(url);
  await p.click('#skipName');
  await p.waitForFunction(() => window.__nest?.wishes === 2);
  return p;
}
(async () => {
  let browser;
  try {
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
    if (process.argv.includes('--portraits')) {
      const page = await join(browser, process.argv.includes('--phone'));
      for (const [name, x, z] of [
        ['lemon', -29.1, 25.65],
        ['owl', -18.67, 26.04],
        ['maples', -5.62, -9.98],
        ['red', -8.54, 11.52],
        ['dori', 10.78, -2.41],
        ['scar', -15.32, -4.88],
      ]) {
        await page.evaluate(([x, z]) => window.__nest.place(x, z + 0.68), [x, z]);
        await page.waitForFunction(
          () => window.__nest.interactLabel === 'Look at photograph',
          null,
          { timeout: 3500 },
        );
        await page.click('#interactBtn');
        await page.waitForSelector('#photoModal[open]');
        const image = page.locator('#photoViewerImg');
        assert((await image.getAttribute('src')).endsWith('/memory-' + name + '.webp'));
        await image.evaluate((i) => i.decode());
        await snap(page, name);
        await page.click('#savePrint');
        await page.waitForFunction(
          () => document.querySelector('#savePrint').textContent === 'View Memories',
        );
        await page.click('#closePhoto');
        console.log('Found and saved', name);
      }
      await page.reload();
      await page.waitForSelector('#hud:visible');
      await page.evaluate(() => document.querySelector('#memoriesBtn').click());
      await page.waitForSelector('#villageMemories[open]');
      assert.equal(await page.locator('#albumPages img').count(), 6);
      await snap(page, 'album');
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes('--show')) {
      const mobile = process.argv.includes('--phone');
      const page = await join(browser, mobile);
      const capture = (name) => snap(page, (mobile ? 'phone-' : 'wide-') + name);
      await open(page);
      await page.click('#newYear');
      await page.waitForTimeout(850);
      await capture('bench');
      console.log(
        'arrival',
        await page.evaluate(() => [
          window.__nest.interactLabel,
          window.__nest.player,
          window.__nest.fireworks,
        ]),
      );
      if (mobile) await page.tap('#interactBtn');
      else await page.keyboard.press('f');
      await page.waitForFunction(() => window.__nest.watching, null, { timeout: 3500 });
      await page.evaluate(() => {
        window.framesSeen = 0;
        function sample() {
          if (window.__nest.watching) {
            window.framesSeen++;
            requestAnimationFrame(sample);
          }
        }
        requestAnimationFrame(sample);
      });
      for (const at of [1.9, 3.25, 4.25, 4.9, 6.95, 9.8, 13.3, 15.9, 17.8, 19.55, 21.97, 24.2]) {
        await page.waitForFunction((n) => window.__nest.fireworks >= n, at, { timeout: 6000 });
        await capture(String(Math.round(at)));
        console.log(
          at,
          await page.evaluate(() => [
            window.__nest.fireworks,
            window.__nest.watching,
            window.framesSeen,
          ]),
        );
      }
      await page.waitForFunction(() => window.__nest.fireworks < 0);
      await capture('end');
      assert.deepEqual(errors, []);
      return;
    }
    const a = await join(browser, false);
    await a.waitForTimeout(2200);
    await snap(a, 'tree');
    const [x, y] = await a.evaluate(() => window.__nest.wishStar('early'));
    await a.mouse.click((1 + x) * 560, (1 - y) * 350);
    await a.waitForSelector('#wishModal:visible', { timeout: 3500 });
    assert((await a.locator('#wishList article').first().innerText()).includes(original[0].text));
    await a.click('#closeWish');
    console.log('Clicking a star opens its own wish first');
    await a.keyboard.press('f');
    await a.waitForSelector('#wishModal:visible', { timeout: 4000 });
    await a.waitForSelector('#wishList article:visible');
    assert((await a.innerText('#wishList')).includes(original[0].text));
    await snap(a, 'reader');
    console.log('Old and addressed wishes readable before writing');
    const b = await join(browser, true);
    await b.tap('#interactBtn');
    await b.waitForSelector('#wishModal:visible');
    await snap(b, 'mobile');
    assert.equal(await b.locator('#wishList article').count(), 3);
    assert.equal(state().wishes.length, 2);
    await b.click('#wishList button');
    assert.equal(await b.inputValue('#wishInput'), local[0].text);
    await b.route('**/api/wishes', (r) =>
      r.request().method() === 'POST' ? r.abort() : r.continue(),
    );
    await b.click('#wishSubmit');
    await b.waitForSelector('#wishError:visible');
    assert.equal(await b.inputValue('#wishInput'), local[0].text);
    assert.equal(state().wishes.length, 2);
    await b.unroute('**/api/wishes');
    console.log('Failed send kept draft, no new private wish');
    await a.route('**/api/wishes', (r) => r.abort());
    await a.click('#closeWish');
    await open(a);
    await a.waitForSelector('#retryWishes:visible');
    assert.equal(await a.locator('#wishList article').count(), 2);
    await a.unroute('**/api/wishes');
    let release;
    const sent = new Promise((res) => {
      release = res;
    });
    await a.route('**/api/wishes', async (r) => {
      await sent;
      await r.fulfill({ json: { ok: true, wishes: original } });
    });
    await a.click('#retryWishes');
    await b.click('#wishSubmit');
    await b.waitForSelector('#wishModal', { state: 'hidden' });
    await a.waitForFunction(() => window.__nest.wishes === 3);
    release();
    await a.waitForTimeout(350);
    assert.equal(await a.locator('#wishList article').count(), 3);
    assert((await a.innerText('#wishList')).includes(local[0].text));
    await a.unroute('**/api/wishes');
    assert.deepEqual(state().wishes.slice(0, 2), original);
    assert.deepEqual(state().wishedHashes.slice(0, 2), ['existing-1', 'existing-2']);
    assert.deepEqual(
      await b.evaluate((k) => JSON.parse(localStorage.getItem(k)), privateKey),
      local,
    );
    console.log('Live delivery survived failed and stale GET, original records intact');
    await open(b);
    await b.waitForSelector('#wishDoneNote:visible');
    assert.equal(await b.locator('#wishList article').count(), 3);
    await b.click('#newYear');
    await b.waitForFunction(() => window.__nest.interactLabel === 'Sit for fireworks');
    assert.equal(await b.evaluate(() => window.__nest.fireworks), -1);
    await b.tap('#interactBtn');
    await b.waitForFunction(() => window.__nest.watching);
    await a.waitForFunction(() => window.__nest.fireworks >= 0, null, { timeout: 4000 });
    assert(!(await a.evaluate(() => window.__nest.watching)));
    await a.click('#newYear');
    await a.waitForFunction(() => window.__nest.interactLabel === 'Sit for fireworks', null, {
      timeout: 3000,
    });
    await a.keyboard.press('f');
    await a.waitForFunction(() => window.__nest.watching, null, { timeout: 3000 });
    assert.notEqual(
      await a.evaluate(() => window.__nest.seat),
      await b.evaluate(() => window.__nest.seat),
    );
    console.log('Bench starts the show for both visitors and only takes a seated camera');
    await a.waitForFunction(() => window.__nest.fireworks > 4.1);
    await snap(a, 'second-seat');
    await a.keyboard.down('w');
    await a.waitForFunction(() => !window.__nest.watching);
    await a.keyboard.up('w');
    assert(await b.evaluate(() => window.__nest.watching));
    // Rejoin after the first launch from far beyond the Lookout. The current show
    // should resume without a fresh seat event, even with the camera left alone.
    await a.goto(url.replace('place=wishing', 'place=market'));
    await a.waitForFunction(() => window.__nest?.fireworks > 3, null, { timeout: 11000 });
    assert(!(await a.evaluate(() => window.__nest.watching)));
    const times = await Promise.all([a, b].map((p) => p.evaluate(() => window.__nest.fireworks)));
    console.log('Rejoined in sync', times);
    assert(Math.abs(times[0] - times[1]) < 0.6);
    await b.waitForFunction(() => window.__nest.fireworks > 21.9);
    await snap(b, 'sky-phone');
    await b.tap('#interactBtn');
    await b.waitForFunction(() => !window.__nest.watching && window.__nest.seat < 0);
    await b.close();
    await a.waitForFunction(() => window.__nest.fireworks < 0);
    console.log('Walking and tapping Stand up both release the camera');
    await a.close();
    const exited = new Promise((res) => server.once('exit', res));
    server.kill();
    await exited;
    server = start();
    const c = await browser.newPage({
      reducedMotion: 'reduce',
      viewport: { width: 1050, height: 700 },
    });
    c.on('pageerror', (e) => errors.push(e.message));
    await c.clock.setFixedTime(new Date('2027-01-01T12:00:00'));
    await c.route('**/api/auth/claim', (r) => r.abort());
    await c.goto(url);
    await c.click('#skipName');
    await c.waitForFunction(() => window.__nest?.wishes === 3);
    await open(c);
    assert((await c.innerText('#wishList')).includes(local[0].text));
    await c.click('#newYear');
    await c.waitForFunction(() => window.__nest.interactLabel === 'Sit for fireworks');
    await c.keyboard.press('f');
    await c.waitForFunction(() => window.__nest.watching);
    await snap(c, 'still');
    await c.keyboard.press('Space');
    await c.waitForFunction(() => !window.__nest.watching && window.__nest.seat < 0);
    assert(await c.evaluate(() => window.__nest.fireworks >= 0));

    await c.clock.setFixedTime(new Date('2027-01-02T12:00:00'));
    await open(c);
    assert(!(await c.isVisible('#newYear')));
    await c.selectOption('#wishRecipient', 'Myself');
    const draft = 'More nights by the fire.';
    await c.fill('#wishInput', draft);
    await c.click('#wishSubmit');
    await c.waitForSelector('#wishError:visible');
    assert.equal(await c.evaluate((k) => localStorage.getItem(k), privateKey), null);
    assert.equal(await c.inputValue('#wishInput'), draft);
    await c.unroute('**/api/auth/claim');
    await c.click('#wishSubmit');
    await c.waitForSelector('#wishModal', { state: 'hidden' });
    assert.equal(state().wishes.length, 4);
    assert.equal(state().wishes.at(-1).text, draft);
    assert.deepEqual(state().wishes.slice(0, 2), original);
    console.log('Offline submission recovered and reached server once');
    assert.deepEqual(errors, []);
    console.log('Restart, public reads without claim, reduced motion and end of holiday passed');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
