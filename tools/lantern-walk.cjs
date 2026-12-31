// Local guest walkthrough. Follow the opening lead on foot and exercise each landmark
// with the normal controls. Use the dev placement helper for longer crossings and ice.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.NEST_TEST_URL || 'http://127.0.0.1:5194/';
const phone = process.argv.includes('--phone');
const out = '.stageblock/walk' + (phone ? '-phone' : '');
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--ignore-gpu-blocklist'],
  });
  try {
    const p = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1152, height: 720 },
      hasTouch: phone,
      isMobile: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    await p.routeWebSocket(
      (ws) => ws.host === new URL(base).host,
      () => {},
    );
    const wait = (ms) => p.waitForTimeout(ms);
    const until = (f) => p.waitForFunction(f, null, { timeout: 12000 });
    const snap = async (name) => {
      console.log(
        name,
        await p.evaluate(() => [
          __nest.player,
          __nest.night.lead,
          __nest.interactLabel,
          document.querySelector('#lanternVoice').innerText,
          document.querySelector('#lanternVoice').hidden,
        ]),
      );
      await p.screenshot({ path: out + '/' + name + '.jpg', quality: 91 });
    };
    const place = async (x, z, angle = 0) => {
      await p.evaluate((args) => __nest.place(...args), [x, z, false, angle]);
      await wait(750);
    };
    const key = async (k = 'f') =>
      phone ? p.tap(k === 'f' ? '#interactBtn' : '#npcSpecialBtn') : p.keyboard.press(k);
    const hear = async (text) => {
      await p.waitForFunction(
        (t) => {
          const e = document.querySelector('#lanternVoice');
          return !e.hidden && e.innerText.includes(t);
        },
        text,
        { timeout: 10000 },
      );
      await wait(240);
    };
    try {
      await p.goto(base + '?server=http://127.0.0.1:32999');
      await p.click('#skipName');
      await p.waitForSelector('#hud:visible');
      const watchMenus = () =>
        p.evaluate(() => {
          window.openedMenu = false;
          new MutationObserver((events) => {
            if (events.some((e) => e.target.open)) window.openedMenu = true;
          }).observe(document.body, {
            subtree: true,
            attributes: true,
            attributeFilter: ['open'],
          });
        });
      await watchMenus();
      await p.evaluate(() => __nest.setClock(240000));
      await hear('Lantern Night');
      await snap('start');
      if (process.argv.includes('--wander')) {
        const alpha = () => p.evaluate(() => __nest.night.trailOpacity);
        assert.equal(await alpha(), 1);
        if (!phone) {
          await p.keyboard.down('a');
          await until(() => __nest.player[0] < -3.4);
          await p.keyboard.up('a');
        }
        await until(() => __nest.night.trailOpacity === 0);
        await snap('quiet');
        await place(0, -3.1);
        await wait(2000);
        assert.equal(await alpha(), 0);
        assert(await p.isHidden('#lanternVoice'));
        await place(6.45, -3.1, -0.44);
        await until(() => __nest.interactLabel === 'Dori');
        assert.equal(await alpha(), 0);
        if (phone) await p.tap('#npcWaveBtn');
        else await key();
        await hear('push');
        await place(2.2, -3.1);
        await until(() => __nest.night.trailOpacity === 1);
        await snap('resumed');
        assert.equal(await alpha(), 1);
        assert.equal(await p.evaluate(() => window.openedMenu), false);
        assert.deepEqual(errors, []);
        return;
      }
      if (process.argv.includes('--early')) {
        await place(3.7, 32.45, Math.PI);
        await hear('Three lanterns');
        await snap('early');
        await key();
        await until(() => __nest.taskMotion);
        await until(() => !__nest.taskMotion);
        await hear('stump');
        assert.equal(await p.evaluate(() => __nest.night.celebrated), false);
        await place(26, 29.35);
        await hear('stump');
        await key();
        await until(() => __nest.hearth.carried === 'chocolate');
        await place(28.05, 24);
        await until(() => __nest.interactLabel?.startsWith('Serve'));
        await key();
        await hear('glow');
        assert.equal(await p.evaluate(() => __nest.night.lead), null);
        assert.equal(await p.evaluate(() => __nest.night.trailOpacity), 0);
        await snap('camp-first');
        assert.equal(await p.evaluate(() => __nest.night.count), 1);
        assert.deepEqual(errors, []);
        return;
      }
      if (!phone) {
        await p.keyboard.down('d');
        await until(() => __nest.player[0] > 5.7);
        await p.keyboard.up('d');
      } else await place(6.45, -3.1, -0.44);
      await hear('push');
      await snap('dori');
      await until(() => __nest.interactLabel === 'Dori');
      await key('h');
      await until(() => __nest.night.memories.Dori && !__nest.interaction);
      await hear('pier');
      await snap('after');
      await place(10, 4, -1.2);
      await snap('approach');
      await place(14.65, 2.54, -1.4);
      await hear('six');
      await snap('pier');
      await key();
      await until(() => __nest.activity.skating);
      for (const [x, z] of [
        [19.84, 1.4],
        [21.7, -2.28],
        [25.34, -3.26],
        [29.18, -0.45],
        [27.14, 2.69],
        [23.06, 3.46],
      ])
        await place(x, z);
      await hear('bonfire');
      await snap('skated');
      await place(9, 9, Math.PI);
      await snap('fork');
      await place(14.1, 17, -1.52);
      await snap('bridge');
      await place(23, 23, Math.PI);
      await hear('stump');
      await snap('camp');
      await place(26, 29.35);
      await snap('mug');
      await key();
      await until(() => __nest.hearth.carried === 'chocolate');
      await place(28.05, 24);
      await until(() => __nest.interactLabel?.startsWith('Serve'));
      await key();
      await hear('Lookout');
      await snap('ready');
      assert.equal(await p.evaluate(() => window.openedMenu), false);
      await p.reload();
      await p.waitForSelector('#hud:visible');
      await watchMenus();
      await hear('Lookout');
      await snap('return');
      await place(0, 17, Math.PI);
      await snap('hill');
      await place(3.7, 32.45, Math.PI);
      await snap('bell');
      await until(() => __nest.interactLabel === 'Ring in Lantern Night');
      await key();
      await until(() => __nest.night.celebrated && __nest.night.flight > 0);
      assert(await p.isHidden('#lanternVoice'));
      assert.equal(await p.evaluate(() => window.openedMenu), false);
      assert.deepEqual(errors, []);
    } catch (e) {
      await snap('failed').catch(() => {});
      throw e;
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
