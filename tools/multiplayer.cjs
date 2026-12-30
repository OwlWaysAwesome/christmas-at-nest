// Run alongside the Vite dev server. No claims or saves touch the main database.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = '.stageblock/homes';
fs.mkdirSync(out, { recursive: true });
const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
assert(['localhost', '127.0.0.1'].includes(url.hostname));
url.searchParams.set('server', 'http://127.0.0.1:3047');
const db = fs.mkdtempSync(out + '/peers-db-');
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, NEST_BIND: '127.0.0.1', PORT: '3047', DATA_DIR: db },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
const pages = [];
const snowGames = process.argv.includes('--snow-games');
const cafe = process.argv.includes('--cafe');
if (cafe) url.searchParams.set('place', 'cafe');
const team = process.argv.includes('--team');
const preview = process.argv.includes('--preview');
const names = process.argv.includes('--names');
const observed = new Set();
const shot = (page, name) => page.screenshot({ path: out + '/' + name + '.jpg', quality: 85 });
const errors = [];
const state = (page) =>
  page.evaluate(() => {
    const s = window.__nest;
    return (
      s && {
        p: s.player,
        online: s.online,
        target: s.interactLabel,
        action: s.interaction,
        snow: s.snowball,
        avatar: s.character,
      }
    );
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
    for (const mobile of preview || team ? [false, true, false] : [false, true]) {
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
        if (m.type() === 'error') console.log(m.text().slice(0, 180));
      });
      page.on('websocket', (ws) =>
        ws.on('framereceived', ({ payload }) => {
          if (preview && pages.indexOf(page) === 2) {
            const frame = JSON.parse(payload);
            if (
              frame.type === 'player:state' &&
              frame.state.action === 'hug' &&
              frame.state.pose?.length === 63
            )
              observed.add(frame.id);
          }
          if (!String(payload).includes('"social"')) return;
          const msg = JSON.parse(payload);
          console.log(mobile ? 'touch' : 'desktop', msg.phase, msg.kind || msg.reason || '');
        }),
      );
      await page.routeWebSocket(
        (ws) => ws.host === url.host,
        () => {},
      );
      await page.goto(url.href, { timeout: 40000 });
      await page.waitForSelector('#playerName', { timeout: 45000 });
      if (names) {
        await page.waitForSelector('#loading', { state: 'detached' });
        await shot(page, mobile ? 'mobile-name' : 'desktop-name');
      }
      if (pages.length === 3) await page.click('#skipName');
      else if (mobile) {
        await page.fill('#playerName', 'Jules');
        await page.tap('#saveName');
      } else {
        await page.fill('#playerName', '   ');
        await page.press('#playerName', 'Enter');
        await page.waitForSelector('#nameError:not(:empty)');
        await page.fill('#playerName', '  Mira  ');
        await page.press('#playerName', 'Enter');
      }
      if (preview || names) await page.waitForSelector('#hud:visible', { timeout: 45000 });
      else await wait(page, () => window.__nest?.builds, 45000);
    }
    const [a, b] = pages;
    if (cafe) {
      await both((p) => wait(p, () => window.__nest?.interactLabel === 'Enter nestcafe', 20000));
      return await require('./cafe.cjs')({ a, b, shot, wait, both, errors });
    }
    await both((p) => p.waitForSelector('.live-player:visible', { timeout: 18000 }));
    if (team) {
      const c = pages[2];
      for (let i = 0; i < 3 && (await b.textContent('#npcNameTag')) !== 'Mira'; i++) {
        await b.tap('#nextTarget');
        await b.waitForTimeout(200);
      }
      assert.equal(await b.textContent('#npcNameTag'), 'Mira');
      await b.tap('#playTogether');
      await shot(b, 'play-menu-mobile');
      await b.tap('#tug');
      await a.waitForSelector('#acceptInvite:visible');
      await a.keyboard.press('f');
      await c.waitForSelector('#joinTug:visible');
      assert.equal(await c.evaluate(() => window.__nest.snowGame), null);
      await c.click('#joinTug');
      await both((p) => wait(p, () => window.__nest.snowGame?.members.length === 3));
      await c.waitForTimeout(1400);
      await shot(b, 'tug-team-mobile');
      await shot(c, 'tug-team');
      await wait(c, () => document.querySelector('#snowEffort.gold:not([hidden])'));
      await c.keyboard.press('f');
      await both((p) => wait(p, () => window.__nest.snowGame?.score > 0));
      await c.keyboard.press('Escape');
      await both((p) => wait(p, () => !window.__nest.snowGame));
      assert.deepEqual(errors, []);
      console.log('PASS: phone invite, third player joining, scoring and leaving tug');
      return;
    }
    if (snowGames) {
      const game = (p) => p.evaluate(() => window.__nest.snowGame);
      const allClear = () => both((p) => wait(p, () => !window.__nest.snowGame));
      const invite = async (kind) => {
        await a.waitForTimeout(450);
        await a.click('#playTogether');
        await a.click('#' + kind);
        await b.tap('#acceptInvite');
        await both((p) => p.waitForSelector('#snowPad:visible'));
        assert.equal((await game(b)).kind, kind);
      };
      await a.keyboard.press('u');
      await shot(a, 'play-menu');
      await a.keyboard.press('Enter');
      await b.tap('#cancelInvite');
      await a.waitForSelector('#playerInvite', { state: 'hidden' });
      await invite('piggyback');
      await a.waitForTimeout(1100);
      await both((p) => shot(p, p === a ? 'carrying' : 'riding'));
      await a.keyboard.down('d');
      await a.waitForTimeout(1300);
      await a.keyboard.up('d');
      await a.waitForTimeout(350);
      const [carrier, passenger] = await both(state);
      console.log('Ride', carrier.p, passenger.p);
      assert.ok(carrier.p[0] > 1.7);
      assert.ok(Math.hypot(carrier.p[0] - passenger.p[0], carrier.p[1] - passenger.p[1]) < 0.8);
      await shot(a, 'piggyback');
      await b.tap('#leaveSnow');
      await allClear();
      await invite('wrestle');
      await a.waitForSelector('#snowEffort:visible');
      await wait(a, () => document.querySelector('#snowEffort.gold:not([hidden])'));
      await a.keyboard.press('Space');
      await shot(a, 'wrestle');
      await wait(a, () => window.__nest.snowGame?.finished);
      assert.ok((await game(a)).score > 0);
      await a.waitForTimeout(1100);
      await shot(a, 'toss');
      await shot(b, 'landing');
      await allClear();
      await invite('tug');
      await shot(b, 'tug-wait');
      await wait(b, () => document.querySelector('#snowEffort.gold:not([hidden])'));
      await b.tap('#snowEffort');
      await wait(b, () => window.__nest.snowGame?.score < 0);
      await both((p) => shot(p, p === a ? 'tug' : 'tug-touch'));
      await wait(a, () => window.__nest.snowGame?.finished);
      assert.ok((await game(b)).score < 0);
      await a.waitForTimeout(1150);
      await shot(a, 'finish-tug');
      await allClear();
      await invite('piggyback');
      // Line up with the clear path past the snowball target.
      await a.keyboard.down('a');
      await wait(a, () => window.__nest.player[0] < 0.25);
      await a.keyboard.up('a');
      await a.waitForTimeout(350);
      await a.keyboard.down('Shift');
      await a.keyboard.down('s');
      await wait(a, () => window.__nest.snowGame?.warning, 10000);
      await shot(a, 'wobble');
      await wait(b, () => window.__nest.snowGame?.finished, 6000);
      await a.keyboard.up('s');
      await a.keyboard.up('Shift');
      await a.waitForTimeout(1100);
      await shot(a, 'tumble');
      await allClear();
      await invite('piggyback');
      await b.close();
      await wait(a, () => !window.__nest.snowGame && window.__nest.online === 1);
      assert.deepEqual(errors, []);
      console.log('PASS: decline, carry, hop off, wrestling, tug, disconnect');
      return;
    }
    if (process.argv.includes('--valley')) {
      const go = async (p, place) => {
        await p.click('#mapBtn');
        await p.click((p === b ? 'nav ' : '.atlas ') + '[data-waypoint="' + place + '"]');
      };
      for (const place of ['homes', 'curling', 'market', 'bells', 'cottage']) {
        await go(a, place);
        await wait(b, () => !document.querySelector('.live-player:not([hidden])'));
        await go(b, place);
        await both((p) => p.waitForSelector('.live-player:visible'));
        const [first, second] = await both(state);
        assert.ok(Math.hypot(first.p[0] - second.p[0], first.p[1] - second.p[1]) < 1);
        console.log('Reunited at', place, first.p);
      }
      assert.deepEqual(errors, []);
      return;
    }
    if (names) {
      const expectPeer = async (p, name) =>
        p.waitForFunction((n) => document.querySelector('#npcNameTag').textContent === n, name);
      await expectPeer(a, 'Jules');
      await expectPeer(b, 'Mira');
      await b.tap('#pause');
      await b.tap('#editName');
      assert.equal(await b.inputValue('#playerName'), 'Jules');
      await b.fill('#playerName', 'Jo 🌟');
      await b.tap('#saveName');
      assert.equal(await b.textContent('#guideName'), 'Jo 🌟');
      await shot(b, 'name-guide');
      await b.tap('#resume');
      await expectPeer(a, 'Jo 🌟');
      await b.reload({ timeout: 40000 });
      await b.waitForSelector('#hud:visible', { timeout: 45000 });
      assert.equal(await b.isVisible('#nameDialog'), false);
      await both((p) => p.waitForSelector('.live-player:visible', { timeout: 18000 }));
      await expectPeer(a, 'Jo 🌟');
      await expectPeer(b, 'Mira');
      // Exercise the offline guest path in a fresh, isolated browser profile.
      const guest = await browser.newPage();
      await guest.route('**/api/auth/claim', (r) =>
        r.fulfill({ status: 503, json: { ok: false } }),
      );
      await guest.goto(url.href, { timeout: 40000 });
      await guest.click('#skipName', { timeout: 45000 });
      await guest.waitForSelector('#hud:visible');
      await guest.reload({ timeout: 40000 });
      await guest.click('#pause', { timeout: 45000 });
      assert.equal(await guest.textContent('#guideName'), 'Choose a name');
      await guest.click('#editName');
      await guest.fill('#playerName', 'Nico');
      await guest.press('#playerName', 'Enter');
      await guest.reload({ timeout: 40000 });
      await guest.click('#pause', { timeout: 45000 });
      assert.equal(await guest.textContent('#guideName'), 'Nico');
      assert.deepEqual(errors, []);
      console.log('PASS: nickname validation, live edits, reloads and offline guest upgrade');
      return;
    }
    if (preview) {
      await a.keyboard.press('g');
      await b.tap('#acceptInvite');
      await both((page) => page.waitForSelector('.live-player:visible', { timeout: 15000 }));
      assert.equal(observed.size, 2, 'spectator should see poses from both players');
      assert.deepEqual(errors, []);
      console.log('PASS: built preview, accepted hug, third browser received both players’ poses');
      return;
    }
    console.log('joined', await both(state));
    await a.waitForTimeout(520);
    await Promise.all([shot(a, 'peers'), shot(b, 'mpeers')]);
    if (await a.isVisible('#nextTarget')) {
      await a.click('#nextTarget');
      await wait(a, () => !document.querySelector('.live-player:not([hidden])'));
      await a.click('#nextTarget');
      await a.waitForSelector('.live-player:visible');
    }
    await a.keyboard.press('f');
    await wait(b, () => document.querySelector('#toast').textContent.includes('waved'));
    await a.waitForTimeout(550);
    await a.keyboard.press('g');
    await b.waitForSelector('#acceptInvite:visible');
    await shot(b, 'minvite');
    await b.tap('#cancelInvite');
    await a.waitForSelector('#playerInvite', { state: 'hidden' });
    await a.waitForTimeout(550);
    await a.click('#npcHugBtn');
    await b.tap('#acceptInvite');
    await both((p) =>
      wait(
        p,
        () => window.__nest.interaction?.kind === 'hug' && window.__nest.interaction.time > 0.88,
      ),
    );
    const contact = await both(state);
    console.log('contact', contact);
    assert(
      Math.abs(
        Math.hypot(contact[0].p[0] - contact[1].p[0], contact[0].p[1] - contact[1].p[1]) - 0.402,
      ) < 0.13,
    );
    await Promise.all([shot(a, 'phug'), shot(b, 'mphug')]);
    await both((p) => wait(p, () => !window.__nest.interaction));
    await b.tap('#npcSpecialBtn');
    await a.waitForSelector('#acceptInvite:visible');
    await a.keyboard.press('f');
    await both((p) =>
      wait(
        p,
        () => window.__nest.interaction?.kind === 'five' && window.__nest.interaction.time > 0.39,
      ),
    );
    await shot(a, 'pfive');
    await both((p) => wait(p, () => !window.__nest.interaction));
    await a.keyboard.press('j');
    await b.tap('#acceptInvite');
    await both((p) =>
      wait(
        p,
        () => window.__nest.interaction?.kind === 'dance' && window.__nest.interaction.time > 0.42,
      ),
    );
    await a.keyboard.down('s');
    await both((p) => wait(p, () => !window.__nest.interaction));
    await a.waitForTimeout(300);
    await a.keyboard.up('s');
    console.log('walked', await both(state));
    await a.waitForTimeout(500);
    await a.keyboard.press('t');
    await wait(b, () => window.__nest.snowball.incoming.some((s) => s.airborne));
    await wait(b, () => window.__nest.snowball.incoming.some((s) => s.splash));
    await wait(a, () => !window.__nest.snowball.partner);
    await b.tap('#snowballBtn');
    await wait(a, () => window.__nest.snowball.incoming.some((s) => s.splash));
    await wait(b, () => !window.__nest.snowball.partner);
    await b.tap('#playerTwirl');
    await a.click('#acceptInvite');
    await both((p) => wait(p, () => window.__nest.interaction?.kind === 'twirl'));
    await b.reload({ timeout: 40000 });
    await wait(a, () => window.__nest.online === 1 && !window.__nest.interaction);
    await both((p) => wait(p, () => window.__nest?.online === 2, 45000));
    await both((p) => p.waitForSelector('.live-player:visible'));
    await a.keyboard.press('i');
    await wait(a, () => window.__nest.inside);
    await wait(b, () => !document.querySelector('.live-player:not([hidden])'));
    await b.keyboard.press('i');
    await both((p) => p.waitForSelector('.live-player:visible'));
    await a.keyboard.press('g');
    await b.waitForSelector('#acceptInvite:visible');
    await a.keyboard.press('Escape');
    await b.waitForSelector('#playerInvite', { state: 'hidden' });
    await b.close();
    await wait(a, () => window.__nest.online === 1);

    assert.deepEqual(errors, []);
    console.log(
      'PASS: wave, decline, hug, high five, dance, walk away, two-way snowballs, twirl, disconnect, reconnect, room separation and cancel',
    );
  } catch (e) {
    console.error(e);
    for (const [i, p] of pages.entries())
      if (!p.isClosed()) {
        console.log(await state(p).catch(() => null));
        await shot(p, 'error-peer' + i).catch(() => {});
      }
    process.exitCode = 1;
  } finally {
    server.kill();
    await browser?.close();
    fs.rmSync(db, { recursive: true, force: true });
  }
})();
