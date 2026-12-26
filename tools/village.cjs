const { chromium } = require('playwright-core');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = '.stageblock/astra/' + (process.argv[2] || 'inspection');
fs.mkdirSync(out, { recursive: true });
const url = process.argv[3] || 'http://127.0.0.1:5180/';
const play = process.argv.includes('--play');
const mobile = process.argv.includes('--phone');
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 800 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text());
        console.error(m.text().slice(0, 1000));
      } else if (m.type() === 'warning') console.log(m.text().slice(0, 150));
    });
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    const wait = (n) => page.waitForTimeout(n),
      key = (k) => page.keyboard.press(k),
      snap = async (name, delay = 800) => {
        await wait(delay);
        await page.screenshot({ path: out + '/' + name + '.png' });
        console.log(name, await page.evaluate(() => window.__nest?.renderer.drawCalls));
      };
    const go = async (zone) => {
      await key('Tab');
      await page.locator('.pin[data-waypoint=' + zone + ']').click();
    };
    // Keep one build throughout the long walkthrough, even when Vite discovers a new test module.
    const devHost = new URL(url).host;
    await page.routeWebSocket(
      (ws) => ws.host === devHost,
      () => {},
    );
    await page.goto(url + '?server=http://127.0.0.1:3016');
    await page.click('#skipName', { timeout: 30000 });
    assert.equal(await page.locator('html').getAttribute('data-village'), 'friends');
    await page.waitForSelector('#hud:visible', { timeout: 18000 });
    await page.waitForSelector('.dot.live', { timeout: 5500 });
    assert.equal(await page.isVisible('#stick'), mobile);
    assert.equal(await page.isVisible('#jump'), mobile);
    await snap('lodge', 1250);
    if (process.argv.includes('--contacts')) {
      const rows = await page.evaluate(async () =>
        (await import('/tools/contacts.mjs')).checkContacts(),
      );
      for (const row of rows) {
        console.log(row);
        assert(
          row.peaks.length === 4 &&
            row.peaks.every((a, i) => a > (row.peaks[i - 1] ?? 0) && a <= 0.56),
        );
        assert(
          row.pushGap < 0.01 &&
            row.fiveGap < 0.02 &&
            row.petGap < 0.03 &&
            row.faceSeparation > 0.32 &&
            Math.abs(row.hugDepth) < 0.055 &&
            row.hugGap < 0.063 &&
            row.returnGap < 0.063 &&
            row.furGap < 0.03,
        );
      }
      if (!play && !mobile) {
        assert.deepEqual(errors, []);
        return;
      }
    }
    if (process.argv.includes('--friends')) {
      await meetFriends(page, snap, go, key, wait);
      await go('cottage');
    }
    await key('Tab');
    await snap('map', 320);
    await key('Escape');
    await key('i');
    await snap('hall', 1620);
    if (mobile) {
      await key('i');
      await snap('touch', 1200);
      assert.deepEqual(errors, []);
      return;
    }
    for (const zone of ['village', 'lake', 'overlook', 'bonfire', 'wishing']) {
      await go(zone);
      await snap(zone);
    }
    if (play) await runChecks(page, snap, go, key, wait);
    if (process.argv.includes('--activities')) await outings(page, snap, go, key, wait);
    if (process.argv.includes('--cross')) await traverse(page, snap, go, key, wait);
    await go('cottage');
    await key('Escape');
    await snap('controls', 320);
    assert.deepEqual(errors, []);
  } finally {
    fs.writeFileSync(out + '/errors.json', JSON.stringify(errors, null, 2));
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

async function runChecks(page, snap, go, key, wait) {
  const state = () => page.evaluate(() => window.__nest);
  const hold = async (k, axis, limit, positive = true) => {
    await page.keyboard.down(k);
    try {
      await page.waitForFunction(
        ([i, x, sign]) => (window.__nest.player[i] - x) * sign >= 0,
        [axis, limit, positive ? 1 : -1],
        { timeout: 8500 },
      );
    } finally {
      await page.keyboard.up(k);
      await wait(450);
      console.log('walk', k, (await state()).player);
    }
  };
  const count = Number(await page.textContent('#wishCount'));
  await key('f');
  await page.selectOption('#wishRecipient', 'Dori');
  await page.fill('#wishInput', 'May every window glow a little brighter this winter.');
  await page.click('#wishSubmit');
  await page.waitForFunction(() => window.__nest.ceremony);
  await snap('wish-spiral', 2650);
  await snap('wish-crown', 1900);
  assert.equal(Number(await page.textContent('#wishCount')), count + 1);
  await page.waitForFunction(() => !window.__nest.ceremony);
  await page.click('#wishBtn');
  await page.waitForSelector('#wishDoneNote:visible');
  assert.equal(await page.locator('#wishList strong').first().textContent(), 'For Dori');
  await key('Escape');
  await go('cottage');
  await wait(600);
  await page.keyboard.down('w');
  const samples = [];
  for (const t of [1, 1.94, 2.23, 2.65, 3.98]) {
    await page.waitForFunction((t) => window.__nest.moveHoldTime >= t, t, { timeout: 7000 });
    const { speed, moveHoldTime, runBlend } = await state();
    samples.push({ speed, moveHoldTime, runBlend });
  }
  await page.keyboard.up('w');
  console.log('locomotion', JSON.stringify(samples));
  fs.writeFileSync(out + '/locomotion.json', JSON.stringify(samples, null, 2));
  assert(
    Math.abs(samples[0].speed - 1.9) < 0.02 &&
      samples[1].runBlend < 0.01 &&
      samples[2].runBlend > 0.01 &&
      samples[3].runBlend > samples[2].runBlend &&
      samples[4].speed > 4.6,
  );
  await wait(1200);
  assert((await state()).inside);
  assert((await state()).roof);
  await snap('walk-in');
  for (const [i, name] of ['hearth', 'aurora', 'tree'].entries()) {
    const [x, y] = (await state()).photos[i];
    await page.mouse.click((x + 1) * 680, (1 - y) * 400);
    await page.waitForSelector('#photoModal[open]', { timeout: 2000 });
    assert((await page.getAttribute('#photoViewerImg', 'src')).endsWith('photo_' + name + '.jpg'));
    await snap('photo-' + name, 280);
    await key('Escape');
  }
  await go('cottage');
  await wait(250);
  await key('i');
  await wait(1300);
  await hold('d', 0, 6.46);
  await hold('w', 1, -21.04, false);
  assert((await state()).height > 3.6);
  await snap('loft', 800);
  await key('f');
  await page.waitForSelector('#photoModal[open]', { timeout: 2200 });
  await key('Escape');
  await hold('s', 1, -13.86);
  await hold('a', 0, 0.37, false);
  await hold('s', 1, -11.24);
  assert(!(await state()).inside);
  await hold('s', 1, -7.9);
  await hold('d', 0, 2.25);
  await key('f');
  await page.waitForSelector('#cardModal[open]', { timeout: 2500 });
  await snap('card', 300);
  await key('Escape');
  await go('bonfire');
  await wait(760);
  await key('f');
  await wait(350);
  assert.equal(await page.textContent('#interactLabel'), 'Stand up');
  await key('r');
  await snap('cocoa', 700);
  await key('Space');
  await go('lake');
  await wait(550);
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.__nest.onIce, null, { timeout: 7500 });
  await page.keyboard.up('w');
  await snap('skate', 160);
  console.log('on ice', await state());
  assert((await state()).onIce);
}

