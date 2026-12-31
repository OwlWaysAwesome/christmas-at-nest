import * as T from 'three';
import {
  shop,
  seats,
  drinks,
  toppings,
  cafeService,
  pourMs,
  type CafeCommand,
  type CafeState,
} from '../../server/cafe.mjs';
import type { Actor, loadCast } from './cast';
import type { createNestNetwork } from './net';
import type { Palette } from '../world/timber';
import type { AudioModule } from '../world/types';
import { buildCafe, cup } from './cafeModel';
import { element as el } from './controls';
import { rangeTime } from './range/climate';
import './cafe.css';

const { x: X, z: Z, floor: Y } = shop;
const { damp, clamp, smoothstep } = T.MathUtils;
type Action = [string, () => void];
type Waypoint = [number, number];
export function createCafe(
  parent: T.Group,
  m: Palette,
  halo: T.Texture,
  cast: Awaited<ReturnType<typeof loadCast>>,
  net: ReturnType<typeof createNestNetwork>,
  audio: AudioModule,
  h: {
    lane: () => number;
    actor: () => Actor;
    person: (id: string) => Actor | undefined;
    name: (id: string) => string;
    reset: () => void;
    leave: () => void;
    served: () => void;
    reward: () => void;
  },
) {
  const model = buildCafe(parent, m, halo);
  const ui = el('cafe'),
    hud = el('hud'),
    actions = el('cafeActions'),
    gauge = el('cafeGauge');
  const title = ui.querySelector('strong')!,
    note = ui.querySelector('span')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const villagers: Actor[] = [];
  for (const [i, id] of (['grandpa', 'boy_striped', 'girl_pigtails'] as const).entries())
    void cast.spawnExtraActor(id, '').then((a) => {
      a.setVisible(false);
      villagers[i] = a;
    });
  const guestNames = ['Finn', 'Pip'];
  const curtains = new Set<T.Material>();
  model.shell.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Sprite) {
      o.material = o.material.clone();
      o.material.userData.full = o.material.opacity;
      curtains.add(o.material);
    }
  });
  let active = false,
    open = 0,
    stepDistance = 0,
    auto: Waypoint[] = [],
    arrive: (() => void) | undefined;
  let page: 'main' | 'order' | 'seat' = 'main',
    opts: Action[] = [],
    signature = '',
    message = '',
    until = 0;
  const framing = new T.Vector3();
  let radius = 0,
    tiltNow = 1.15;
  let waiting = false,
    orderedAt = 0,
    thanked = -1,
    seat = -1,
    working = false,
    elapsed = 0;
  const self = () => net.selfId || 'local';
  let offline = cafeService(receive),
    state = offline.snapshot();
  const cupLibrary = new Map<number, T.Group>();
  function fullCup(n: number, top = n) {
    const key = 3 * n + top;
    if (!cupLibrary.has(key)) cupLibrary.set(key, cup(n, top));
    return cupLibrary.get(key)!.clone();
  }
  let shown: T.Group | undefined,
    recipe = -1;
  const holders = new Map<Actor, { n: number; mesh: T.Group }>();
  function tell(s: string, ms = 2000) {
    message = s;
    until = rangeTime() + ms;
  }
  function send(op: CafeCommand['op'], n?: number) {
    const msg = { op, n, ticket: state.ticket?.id };
    if (net.connected) net.sendCafe(msg);
    else offline.receive(self(), msg, rangeTime());
  }
  function walk(path: Waypoint[], done?: () => void) {
    auto = path;
    arrive = done;
  }
  function aisle(): Waypoint[] {
    const p = h.actor().root.position,
      x = p.x - X,
      z = p.z - Z;
    if (z < -1.75)
      return [
        [3.77, -2.42],
        [3.77, 0.38],
      ];
    if (Math.abs(x) > 1.63 && z > 1)
      return [
        [x, z > 2.45 ? 3.26 : 0.53],
        [0, z > 2.45 ? 3.26 : 0.53],
      ];
    return [];
  }
  function queueAtCounter(done: () => void) {
    walk([...aisle(), [0, 0.53], [0, 0.08]], () => {
      h.actor().root.rotation.y = Math.PI;
      done();
    });
  }
  function receive(next: CafeState | null) {
    if (!next) {
      offline = cafeService(receive);
      next = offline.snapshot();
      waiting = false;
      if (active) tell('Local service · friends offline');
    }
    if (!active) {
      state = next;
      return;
    }
    const id = self(),
      now = rangeTime(),
      before = working,
      oldSeat = seat;
    working = next.staff === id;
    seat = next.chairs.indexOf(id);
    if (working && !before) {
      audio.cue('doorbell');
      walk([...aisle(), [0, 0.46], [3.76, 0.46], [3.76, -2.29], [0, -2.29]], () => {
        h.actor().root.rotation.y = 0;
      });
    } else if (!working && before) {
      walk([...aisle(), [0, 0.5]]);
      tell(state.served + ' served · ' + state.stars + ' stars', 3200);
    }
    if (seat >= 0 && seat !== oldSeat) {
      const s = seats[seat];
      walk([...aisle(), [0, 0.61], [s.x, 0.61], [s.x, s.z]], () => audio.cue('sit'));
    } else if (oldSeat >= 0 && seat < 0) {
      walk([[seats[oldSeat].x, 0.61]]);
    }
    if (next.last && next.last.id !== state.last?.id && now - next.last.time < 2500) {
      if (next.last.guest === id) {
        waiting = false;
        tell(drinks[next.last.drink] + ' is ready!', 2450);
        audio.cue('gift');
      }
      if (working && next.last.points) {
        h.served();
        audio.cue('win');
        if (next.served % 3 === 0) h.reward();
      }
    }
    if (waiting && next.cups.some(([owner]) => owner === id) && !auto.length) waiting = false;
    if (
      working &&
      next.ticket?.base !== undefined &&
      next.ticket.base >= 0 &&
      next.ticket.poured !== state.ticket?.poured
    )
      audio.cue('iceGlide');
    state = next;
  }
  net.watchCafe(receive);
  function enter() {
    if (active) return;
    active = true;
    page = 'main';
    signature = '';
    waiting = false;
    seat = -1;
    elapsed = 0;
    until = 0;
    state = offline.snapshot();
    h.reset();
    const a = h.actor();
    a.step(0, X, Z + 3.89, Math.PI, 0, true, Y);
    radius = 0;
    walk([[h.lane(), 2.63]]);
    ui.hidden = false;
    hud.dataset.cafe = '';
    audio.cue('doorbell');
  }
  function leave(travel = false) {
    if (!active) return;
    for (const { mesh } of holders.values()) mesh.removeFromParent();
    holders.clear();
    active = false;
    seat = -1;
    working = false;
    waiting = false;
    walk([]);
    send('leave');
    ui.hidden = true;
    delete hud.dataset.cafe;
    if (!travel) {
      h.actor().step(0, X, Z + 5.36, 0, 0, true);
      h.leave();
      audio.cue('doorbell');
    }
  }
  function stop() {
    if (page !== 'main') {
      page = 'main';
      return;
    }
    if (working) send('stop');
    else if (seat >= 0) send('stand');
    else leave();
  }
  const list = (labels: string[], fn: (n: number) => void): Action[] =>
    labels.map((s, n) => [s, () => fn(n)]);
  function draw(now: number) {
    const t = state.ticket,
      last = state.last;
    const drink = state.cups.find(([id]) => id === self())?.[1];
    const place = state.queue.indexOf(self());
    if (waiting && place < 0 && t?.guest !== self() && now - orderedAt > 15000) waiting = false;
    let head = 'nestcafe',
      line = 'Take a break or work a shift';
    let buttons: Action[] = [],
      progress = -1;
    if (working) {
      head = 'Barista · ' + state.served + ' served · ' + state.stars + ' ★';
      if (!t)
        line = last?.points
          ? 'Served! +' + last.points + ' ★ · ' + state.streak + ' in a row'
          : 'Next order…';
      else {
        const name = t.guest ? h.name(t.guest) : guestNames[t.id % 2];
        line = name + ' · ' + drinks[t.drink] + ' + ' + toppings[t.top];
        const age = now - t.poured;
        if (t.base < 0) {
          buttons = list(drinks, (n) => {
            if (auto.length) return;
            const ticket = t.id;
            walk([[(n - 1) * 1.8, -2.22]], () => {
              h.actor().root.rotation.y = 0;
              if (state.ticket?.id === ticket) send('pour', n);
            });
          });
        } else if (age < pourMs) {
          progress = clamp(age / pourMs, 0, 1);
          head = 'Pouring ' + drinks[t.base] + '…';
        } else if (t.base !== t.drink || (t.finish >= 0 && t.finish !== t.top)) {
          head = 'Try again · ' + (t.base !== t.drink ? 'wrong drink' : 'wrong topping');
          buttons = [['Remake', () => send('clear')]];
        } else if (t.finish < 0) {
          buttons = list(toppings, (n) => {
            send('top', n);
            audio.cue('woodStep');
          });
        } else
          buttons = [
            [
              'Serve ' + name,
              () => {
                if (auto.length) return;
                walk([[0, -2.2]], () => {
                  h.actor().root.rotation.y = 0;
                  if (state.ticket?.id === t.id) send('serve');
                });
              },
            ],
          ];
      }
      buttons.push(['End shift', stop]);
    } else if (seat >= 0) {
      head = 'Table ' + (seat < 2 ? 'by the pines' : 'by the trail');
      line = waiting
        ? 'Your drink is on the way'
        : drink !== undefined
          ? drinks[drink] + ' · enjoy the view'
          : 'A quiet spot with friends';
      if (drink !== undefined)
        buttons.push([
          'Sip',
          () => {
            send('sip');
            audio.cue('sit');
          },
        ]);
      else if (!waiting)
        buttons.push([
          'Order',
          () => {
            send('stand');
            page = 'order';
          },
        ]);
      buttons.push(['Stand up', stop]);
    } else if (page === 'order') {
      line = 'Choose a drink · on the house';
      buttons = list(drinks, (n) => {
        page = 'main';
        waiting = true;
        orderedAt = now;
        queueAtCounter(() => {
          send('order', n);
          audio.cue('bell');
        });
      });
      buttons.push(['Back', stop]);
    } else if (page === 'seat') {
      line = 'Pick a free chair';
      seats.forEach((_, i) => {
        if (!state.chairs[i])
          buttons.push([
            ['Pine 1', 'Pine 2', 'Trail 1', 'Trail 2'][i],
            () => {
              page = 'main';
              send('sit', i);
            },
          ]);
      });
      if (!buttons.length) line = 'All chairs are taken';
      buttons.push(['Back', stop]);
    } else {
      if (state.staff) line = h.name(state.staff) + ' is serving';
      if (waiting)
        line =
          place >= 0 ? 'In line · ' + (place + (t ? 1 : 0)) + ' ahead' : 'Order sent · take a seat';
      else
        buttons.push([
          drink !== undefined ? 'Refill' : 'Order',
          () => {
            page = 'order';
          },
        ]);
      buttons.push([
        'Sit',
        () => {
          page = 'seat';
        },
      ]);
      if (!state.staff && !waiting) buttons.push(['Work a shift', () => send('staff')]);
      buttons.push(['Leave', stop]);
    }
    const transit = auto.length > 0 && (waiting || working || seat >= 0);
    if (transit) {
      line = working
        ? 'Moving behind the counter…'
        : seat >= 0
          ? 'Finding your chair…'
          : 'Heading to the counter…';
      buttons = buttons.filter(([s]) => s === 'End shift' || s === 'Leave' || s === 'Stand up');
    }
    opts = buttons;
    if (!working && until > now) line = message;
    if (title.textContent !== head) title.textContent = head;
    if (note.textContent !== line) note.textContent = line;
    gauge.hidden = progress < 0;
    if (progress >= 0)
      gauge.firstElementChild!.setAttribute('style', 'transform:scaleX(' + progress + ')');

    const key = buttons.map((b) => b[0]).join('|');
    if (key === signature) return;
    signature = key;
    actions.replaceChildren(
      ...buttons.map(([s], i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = s;
        b.setAttribute('aria-keyshortcuts', String(i + 1));
        b.dataset.choice = String(i + 1);
        b.onclick = () => {
          b.blur();
          opts[i]?.[1]();
        };
        return b;
      }),
    );
  }
  function press(index?: number) {
    if (!active) return;
    if (index === undefined && ['End shift', 'Leave', 'Stand up', 'Back'].includes(opts[0]?.[0]))
      return;
    opts[index ?? 0]?.[1]();
  }
  function move(dt: number, dir: T.Vector2, az: number) {
    elapsed += dt;
    const a = h.actor(),
      p = a.root.position;
    let x = p.x - X,
      z = p.z - Z,
      yaw = a.root.rotation.y;
    const moving = dir.lengthSq() > 0.012;
    if (moving && seat >= 0 && !auto.length) send('stand');
    if (auto.length) {
      const [tx, tz] = auto[0],
        dx = tx - x,
        dz = tz - z,
        d = Math.hypot(dx, dz),
        k = Math.min(1, (dt * 3.65) / Math.max(0.001, d));
      x += dx * k;
      z += dz * k;
      if (d > 0.005) yaw = Math.atan2(dx, dz);
      if (k >= 1) auto.shift();
    } else if (moving && seat < 0) {
      const dx = dir.x * Math.cos(az) + dir.y * Math.sin(az),
        dz = dir.y * Math.cos(az) - dir.x * Math.sin(az);
      x = clamp(x + dx * dt * 2.67, -5, 5);
      z = clamp(z + dz * dt * 2.67, working ? -2.84 : -2.8, 3.66);
      yaw = Math.atan2(dx, dz);
      if (working) z = Math.min(-2.06, z);
      else {
        if (Math.abs(x) < 3.46 && z < -0.17) z = -0.17;
        for (const side of [-1, 1]) {
          const gap = 1.08 - Math.abs(z - 1.88),
            edge = 1.73 - Math.abs(x - side * 3.36);
          if (gap > 0 && edge > 0) {
            if (gap < edge) z += Math.sign(z - 1.88 || 1) * gap;
            else x += Math.sign(x - side * 3.36 || 1) * edge;
          }
        }
        if (z > 3.57 && Math.abs(x) < 0.9 && dz > 0.1 && elapsed > 1) {
          leave();
          return 'idle';
        }
      }
    }
    const dist = Math.hypot(x + X - p.x, z + Z - p.z),
      sitting = seat >= 0 && !auto.length;
    const action = sitting ? 'sit' : dist > 0.002 ? 'walk' : 'idle';
    if (action === 'walk') {
      a.move(dt, X + x, Z + z, yaw, dist / dt, false);
      stepDistance += dist;
      if (stepDistance > 0.66) {
        stepDistance = 0;
        audio.cue('woodStep');
      }
    } else a.play(sitting ? 'Sit' : 'Idle');
    if (action !== 'walk')
      a.step(dt, X + x, Z + z, sitting ? seats[seat].yaw : yaw, 0, false, Y + (sitting ? 0.51 : 0));
    else p.y = Y;
    if (!auto.length && arrive) {
      const done = arrive;
      arrive = undefined;
      done();
    }
    return action;
  }
  const focus = new T.Vector3(),
    eye = new T.Vector3(),
    angle = new T.Spherical();
  function frame(
    camera: T.PerspectiveCamera,
    az: number,
    phi: number,
    distance: number,
    dt: number,
    snap: boolean,
  ) {
    open = snap || reduced.matches ? Number(active) : damp(open, Number(active), 5.9, dt);
    const alpha = 1 - smoothstep(open, 0.03, 0.69);
    model.shell.visible = alpha > 0.001;
    model.room.visible = open > 0.025;
    model.door.rotation.y = -1.51 * smoothstep(open, 0, 0.43);
    for (const mat of curtains) {
      const transparent = alpha < 1 || mat instanceof T.SpriteMaterial;
      if (mat.transparent !== transparent) {
        mat.transparent = transparent;
        mat.needsUpdate = true;
        mat.depthWrite = !transparent;
      }
      mat.opacity = alpha * mat.userData.full;
    }
    if (open < 0.001) return;
    const p = h.actor().root.position;
    const t = smoothstep(open, 0, 1);
    const target = seat >= 0 ? seats[seat] : null;
    const zoom = clamp(distance / 14.2, 0.56, 1.55);
    const portrait = camera.aspect < 0.9;
    const wide = working ? 7.65 : target ? (portrait ? 6.32 : 5.6) : 9.4;
    const tilt = clamp(phi - 0.22 - (working ? 0.32 : 0), 0.43, 1.36);
    const back = Math.cos(az);
    model.back.visible = back > -0.4;
    model.sides[0].visible = Math.sin(az) > -0.57;
    model.sides[1].visible = Math.sin(az) < 0.57;
    model.lamps.visible = tilt > 1.05;
    focus.set(
      target
        ? X + Math.sign(target.x) * 3.36
        : working
          ? X + (p.x - X) * 0.48
          : T.MathUtils.lerp(X, p.x, portrait ? 0.87 : 0.67),
      Y + (target ? 1 : 1.23),
      target ? Z + 1.88 : working ? Z - 1.2 : T.MathUtils.lerp(Z - 0.4, p.z, 0.54),
    );
    const k = !radius || reduced.matches ? 1 : 1 - Math.exp(-dt * 5);
    framing.lerp(focus, k);
    radius = T.MathUtils.lerp(radius, wide * zoom, k);
    tiltNow = T.MathUtils.lerp(tiltNow, tilt, k);
    focus.copy(framing);
    eye.copy(focus).add(new T.Vector3().setFromSpherical(angle.set(radius, tiltNow, az)));
    camera.position.lerp(eye, t);
    camera.quaternion.slerp(
      new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, focus, camera.up)),
      t,
    );
    camera.fov = T.MathUtils.lerp(camera.fov, portrait ? 62 : 46, t);
    camera.updateProjectionMatrix();
  }
  function tick(dt: number, time: number, camera: T.PerspectiveCamera) {
    const now = rangeTime();
    if (!net.connected) offline.tick(now);
    const p = h.actor().root.position,
      d = Math.hypot(p.x - X, p.z - Z);
    model.root.visible = d < 72;
    model.light.intensity = d > 18 ? 0 : active ? 17 : 6;
    for (const v of villagers) if (v) v.setVisible(active);
    if (!active) return;
    draw(now);
    const t = state.ticket,
      last = state.last,
      after = (now - (last?.time ?? 0)) / 1000;
    const barista = villagers[0];
    const n = t ? (state.staff ? t.base : t.drink) : -1,
      spout = (n - 1) * 1.8;
    const flow =
      t && n >= 0 ? clamp((now - (state.staff ? t.poured : t.start + 700)) / pourMs, 0, 1) : 0;
    const staff = state.staff ? h.person(state.staff) : barista;
    if (barista) {
      const pos = barista.root.position,
        dx = state.staff ? -4.21 : n < 0 || flow === 1 ? 0 : spout;
      const x = Math.abs(pos.x - X) > 5 ? dx : damp(pos.x - X, dx, 5, dt);
      barista.play(Math.abs(x - dx) > 0.12 ? 'Walk' : 'Idle');
      barista.step(dt, X + x, Z - 2.25, 0, 0, true, Y);
    }
    if (staff && n >= 0) {
      staff.pose.reach(1, new T.Vector3(X + spout + 0.06, Y + 1.66, Z - 1.16), 0.9);
      staff.pose.tilt('Head', 0.25);
    }
    let regular: Actor | undefined;
    for (const [i, v] of villagers.entries()) {
      if (!i || !v) continue;
      const order = t && !t.guest ? t : last && !last.guest && after < 2.38 ? last : null;
      const on = order && order.id % 2 === i - 1;
      if (!on) {
        v.setVisible(false);
        continue;
      }
      const departing = order === last;
      if (departing) {
        regular = v;
        if (thanked !== order.id) {
          thanked = order.id;
          v.setSpeechBubble(['Just right!', 'Thanks!', 'So good!'][order.drink], 1.75);
        }
      }
      const progress = departing
        ? 1 - smoothstep(after, 0.6, 2.38)
        : smoothstep((now - t!.start) / 1000, 0, 1.62);
      v.play(progress < 0.99 ? 'Walk' : departing ? 'Cheer' : 'Idle');
      v.step(
        dt,
        X + (departing ? 0.71 : 0) * (1 - progress),
        Z + 3.64 - progress * 3.56,
        departing && after > 0.6 ? 0 : Math.PI,
        0,
        true,
        Y,
      );
    }
    for (const v of villagers)
      if (v?.root.visible) {
        v.updateShadow(p);
        v.showName(p, camera);
      }
    model.stream.visible = flow > 0 && flow < 1;
    model.stream.position.set(spout + 0.145, 1.39, -1.14);
    model.stream.scale.y = 0.155;
    const finish = t ? (state.staff ? t.finish : flow === 1 ? t.top : -1) : -1;
    const nextRecipe = n < 0 || finish < 0 ? -1 : n * 3 + finish;
    if (recipe !== nextRecipe) {
      recipe = nextRecipe;
      shown?.removeFromParent();
      shown = undefined;
      if (recipe >= 0) {
        shown = fullCup(n, finish);
        model.room.add(shown);
      }
    }
    const serving =
      finish >= 0 && staff ? 1 - smoothstep(Math.abs(staff.root.position.x - X), 0, 1.8) : 0;
    if (shown)
      shown.position.set(
        T.MathUtils.lerp(spout + 0.145, 0.33, serving),
        1.13,
        -1.14 + 0.46 * serving,
      );
    for (const [i, g] of model.cups.entries()) {
      g.visible = i === n && finish < 0;
      if (g.visible) g.position.set(spout + 0.145, 1.13, -1.14);
    }
    model.steam.visible = n >= 0 && flow > 0.32 && !reduced.matches;
    if (model.steam.visible) {
      model.steam.position.copy((shown ?? model.cups[n]).position);
      model.steam.children.forEach((p, i) => {
        const u = (time * 0.93 + i / 6) % 1;
        p.position.set(0.053 * Math.sin(7 * u), 0.29 + 0.44 * u, 0.034 * Math.cos(u * 7));
        p.scale.setScalar(0.048 * (1 - u));
      });
    }
    const visible = new Set<Actor>();
    const customers: [string, number][] = [...state.cups];
    if (regular && last) customers.push(['', last.drink]);
    for (const [id, drink] of customers) {
      const a = id ? h.person(id) : regular;
      if (!a?.root.visible) continue;
      visible.add(a);
      let held = holders.get(a);
      if (held?.n !== drink) {
        held?.mesh.removeFromParent();
        held = { n: drink, mesh: fullCup(drink, id ? drink : last!.top) };
        a.root.add(held.mesh);
        holders.set(a, held);
      }
      const sipAt = state.sips.find(([owner]) => owner === id)?.[1] ?? 0;
      const sip = Math.sin(Math.PI * clamp((now - sipAt) / 1800, 0, 1));
      const y = a.scale * 0.48 - (state.chairs.includes(id) ? 0.26 : 0);
      a.pose.reach(1, a.pose.point(0.296 - 0.15 * sip, y + 0.23 * sip, 0.36), 0.99);
      const mug = held.mesh;
      mug.visible = true;
      mug.scale.setScalar(0.8);
      mug.position.copy(a.root.worldToLocal(a.pose.palm(1)));
      mug.position.y -= 0.1;
      mug.position.z += 0.047;
      mug.rotation.x = -0.63 * sip;
    }
    for (const [a, item] of holders)
      if (!visible.has(a)) {
        item.mesh.removeFromParent();
        holders.delete(a);
      }
    model.stream.rotation.y = time;
  }
  return {
    get active() {
      return active;
    },
    get working() {
      return working;
    },
    get status() {
      return { active, seat, working, walking: !!auto.length, state, page, open };
    },
    villagers,
    enter,
    leave,
    press,
    stop,
    tick,
    frame,
    move,
    near(p: { x: number; z: number }) {
      return Math.abs(p.x - X) < 1.47 && Math.abs(p.z - Z - 4.4) < 1.6;
    },
    holds(a: Actor) {
      return holders.get(a)?.mesh.visible;
    },
  };
}
