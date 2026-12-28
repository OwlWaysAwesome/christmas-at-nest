// Run with the Vite development server. Both visitors and all saves are disposable.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { chromium } = require('playwright-core');
const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
assert(['127.0.0.1', 'localhost'].includes(url.hostname));
const port = '3077';
url.searchParams.set('server', 'http://127.0.0.1:' + port);
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: {
    ...process.env,
    NEST_BIND: '127.0.0.1',
    PORT: port,
    DATA_DIR: mkdtempSync(join(tmpdir(), 'nest-social-')),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
const errors = [];
async function visitor(name, mobile) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1080, height: 720 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await p.routeWebSocket(
    (ws) => ws.host === url.host,
    () => {},
  );
  await p.goto(url.href);
  await p.fill('#playerName', name);
  await p.click('#saveName');
  await p.waitForSelector('.dot.live', { state: 'attached' });
  return p;
}
(async () => {
  try {
    await new Promise((resolve, reject) => {
      server.stdout.on('data', (chunk) => {
        if (String(chunk).includes('running on port')) resolve();
      });
      server.on('exit', () => reject(Error('Test server exited')));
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
    const a = await visitor('Maya', false),
      b = await visitor('Jo', true);
    await a.waitForFunction(() => window.__nest.peers.length === 1);
    await b.tap('#chatToggle');
    await b.fill('#chatLine', 'Hoot! <Hello>');
    await b.keyboard.press('Enter');
    await a.waitForFunction(() => window.__nest.peers[0].speech === 'Hoot! Hello');
    await b.waitForFunction(() => window.__nest.speech === 'Hoot! Hello');
    await a.keyboard.press('x');
    await a.waitForFunction(() => window.__nest.mischief.mischief === 1);
    await b.waitForFunction(() => window.__nest.peers[0].mischief === 1);
    await a.keyboard.press('e');
    await a.waitForFunction(() => window.__nest.mischief.mischief === 0);
    await a.keyboard.press('Tab');
    await a.waitForSelector('.walker:not(.self)');
    assert.equal(await a.locator('.walker').count(), 2);
    const pin = () => a.locator('.walker:not(.self)').evaluate((e) => e.style.left + e.style.top);
    const before = await pin();
    await b.keyboard.down('d');
    await b.waitForFunction(() => window.__nest.player[0] > 5);
    await b.keyboard.up('d');
    await a.waitForFunction((pos) => {
      const e = document.querySelector('.walker:not(.self)');
      return e.style.left + e.style.top !== pos;
    }, before);
    await a.click('.walker:not(.self)');
    await a.click('#findFriend button:nth-of-type(2)');
    await a.waitForSelector('#routeHint:visible');
    await a.waitForFunction(() => !window.__nest.peers[0].speech && !window.__nest.speech);
    await a.keyboard.press('Tab');
    await a.click('#mapFriends button');
    await a.click('#findFriend button:first-of-type');
    await a.waitForFunction(() => {
      const {
        player,
        peers: [friend],
      } = window.__nest;
      return Math.abs(Math.hypot(player[0] - friend.x, player[1] - friend.z) - 4) < 0.2;
    });
    await a.keyboard.press('i');
    await a.waitForFunction(() => window.__nest.inside);
    await a.waitForSelector('#eyeView:visible');
    await a.keyboard.press('v');
    await a.waitForFunction(() => window.__nest.first);
    await a.mouse.move(540, 440);
    await a.mouse.wheel(0, 1800);
    await a.waitForFunction(() => !window.__nest.first);
    await a.keyboard.press('c');
    const file = a.waitForEvent('download');
    await a.click('#snapCard');
    assert.match((await file).suggestedFilename(), /2026\.png$/);
    assert.deepEqual(errors, []);
    console.log('PASS mobile chat, bonk, wave, live map, compass, travel, lodge view and postcard');
  } finally {
    if (errors.length) console.error(errors);
    await browser?.close();
    server.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
