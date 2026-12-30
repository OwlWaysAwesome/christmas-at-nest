const { chromium } = require('playwright-core'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist'],
  });
  const mobile = process.argv.includes('mobile');
  const out = '.stageblock/homes';
  require('node:fs').mkdirSync(out, { recursive: true });
  const errors = [];
  const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  const p = await b.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 980, height: 664 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const state = () =>
    p.evaluate(() => {
      const s = window.__nest;
      return (
        s && { p: s.player, az: s.azimuth, label: s.interactLabel, builds: s.builds, game: s.games }
      );
    });
  const wait = (ms) => p.waitForTimeout(ms);
  const shot = async (name, ms = 640) => {
    await wait(ms);
    console.log(name, (await state())?.p);
    await p.screenshot({ path: out + '/' + (mobile ? 'm' : '') + name + '.jpg', quality: 85 });
  };
  const press = (k) => p.keyboard.press(k);
  const click = (selector) => p.click(selector, { timeout: 5500 });
  const until = (fn, t = 20000) => p.waitForFunction(fn, null, { timeout: t });
  const design = async () => {
    const hit = (selector) => (mobile ? p.tap(selector, { timeout: 5500 }) : click(selector));
    await hit('#designHouse');
    await shot('blank');
    if (mobile) {
      for (const i of [15, 16, 17, 22, 23, 24, 25, 26, 29, 30, 31, 32, 33, 37, 38, 39])
        await hit('[data-tile="' + i + '"]');
    } else {
      const box = await p.locator('#floorGrid').boundingBox();
      for (let row = 0; row < 5; row++) {
        const y = box.y + (box.height * (row + 1.5)) / 7;
        await p.mouse.move(box.x + (box.width * (row === 4 ? 2.5 : 1.5)) / 7, y);
        await p.mouse.down();
        await p.mouse.move(box.x + (box.width * (row === 4 ? 4.5 : 5.5)) / 7, y, { steps: 9 });
        await p.mouse.up();
      }
    }
    await hit('#outlinePlan');
    assert.equal(await p.isDisabled('#usePlan'), true);
    await hit('[data-edge="45"]');
    await hit('[data-tool="p"]');
    for (const j of mobile ? [15, 17, 44, 46, 86, 94] : [9, 11, 44, 46, 86, 94])
      await hit('[data-edge="' + j + '"]');
    if (!mobile) {
      await hit('[data-tool="w"]');
      for (const j of [15, 16, 18, 19]) await hit('[data-edge="' + j + '"]');
      await hit('[data-tool="d"]');
      await hit('[data-edge="17"]');
    }
    await hit('#coverPlan');
    await hit('#clearPlan');
    await hit('#undoPlan');
    await shot('plan-model');
    await hit('#hideRoof');
    await shot('cutaway');
    await hit('#usePlan');
  };
  const walk = async (x, z, r = 0.52) => {
    const held = new Set();
    const change = async (names) => {
      for (const k of [...held])
        if (!names.includes(k)) {
          await p.keyboard.up(k);
          held.delete(k);
        }
      for (const k of names)
        if (!held.has(k)) {
          await p.keyboard.down(k);
          held.add(k);
        }
    };
    for (let i = 0; i < 38; i++) {
      const {
        p: [u, v],
        az,
      } = await state();
      const a = x - u,
        h = z - v,
        d = Math.hypot(a, h);
      if (d < r) break;
      const dx = a * Math.cos(az) - h * Math.sin(az),
        dz = a * Math.sin(az) + h * Math.cos(az);
      await change([
        ...(d > 2.5 ? ['Shift'] : []),
        ...(Math.abs(dx) / d > 0.37 ? [dx > 0 ? 'd' : 'a'] : []),
        ...(Math.abs(dz) / d > 0.37 ? [dz > 0 ? 's' : 'w'] : []),
      ]);
      await wait(90);
    }
    await change([]);
    await wait(270);
  };
  try {
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('503')) console.log(m.text().slice(0, 350));
    });
    await p.routeWebSocket(
      (ws) => ws.host === url.host,
      () => {},
    );
    await p.route('**/api/auth/claim', (r) => r.fulfill({ status: 503, json: { ok: false } }));
    if (process.argv.includes('winter')) {
      await p.addInitScript(
        (characterId) => {
          const key = 'nest_open_visitor_v2';
          if (!localStorage.getItem(key))
            localStorage.setItem(
              key,
              JSON.stringify({
                uid: 'nest_winter_test',
                displayName: 'Test',
                offline: true,
                characterId,
              }),
            );
        },
        mobile ? 'boy_striped' : 'girl_pigtails',
      );
    }
    if (mobile && !process.argv.includes('first'))
      await p.addInitScript(() => localStorage.setItem('nest_woodlot_v2', '28'));
    if (process.argv.includes('plots'))
      await p.addInitScript(() => {
        localStorage.setItem('nest_woodlot_v2', '28');
        localStorage.setItem(
          'nest_floorplan_v1',
          JSON.stringify({ tiles: 'f'.repeat(25), edges: '.'.repeat(60) }),
        );
      });
    await p.goto(url.href);
    if (!process.argv.includes('winter')) await p.click('#skipName', { timeout: 30000 });
    await until(() => window.__nest?.builds, 24000);
    await p.waitForSelector('#hud:visible', { timeout: 7000 });

    if (process.argv.includes('plots')) {
      for (const [x, z] of [
        [0, 3],
        [-4, 9],
        [-7, 13],
        [-13, 13],
        [-19, 13],
        [-25, 11],
        [-30, 11],
        [-37, 11],
        [-45, 10],
        [-51, 10],
      ]) {
        await walk(x, z, 0.67);
        const {
          p: [u, v],
        } = await state();
        assert.ok(
          Math.hypot(u - x, v - z) < 1.4,
          'Walking route blocked at ' + [x, z] + ' from ' + [u, v],
        );
      }
      await shot('meadow-walk');
      await press('b');
      const sites = new Set();
      for (let n = 0; n < 24; n++) {
        const { builds } = await state();
        const { x, z, valid, reason } = builds.ghost;
        assert.ok(valid, reason + ' at ' + [x, z]);
        sites.add([x, z].join(','));
        await p.getByText('Next plot', { exact: true }).click({ timeout: 4000 });
      }
      assert.equal(sites.size, 24);
      console.log('Walked from the lodge and previewed all 24 plots');
    } else if (process.argv.includes('challenge')) {
      await until(() => !!window.__nest.snowball.target);
      const target = await p.textContent('#snowTarget');
      assert.ok(
        !(await p.evaluate(() => window.__nest.outings.trips.some((t) => t.phase === 'playing'))),
      );
      await click('#snowballBtn');
      await until(() => window.__nest.snowball.airborne);
      assert.equal(await p.evaluate(() => window.__nest.snowball.partner), target);
      await shot('solo-lob', 220);
      await until(() => window.__nest.snowball.turn === 1 && window.__nest.snowball.splash);
      await shot('solo-hit', 30);
      await until(() => !window.__nest.snowball.partner);
      console.log('Started an exchange with', target, 'outside an existing fight');
      await until(() => !!window.__nest.snowball.target);
      await press('t');
      await until(() => !!window.__nest.snowball.partner);
      await p.keyboard.down('s');
      await until(() => !window.__nest.snowball.partner);
      await p.keyboard.up('s');
      await press('b');
      await p.waitForSelector('#buildDock:visible');
      assert.ok(await p.isHidden('#snowballBtn'));
      await press('t');
      assert.equal(await p.evaluate(() => window.__nest.snowball.partner), undefined);
      console.log('Wind-up cancelled and builder controls clear');
    } else if (process.argv.includes('volley')) {
      const read = () => p.evaluate(() => window.__nest.snowball);
      const start = () => (mobile ? p.tap('#snowballBtn') : press('t'));
      await until(
        () => window.__nest.outings.trips.some((t) => t.job === 'fight' && t.phase === 'playing'),
        50000,
      );
      await shot('join', 100);
      const { target } = await read();
      console.log('chosen', target);
      assert.ok(['Invuu', 'Scar'].includes(target));
      await start();
      await until(() => window.__nest.snowball.airborne);
      assert.equal((await read()).partner, target);
      await shot('throwing', 230);
      await until(() => window.__nest.snowball.splash);
      await shot('react', 60);
      await until(() => window.__nest.snowball.turn === 1 && window.__nest.snowball.airborne);
      await shot('returning', 210);
      await until(() => window.__nest.snowball.turn === 1 && window.__nest.snowball.splash);
      assert.equal((await read()).missed, false);
      await shot('splashed', 65);
      await until(() => !window.__nest.snowball.partner);
      console.log('Joined and got hit back');
      // After the orbit settles, pick the baker directly instead of the auto target.
      await until(() => !!window.__nest.snowball.target);
      const stop = await p.evaluate(() => window.__nest.outings.clock + 1.85);
      await p.waitForFunction((t) => window.__nest.outings.clock >= t, stop);
      await shot('aimed', 0);
      if (mobile) await p.touchscreen.tap(125, 560);
      else await p.mouse.click(400, 516);
      await until(() => window.__nest.snowball.partner === 'Scar', 3500);
      await until(() => window.__nest.snowball.turn === 1 && window.__nest.snowball.airborne);
      await p.keyboard.down('d');
      await until(() => window.__nest.snowball.missed);
      await p.keyboard.up('d');
      await until(() => window.__nest.snowball.splash);
      await shot('evade', 80);
      await until(() => !window.__nest.snowball.partner);
      assert.equal(await p.evaluate(() => window.__nest.winter.throws), 0);
      console.log('Dodge passed, range score unchanged');
    } else if (process.argv.includes('greet')) {
      await until(
        () => window.__nest.outings.trips.some((t) => t.job === 'fight' && t.phase === 'playing'),
        45000,
      );
      await walk(-2.3, 3.5, 0.35);
      console.log('Near fighter', await state().then((s) => [s.p, s.label]));
      await until(() => window.__nest.interactLabel === 'Scar', 3500);
      await press('f');
      await until(() =>
        window.__nest.outings.trips.some((t) => t.job === 'fight' && t.phase === 'return'),
      );
      await until(() => document.querySelector('#questCountText').textContent.startsWith('1/'));
      await shot('visitors-wave');
      await walk(-4.6, -3.03);
      await until(
        () => window.__nest.outings.trips.some((t) => t.job === 'robin' && t.phase === 'playing'),
        30000,
      );
      await walk(-14.34, -0.88);
      assert.match((await state()).label, /robin/);
      await press('f');
      await until(() => window.__nest.winter.job === 'robin');
      assert.ok(
        !(await p.evaluate(() =>
          window.__nest.outings.trips.some((t) => t.job === 'robin' && t.phase === 'playing'),
        )),
      );
      await shot('visitors-shared', 1800);
      await until(() => !window.__nest.taskMotion);
      console.log('Wave, quest credit and feeder handover passed');
    } else if (process.argv.includes('outings')) {
      const events = new Set(),
        snaps = new Set(),
        priorVisits = new Map();
      let prior,
        rounds = 0,
        playing = false;
      for (let i = 0; i < 600; i++) {
        const { outings: o, friends, winter, taskMotion } = await p.evaluate(() => window.__nest);
        const taken = o.trips.flatMap((t) => t.names);
        assert.equal(taken.length, new Set(taken).size);
        assert.equal(taskMotion, undefined);
        assert.equal(winter.throws, 0);
        const positions = new Map(friends.workers.map(([name, , , show, x, z]) => [name, [x, z]]));
        if (prior)
          for (const name of taken) {
            const [x, z] = positions.get(name),
              [a, b] = prior.positions.get(name);
            assert.ok(
              Math.hypot(a - x, b - z) < 0.1 + 3.3 * (o.clock - prior.clock),
              name + ' teleported',
            );
          }
        prior = { positions, clock: o.clock };
        const current = o.trips
          .map((t) => [t.job, t.phase, t.names.join('/')].join(' '))
          .join(', ');
        if (!events.has(current)) {
          console.log(o.clock.toFixed(2), current);
          events.add(current);
        }
        if (!playing && o.trips.some((t) => t.job === 'fight' && t.phase === 'playing')) rounds++;
        playing = o.trips.some((t) => t.job === 'fight' && t.phase === 'playing');
        const capture = async (key) => {
          if (snaps.has(key)) return;
          snaps.add(key);
          await shot('visitors-' + key, 0);
        };
        for (const t of o.trips) {
          if (t.phase === 'playing' && t.job !== 'fight' && !snaps.has(t.job)) {
            if (!priorVisits.has(t.job)) priorVisits.set(t.job, o.clock);
            if (o.clock - priorVisits.get(t.job) > 1.45) await capture(t.job);
          }
        }
        if (o.fight.splash) assert.equal(o.fight.visible, false);
        if (o.fight.airborne) assert.equal(o.fight.visible, true);
        if (o.fight.airborne && !snaps.has(o.fight.dodge ? 'dodge' : 'air')) await wait(290);
        if (o.fight.airborne) await capture(o.fight.dodge ? 'dodge' : 'air');
        if (o.fight.splash) await capture(o.fight.dodge ? 'miss' : 'hit');
        if (o.clock > 26 && snaps.size === 6 && (!process.argv.includes('long') || rounds > 1))
          break;
        if (o.clock > 77) break;
        await wait(80);
      }
      console.log([...snaps], rounds);
      assert.equal(snaps.size, 6);
      if (process.argv.includes('long')) assert.ok(rounds >= 2);
    } else if (process.argv.includes('winter')) {
      const act = async () => (mobile ? p.tap('#interactBtn', { timeout: 4500 }) : press('f'));
      const idle = () => until(() => !window.__nest.taskMotion);
      const go = async (x, z, label) => {
        await walk(x, z);
        await wait(400);
        const st = await state();
        console.log('near', st.p, st.label);
        assert.match(st.label, label);
      };
      await shot('green');
      await go(-14.34, -0.88, /robin/);
      await act();
      await until(() => window.__nest.winter.job === 'robin');
      await shot('wing', 1240);
      await shot('hand', 680);
      await idle();
      await walk(-1.5, -2.5);
      await walk(5, 2);
      await go(8, 2, /cocoa/);
      await act();
      await shot('steam', 1570);
      await idle();
      await walk(9, 9);
      for (const [x, z] of [
        [7, 13],
        [12, 17],
        [20, 17],
        [26, 20],
        [33, 21],
        [32, 26],
        [31, 30],
        [31.7, 34],
        [36, 35],
      ])
        await walk(x, z);
      await go(40, 34.1, /toss/);
      await shot('lane');
      await until(() => Math.abs(window.__nest.winter.x) > 0.9);
      await act();
      await until(() => window.__nest.winter.throws === 1);
      await idle();
      assert.equal(await p.evaluate(() => window.__nest.winter.hits), 0);
      await shot('miss');
      for (let i = 0; i < 7; i++) {
        await until(() => Math.abs(window.__nest.winter.x) < 0.105);
        await act();
        if (i === 0) {
          await shot('lob', 780);
          await shot('catch', 520);
        }
        await idle();
        const w = await p.evaluate(() => window.__nest.winter);
        console.log('throw', w);
        if (w.hits === 3) break;
      }
      await shot('lit');
      assert.equal(await p.evaluate(() => window.__nest.winter.hits), 3);
      await p.reload();
      await until(() => window.__nest?.winter?.best > 0);
      console.log('winter best persisted');
    } else if (process.argv.includes('first')) {
      const hit = (selector) => (mobile ? p.tap(selector, { timeout: 5000 }) : click(selector));
      await shot('invite');
      await hit('#buildBtn');
      await shot('first-dock');
      await hit('#buildGatherBtn');
      await shot('follow', 1350);
      await walk(-4.4, 0.95);
      await shot('axe');
      await hit('#interactBtn');
      await until(() => window.__nest.builds.inventory.timber === 6);
      await shot('next', 2300);
      const { plotTarget, route } = (await state()).builds;
      console.log({ plotTarget, route });
      assert.equal(route, 'plot');
      await hit('#mapBtn');
      await shot('toward');
      await hit((mobile ? 'nav ' : '.atlas ') + '[data-waypoint="homes"]');
      await until(() => window.__nest.builds.route === 'plot' && window.__nest.player[0] < -45);
      await shot('plot');
      assert.equal((await state()).label, 'Draw your home');
      await hit('#interactBtn');
      await shot('first-grid');
      assert.ok(await p.isVisible('[data-tile=\"24\"].suggested'));
      for (const i of [16, 17, 18, 23, 24, 25, 30, 31, 32]) await hit('[data-tile="' + i + '"]');
      await shot('first-floor');
      assert.ok(await p.isVisible('#outlinePlan.suggested'));
      await hit('#outlinePlan');
      await shot('first-edges');
      assert.ok(await p.isVisible('[data-edge=\"38\"].suggested'));
      await hit('[data-edge="38"]');
      await hit('[data-tool="p"]');
      await hit('[data-edge="37"]');
      await shot('first-window');
      await hit('#coverPlan');
      await shot('first-roof');
      assert.ok(await p.isVisible('#usePlan.suggested'));
      await hit('#usePlan');
      await shot('first-preview', 1250);
      const g = (await state()).builds.ghost;
      console.log(g);
      assert.ok(g.valid && Math.hypot(g.x - plotTarget.x, g.z - plotTarget.z) < 0.1);
      await hit('#buildPlaceBtn');
      await p.fill('#houseNameInput', 'Little Star', { timeout: 3000 });
      await hit('#houseSubmitBtn');
      await until(() => window.__nest.builds.houses === 1);
      await shot('first-home', 1500);
      assert.equal((await state()).builds.inventory.timber, 3);
      await p.reload();
      await until(() => window.__nest?.builds?.houses === 1);
      await shot('first-done');
      assert.equal((await state()).builds.route, null);
    } else if (process.argv.includes('sight')) {
      const hit = (selector) => (mobile ? p.tap(selector, { timeout: 5000 }) : click(selector));
      await shot('welcome');
      assert.ok(await p.isVisible('#firstTip'));
      await hit('#pause');
      await shot('guide');
      if (mobile) {
        await hit('#guideFriends');
        await shot('friends');
        await hit('#closeQuests');
        await hit('#moreActions');
        await shot('more');
        await hit('#moreActions');
        await hit('#npcWaveBtn');
        await until(() => document.querySelector('#questCountText').textContent.startsWith('1/'));
        await shot('greet');
        assert.ok(await p.isHidden('#firstTip'));
        await hit('#pause');
        await hit('#guidePark');
        await until(() => window.__nest.builds.route === 'park');
        await shot('north', 2200);
        await hit('#pause');
        await hit('#wishBtn');
        await p.waitForSelector('#wishModal:visible', { timeout: 5000 });
        await hit('#closeWish');
        await p.reload();
        await p.waitForSelector('#hud:visible');
        await shot('return');
        assert.ok(await p.isHidden('#firstTip'));
        assert.match(await p.textContent('#questCountText'), /^1\//);
      } else {
        await hit('#guideFir');
        await until(() => window.__nest.builds.route === 'wood');
        await shot('wood');
        await hit('#routeHint');
        for (const [name, x, z] of [
          ['far', -5.32, -2.85],
          ['near', -5.41, -0.49],
          ['under', -5.47, 0.95],
          ['beside', -4.35, 1.07],
        ]) {
          await walk(x, z, 0.21);
          await shot(name);
          const { builds, label } = await state();
          const tree = builds.firs[0];
          console.log(label, tree);
          assert.ok(tree.visible && tree.scale === 1 && tree.fall === 0);
          assert.equal(builds.inventory.timber, 0);
        }
        assert.match((await state()).label, /Chop fir/);
        await press('f');
        await until(() => window.__nest.builds.chopping);
        await until(() => window.__nest.builds.inventory.timber === 6);
        await shot('harvested', 1500);
        assert.ok((await state()).builds.firs[0].scale < 0.1);
      }
    } else if (process.argv.includes('trail')) {
      await click('#mapBtn');
      await click('#showTrail');
      await walk(-5, -5.6);
      await walk(-9.8, -6);
      await shot('trail');
      for (let [x, z] of [
        [-14, -5],
        [-15, -11],
        [-16, -15],
        [-20, -18],
        [-26, -20],
        [-31, -23],
        [-35, -24],
        [-39, -26],
        [-41, -28],
      ]) {
        await walk(x, z, 0.68);
        const st = await state();

        if (Math.hypot(x - st.p[0], z - st.p[1]) > 2) {
          await shot('stuck');
          throw Error('stuck');
        }
        if (x === -22 || x === -31 || x === -37) await shot('trail' + x);
      }
      await shot('court');
      await walk(-39.69, -33.6, 0.39);
      await shot('door');
      await press('f');
      await until(() => window.__nest?.games, 15000);
      await shot('games');
      await press('Escape');
      await wait(500);
      await until(() => !window.__nest.games);
      const {
        p: [x, z],
      } = await state();
      assert.ok(Math.hypot(x + 39.69, z + 33.6) < 3, 'Expected to return to the summit porch');
    } else if (mobile) {
      await p.tap('#buildBtn');
      await shot('dock');
      await design();
      await p.tap('#findPlot', { timeout: 4000 });
      await shot('marker');
      assert.equal((await state()).label, 'Preview home');
      await press('b');

      await shot('plan', 1250);
      await p.tap('#buildPlaceBtn', { timeout: 3000 });
      await shot('modal');
      await p.fill('#houseNameInput', 'Winter Rose');
      await p.tap('#houseSubmitBtn');
      await shot('house', 1550);
      await wait(2000);
      await p.tap('#buildBtn');
      await shot('myhome');

      assert.equal((await state()).builds.home.kind, 'house_custom');
      const recycle = await p.locator('#buildItems button.reclaim').boundingBox();
      assert.ok(recycle && recycle.x + recycle.width <= 390);
    } else {
      await shot('start');
      await press('b');
      await shot('dock', 900);
      await click('#buildGatherBtn');
      await walk(-4.4, 0.95);
      await shot('fir');
      await press('f');
      await shot('chopping', 740);
      await shot('strike', 350);
      await shot('swing', 260);
      await until(() => window.__nest.builds.inventory.timber === 6);
      await wait(940);
      await walk(-4.98, 3.46);
      await walk(-8.15, 3.18);
      await press('f');
      await until(() => window.__nest.builds.inventory.timber === 12);
      await wait(1100);
      await press('b');
      await design();
      await shot('ready', 1300);
      assert.equal(await p.isDisabled('#buildPlaceBtn'), true);
      assert.match((await state()).builds.ghost.reason, /Homes/);
      await click('#findPlot');
      await until(() => window.__nest.interactLabel === 'Preview home');
      await press('f');
      await shot('meadow');
      await click('#buildPlaceBtn');
      await p.fill('#houseNameInput', 'Maple Hollow', { timeout: 3000 });
      await click('#houseSubmitBtn');
      await wait(1500);
      await shot('placed');

      const home = (await state()).builds.home;
      await walk(-44, 10);
      await walk(-42.25, 13.94);
      await wait(560);
      await press('f');
      await until(() => window.__nest.builds.inventory.timber === 11);
      await click('#mapBtn');
      await click('.atlas [data-waypoint="homes"]');
      await walk(home.x, home.z + 5.2);
      await shot('porch');
      await walk(home.x, home.z + 0.47, 0.27);
      await shot('inside', 1300);
      assert.ok((await state()).builds.room);
      await walk(home.x, home.z - 2.94, 0.22);
      const rear = (await state()).p;
      assert.ok(rear[1] < home.z - 2.1, 'The internal door must let the player through');
      await walk(home.x + 1.5, home.z - 2.94, 0.28);
      await p.keyboard.down('w');
      await wait(720);
      await p.keyboard.up('w');
      assert.ok((await state()).p[1] > home.z - 3.6, 'The rear window must behave as a wall');
      await walk(home.x, home.z - 2.94, 0.17);
      await walk(home.x, home.z + 0.48, 0.22);
      await press('b');
      await shot('furnish');
      await p.locator('#roomList button').filter({ hasText: 'Knit pouf' }).click({ timeout: 4500 });
      // Nudge the pouf a tile left of the central aisle.
      for (let step = 0; step < 3; step++) await press('Shift+ArrowLeft');
      await shot('item');
      await click('#roomPlace');
      await press('b');
      await shot('furnished');
      assert.equal((await state()).builds.home.room.length, 1);
      const seat = (await state()).builds.home.room[0];
      await walk(home.x + seat.x, home.z + seat.z + 0.69);
      await until(() => window.__nest.interactLabel === 'Sit down', 2500);
      await press('f');
      await shot('seated', 950);
      await until(() => window.__nest.interactLabel === 'Stand up', 2000);
      await press('f');
      await walk(home.x, home.z + 0.48);
      await walk(home.x, home.z + 8.4);
      await shot('backout');
      await press('b');
      await shot('owned');
      await p.getByText('Layout', { exact: true }).click({ timeout: 5000 });
      await click('[data-tool="p"]');
      await click('[data-edge="8"]');
      await click('#usePlan');
      await until(() => window.__nest.builds.home.layout.edges[8] === 'p');
      await press('b');
      await click('#buildRotateBtn');
      await shot('rotating');
      await click('#buildPlaceBtn');
      await wait(560);
      assert.ok((await state()).builds.home.yaw > 0.26);
      assert.equal((await state()).builds.home.room.length, 1);
      await press('b');
      await p.getByText('Name & paint').click({ timeout: 3000 });
      await p.fill('#houseNameInput', 'Juniper');
      await click('#houseAccentRow button:nth-child(2)');
      await click('#houseSubmitBtn');
      await wait(500);
      await p.reload();
      await until(() => window.__nest?.builds?.home?.label === 'Juniper', 24000);
      assert.equal((await state()).builds.home.room.length, 1);
      assert.equal((await state()).builds.home.layout.edges[8], 'p');
      await press('b');
      await p.getByText('Recycle', { exact: true }).first().click({ timeout: 5000 });
      await click('#keepBuild');
      await p.locator('#buildItems button.reclaim').click();
      await click('#recycleBuild');
      await until(() => window.__nest.builds.houses === 0);
      assert.equal((await state()).builds.inventory.timber, 18);
      console.log('Recycled OK');
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    await shot('error');
    throw e;
  } finally {
    await b.close();
  }
})();
