// Run against the Vite development server. Read player coordinates from the
// development build, but drive the game only through browser input.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:5180/';
const out = '.world-check/dev/';
const fs = require('node:fs');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist'],
  });
  const errors = [];
  try {
    for (const phone of [false, true]) {
      const page = await browser.newPage({
        viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 800 },
        isMobile: phone,
        hasTouch: phone,
      });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      const snapshot = (name) => page.screenshot({ path: out + name + '.png' });
      const state = () => page.evaluate(() => window.__nest);
      const key = (k) => page.keyboard.press(k);
      if (phone) {
        await page.route('**/cast/*.glb', async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 550));
          await route.continue();
        });
      }
      await page.goto(url);
      if (phone) assert(await page.isVisible('#loading'));
      await page.waitForFunction(() => window.__worldTaste);
      await page.evaluate(() => window.__worldTaste.ready);
      await page.click('#skipName');
      await page.waitForTimeout(2260);
      if (phone) {
        await snapshot('mobile');
        const pad = await page.locator('#stick').boundingBox();
        const client = await page.context().newCDPSession(page);
        const touch = (type, dx = 0) =>
          client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints:
              type === 'touchEnd' ? [] : [{ x: pad.x + pad.width / 2 + dx, y: pad.y + pad.height / 2 }],
          });
        const before = await state();
        await touch('touchStart');
        await touch('touchMove', -47);
        await page.waitForTimeout(602);
        await touch('touchEnd');
        await page.waitForTimeout(350);
        const after = await state();
        assert(after.player[0] < before.player[0] - 1);
        await page.tap('#jump');
        await page.waitForTimeout(235);
        assert((await state()).height > 1.25);
        await snapshot('mobile-jump');
        await page.tap('#pause');
        await page.waitForSelector('#resume:visible');
        await page.tap('#resume');
        await page.tap('#visit');
        await page.waitForSelector('#rooms:visible');
        await page.tap('#switchFloor');
        await page.tap('#exit');
        await page.waitForSelector('#stick:visible');
        console.log('Touch stick, jump, pause and rooms passed.');
        await page.close();
        continue;
      }
      await snapshot('opening');
      await key('m');
      assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true');
      await key('m');
      await key('e');
      await page.waitForTimeout(490);
      await snapshot('hello');
      await key('Escape');
      assert(await page.isVisible('dialog'));
      await key('Escape');
      await page.waitForSelector('dialog', { state: 'hidden' });
      await page.keyboard.down('w');
      await page.waitForTimeout(243);
      await page.keyboard.up('w');
      await page.waitForTimeout(470);
      assert((await state()).player[1] < 5.18);
      const go = async (x, z) => {
        const start = Date.now(),
          held = new Set();
        while (Date.now() - start < 8000) {
          const {
            player: [px, pz],
            angle: a,
          } = await state();
          const dx = x - px,
            dz = z - pz,
            d = Math.hypot(dx, dz);
          if (d < 0.32) break;
          const sx = (dx * Math.cos(a) - dz * Math.sin(a)) / d,
            sz = (dz * Math.cos(a) + dx * Math.sin(a)) / d;
          const keys = { w: sz < -0.39, s: sz > 0.39, a: sx < -0.39, d: sx > 0.39, Shift: d > 1.4 };
          for (const [k, active] of Object.entries(keys)) {
            if (active !== held.has(k)) {
              if (active) {
                await page.keyboard.down(k);
                held.add(k);
              } else {
                await page.keyboard.up(k);
                held.delete(k);
              }
            }
          }
          await page.waitForTimeout(44);
        }
        for (const k of held) await page.keyboard.up(k);
        await page.waitForTimeout(164);
      };
      for (const [i, point] of [
        [-2.65, 3.22],
        [-5.21, 6.23],
        [1.2, 7.62],
        [6.65, 5.27],
        [2.45, 1.02],
      ].entries()) {
        await go(...point);
        console.log(i + 1, await state());
        await snapshot('gift' + (i + 1));
        assert.equal(await page.textContent('#score'), String(i + 1));
      }
      await page.waitForSelector('dialog[open]');
      assert.equal(await page.textContent('#title'), 'Merry Christmas!');
      await snapshot('win');
      await page.click('#restart');
      assert.equal(await page.textContent('#score'), '0');
      await page.click('#visit');
      await page.waitForTimeout(1350);
      await snapshot('indoors');
      await page.click('#switchFloor');
      await page.waitForTimeout(1330);
      await snapshot('upstairs');
      await key('i');
      await page.waitForSelector('#stick:visible');
      console.log('Keys, sound, five gifts, celebration, replay and cottage passed.');
      await page.waitForTimeout(1200);
      const origin = (await state()).player;
      await page.evaluate(() => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
        window.pad = { connected: true, mapping: 'standard', axes: [0.77, 0, 0, 0], buttons };
        Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
      });
      await page.waitForTimeout(450);
      assert((await state()).player[0] > origin[0] + 0.3);
      await page.evaluate(() => {
        window.pad.axes[0] = 0;
        window.pad.buttons[0].pressed = true;
      });
      await page.waitForTimeout(280);
      assert((await state()).height > 1.35);
      await page.evaluate(() => {
        window.pad.buttons[0].pressed = false;
        window.pad.buttons[9].pressed = true;
      });
      await page.waitForSelector('dialog[open]');
      console.log('Simulated gamepad move, jump and pause passed.');

      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
