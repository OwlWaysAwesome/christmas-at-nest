import { bounds, centres } from '../../../server/park.mjs';
import { Encounter } from '../encounter';
import type { Actor, loadCast } from '../cast';
import type { Swing } from '../swing';
import type { createNestNetwork, PairKind, ParkMessage, ParkVisitor } from '../net';
import type { VenueContext, VenueInput, Sport } from './events';
import { buildPark, stationAt } from './park';
import { clamp, smooth, V, PI } from './worldKit';

type Peer = { state: ParkVisitor; actor?: Actor };
type Invite = Extract<ParkMessage, { phase: 'social'; from: string }>;
const verbs = { hug: 'Hug', five: 'High five', dance: 'Dance with', twirl: 'Twirl with' };

export function parkWalk(
  ctx: VenueContext,
  net: ReturnType<typeof createNestNetwork>,
  ui: HTMLElement,
  cast: Awaited<ReturnType<typeof loadCast>>,
  swing: Swing,
  clear: () => void,
  select: (sport: Sport) => void,
) {
  const park = buildPark(ctx);
  const get = <E extends HTMLElement = HTMLElement>(id: string) => ui.querySelector<E>('#' + id)!;
  const controls = get('vSocial'),
    chat = get<HTMLFormElement>('vChat'),
    text = get<HTMLInputElement>('vMessage');
  const invite = get('vInvite');
  const actors = new Map<string, Peer>();
  const pos = V(),
    target = V(),
    speed = V(),
    eye = V(),
    look = V();
  let nearby: ParkVisitor | undefined, offer: Invite | undefined, meeting: Encounter | undefined;
  let heading = PI,
    yaw = 0,
    pitch = 0.32,
    radius = 10.6,
    vy = 0,
    lift = 0,
    last = 0,
    gesture = '',
    gestureTime = 0,
    step = 0;
  let arrival = 1,
    spawnX = 0,
    spawnZ = 14;
  let sentX = NaN,
    sentZ = NaN,
    sentAction = '',
    sentPlaying = false;
  const overlook = V(),
    center = V();
  let action = 'Idle',
    inPark = false;
  const touch = matchMedia('(pointer:coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  function arrive(x: number, z: number, reveal = false) {
    arrival = reveal && !reduced.matches ? 0 : 1;
    sentX = NaN;
    cancel();
    gestureTime = 0;
    pos.set(x, 0.075, z);
    target.copy(pos);
    speed.set(0, 0, 0);
    heading = PI;
    vy = lift = yaw = 0;
    pitch = 0.32;
    radius = 10.6;
    inPark = true;
    const a = ctx.player;
    park.root.add(a.root, a.shade, a.penumbra);
    a.setVisible(true);
    a.setSpeechBubble(null);
    a.floorHeight = 0.075;
    a.root.rotation.set(0, 0, 0);
    a.play('Idle');
    a.step(0, x, z, PI, 0, true);
  }
  function cancel(send = true) {
    if (send && offer) net.sendSport({ phase: 'social', action: 'cancel', token: offer.token });
    meeting = offer = undefined;
    invite.hidden = true;
  }
  function remove(id: string) {
    actors.get(id)?.actor?.dispose(park.root);
    actors.delete(id);
    if (offer && [offer.from, offer.to].includes(id)) cancel(false);
  }
  function clearAll() {
    spawnX = 0;
    spawnZ = 14;
    cancel(false);
    for (const id of actors.keys()) remove(id);
    nearby = undefined;
    inPark = false;
    controls.hidden = chat.hidden = true;
    gestureTime = 0;
    text.value = '';
    text.blur();
  }
  function receive(msg: ParkMessage | { phase: 'connection'; online: boolean }) {
    if (msg.phase === 'connection') {
      if (!msg.online) {
        for (const id of actors.keys()) remove(id);
        cancel(false);
      }
      return;
    }
    if (msg.phase === 'arrival') {
      spawnX = msg.x - centres[stationAt(msg.x)];
      spawnZ = msg.z;
      if (inPark && arrival < 1) {
        pos.set(msg.x, 0.075, msg.z);
        target.copy(pos);
      } else if (inPark) arrive(msg.x, msg.z);
      return;
    }
    if (msg.phase === 'gone') return remove(msg.from);
    if (msg.phase === 'say') {
      const actor = msg.from === net.selfId ? ctx.player : actors.get(msg.from)?.actor;
      actor?.setSpeechBubble(msg.text);
      return;
    }
    if (msg.phase === 'walk') {
      let peer = actors.get(msg.from);
      if (!peer) {
        const record: Peer = { state: msg };
        actors.set(msg.from, record);
        void cast.spawnExtraActor(msg.avatar, msg.name).then((a) => {
          if (actors.get(msg.from) !== record) {
            a.dispose(cast.group);
            return;
          }
          record.actor = a;
          a.village = false;
          a.floorHeight = 0.075;
          park.root.add(a.root, a.shade, a.penumbra);
          a.setVisible(false);
          a.step(0, msg.x, msg.z, msg.yaw, 0, true);
        });
      } else {
        if (peer.state.name !== msg.name) peer.actor?.setLabel(msg.name);
        peer.state = msg;
      }
      return;
    }
    if (msg.action === 'end') {
      if (offer?.token === msg.token) cancel(false);
      return;
    }
    const incoming = msg.to === net.selfId;
    const peer = actors.get(incoming ? msg.from : msg.to);
    if (!inPark || !peer?.actor || ctx.matches.locked) {
      net.sendSport({ phase: 'social', action: 'cancel', token: msg.token });
      return;
    }
    offer = msg;
    invite.hidden = msg.action === 'start';
    get('vAccept').hidden = !incoming;
    get('vInvitation').textContent = incoming
      ? verbs[msg.kind] + ' ' + peer.state.name + '?'
      : 'Waiting for ' + peer.state.name + '…';
    clear();
    speed.setScalar(0);
    if (msg.action === 'offer') {
      if (incoming) ctx.audio.cue('wave');
      return;
    }
    const a = incoming ? peer.actor : ctx.player,
      b = incoming ? ctx.player : peer.actor;
    a.step(0, msg.a[0], msg.a[1], PI, 0, true);
    b.step(0, msg.b[0], msg.b[1], 0, 0, true);
    meeting = new Encounter('peer:' + peer.state.from, msg.kind, a, b, swing, (q) => {
      ctx.audio.cue(msg.kind === 'five' ? 'cheer' : 'gift');
      ctx.burst(q, 0xffc95f, 24);
    });
  }
  function accept() {
    if (offer?.to === net.selfId)
      net.sendSport({ phase: 'social', action: 'accept', token: offer.token });
  }
  function invitePeer(kind: PairKind) {
    if (nearby && !offer && !lift)
      net.sendSport({ phase: 'social', action: 'offer', kind, to: nearby.from });
  }
  get('vAccept').onclick = accept;
  get('vDecline').onclick = () => cancel();
  get('vTalk').onclick = () => {
    clear();
    chat.hidden = false;
    text.focus();
  };
  get('vCancelChat').onclick = () => {
    chat.hidden = true;
    text.blur();
  };
  chat.onsubmit = (e) => {
    e.preventDefault();
    const line = text.value.trim();
    if (line) net.sendSport({ phase: 'say', text: line });
    text.value = '';
    chat.hidden = true;
    text.blur();
  };
  for (const k of Object.keys(verbs) as PairKind[]) get('v' + k).onclick = () => invitePeer(k);
  function wave() {
    gesture = 'Wave';
    gestureTime = 1.55;
    ctx.audio.cue('wave');
  }
  get('vWave').onclick = wave;
  function jump() {
    if (!offer && lift <= 0 && vy === 0) {
      vy = 5.1;
      ctx.audio.cue('jump');
    }
  }
  function key(e: KeyboardEvent) {
    if (!chat.hidden) {
      e.stopImmediatePropagation();
      if (e.code === 'Escape') get('vCancelChat').click();
      return true;
    }
    if (!inPark || ctx.matches.locked || e.type !== 'keydown' || e.repeat) return false;
    if (offer && e.code === 'Escape') cancel();
    else if (offer && e.code === 'KeyF') accept();
    else if ((e.code === 'Enter' || e.code === 'Slash') && net.connected) get('vTalk').click();
    else if (e.code === 'KeyE') wave();
    else if (e.code === 'Space') jump();
    else if (e.code === 'KeyG') invitePeer('hug');
    else if (e.code === 'KeyH') invitePeer('five');
    else if (e.code === 'KeyJ') invitePeer('dance');
    else if (e.code === 'KeyK') invitePeer('twirl');
    else return false;
    e.stopImmediatePropagation();
    e.preventDefault();
    return true;
  }
  function people(dt: number) {
    nearby = undefined;
    let closest = 4.1;
    for (const { actor: a, state: s } of actors.values()) {
      if (!a) continue;
      a.setVisible(!s.playing);
      if (s.playing) continue;
      const q = a.root.position;
      if (!meeting || !offer || (s.from !== offer.from && s.from !== offer.to)) {
        const w = Math.hypot(s.x - q.x, s.z - q.z) > 5 ? 1 : 1 - Math.exp(-dt * 18);
        const x = q.x + (s.x - q.x) * w,
          z = q.z + (s.z - q.z) * w;
        if (s.action === 'Walk' || s.action === 'Run')
          a.move(dt, x, z, s.yaw, s.action === 'Walk' ? 3.8 : 7.8, s.action === 'Run');
        else {
          a.play(s.action);
          a.step(dt, x, z, s.yaw, s.lift);
        }
      }
      const d = q.distanceTo(pos);
      if (d < closest) {
        closest = d;
        nearby = s;
      }
      a.showName(pos, ctx.camera, 6);
      a.updateShadow(pos);
    }
  }
  function update(dt: number, input: VenueInput, sport: Sport) {
    const a = ctx.player;
    if (!inPark) arrive(pos.x, pos.z);
    const moving = input.axes.lengthSq() > 0.01;
    if (moving && offer) cancel();
    const walkSpeed = input.sprint ? 8.6 : 4.65;
    const dx = input.axes.x * Math.cos(yaw) + input.axes.y * Math.sin(yaw);
    const dz = input.axes.y * Math.cos(yaw) - input.axes.x * Math.sin(yaw);
    const blend = 1 - Math.exp(-dt * (moving ? 12 : 18));
    speed.x += (dx * walkSpeed - speed.x) * blend;
    speed.z += (dz * walkSpeed - speed.z) * blend;
    if (moving) heading = Math.atan2(dx, dz);
    if (meeting) {
      const b = meeting.friend!;
      b.play('Idle');
      b.step(dt, meeting.focus.x, meeting.focus.z, meeting.heading + PI);
      meeting.move(dt);
      meeting.pose();
      pos.copy(a.root.position);
      heading = a.root.rotation.y;
      action = 'Idle';
      if (meeting.done) cancel();
    } else {
      pos.addScaledVector(speed, dt);
      for (const [x, z, r] of park.blocks) {
        const d = Math.hypot(pos.x - x, pos.z - z);
        if (d < r && d > 0) {
          pos.x = x + ((pos.x - x) * r) / d;
          pos.z = z + ((pos.z - z) * r) / d;
        }
      }
      pos.x = clamp(pos.x, bounds.left, bounds.right);
      pos.z = clamp(pos.z, bounds.front, bounds.back);
      vy -= dt * 13;
      lift += dt * vy;
      if (lift <= 0) vy = lift = 0;
      gestureTime -= dt;
      action =
        lift > 0
          ? 'Jump'
          : speed.length() > 0.18
            ? input.sprint
              ? 'Run'
              : 'Walk'
            : gestureTime > 0
              ? gesture
              : 'Idle';
      if (action === 'Walk' || action === 'Run') {
        a.moveBlended(dt, pos.x, pos.z, heading, speed.length(), input.sprint ? 1 : 0);
        if ((step -= dt) < 0) {
          ctx.audio.cue(pos.z < 6 ? 'woodStep' : 'step');
          step = input.sprint ? 0.23 : 0.36;
        }
      } else {
        a.play(action);
        a.step(dt, pos.x, pos.z, heading, lift);
      }
    }
    const station = stationAt(pos.x);
    if (station !== sport) select(station);
    const narrow = ctx.camera.aspect < 0.85;
    const range = radius * (narrow ? 1.26 : 1);
    target.lerp(pos, reduced.matches ? 1 : 1 - Math.exp(-dt * 10));
    eye
      .set(
        Math.sin(yaw) * range * Math.cos(pitch),
        1.48 + range * Math.sin(pitch),
        Math.cos(yaw) * range * Math.cos(pitch),
      )
      .add(target);
    look.set(-Math.sin(yaw) * 4.8, 1.24, -Math.cos(yaw) * 4.8).add(target);
    // Start above the whole fairground, then settle behind the arrival gate.
    // Direct control skips the fly-in, as does the reduced-motion preference.
    let fov = narrow ? 64 : 51;
    if (arrival < 1) {
      arrival = Math.min(
        1,
        arrival + dt * (moving || offer || input.pointerDown || lift > 0 ? 4 : 0.36),
      );
      const far = 1 - smooth(arrival, 0.08, 1);
      fov += far * (narrow ? 9 : Math.min(26, Math.max(8, 76 - 39 * ctx.camera.aspect)));
      const side = narrow ? pos.x * 0.72 : 0;
      eye.lerp(overlook.set(side, 18.6, narrow ? 34 : 38), far);
      look.lerp(center.set(side, 1, narrow ? 2 : -3), far);
    }
    ctx.view(eye, look, fov);
    a.showName(pos, ctx.camera);
    a.updateShadow(pos);
    people(dt);
    const near = Math.abs(pos.x - centres[station]) < 9.1 && pos.z < 6.8;
    ctx.hud({
      prompt: !offer && chat.hidden ? 'Play ' + station + (touch ? '' : ' · F') : null,
      hint:
        near || offer
          ? ''
          : touch
            ? 'Drag to look around'
            : 'WASD to move · Drag to look around · Shift to run',
      showJump: touch,
    });
    get('vTogether').hidden ||= !!offer || !chat.hidden;
    controls.hidden = !net.connected || !!offer || !chat.hidden;
    get('vPairActions').hidden = !nearby;
    const label = nearby?.name ?? '';
    if (get('vNear').textContent !== label) get('vNear').textContent = label;
  }
  function publish(playing: boolean) {
    if (playing) {
      if (inPark) {
        arrival = 1;
        for (const p of actors.values()) p.actor?.setVisible(false);
        cancel();
        chat.hidden = controls.hidden = true;
        inPark = false;
        speed.setScalar(0);
      }
    }
    const now = performance.now();
    const still =
      sentPlaying === playing &&
      (playing ||
        (action === sentAction && !lift && Math.hypot(pos.x - sentX, pos.z - sentZ) < 0.002));
    if (!net.connected || (sentPlaying === playing && now - last < (still ? 600 : 60))) return;
    last = now;
    sentX = pos.x;
    sentZ = pos.z;
    sentAction = action;
    sentPlaying = playing;
    net.sendSport({ phase: 'walk', x: pos.x, z: pos.z, lift, yaw: heading, action, playing });
  }
  return {
    park,
    arrive,
    clearAll,
    receive,
    update,
    publish,
    jump,
    key,
    travel(sport: Sport) {
      arrive(centres[sport] + spawnX, spawnZ);
    },
    rotate(x: number, y: number) {
      yaw -= x * 0.006;
      pitch = clamp(pitch + y * 0.005, 0.04, 0.96);
    },
    zoom(d: number) {
      arrival = 1;
      radius = clamp(radius + d * 0.009, 5, 16);
    },
    get status() {
      return {
        position: pos.toArray(),
        yaw,
        nearby: nearby?.name,
        meeting: meeting?.kind,
        peers: [...actors.values()].map((p) => p.state),
      };
    },
  };
}
