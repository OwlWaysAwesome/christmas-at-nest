// Use an isolated, furnished offline home. Test the UI in a rotated room.
const url = new URL(process.env.NEST_TEST_URL || 'http://127.0.0.1:5181/');
require('node:assert/strict').ok(['127.0.0.1', 'localhost'].includes(url.hostname));
require('node:fs').mkdirSync('.stageblock/decor', { recursive: true });
// Keep the offline test away from a real multiplayer server, including in dist.
url.searchParams.set('server', url.origin);
const { chromium } = require('playwright-core'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    headless: true,
    channel: 'chrome',
    args: ['--ignore-gpu-blocklist'],
  });
  try {
    for (const mobile of [false, true]) {
      const p = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1152, height: 720 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      p.setDefaultTimeout(12000);
      const name = mobile ? 'm' : 'd',
        errors = [];
      p.on('pageerror', (e) => {
        console.log(String(e));
        errors.push(String(e));
      });
      p.on('console', (m) => {
        if (m.type() === 'error') {
          console.log(m.text());
          errors.push(m.text());
        }
      });
      await p.routeWebSocket(
        (ws) => ws.host === url.host,
        () => {},
      );
      await p.route('**/api/auth/claim', (r) => r.fulfill({ status: 200, json: { ok: false } }));
      await p.addInitScript(() => {
        if (localStorage.getItem('nest_village_builds_v1')) return;
        const uid = 'nest_decortest';
        localStorage.setItem(
          'nest_open_visitor_v2',
          JSON.stringify({ uid, displayName: 'Nina', offline: true, characterId: 'girl_pigtails' }),
        );
        localStorage.setItem('nest_woodlot_v2', '24');
        let room = [
          ['couch', -1.6, -1.55],
          ['lamp', -3, -2.7],
          ['fireplace', 1.85, -2.46],
          ['stool', 2, 1.5],
          ['rug', -1.8, 1.5],
          ['dining', -1.8, 1.5],
        ].map(([kind, x, z]) => ({ kind, x, z, yaw: 0 }));
        let edges = Array(112).fill('.'),
          tiles = Array(49).fill('.');
        for (let i = 0; i < 5; i++) {
          edges[8 + i] = edges[43 + i] = i % 2 ? 'p' : 'w';
          edges[65 + i * 8] = edges[70 + i * 8] = 'w';
          for (let j = 0; j < 5; j++) tiles[8 + i * 7 + j] = 's';
        }
        edges[45] = 'd';
        localStorage.setItem(
          'nest_village_builds_v1',
          JSON.stringify([
            {
              room,
              layout: { tiles: tiles.join(''), edges: edges.join('') },
              ownerId: uid,
              kind: 'house_custom',
              id: 'local-spruce',
              label: 'Spruce',
              builderName: 'Nina',
              x: -53.75,
              z: 1,
              yaw: 0.5236,
            },
          ]),
        );
      });
      const wait = (t) => p.waitForTimeout(t),
        shot = async (id) => {
          await wait(430);
          await p.screenshot({ path: '.stageblock/decor/' + name + id + '.jpg', quality: 88 });
        };
      const tap = (s) => (mobile ? p.tap(s) : p.click(s));
      await p.goto(url.href);
      await p.waitForSelector('#hud:visible', { timeout: 30000 });
      const stats = () =>
        p.evaluate(() => {
          const home = JSON.parse(localStorage.getItem('nest_village_builds_v1'))[0];
          return {
            room: home.room,
            exterior: home.exterior,
            wood: Number(localStorage.getItem('nest_woodlot_v2')),
          };
        });
      const clickAt = async (x, y) => (mobile ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
      const drag = async (x, y, u, v) => {
        if (mobile) {
          const session = await p.context().newCDPSession(p);
          const touch = (type, x, y) =>
            session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] });
          await touch('touchStart', x, y);
          for (let j = 1; j <= 8; j++)
            await touch('touchMove', x + ((u - x) * j) / 8, y + ((v - y) * j) / 8);
          await touch('touchEnd');
          await session.detach();
        } else {
          await p.mouse.move(x, y);
          await p.mouse.down();
          await p.mouse.move(u, v, { steps: 8 });
          await p.mouse.up();
        }
      };
      const selected = () => p.locator('#roomPiece').innerText();
      const check = (n, t) =>
        p.waitForFunction(
          ([n, t]) =>
            JSON.parse(localStorage.getItem('nest_village_builds_v1'))[0].room.length === n &&
            Number(localStorage.getItem('nest_woodlot_v2')) === t,
          [n, t],
          { timeout: 3500 },
        );
      try {
        await tap('#buildBtn');
        await tap('#buildItems .selected');
        await wait(950);
        await shot('browse');
        assert.equal(
          await p
            .locator('#roomList img')
            .evaluateAll((imgs) => new Set(imgs.map((el) => el.src)).size),
          14,
        );
        await drag(...(mobile ? [280, 340, 306, 286] : [523, 411, 550, 319]));
        await shot('drag');
        assert.equal(await selected(), 'Knit pouf');
        await tap('#roomRight');
        await tap('#roomPlace');
        await wait(450);
        const moved = (await stats()).room[3];
        console.log(name, moved);
        assert(moved.z < 0.85);
        assert(Math.abs(moved.yaw + Math.PI / 2) < 0.01);
        await tap('#roomUndo');
        await wait(400);
        assert.equal((await stats()).room[3].z, 1.5);
        await tap('#roomRedo');
        await wait(400);
        assert.deepEqual((await stats()).room[3], moved);
        await clickAt(...(mobile ? [128, 224] : [299, 251]));
        await wait(200);
        assert.equal(await selected(), 'Cozy couch');
        await tap('#roomCopy');
        await tap('#roomRight');
        await clickAt(...(mobile ? [93, 284] : [308, 337]));
        await shot('copy');
        await tap('#roomPlace');
        await check(7, 22);
        await tap('#roomPlaced');
        await tap('#roomList [data-index="6"]');
        await tap('#roomRecycle');
        await tap('#roomPlace');
        await check(6, 24);
        await tap('#roomUndo');
        await check(7, 22);
        await tap('#roomCatalog');
        await tap('#roomList [data-kind="lamp"]');
        await shot('lamp');
        await tap('#roomPlace');
        await check(8, 21);
        const saved = await stats();
        await tap('#roomPlaced');
        await tap('#roomList [data-index="7"]');
        await tap('#roomRight');
        await tap('#roomCancel');
        assert.deepEqual((await stats()).room, saved.room);
        await tap('#roomCatalog');
        const card = await p.locator('#roomList [data-kind="presents"]').boundingBox();
        const [targetX, targetY] = mobile ? [198, 376] : [429, 444];
        await drag(card.x + card.width / 2, card.y + card.height / 2, targetX, targetY);
        await wait(350);
        assert.match(await selected(), /Gift Pile/);
        await tap('#roomPlace');
        await check(9, 20);
        assert((await stats()).room[8].z > 0.3);
        await tap('#roomUndo');
        await check(8, 21);
        await tap('#roomAngle');
        await tap('#roomIn');
        await shot('zoom');
        await tap('#roomFit');
        await tap('#roomExit');
        await wait(400);
        assert.equal(await p.locator('#roomEditor').isVisible(), false);
        await p.reload();
        await p.waitForSelector('#hud:visible', { timeout: 30000 });
        await check(8, 21);
        await tap('#buildBtn');
        await tap('#buildItems .selected');
        await shot('saved');
        await tap('#roomChristmas');
        assert.equal(await p.locator('#roomList button').count(), 12);
        const choose = (k) => tap('#roomList [data-kind="' + k + '"]');
        const place = async (n, t) => {
          await tap('#roomPlace');
          await check(n, t);
        };
        const dot = async (i) => {
          const box = await p.locator('.room-targets i:visible').nth(i).boundingBox();
          assert(box);
          return [box.x + box.width / 2, box.y + box.height / 2];
        };
        await choose('fairy_lights');
        const lampPoint = await dot(0);
        await clickAt(...lampPoint);
        await place(9, 20);
        await choose('garland');
        await place(10, 19);
        await choose('wreath');
        await place(11, 18);
        const trim = (await stats()).room.slice(8);
        assert.equal(trim[0].z, -3.61);
        assert.equal(trim[1].x, trim[2].x);
        assert.notEqual(trim[0].x, trim[1].x);
        await choose('wall_shelf');
        await place(12, 17);
        await choose('mini_tree');
        await shot('targets');
        const shelfPoint = await dot(-1);
        await clickAt(...shelfPoint);
        await place(13, 16);
        await choose('snow_globe');
        await clickAt(...(await dot(-1)));
        await place(14, 15);
        await choose('cocoa');
        await place(15, 14);
        await shot('festive');
        await clickAt(...shelfPoint);
        assert.equal(await selected(), 'Little fir');
        await tap('#roomIn');
        await tap('#roomIn');
        await shot('keepsake');
        await tap('#roomCancel');
        await tap('#roomFit');
        await tap('#roomPlaced');
        await choose('wall_shelf');
        await tap('#roomTurn');
        await place(15, 14);
        const aloft = (await stats()).room;
        assert.equal(aloft[11].yaw, Math.PI / 2);
        assert.equal(aloft[12].yaw, aloft[11].yaw);
        assert(Math.abs(aloft[12].x - aloft[11].x - 0.196) < 0.001);
        await choose('wall_shelf');
        await tap('#roomRecycle');
        assert.match(await p.innerText('#roomHint'), /2 ornaments for 3 timber/);
        await place(12, 17);
        await tap('#roomUndo');
        await check(15, 14);
        assert.deepEqual((await stats()).room, aloft);
        await tap('#roomExit');
        await p.reload();
        await p.waitForSelector('#hud:visible', { timeout: 30000 });
        await check(15, 14);
        assert.deepEqual((await stats()).room, aloft);
        await tap('#buildBtn');
        await tap('#buildItems .selected');
        await tap('#roomPlaced');
        await choose('snow_globe');
        assert.equal(await selected(), 'Snow globe');
        await tap('#roomCancel');
        await tap('#roomSide');
        await wait(550);
        assert.equal(await p.locator('#outsideDecor').isVisible(), true);
        assert.equal(await p.locator('#outsideGarlands small').innerText(), '4 windows');
        const woodBefore = (await stats()).wood;
        await tap('#outsideLights');
        await wait(240);
        assert.deepEqual((await stats()).exterior, {
          lights: true,
          garlands: false,
          wreath: false,
          style: 'classic',
        });
        assert.equal((await stats()).wood, woodBefore);
        await tap('#outsideAll');
        await wait(240);
        assert.deepEqual((await stats()).exterior, {
          lights: true,
          garlands: true,
          wreath: true,
          style: 'classic',
        });
        await tap('[data-palette="gold"]');
        await wait(240);
        assert.equal((await stats()).exterior.style, 'gold');
        await tap('#roomAngle');
        await shot('outsideGold');
        await tap('[data-palette="frost"]');
        await wait(240);
        assert.equal((await stats()).exterior.style, 'frost');
        await drag(...(mobile ? [190, 290, 290, 270] : [410, 340, 540, 320]));
        await tap('#roomTurn');
        await wait(240);
        await shot('outsideFrost');
        await tap('#roomUndo');
        await wait(240);
        assert.equal((await stats()).exterior.style, 'gold');
        await tap('#roomRedo');
        await wait(240);
        assert.equal((await stats()).exterior.style, 'frost');
        await tap('#roomExit');
        await p.reload();
        await p.waitForSelector('#hud:visible', { timeout: 30000 });
        assert.deepEqual((await stats()).exterior, {
          lights: true,
          garlands: true,
          wreath: true,
          style: 'frost',
        });
        await tap('#buildBtn');
        await tap('#decorateOutside');
        await wait(550);
        assert.equal(await p.locator('#outsideDecor').isVisible(), true);
        assert.equal(await p.locator('#outsideAll').innerText(), 'Take all down');
        await tap('#outsideAll');
        await wait(240);
        assert.deepEqual((await stats()).exterior, {
          lights: false,
          garlands: false,
          wreath: false,
          style: 'frost',
        });
        await tap('#roomUndo');
        await wait(240);
        assert.equal((await stats()).exterior.lights, true);
        await tap('#roomExit');
        console.log('PASS', name);
      } catch (e) {
        console.error(String(e));
        await shot('fail');
        console.log(await stats());
        throw e;
      }
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
