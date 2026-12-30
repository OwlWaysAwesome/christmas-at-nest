const { chromium } = require('playwright-core');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const out = '.stageblock/nest-winter';
fs.mkdirSync(out, { recursive: true });
const base = process.env.NEST_TEST_URL || 'http://127.0.0.1:5194/';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const port = String(3200 + (process.pid % 900));
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: {
    ...process.env,
    NEST_BIND: '127.0.0.1',
    PORT: port,
    DATA_DIR: fs.mkdtempSync(out + '/db-'),
  },
  stdio: ['ignore', 'ignore', 'inherit'],
});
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
    const mobile = process.argv.includes('--phone');
    const p = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1120, height: 700 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    p.on('console', (m) => {
      if (m.type() === 'error') {
        console.log(m.text().slice(0, 900));
        errors.push(m.text());
      }
    });
    await p.routeWebSocket(
      (ws) => ws.host === new URL(base).host,
      () => {},
    );
    await p.goto(base + '?server=http://127.0.0.1:' + port);
    await p.click('#skipName');
    await p.waitForSelector('#hud:visible');
    const wait = (ms) => p.waitForTimeout(ms);
    const place = async (...args) => {
      await p.evaluate((v) => window.__nest.place(...v), args);
      await wait(580);
    };
    const key = async (k = 'f') => {
      if (mobile && (k === 'f' || k === 'n'))
        await p.tap(k === 'f' ? '#interactBtn' : '#alternateAction');
      else await p.keyboard.press(k);
      await wait(160);
    };
    const snap = async (name) => {
      await wait(270);
      console.log(
        name,
        await p.evaluate(() => {
          let s = window.__nest;
          return [
            s.interactLabel,
            s.hearth.stage,
            s.hearth.seat,
            s.secrets.clock,
            s.nap,
            s.tracks,
            s.falling,
            s.activity.step,
          ];
        }),
      );
      await p.screenshot({
        path: out + '/' + name + (mobile ? '-phone' : '') + '.jpg',
        quality: 88,
      });
    };
    await wait(900);
    const check = async (fn) => p.waitForFunction(fn, null, { timeout: 40000 });
    const clock = async (n) => p.evaluate((n) => window.__nest.setClock(n * 1000), n);
    if (process.argv.includes('--friends')) {
      const b = await browser.newPage({ viewport: { width: 750, height: 560 } });
      b.on('pageerror', (e) => errors.push(e.message));
      await b.routeWebSocket(
        (ws) => ws.host === new URL(base).host,
        () => {},
      );
      await b.goto(p.url());
      await b.click('#skipName');
      await b.waitForSelector('#hud:visible');
      await check(() => window.__nest.online === 2);
      await b.evaluate(() => window.__nest.place(-4.62, 1.48));
      await place(-5.29, 2.67);
      await wait(500);
      await key('n');
      await b.waitForFunction(() => window.__nest.falling > 0);
      await b.waitForFunction(() => document.querySelector('#toast').innerText.includes('collar'));
      await place(0.14, -21.3, true);
      await key('n');
      await check(() => window.__nest.hearth.stage === 'ready');
      await key();
      await check(() => window.__nest.hearth.carried === 'chocolate');
      await place(-4.1, 2.51);
      await check(() => window.__nest.interactLabel?.startsWith('Serve '));
      await wait(420);
      await key();
      await b.waitForFunction(() => window.__nest.cocoa);
      await snap('shared');
      assert.deepEqual(errors, []);
      console.log('Passed shared tree shake and hot chocolate');
      return;
    }
    if (process.argv.includes('--magic')) {
      await clock(1);
      await place(2.7, -8.35);
      await snap('stranger');
      await check(() => window.__nest.secrets.visitor);
      await key();
      await check(() => window.__nest.secrets.lit > 0);
      await clock(24);
      await check(() => !window.__nest.secrets.visitor);
      await place(-11.6, -7.2);
      await key();
      await p.waitForSelector('#photoModal[open]');
      await snap('photo');
      await p.click('#savePrint');
      await check(() => document.querySelector('#savePrint').textContent === 'View Memories');
      await p.click('#savePrint');
      await p.waitForSelector('#villageMemories[open]');
      await snap('album');
      assert(
        await p
          .locator('#albumPages button')
          .first()
          .evaluate((button) => button.clientHeight >= button.querySelector('img').clientHeight),
      );
      await key('Escape');
      for (const [x, z, name] of [
        [29.54, 28.48, 'grandpa'],
        [-24.21, -4.26, 'kitten'],
      ]) {
        await place(x, z);
        await key();
        await p.waitForSelector('#photoModal[open]');
        assert((await p.getAttribute('#photoViewerImg', 'src')).includes(name));
        await snap(name);
        await key('Escape');
      }
      await clock(461);
      await place(-6.83, 29.55, false, 2.64);
      await snap('hart');
      await check(() => window.__nest.secrets.guiding);
      for (const [x, z] of [
        [-6, 38],
        [-9, 41],
        [-13, 42],
        [-17, 44],
      ]) {
        await p.waitForFunction(
          ([x, z]) => {
            const d = window.__nest.secrets.deer;
            return d && Math.hypot(d[0] - x, d[2] - z) < 3.35;
          },
          [x, z],
        );
        await place(x, z, false, 2.43);
      }
      await check(() => window.__nest.secrets.arrived);
      await place(-16.4, 45.7, false, 2.07);
      await snap('drift');
      await check(() => window.__nest.interactLabel === 'Dig the fawn out');
      await key();
      await check(() => window.__nest.secrets.rescued && window.__nest.secrets.bloom > 2.3);
      assert.equal(await p.isVisible('#photoModal'), false);
      await snap('glade');
      if (process.argv.includes('--reload')) {
        await p.reload();
        await p.waitForSelector('#hud:visible,#skipName:visible');
        if (await p.isVisible('#skipName')) await p.click('#skipName');
        await p.waitForSelector('#hud:visible');
        await check(() => window.__nest.secrets.rescued && window.__nest.secrets.unlocked);
        await p.evaluate(() => document.querySelector('#memoriesBtn').click());
        await p.waitForSelector('#villageMemories[open]');
        assert.equal(await p.locator('#albumPages img').count(), 1);
        await p.locator('#albumPages button').first().click();
        const story = p.locator('#albumPages .print-story');
        assert(await story.evaluate((el) => el.clientWidth >= el.scrollWidth && el.textContent.length > 20));
        await snap('saved-photo');
        assert.deepEqual(errors, []);
        console.log('Passed mobile album and rescue persistence');
        return;
      }
      await clock(120);
      await place(-5.7, -17, true, 1.38);
      await snap('sleeper');
      await check(() => window.__nest.nap);
      await place(-1.06, -19.59, true, 2.33);
      await key();
      await check(() => window.__nest.workshop.trainTime > 0);
      await snap('model');
      await place(-24, 28);
      await snap('wishing');
      await key();
      if (!(await p.isVisible('#wishModal'))) {
        await key('Escape');
        await p.click('#wishBtn');
      }
      await p.selectOption('#wishRecipient', 'Myself');
      await p.fill('#wishInput', 'A little more snow');
      await p.click('#wishSubmit');
      await check(() => window.__nest.decorations === 6);
      await check(() => window.__nest.wishAge >= 5.36);
      await snap('stars');
      await check(() => !window.__nest.ceremony);
      await place(-9.52, -7.44);
      for (let i = 1; i <= 3; i++) {
        await key();
        await p.waitForFunction(
          (i) => window.__nest.activity.step === i && !window.__nest.taskMotion,
          i,
        );
      }
      await snap('snowman');
      await place(25, 24);
      await check(() => window.__nest.snowman.x !== -10.17);
      assert.deepEqual(errors, []);
      console.log('Passed midnight, photographs, deer, train, sleeper, shooting stars and snowman');
      return;
    }

    await clock(70);
    await place(-4.36, -19.38, true);
    await snap('shelf');
    await key();
    await wait(700);
    await snap('passage');
    await check(() => window.__nest.hearth.passage);
    await p.keyboard.down('w');
    await check(() => window.__nest.player[1] < -21.34);
    await p.keyboard.up('w');
    await place(-5.22, -21.92, true);
    await snap('bedroom');
    await key();
    await key();
    await wait(700);
    await snap('quilt');
    await check(() => window.__nest.hearth.covered);
    await key();
    await check(() => !window.__nest.hearth.seat);
    await place(2, -21.43, true);
    await key();
    await check(() => window.__nest.hearth.pantry);
    await snap('pantry');
    await place(0.14, -21.3, true);
    await snap('oven');
    await key();
    await p.waitForFunction(() => window.__nest.hearth.stage === 'ready', null, { timeout: 40000 });
    await snap('cookies');
    await key();
    await check(() => window.__nest.hearth.carried === 'cookies');
    await place(-2.02, -20.04, true);
    await check(() => window.__nest.interactLabel?.startsWith('Serve '));
    await snap('serve');
    await key();
    await check(() => !window.__nest.hearth.carried);
    await place(0.14, -21.3, true);
    await key('n');
    await check(() => window.__nest.hearth.recipe === 'chocolate');
    await check(() => window.__nest.hearth.stage === 'burnt');
    await snap('burnt');
    await key();
    await check(() => window.__nest.hearth.stage === 'empty');
    await place(-6.31, -15.51);
    await key();
    await check(() => window.__nest.hearth.seat === 'armchair');
    await snap('rock');
    await key();
    await place(-4.51, 1.74, false, 1.6);
    await key('n');
    await check(() => window.__nest.falling === 1);
    await snap('fir');
    await place(2, -1);
    await p.keyboard.down('w');
    await wait(1240);
    await p.keyboard.up('w');
    await snap('tracks');
    await check(() => window.__nest.tracks > 0);
    await place(-2.4, -3.42);
    await p.keyboard.down('w');
    await check(() => window.__nest.balls[0][2] < -4.75);
    await p.keyboard.up('w');
    await snap('roll');
    await place(18.82, 0.31);
    await p.keyboard.down('w');
    await check(() => window.__nest.slip > 0);
    await p.keyboard.up('w');
    await snap('ice');
    await check(() => window.__nest.slip === 0);
    console.log(
      'Passed shelf passage, blanket, cupboard, cooking, serving, burning, chair, fir, tracks, rolling ball and recovery',
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.kill();
  }
})();
