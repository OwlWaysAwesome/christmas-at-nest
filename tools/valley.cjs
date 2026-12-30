const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');

(async () => {
  const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist'],
  });
  const mobile = process.argv.includes('mobile');
  const out = '.stageblock/valley/' + (mobile ? 'phone' : 'desktop');
  const errors = [];
  try {
    const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
    assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
    const p = await b.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 820 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    });
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/api/auth/claim', (r) => r.fulfill({ status: 503, json: { ok: false } }));
    await p.routeWebSocket(
      (ws) => ws.host === url.host,
      () => {},
    );
    await p.goto(url.href);
    const hit = (s) => (mobile ? p.tap(s, { timeout: 5000 }) : p.click(s, { timeout: 5000 }));
    const state = () => p.evaluate(() => window.__nest.fair);
    const until = (fn) => p.waitForFunction(fn, null, { timeout: 25000 });
    const shot = async (name) => {
      await p.waitForTimeout(450);
      await p.screenshot({ path: out + '-' + name + '.jpg', quality: 91 });
    };
    await p.click('#skipName', { timeout: 40000 });
    await p.waitForSelector('#hud:visible');
    const visit = async (id) => {
      await hit('#mapBtn');
      await p.locator('.atlas img').evaluate((img) => img.decode());
      if (id === 'market') {
        assert.equal(await p.locator('.atlas .pin:visible').count(), 12);
        await shot('map');
      }
      await hit((mobile ? 'nav ' : '.atlas ') + '[data-waypoint="' + id + '"]');
      await until(() => window.__nest.interactLabel?.startsWith('Play '));
      if (mobile) await hit('#interactBtn');
      else await p.keyboard.press('f');
      assert.equal((await state()).game, id);
      await hit('#fairStart');
    };
    const choose = (i) =>
      mobile
        ? hit('#fairKeys button:nth-child(' + (i + 1) + ')')
        : p.keyboard.press('Digit' + (i + 1));
    const leave = async () => {
      assert.equal((await state()).phase, 'done');
      console.log((await state()).game, 'score', (await state()).score);
      await hit('#fairStart');
      assert.notEqual((await state()).phase, 'done');
      if (mobile) await hit('#fairClose');
      else await p.keyboard.press('Escape');
      assert.equal(await state(), null);
    };
    await visit('market');
    await shot('parcel');
    for (let i = 0; i < 5; i++) await choose((await state()).order);
    assert.equal((await state()).score, 5);
    for (let i = 0; i < 6 && (await state()).phase !== 'done'; i++)
      await choose(((await state()).order + 1) % 3);
    await until(() => window.__nest.fair.phase === 'done');
    await leave();
    await visit('curling');
    await shot('curling');
    for (let i = 0; i < 3; i++) {
      await until(() => window.__nest.fair.phase === 'play');
      const aim = [0, -50, 60][i];
      if (mobile) {
        const rect = await p.locator('#fairSlider').boundingBox();
        await p.touchscreen.tap(
          rect.x + (rect.width * (aim + 100)) / 200,
          rect.y + rect.height / 2,
        );
      } else
        for (let j = 0; j < Math.abs(aim / 5); j++)
          await p.keyboard.press(aim > 0 ? 'ArrowRight' : 'ArrowLeft');
      await until(() => Math.abs(window.__nest.fair.power - 0.56) < 0.051);
      if (mobile) await hit('#fairRelease');
      else await p.keyboard.press('f');
      await until(() => window.__nest.fair.phase === 'slide');
    }
    await until(() => window.__nest.fair.phase === 'done');
    assert.ok((await state()).score > 0);
    await leave();
    await visit('bells');
    await shot('bells');
    for (let i = 0; i < 5; i++) {
      await until(() => window.__nest.fair.phase === 'play');
      const pattern = (await state()).sequence;
      for (const note of pattern) await choose(note);
    }
    assert.equal((await state()).score, 5);
    await leave();
    await p.reload();
    await until(() => window.__nest?.builds);
    await visit('bells');
    assert.equal((await state()).best, 5);
    await until(() => window.__nest.fair.phase === 'play');
    await choose(((await state()).sequence[0] + 1) % 3);
    await leave();
    assert.deepEqual(errors, []);
    console.log('All activities, replay, exit and saved best passed');
  } finally {
    await b.close();
  }
})();
