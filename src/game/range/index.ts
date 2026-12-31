import * as T from 'three';
import {
  createAdventures,
  type AdventureCommand,
  type AdventureEvent,
  type AdventureState,
} from '../../../server/adventures.mjs';
import { trainAt, stations, holes, runX, inFort } from '../../../server/range.mjs';
import type { createNestNetwork } from '../net';
import type { Actor } from '../cast';
import type { Palette } from '../../world/timber';
import { terrainHeightAt } from '../../world/env';
import { rangeTime, syncTime, weatherAt } from './climate';
import { buildRange, gates, ramps, type CatchSpecies } from './scenery';
import { seatAt } from './rail';
import './range.css';

type Hooks = {
  actor: () => Actor;
  frame: (r: number, phi: number, theta: number, dy: number, dz: number) => void;
  toast: (note: string, ms?: number) => void;
  sound: (cue: 'bell' | 'rush' | 'jump' | 'gift' | 'win' | 'snowLand' | 'snowThrow') => void;
  reward: (timber: number) => void;
  challenge: (memory: string) => void;
  burst: (x: number, y: number, z: number, n: number) => void;
};

const store = 'nest_range_records_v1';
function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(store) || '{}') || {};
  } catch {
    return {};
  }
}

export function makeRange(
  scene: T.Scene,
  m: Palette,
  net: ReturnType<typeof createNestNetwork>,
  h: Hooks,
  warmHalo?: T.Texture,
) {
  const art = buildRange(scene, m, warmHalo);
  const records = loadRecords();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const save = () => {
    try {
      localStorage.setItem(store, JSON.stringify(records));
    } catch {}
  };

  const me = { id: 'solo', state: { x: 0, z: 0, lift: 0 } };
  const practice = () =>
    createAdventures(new Map([[me.id, me]]), (_, e) => receive(structuredClone(e)));
  let local = practice(),
    state: AdventureState = local.state();
  const id = () => (net.connected ? net.selfId : me.id);
  const position = () => h.actor().root.position;

  let now = rangeTime(),
    queue = -1,
    gettingOff = false,
    wasRiding = false,
    wasFighting = false,
    leavingTrain = false;

  let fishing: null | {
    index: number;
    castAt: number;
    bite: number;
    end: number;
    hooked: boolean;
    pulls: number;
    last: number;
  } = null;

  let sled: null | {
    speed: number;
    drift: number;
    lift: number;
    up: number;
    points: number;
    secs: number;
    gate: number;
    ramp: number;
    air: boolean;
    spray: number;
  } = null;

  let finish = '',
    finishUntil = 0,
    lastBite = false;

  const hud = document.getElementById('hud')!;
  const clock = document.createElement('div'),
    panel = document.createElement('div');
  clock.id = 'rangeClock';
  panel.id = 'rangePanel';
  panel.hidden = true;
  panel.innerHTML =
    '<strong></strong><span></span><button id="makeWall">Wall<span class="key-hint"> · Y</span></button><button id="quitRange" aria-label="Leave">×</button>';
  hud.append(clock, panel);

  const title = panel.querySelector('strong')!,
    desc = panel.querySelector('span')!;
  const wall = panel.querySelector<HTMLButtonElement>('#makeWall')!,
    quit = panel.querySelector<HTMLButtonElement>('#quitRange')!;

  const near = (x: number, z: number, r: number) =>
    Math.hypot(x - position().x, z - position().z) < r;
  function find(points: number[][], radius: number) {
    return points.findIndex(([x, z]) => near(x, z, radius));
  }
  const rider = (who = id()) =>
    leavingTrain && who === id() ? undefined : state.riders.find((r) => r.id === who);
  const fighter = () => state.fighters.find((f) => f.id === id());

  function receive(ev: AdventureEvent | null) {
    if (!ev) {
      leavingTrain = false;
      local = practice();
      state = local.state();
      queue = -1;
      return;
    }
    if (ev.state) {
      for (const shot of state.shots) {
        if (
          shot.hit <= rangeTime() + 160 &&
          !ev.state.shots.some((s) => s.at === shot.at && s.by === shot.by)
        ) {
          h.burst(shot.tx, 3.25, shot.tz, 16);
          if (near(shot.tx, shot.tz, 34)) h.sound('snowLand');
        }
      }
      for (const w of ev.state.walls) {
        if (!state.walls.some((prev) => prev.id === w.id) && near(w.x, w.z, 34)) {
          h.burst(w.x, 3.0, w.z, 14);
          h.sound('snowLand');
        }
      }
      for (const w of state.walls) {
        const nextW = ev.state.walls.find((v) => v.id === w.id);
        if ((!nextW || nextW.hp < w.hp) && near(w.x, w.z, 34)) {
          h.burst(w.x, 3.15, w.z, nextW ? 12 : 24);
        }
      }
      for (const shot of ev.state.shots) {
        if (
          !state.shots.some((prev) => prev.at === shot.at && prev.by === shot.by) &&
          near(shot.x, shot.z, 36)
        ) {
          h.sound('snowThrow');
        }
      }
      state = ev.state;
      if (!state.riders.some((r) => r.id === id())) leavingTrain = false;
    }
    if (ev.note) h.toast(ev.note + (ev.timber ? ' · +' + ev.timber : ''), 2600);
    if (ev.timber) {
      h.reward(ev.timber);
      h.challenge('You played a match at Snow Fort.');
      h.sound('win');
    }
  }
  net.watchRange(receive);

  function sync() {
    const p = position();
    me.state.x = p.x;
    me.state.z = p.z;
    me.state.lift = Math.max(0, h.actor().liftHeight);
  }
  function send(op: AdventureCommand['op'], index?: number) {
    const cmd = { op, index };
    if (net.connected) net.sendRange(cmd);
    else {
      sync();
      local.receive(me, cmd, rangeTime());
    }
  }
  function stop() {
    if (rider() || fighter()) {
      leavingTrain = !!rider();
      send('leave');
    }
    const actor = h.actor();
    actor.shade.visible = actor.penumbra.visible = true;
    queue = -1;
    gettingOff = false;
    sled = null;
    fishing = null;
    finish = '';
    finishUntil = 0;
  }
  function exit() {
    const r = rider();
    if (r) {
      const t = trainAt(r.train, rangeTime());
      if (!t.waiting) {
        gettingOff = !gettingOff;
        return;
      }
      const { x, z } = stations[t.stop];
      h.actor().step(0, x, z - Math.sign(z) * 3.6, z > 0 ? 0 : Math.PI, 0, true);
      h.frame(13.5, 1.18, z > 0 ? Math.PI + 0.38 : 0.38, 1.35, z > 0 ? -1.6 : 1.6);
    } else if (sled) {
      h.frame(11, 1.18, Math.PI, 1.4, 2);
    }
    stop();
  }

  wall.onclick = () => {
    send('wall');
    wall.blur();
  };
  quit.onclick = () => {
    exit();
    quit.blur();
  };
  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'KeyY' &&
      !e.repeat &&
      fighter() &&
      !document.querySelector('dialog[open]') &&
      !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
    )
      wall.click();
  });

  function startSled() {
    h.actor().step(0, 282, -69, 0, 0, true);
    sled = {
      speed: 5.2,
      drift: 0,
      lift: 0,
      up: 0,
      points: 0,
      secs: 0,
      gate: 0,
      ramp: 0,
      air: false,
      spray: 0,
    };
    finish = '';
    finishUntil = 0;
    h.sound('rush');
    h.frame(9.2, 1.13, Math.PI, 0.55, 4.0);
  }
  function jump() {
    if (sled && sled.lift <= 0.05) {
      sled.up = 5.4;
      sled.air = true;
      h.sound('jump');
      const p = position();
      h.burst(p.x, p.y, p.z, 10);
    }
  }

  function poseSledder(
    dt: number,
    a: Actor,
    key: string,
    x: number,
    y: number,
    z: number,
    angle: number,
    drift = 0,
    tuck = 0,
  ) {
    const bank = T.MathUtils.clamp(-drift * 0.024, -0.22, 0.22);
    const pitch = art.mount(key, x, y, z, angle, bank);
    a.play('Sit', 1, 0.16, true);
    a.step(dt, x, z, angle, 0, true, y + 0.5);
    a.shade.visible = a.penumbra.visible = false;
    a.model.rotation.x = pitch * 0.8 + tuck * 0.16;
    a.model.rotation.z = bank * 0.85;
    if (a.pose.arms) {
      a.pose.tilt('Chest', 0.14 + tuck * 0.18, 0, bank * 0.5);
      a.pose.tilt('Head', -0.06 - tuck * 0.08, -drift * 0.03, 0);
      for (const side of [-1, 1]) {
        a.pose.reach(side, a.pose.point(side * 0.3, 0.38 - pitch * 0.25, 0.66), 0.95, 0.65, 0.8, 0.2);
      }
    }
  }

  function slide(dt: number, a: Actor, input: T.Vector2) {
    const s = sled!,
      p = a.root.position;
    s.secs += dt;
    const tuck = input.y < -0.4 ? 1 : input.y > 0.4 ? -0.8 : 0;
    s.speed = T.MathUtils.damp(s.speed, input.y > 0.4 ? 6.2 : input.y < -0.4 ? 19.5 : 15.2, 1.6, dt);
    s.drift = T.MathUtils.damp(s.drift, -input.x * 10.4, 7.2, dt);
    s.up -= 13.4 * dt;
    s.lift = Math.max(0, s.lift + s.up * dt);
    if (s.lift <= 0.001) {
      if (s.air) {
        s.air = false;
        h.sound('snowLand');
        h.burst(p.x, terrainHeightAt(p.x, p.z) + 0.18, p.z, 14);
      }
      s.up = 0;
    }
    const z = p.z + s.speed * dt;
    const c = runX(z);
    const x = T.MathUtils.clamp(p.x + s.drift * dt, c - 8.9, c + 8.9);
    if (Math.abs(x - c) > 8.85) s.speed *= Math.exp(-dt * 4);
    const groundY = terrainHeightAt(x, z);

    const nextRamp = ramps[s.ramp];
    if (nextRamp && z >= nextRamp.z) {
      s.ramp++;
      if (Math.abs(x - nextRamp.x) < 2.25 && s.lift < 0.45) {
        s.up = Math.max(s.up, 5.2 + s.speed * 0.09);
        s.air = true;
        s.speed += 1.8;
        h.sound('jump');
        h.burst(x, groundY + 0.5, z, 14);
      }
    }

    const y = groundY + s.lift;
    const angle = Math.atan2(s.drift, s.speed);

    if (!s.lift && Math.abs(s.drift) > 4.2 && !reducedMotion.matches) {
      s.spray += dt;
      if (s.spray > 0.11) {
        s.spray = 0;
        h.burst(x - Math.sign(s.drift) * 0.45, groundY + 0.16, z - 0.5, 4);
      }
    }

    const next = gates[s.gate];
    if (next && z >= next.z) {
      s.gate++;
      if (Math.abs(next.x - x) < 2.6) {
        s.points++;
        s.speed += 2.0;
        h.sound('bell');
        h.burst(x, y + 0.5, z, 12);
      }
    }

    poseSledder(dt, a, id(), x, y, z, angle, s.drift, tuck);

    if (z >= 49) {
      const score = Math.max(0, Math.round(1500 - s.secs * 55 + s.points * 160));
      const best = Math.max(score, records.sled || 0);
      records.sled = best;
      save();
      const prize = 1 + Math.floor(s.points / 2);
      h.reward(prize);
      h.challenge('You crossed the finish at Sled Hill.');
      h.burst(x, y + 1, z, 38);
      h.sound('win');
      a.shade.visible = a.penumbra.visible = true;
      a.model.rotation.set(0, 0, 0);
      finish = s.points + '/8 · ' + s.secs.toFixed(1) + 's · ' + score + ' pts';
      finishUntil = rangeTime() + 6500;
      h.toast('+' + prize + ' timber');
      sled = null;
      h.frame(11.5, 1.21, 0, 1.65, -3.2);
    }
  }

  function fish() {
    const f = fishing;
    if (!f) return;
    const t = rangeTime();
    if (t < f.bite) {
      h.toast('Too early', 1800);
      fishing = null;
      return;
    }
    if (!f.hooked) {
      f.hooked = true;
      f.end = t + 3800;
      f.last = t;
      h.sound('rush');
      h.burst(holes[f.index][0], 2.15, holes[f.index][1], 10);
      return;
    }
    if (t - f.last < 170) return;
    f.last = t;
    f.pulls++;
    h.sound('snowLand');
    h.burst(holes[f.index][0], 2.16, holes[f.index][1], 8);
    if (f.pulls < 3) return;

    const roll = Math.random();
    const rare = roll < (weatherAt(t).aurora > 0.36 ? 0.41 : 0.06);
    const species: CatchSpecies = rare
      ? 'Aurora char'
      : roll < 0.46
        ? 'Silver trout'
        : roll < 0.8
          ? 'Arctic grayling'
          : 'Lake whitefish';
    const size = Math.round((rare ? 48 : 15) + Math.random() * 43);
    records.fish = { ...records.fish, [species]: Math.max(size, records.fish?.[species] || 0) };
    save();
    h.reward(rare ? 5 : 2);
    h.challenge('You landed a ' + size + ' cm ' + species.toLowerCase() + '.');
    h.sound('win');
    art.splashFish(f.index, species, t);
    h.burst(holes[f.index][0], 2.25, holes[f.index][1], 24);
    h.toast(species + ' · ' + size + ' cm · +' + (rare ? 5 : 2), 3400);
    fishing = null;
  }

  function station() {
    return stations.findIndex((s) => near(s.x, s.z, 9.8));
  }
  function arrival(i: number) {
    const t = trainAt(0, now);
    return trainAt((i - t.stop + 4) % 4, now);
  }

  function prompt() {
    const p = position();
    if (p.x < 92) return;
    const r = rider(),
      f = fighter();
    if (r)
      return {
        label: trainAt(r.train, now).waiting ? 'Step off' : gettingOff ? 'Stay' : 'Exit next',
        run: exit,
      };
    if (sled) return { label: 'Jump', run: jump };
    if (fishing)
      return {
        label: fishing.hooked
          ? 'Reel (' + (3 - fishing.pulls) + ')'
          : now >= fishing.bite
            ? 'Hook!'
            : 'Pull',
        run: fish,
      };
    if (f && state.ends)
      return {
        label: f.ready > now ? 'Wait' : 'Throw',
        run: () => send('throw'),
      };
    if (inFort(p.x, p.z) && !state.result)
      return { label: 'Play', run: () => send('join') };
    if (near(282, -69, 6) || near(282, 51, 11))
      return { label: p.z > 0 ? 'Ride again' : 'Sled', run: startSled };
    if (near(282, -90, 5.8))
      return {
        label: 'Lift up',
        run: () => {
          h.actor().step(0, 282, -69, 0, 0, true);
          h.frame(11, 1.18, Math.PI, 0.6, 3);
        },
      };
    const i = station();
    if (i >= 0)
      return {
        label: queue === i ? 'Cancel' : 'Board',
        run: () => {
          if (queue === i) queue = -1;
          else if (arrival(i).waiting) send('train', i);
          else queue = i;
        },
      };
    const hole = find(holes, 3.35);
    if (hole >= 0)
      return {
        label: 'Fish',
        run: () => {
          const [hx, hz] = holes[hole];
          let dx = p.x - hx;
          let dz = p.z - hz;
          const d = Math.hypot(dx, dz);
          if (d < 0.25) {
            dx = 0.25;
            dz = 1.56;
          } else {
            dx = (dx / d) * 1.58;
            dz = (dz / d) * 1.58;
          }
          // Avoid overlapping props placed next to each hole.
          if ((hole < 2 && dx < -0.95 && Math.abs(dz) < 0.9) || (hole === 2 && dx > 0.95 && Math.abs(dz) < 0.9)) {
            dx = 0.2;
            dz = 1.58;
          }
          const sx = hx + dx;
          const sz = hz + dz;
          h.actor().step(0, sx, sz, Math.atan2(hx - sx, hz - sz), 0, true, 2.02);
          const t = rangeTime();
          const bite = t + 1600 + Math.random() * 2700;
          fishing = {
            index: hole,
            castAt: t,
            bite,
            end: bite + 2200,
            hooked: false,
            pulls: 0,
            last: 0,
          };
          lastBite = false;
          h.sound('rush');
        },
      };
  }

  const seconds = (milliseconds: number) => Math.max(0, Math.ceil(milliseconds / 1000)) + 's';

  // Ultra-low-text status pill: hidden during ordinary walking, minimal 1-line readout during active play.
  function status(): [string, string] | [] {
    const r = rider(),
      f = fighter(),
      i = station();
    if (r) {
      const t = trainAt(r.train, now);
      return [
        (t.waiting ? '' : '→ ') + stations[t.waiting ? t.stop : t.next].name + ' · ' + seconds(t.ms),
        '',
      ];
    }
    if (sled) {
      return [sled.points + '/8 · ' + Math.round(sled.speed * 3.6) + ' km/h', ''];
    }
    if (finish && now < finishUntil && near(282, 51, 14)) {
      return [finish, ''];
    }
    if (i >= 0) {
      const t = arrival(i);
      return [
        (queue === i ? 'Boarding · ' : t.waiting ? 'Departs · ' : 'Train · ') + seconds(t.ms),
        '',
      ];
    }
    if (fishing) {
      if (fishing.hooked) return ['Reel · ' + fishing.pulls + '/3', ''];
      if (now >= fishing.bite) return ['Hook!', ''];
      return ['Fishing', ''];
    }
    if (f) {
      return [
        'Red ' + state.scores[0] + ' – ' + state.scores[1] + ' Blue' + (state.ends ? ' · ' + seconds(state.ends - now) : ''),
        '',
      ];
    }
    return [];
  }

  function tick(dt: number) {
    const p = position();
    now = rangeTime();
    if (!net.connected) {
      sync();
      local.tick(now);
    }
    // Minimal quiet clock in top-left (just HH:MM, zero word clutter).
    const w = weatherAt(now);
    if (clock.textContent !== w.clock) clock.textContent = w.clock;

    if (queue >= 0) {
      if (station() !== queue) queue = -1;
      else if (arrival(queue).waiting) {
        send('train', queue);
        queue = -1;
      }
    }

    const newcomer = fighter();
    if (newcomer && !wasFighting) {
      const side = newcomer.side;
      const offset = Math.max(
        0,
        state.fighters.filter((f) => f.side === side).findIndex((f) => f.id === newcomer.id),
      );
      const zSlot = [0, 3, -3, 6, -6][offset % 5] ?? 0;
      h.actor().step(
        0,
        side ? 240 : 218,
        27 + zSlot,
        side ? -Math.PI / 2 : Math.PI / 2,
        0,
        true,
      );
      h.frame(11.8, 1.34, side ? Math.PI / 2 : -Math.PI / 2, 2.0, 0);
    }
    wasFighting = !!newcomer;

    const r = rider();
    if (r && !wasRiding) {
      const stopZ = stations[trainAt(r.train, now).stop].z;
      h.frame(11.2, 1.36, stopZ > 0 ? 0 : Math.PI, 0.85, 0);
      h.sound('bell');
    }
    if (!r && wasRiding) {
      const actor = h.actor();
      actor.shade.visible = actor.penumbra.visible = true;
    }
    wasRiding = !!r;
    if (r && gettingOff && trainAt(r.train, now).waiting) exit();

    if (fishing) {
      if (now >= fishing.end) {
        fishing = null;
        h.toast('Got away', 1800);
      } else if (!lastBite && now >= fishing.bite) {
        h.sound('bell');
        h.burst(holes[fishing.index][0], 2.1, holes[fishing.index][1], 12);
        lastBite = true;
      }
    }

    art.tick(dt, now, p, state);
    art.mark(id(), p, state, now);

    const [a, b] = status();
    panel.hidden = !a;
    if (a) {
      if (title.textContent !== a) title.textContent = a;
      if (desc.textContent !== (b || '')) desc.textContent = b || '';
      desc.hidden = !b;
      const f = fighter();
      wall.hidden = !f || !state.ends;
      if (f) wall.disabled = now < f.build;
      quit.hidden = !(f || fishing || sled);
      panel.classList.toggle('bite', !!fishing && now >= fishing.bite);
    }
  }

  function seat(a: Actor, r: AdventureState['riders'][number], dt: number) {
    const { x, z, yaw } = seatAt(r.train, r.seat, now);
    const t = trainAt(r.train, now);
    const sway = t.waiting || reducedMotion.matches ? 0 : Math.sin(now * 0.009 + r.seat) * 0.032;
    a.play('Sit', 1, 0.16, true);
    a.step(dt, x, z, yaw, 0, true, 3.88);
    a.shade.visible = a.penumbra.visible = false;
    if (a.pose.arms) {
      a.pose.tilt('Chest', sway * 0.6, 0, sway);
      a.pose.tilt(
        'Head',
        -0.04,
        Math.sin(now * 0.0012 + r.seat * 1.7) * (reducedMotion.matches ? 0 : 0.24),
        0,
      );
      for (const side of [-1, 1]) {
        a.pose.reach(side, a.pose.point(side * 0.21, 0.28, 0.34), 0.78, 0.72, 1.0, 0.2);
      }
    }
  }

  function fishPose(a: Actor, key: string, index: number, bite: boolean, castT = 1, pullBend = 0) {
    const p = a.root.position;
    const [hx, hz] = holes[index];
    const yaw = Math.atan2(hx - p.x, hz - p.z);
    if (a.pose.arms) {
      const castArc = castT < 1 ? Math.sin(castT * Math.PI) : 0;
      const breath = reducedMotion.matches ? 0 : Math.sin(now * 0.0032) * 0.025;
      const tug = pullBend * 0.18;
      a.pose.tilt('Chest', 0.12 - tug * 0.7 - castArc * 0.2, 0.08, 0);
      a.pose.tilt('Head', 0.18 - tug * 0.35, 0, 0);
      a.pose.reach(
        -1,
        a.pose.point(-0.22, 0.94 + breath + tug + castArc * 0.42, 0.34 + castArc * 0.16),
        1,
        0.75,
        0.95,
        0.2,
      );
      a.pose.reach(
        1,
        a.pose.point(-0.1, 1.02 + breath + tug + castArc * 0.36, 0.48 + castArc * 0.12),
        0.95,
        0.7,
        0.9,
        0.2,
      );
      a.root.updateMatrixWorld(true);
    }
    const handPos = a.pose.arms ? a.pose.palm(-1) : a.pose.point(-0.22, 0.94, 0.34);
    art.cast(key, handPos, yaw, index, bite, pullBend, now);
  }

  function throwing(a: Actor, key = id()) {
    const shot = state.shots.find((v) => v.by === key && now - v.at < 420);
    if (shot) {
      const angle = Math.atan2(shot.tx - shot.x, shot.tz - shot.z);
      const t = T.MathUtils.clamp((now - shot.at) / 420, 0, 1);
      a.root.rotation.y = angle;
      if (a.pose.arms) {
        if (t < 0.28) {
          const u = T.MathUtils.smoothstep(t, 0, 0.28);
          a.pose.crouch(0.06 * u);
          a.pose.tilt('Chest', -0.08 * u, -0.36 * u, 0);
          a.pose.tilt('Head', 0, 0.22 * u, 0);
          a.pose.reach(-1, a.pose.point(-0.36, 1.44, -0.24), u, 0.9, 0.6, 0.5);
          a.pose.reach(1, a.pose.point(0.24, 1.18, 0.42), u * 0.85, 0.7, 0.9, 0.2);
        } else if (t < 0.68) {
          const u = T.MathUtils.smoothstep(t, 0.28, 0.68);
          a.pose.tilt('Chest', -0.08 + 0.26 * u, -0.36 + 0.72 * u, 0);
          a.pose.reach(
            -1,
            a.pose.point(
              -0.36 + 0.22 * u,
              1.44 + 0.14 * Math.sin(u * Math.PI) - 0.34 * u,
              -0.24 + 0.98 * u,
            ),
            1,
            0.85,
            0.7,
            0.2,
          );
          a.pose.reach(1, a.pose.point(0.28, 1.04, 0.42 - 0.48 * u), 0.75, 0.7, 0.9, 0.3);
        } else {
          const u = 1 - T.MathUtils.smoothstep(t, 0.68, 1);
          a.pose.tilt('Chest', 0.18 * u, 0.36 * u, 0);
          a.pose.reach(-1, a.pose.point(-0.14, 1.1, 0.74), u, 0.8, 0.8, 0.2);
        }
      }
      return;
    }

    const f = state.fighters.find((v) => v.id === key);
    if (f && f.safe > now && f.safe - now > 1020 && a.pose.arms) {
      const k = T.MathUtils.clamp((f.safe - now - 1020) / 430, 0, 1);
      const w = Math.sin(k * Math.PI);
      a.pose.tilt('Chest', -0.24 * w, 0, 0.14 * w);
      a.pose.tilt('Head', -0.18 * w, 0, -0.1 * w);
      for (const side of [-1, 1]) {
        a.pose.reach(side, a.pose.point(side * 0.48, 1.18, 0.18), w * 0.75);
      }
    }
  }

  function move(dt: number, a: Actor, input: T.Vector2) {
    const r = rider();
    if (r) {
      seat(a, r, dt);
      return 'train';
    }
    if (sled) {
      slide(dt, a, input);
      return 'sled';
    }
    if (fishing) {
      const p = a.root.position;
      const [x, z] = holes[fishing.index];
      const castT = T.MathUtils.clamp((now - fishing.castAt) / 360, 0, 1);
      const pullPulse = fishing.last ? Math.max(0, 1 - (now - fishing.last) / 360) : 0;
      const pullBend = (fishing.hooked ? 0.45 : 0) + pullPulse * 0.65;
      a.play('Idle');
      a.step(dt, p.x, p.z, Math.atan2(x - p.x, z - p.z), 0, false, 2.02);
      fishPose(a, id(), fishing.index, lastBite, castT, pullBend);
      return 'iceFish';
    }
    return 'idle';
  }

  function remote(
    dt: number,
    key: string,
    a: Actor,
    action: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ) {
    art.mark(key, a.root.position, state, now);
    const r = rider(key);
    if (r) {
      seat(a, r, dt);
      return true;
    }
    if (action === 'iceFish') {
      const index = holes.findIndex(([bx, bz]) => Math.hypot(bx - x, bz - z) < 3.75);
      if (index >= 0) {
        a.play('Idle');
        a.step(dt, x, z, yaw, 0, false, 2.02);
        fishPose(a, key, index, false, 1, 0);
        return true;
      }
    }
    if (action === 'sled') {
      poseSledder(dt, a, key, x, y - 0.5, z, yaw, 0, 0.35);
      return true;
    }
    a.shade.visible = a.penumbra.visible = true;
    return false;
  }

  function resolve(p: T.Vector3, x: number, z: number): [number, number] {
    if (x < 88) return [x, z];

    // Fishing Lake log cabin.
    if (Math.abs(x - 145) < 3.35 && Math.abs(z + 61.5) < 2.8) return [p.x, p.z];

    // Snow Fort outer walls & breakable snow cover walls.
    if (Math.abs(x - 229) < 22 && Math.abs(z - 27) < 18) {
      const a = Math.abs(x - 229),
        b = Math.abs(z - 27);
      if (
        (a > 16.1 && a < 20 && b > 2.55 && b < 16) ||
        (b > 12.9 && b < 15.1 && a > 2.45 && a < 19)
      )
        return [p.x, p.z];
      for (const w of state.walls) {
        if (Math.abs(x - w.x) < 0.78 && Math.abs(z - w.z) < 2.05) {
          return [p.x, p.z];
        }
      }
    }

    for (const [bx, bz, rad] of art.blocks) {
      const dx = x - bx;
      const dz = z - bz;
      const min = rad + 0.3;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        x = bx + (dx / d) * min;
        z = bz + (dz / d) * min;
      }
    }

    if (art.trainHits(x, z, now) && !art.trainHits(p.x, p.z, now)) {
      return [p.x, p.z];
    }

    return [x, z];
  }

  return {
    tick,
    remote,
    throwing,
    drop: art.drop,
    prompt,
    move,
    jump,
    stop,
    exit,
    resolve,
    setClock: syncTime,

    get railView() {
      const r = rider();
      if (r) {
        const { yaw } = seatAt(r.train, 0, now);
        return yaw - Math.PI / 2 + 0.23;
      }
    },
    get busy() {
      return !!(sled || rider() || fishing || fighter());
    },
    get locked() {
      return !!(sled || rider() || fishing);
    },
    get status() {
      return {
        weather: weatherAt(now),
        state,
        queue,
        sled,
        fishing,
        id: id(),
        records,
        prompt: prompt()?.label,
      };
    },
  };
}
