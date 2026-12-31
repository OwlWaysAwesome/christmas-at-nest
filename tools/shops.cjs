// Run against a local Vite dev server. All shop activity is offline.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

(async () => {
  const { cottages, cottageDoorPose } = await import('../src/game/layout.ts');
  const base = new URL(process.argv[2] || 'http://127.0.0.1:5173/');
  base.searchParams.set('server', 'http://127.0.0.1:32999');
  base.searchParams.set('place', 'village');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
  try {
    const p = await browser.newPage({ viewport: { width: 1250, height: 820 }, hasTouch: true });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const snap = async (name) => {
      if (!process.argv[3]) return;
      fs.mkdirSync(process.argv[3], { recursive: true });
      await p.waitForTimeout(650);
      await p.screenshot({ path: path.join(process.argv[3], name + '.jpg'), quality: 92 });
    };
    const press = () => p.keyboard.press('f');
    const check = (key, value) =>
      p.waitForFunction(([key, value]) => window.__nest.lane[key] === value, [key, value], {
        timeout: 30000,
      });
    const label = (text) =>
      p.waitForFunction((text) => window.__nest.interactLabel === text, text, { timeout: 6000 });
    const porch = async (h) => {
      const { porchX, porchZ, outYaw } = cottageDoorPose(h);
      await p.evaluate(
        ([x, z, yaw]) => window.__nest.place(x, z, false, yaw),
        [porchX, porchZ, outYaw],
      );
    };
    await p.goto(base.href);
    await p.click('#skipName');
    await p.waitForSelector('#hud:visible');
    await p.evaluate(() => window.__nest.setClock(28000));
    await p.waitForTimeout(1300);
    await snap('West-Lane');
    for (const [i, h] of cottages.entries()) {
      await porch(h);
      await label('Enter ' + h.name);
      if (i === 0) {
        await p.keyboard.down('w');
        await check('room', h.activity);
        await p.keyboard.up('w');
      } else await press();
      await check('room', h.activity);
      await snap(h.activity.replace(' ', '-'));
      if (i === 0) {
        await press();
        await check('dough', 'mixed');
        await press();
        await check('dough', 'baking');
        await p.waitForSelector('#interactBtn:disabled');

        await check('dough', 'ready');
        await press();
        await check('dough', 'empty');
        assert.equal(await p.evaluate(() => window.__nest.hearth.carried), 'cookies');
      } else if (i === 1) {
        await press();
        await check('mail', 'sorted');
        await press();
        await check('mail', 'stamped');
        await press();
        await check('letter', 'Billu');
        await p.touchscreen.tap(1094, 416);
        await check('wrapped', true);
        await press();
        await check('gift', true);
      } else {
        await p.touchscreen.tap(153, 424);
        await p.waitForFunction(() => window.__nest.lane.pet > 0);
        await p.touchscreen.tap(1095, 436);
        await check('carrots', true);
        await p.touchscreen.tap(625, 430);
        await check('following', true);
      }
      await p.keyboard.press(i === 1 ? 'n' : 'Escape');
      await label('Enter ' + h.name);
      const s = await p.evaluate(() => [window.__nest.lane.room, window.__nest.games]);
      assert.deepEqual(s, [undefined, null]);
      if (i === 1) {
        await p.evaluate(() => window.__nest.place(-3, -7.82));
        await p.waitForFunction(
          () => window.__nest.interactLabel === 'Give gift and letter to Billu',
          null,
          { timeout: 22000 },
        );
        await press();
        await check('delivered', 1);
        await check('gift', false);
        assert.match(await p.evaluate(() => window.__nest.night.memories.Chai), /Billu/);
      }
      console.log(h.activity, 'passed');
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await porch(cottages[0]);
    await label('Enter Bakery');
    await p.tap('#interactBtn');
    await check('room', 'Bakery');
    await snap('Bakery-phone');
    await p.tap('#mapBtn');
    await p.locator('[data-waypoint="village"]:visible').first().click();
    await p.waitForFunction(() => !window.__nest.lane.room);
    await p.setViewportSize({ width: 1250, height: 820 });
    await p.evaluate(() => window.__nest.place(-6.29, -9.13));
    await label('Deliver Santa’s gifts');
    await press();
    await p.waitForFunction(() => window.__nest.activity.delivery && !window.__nest.taskMotion);
    for (const [i, h] of cottages.entries()) {
      if (i === 1) {
        await p.click('#stopActivity');
        await p.reload();
        await p.waitForSelector('#hud:visible');
        assert.equal(await p.evaluate(() => window.__nest.activity.delivered), 1);
        await p.evaluate(() => window.__nest.place(-6.29, -9.13));
        await label('Resume Santa’s deliveries');
        await press();
        await p.waitForFunction(() => window.__nest.activity.delivery && !window.__nest.taskMotion);
      }
      await porch(h);
      await label('Leave a gift');
      await press();
      await p.waitForFunction(
        (n) => window.__nest.activity.delivered === n && !window.__nest.taskMotion,
        i + 1,
      );
    }
    assert.equal(await p.evaluate(() => window.__nest.activity.delivery), false);
    assert.deepEqual(errors, []);
    console.log('Phone entry, map travel and three gift deliveries passed.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
