// Local, disposable browser profile. Use the same placement helper as the winter walkthrough.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.NEST_TEST_URL || 'http://127.0.0.1:5194/';
const mobile = process.argv.includes('--phone');
const reduce = mobile && !process.argv.includes('--motion');
const out = '.stageblock/lantern' + (mobile ? (reduce ? '-phone' : '-motion') : '');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1152, height: 720 },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: reduce ? 'reduce' : 'no-preference',
  });
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e);
  });
  const state = () => p.evaluate(() => window.__nest);
  const snap = async (name) => {
    const s = await state();
    console.log(name, s.interactLabel, s.night, s.renderer.drawCalls, s.renderer.avgFps);
    await p.screenshot({ path: out + '/' + name + '.jpg', quality: 91 });
  };
  const wait = (t) => p.waitForTimeout(t);
  const check = (fn) => p.waitForFunction(fn, null, { timeout: 12000 });
  const key = (k = 'f') =>
    mobile
      ? p.tap({ f: '#interactBtn', q: '#questJournalBtn', h: '#npcSpecialBtn', Tab: '#mapBtn' }[k])
      : p.keyboard.press(k);
  const place = async (...args) => {
    await p.evaluate((a) => window.__nest.place(...a), args);
    await wait(420);
  };
  try {
    await p.routeWebSocket(
      (ws) => ws.host === new URL(base).host,
      () => {},
    );
    await p.goto(base + '?server=http://127.0.0.1:32999');
    await p.click('#skipName');
    await p.waitForSelector('#hud:visible');
    await p.evaluate(() => window.__nest.setClock(240000));
    await wait(900);
    await key('Tab');
    await snap('map');
    await p.click('#mapNight');
    await snap('friends');
    await p.click('.night-entry');
    await wait(500);
    await check(() => window.__nest.interactLabel === 'Dori');
    await snap('swing');
    await key('h');
    await check(() => window.__nest.night.memories.Dori);
    await check(() => !window.__nest.interaction);
    await key('q');
    await p.click('button.night-entry');
    await check(() => window.__nest.interactLabel === 'Take hot cocoa');
    await snap('camp');
    await key();
    await check(() => window.__nest.hearth.carried === 'chocolate');
    await place(23, 23);
    await check(() => window.__nest.interactLabel?.startsWith('Serve'));
    await key();
    await check(() => window.__nest.night.memories.Chai);
    await place(2.3, -16.15, true);
    await snap('loft');
    await key();
    await check(() => window.__nest.activity.delivery && !window.__nest.taskMotion);
    await key('q');
    await p.click('button.night-entry');
    await check(() => window.__nest.interactLabel === 'Skate the star trail');
    await snap('pier');
    await key();
    await check(() => window.__nest.activity.skating);
    for (const point of [
      [19.84, 1.4],
      [21.7, -2.28],
      [25.34, -3.26],
      [29.18, -0.45],
      [27.14, 2.69],
      [23.06, 3.46],
    ])
      await place(...point);
    await check(() => window.__nest.night.ready);
    assert((await state()).activity.delivery);
    assert(await p.isHidden('#activity'));
    await key('q');
    await snap('ready');
    await p.getByRole('button', { name: 'Visit the Lookout' }).click();
    await wait(600);
    await snap('lookout');
    await check(() => window.__nest.interactLabel === 'Ring in Lantern Night');
    await snap('bell');
    await key();
    await check(() => window.__nest.night.celebrated);
    await check(() => window.__nest.night.flight > 2);
    await snap('rise');
    await check(() => window.__nest.santa.festival && window.__nest.santa.elapsed > 2.55);
    await snap('flight');
    await check(() => window.__nest.night.flight < 0);
    await p.reload();
    await p.waitForSelector('#hud:visible');
    await key('q');
    await snap('return');
    assert((await state()).night.celebrated);
    await p.getByRole('button', { name: 'Visit the Lookout' }).click();
    await check(() => window.__nest.interactLabel === 'Ring in Lantern Night');
    await key();
    await check(() => window.__nest.night.flight > 0);
    await key('Tab');
    await p.locator('[data-waypoint="village"]:visible').first().click();
    await check(() => window.__nest.night.flight < 0);
    assert((await state()).night.celebrated);
    assert.deepEqual(errors, []);
  } catch (e) {
    await snap('failed').catch(() => {});
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