// Use a standard-gamepad stub to walk the bridge and visit the three cliff props.
async function steering(page) {
  await page.evaluate(() => {
    const pad = {
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
  });
  const steer = async (x, z) => {
    const end = await page.evaluate(
      async ([x, z]) => {
        const axes = navigator.getGamepads()[0].axes;
        const start = performance.now();
        while (performance.now() - start < 10500) {
          const state = window.__nest;
          const dx = x - state.player[0],
            dz = z - state.player[1],
            d = Math.hypot(dx, dz);
          const c = Math.cos(state.azimuth),
            s = Math.sin(state.azimuth);
          if (d < 0.27) break;
          axes[0] = (dx * c - dz * s) / Math.max(d, 1.56);
          axes[1] = (dx * s + dz * c) / Math.max(d, 1.56);
          await new Promise(requestAnimationFrame);
        }
        axes[0] = axes[1] = 0;
        await new Promise((r) => setTimeout(r, 450));
        return window.__nest;
      },
      [x, z],
    );
    console.log('Waypoint', end.player, end.height);
    assert(Math.hypot(end.player[0] - x, end.player[1] - z) < 0.55);
    return end;
  };
  return steer;
}
async function traverse(page, snap, go, key, wait) {
  const steer = await steering(page);
  await go('bonfire');
  await wait(660);
  await steer(20, 22);
  await steer(19.78, 17);
  assert((await steer(16, 17)).height > 1);
  await snap('bridge', 540);
  await steer(11.8, 17);
  await go('overlook');
  await wait(650);
  assert(Math.abs((await page.evaluate(() => window.__nest.height)) - 4.2) < 0.01);
  await steer(2.65, 33.7);
  assert.equal(await page.textContent('#interactLabel'), 'Ring Holiday Bell');
  await key('f');
  await page.waitForFunction(() => !window.__nest.taskMotion);
  await snap('bell', 120);
  await steer(0.84, 34.45);
  assert.equal(await page.textContent('#interactLabel'), 'Release Sky Lantern');
  await key('f');
  await snap('lantern', 1250);
  await steer(-1.6, 33.42);
  await key('f');
  await wait(400);
  assert.equal(await page.textContent('#interactLabel'), 'Stand up');
  await snap('bench', 620);
  await key('Space');
  console.log('Footbridge, overlook height, bell, lantern and bench passed.');
}

async function outings(page, snap, go, key, wait) {
  const steer = await steering(page);
  const state = () => page.evaluate(() => window.__nest);
  await go('cottage');
  await wait(700);
  await steer(-4.9, -6.25);
  await steer(-6.4, -7.93);
  await key('f');
  await page.waitForFunction(() => window.__nest.activity.delivery);
  assert((await state()).activity.delivery);
  await snap('gifts');
  await steer(-8.42, -7);
  await steer(-9.8, -6.95);
  for (let i = 1; i <= 3; i++) {
    await key('f');
    await page.waitForFunction(() => !window.__nest.taskMotion);
    assert.equal((await state()).activity.step, i);
    if (i !== 2) await snap('build' + i, 100);
  }
  await steer(-13, -6.75);
  await steer(-16.71, -6.58);
  await key('f');
  await page.waitForFunction(() => window.__nest.activity.delivered === 1);
  assert.equal((await state()).activity.delivered, 1);
  await snap('bakery');
  await steer(-19, -1);
  await steer(-23.6, 1.1);
  await key('f');
  await page.waitForFunction(() => window.__nest.activity.delivered === 2);
  assert.equal((await state()).activity.delivered, 2);
  await snap('lanternmaker');
  await steer(-26, 7.2);
  await steer(-29.51, 10.66);
  await key('f');
  await page.waitForFunction(() => window.__nest.activity.delivered === 3);
  assert.equal((await state()).activity.delivered, 3);
  await snap('storyteller');
  await go('lake');
  await wait(600);
  await key('f');
  assert((await state()).activity.skating);
  await snap('race');
  await steer(17.3, 2.44);
  // Use a gamepad to follow each star on the ice. Brake before changing course.
  for (const [i, goal] of [
    [19.84, 1.4],
    [21.7, -2.28],
    [25.34, -3.26],
    [29.18, -0.45],
    [27.14, 2.69],
    [23.06, 3.46],
  ].entries()) {
    const end = await page.evaluate(
      async ([x, z, count]) => {
        const a = navigator.getGamepads()[0].axes;
        const start = performance.now();
        while (performance.now() - start < 8000) {
          const u = window.__nest;
          if (u.activity.next > count) break;
          const c = Math.cos(u.azimuth),
            s = Math.sin(u.azimuth);
          const dx = x - u.player[0],
            dz = z - u.player[1],
            d = Math.hypot(dx, dz);
          a[0] = (dx * c - dz * s) / Math.max(d, 3);
          a[1] = (dx * s + dz * c) / Math.max(d, 3);
          await new Promise(requestAnimationFrame);
        }
        a[0] = a[1] = 0;
        return window.__nest;
      },
      [...goal, i],
    );
    console.log('Ice', end.player, end.activity);
    assert.equal(end.activity.next, i + 1);
    if (i === 2) await snap('star3', 40);
  }
  assert((await state()).activity.best > 0);
  await snap('finish', 230);
  await go('lake');
  await wait(650);
  await key('f');
  await page.locator('#stopActivity').click();
  assert.equal((await state()).activity.skating, false);
}

async function meetFriends(page, snap, go, key, wait) {
  const steer = await steering(page);
  const state = () => page.evaluate(() => window.__nest);
  const roster = (await state()).friends.workers.map(([name]) => name);
  assert.deepEqual(roster, [
    'Scar',
    'Piyush',
    'Invuu',
    'Billoti',
    'Cookie',
    'Chai',
    'Ofey',
    'Baby Bond',
    'Ananya',
    'Luca',
    'Luna',
    'Yukii',
    'Ghostie',
    'Machi',
    'Kai',
    'Chiggy',
    'Meet',
  ]);
  await page.waitForFunction(
    () =>
      window.__nest.santa.active && window.__nest.santa.elapsed >= window.__nest.santa.duration / 2,
    null,
    { timeout: 15000 },
  );
  assert((await state()).santa.altitude >= 21.6);
  await snap('flyover', 0);
  assert.equal((await state()).friends.swing.visible, false);
  await steer(5.9, -2.64);
  await snap('swing', 560);
  assert((await state()).friends.swing.visible);
  assert.equal(await page.getAttribute('#npcSpecialBtn', 'aria-label'), 'Push swing');
  await key('h');
  await page.waitForFunction(() => window.__nest.friends.swing.amplitude > 0.15);
  await key('h');
  await page.waitForFunction(() => window.__nest.friends.swing.amplitude > 0.3);
  await page.waitForFunction(() => !window.__nest.interaction);
  await key('i');
  await wait(1500);
  await steer(6.58, -13.85);
  await steer(6.65, -18.5);
  await snap('on-stairs', 220);
  await steer(6.65, -21.65);
  await snap('landing', 420);
  await steer(0.03, -21.32);
  await snap('upstairs', 540);
  const u = await steer(-1.06, -19.59);
  assert(u.upstairs && u.height > 3.66);
  await key('f');
  await page.waitForFunction(() => !window.__nest.taskMotion);
  await snap('train', 300);
  assert((await state()).workshop.trainTime > 21);
  const phase = (await state()).workshop.phase;
  await steer(0.3, -17.07);
  assert.notEqual((await state()).workshop.phase, phase);
  await steer(2.3, -16.22);
  for (let i = 1; i <= 3; i++) {
    await key('f');
    await page.waitForFunction(() => !window.__nest.taskMotion);
    assert.equal((await state()).workshop.wrapped, i);
  }
  await snap('wrapping', 280);
  await key('f');
  await page.waitForFunction(() => !window.__nest.taskMotion);
  assert.equal((await state()).workshop.wrapped, 0);
  await steer(4.58, -17.72);
  await steer(4.9, -21.48);
  await steer(6.59, -21.58);
  await steer(6.56, -13.93);
  await snap('downstairs', 470);
  assert((await state()).height < 0.51 && !(await state()).upstairs);
  await go('lake');
  await wait(600);
  await steer(17.38, 2.44);
  await page.evaluate(async () => {
    const pad = navigator.getGamepads()[0].axes;
    const deadline = performance.now() + 8000;
    while (performance.now() < deadline) {
      const {
        player: [x, z],
        azimuth: a,
      } = window.__nest;
      const dx = 27 - x,
        dz = -6.8 - z;
      if (Math.hypot(dx, dz) < 2.42) break;
      const c = Math.cos(a),
        s = Math.sin(a);
      const k = Math.max(Math.hypot(dx, dz), 5);
      pad[0] = (dx * c - dz * s) / k;
      pad[1] = (dx * s + dz * c) / k;
      await new Promise(requestAnimationFrame);
    }
    pad[0] = pad[1] = 0;
  });
  assert.equal(await page.textContent('#interactLabel'), 'Cast a line');
  await key('f');
  await page.waitForFunction(() => window.__nest.friends.fishing.biting, null, { timeout: 6800 });
  await snap('bite', 0);
  await key('f');
  await snap('sunfish', 760);
  assert((await state()).friends.fishing.release > 0);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(() => window.__nest.player[0] > 41, null, { timeout: 10500 });
  } finally {
    await page.keyboard.up('w');
  }
  await snap('far-ice', 450);
  assert((await state()).onIce);
  await go('wishing');
  await wait(610);
  await steer(-20.47, 27.3);
  assert((await state()).nearby.includes('Owl'));
  await snap('owl', 170);
  await go('bonfire');
  await wait(660);
  await steer(25.5, 28.71);
  await snap('barry', 410);
  assert((await state()).nearby.includes('Barry'));
  console.log(
    'Friends, higher sleigh, Dori, workshop, return stairs, ice fishing and far bank passed.',
  );
}
