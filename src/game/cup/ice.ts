import * as T from 'three';
import { COOLDOWN, PUCK, R, vault, type Effect, type Rink } from '../../../server/rink.mjs';
import type { StageHandle } from '../../stageblock/stage';
import type { AudioModule, WorldBuildContext } from '../../world/types';
import { part } from '../../world/timber';
import { sculpt } from '../../characters/sculpt';
import { V, clamp, smooth } from '../games/worldKit';
import { arena, units, X, Z } from './arena';
import { coats } from './paint';
import { penguin, starShape } from './skater';

const tau = Math.PI * 2;
const colors = ['#a8123c', '#00607a'];
type Point = { x: number; y: number };

export function ice(
  stage: StageHandle,
  ctx: WorldBuildContext,
  root: HTMLDialogElement,
  field: HTMLElement,
  audio: AudioModule,
) {
  const venue = arena(ctx);
  const { scene, satin, halo } = venue;
  const camera = new T.PerspectiveCamera(32, 1, 0.12, 540);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const skaters = [penguin(scene, 0, satin), penguin(scene, 1, satin)];
  const disc = part(scene),
    puck = sculpt(disc, satin);
  puck.piece(new T.CylinderGeometry(PUCK / units, PUCK / units, 0.358, 32), '#101933', 0, 0.186, 0);
  puck.piece(new T.CylinderGeometry(0.54, 0.54, 0.057, 32), '#ffe684', 0, 0.269, 0);
  puck.piece(starShape().scale(0.338, 0.338, 0.05), '#ffce45', 0, 0.377, 0, 0, -Math.PI / 2);
  puck.finish();
  // A thin gold outline remains visible when a skater crosses the puck.
  // Only draw the parts behind an existing surface.
  const trace = new T.Mesh(
    new T.RingGeometry(0.39, 0.51, 36),
    new T.MeshBasicMaterial({
      color: '#ffe078',
      toneMapped: false,
      transparent: true,
      depthFunc: T.GreaterDepth,
      depthWrite: false,
    }),
  );
  trace.renderOrder = 3;
  scene.add(trace);
  const ringGeometry = new T.RingGeometry(0.89, 1, 52).rotateX(-Math.PI / 2);
  const cursor = new T.Mesh(ringGeometry, new T.MeshBasicMaterial({ color: 0x17387a }));
  scene.add(cursor);
  const rings = coats.map((color) => {
    const ring = new T.Mesh(ringGeometry, new T.MeshBasicMaterial({ color, toneMapped: false }));
    const meter = new T.Mesh(
      new T.RingGeometry(1.04, 1.13, 60),
      new T.MeshBasicMaterial({ color: '#fff7ba', toneMapped: false }),
    );
    meter.rotation.x = -Math.PI / 2;
    ring.add(meter);
    ring.scale.setScalar(R / units);
    scene.add(ring);
    return { ring, meter };
  });
  const mine = sculpt(scene, satin);
  mine.oval('#c5123b', 0, 0, 0, 0.55);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    mine.piece(
      new T.ConeGeometry(0.17, 0.49, 6),
      '#721830',
      0.611 * Math.sin(a),
      0.611 * Math.cos(a),
      0,
      -a,
    );
  }
  for (const i of [-1, 1]) mine.block('#fff7d8', 0, 0, 0.55, 0.15, 0.665, 0.085, i * 0.785);
  const bomb = mine.finish();
  scene.remove(bomb);
  const star = starShape();
  const stars = new T.MeshPhongMaterial({
    color: 0xffffff,
    shininess: 42,
    toneMapped: false,
    emissive: 0x230e00,
  });
  const shade = new T.MeshBasicMaterial({
    map: halo,
    transparent: true,
    depthWrite: false,
    color: 0x14366b,
    opacity: 0.53,
  });
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const batch = (geometry: T.BufferGeometry, material: T.Material, capacity = 32) => {
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const shadows = batch(plane, shade, 40),
    pickups = batch(star, stars),
    mines = batch(bomb.geometry, satin);
  const markers = batch(ringGeometry, new T.MeshBasicMaterial({ toneMapped: false }));
  const spray = batch(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ toneMapped: false }),
    240,
  );
  const pools = [shadows, pickups, mines, markers, spray];
  const stamp = new T.Object3D(),
    tint = new T.Color();
  function instance(
    pool: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    size: number,
    color?: string,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    if (pool.count >= pool.instanceMatrix.count) return;
    stamp.position.set(x, y, z);
    stamp.rotation.set(rx, ry, rz, 'YXZ');
    stamp.scale.setScalar(size);
    stamp.updateMatrix();
    if (color) pool.setColorAt(pool.count, tint.set(color));
    pool.setMatrixAt(pool.count++, stamp.matrix);
  }
  function shadow(x: number, z: number, size: number) {
    instance(shadows, x, 0.014, z, size);
  }

  let width = 0,
    height = 0,
    portrait = false,
    view = 0,
    end = 0,
    time = 0,
    cheer = 0,
    winner = -1;
  const ray = new T.Raycaster(),
    floor = new T.Plane(V(0, 1, 0), 0),
    aim = V(),
    look = V();
  const pointer = new T.Vector2();
  function point(x: number, y: number) {
    const rect = root.getBoundingClientRect();
    pointer.set(((x - rect.left) * 2) / width - 1, 1 - ((y - rect.top) * 2) / height);
    ray.setFromCamera(pointer, camera);
    if (!ray.ray.intersectPlane(floor, aim)) ray.ray.at(120, aim);
    return { x: aim.x * units + 450, y: aim.z * units + 270 };
  }
  function resize() {
    width = root.clientWidth || innerWidth;
    height = root.clientHeight || innerHeight;
    camera.aspect = width / height;
    portrait = width < height;
  }
  // Frame the entire playing volume, including the far player's hat.
  // The projection shift balances the foreshortened far and near edges.
  function matchView(s: Rink, dt: number, seat: number) {
    const behind = view === 1,
      high = view === 2;
    // Look down the length of the ice from the local goal. Keyboard
    // steering uses this same signed quarter turn on both sides.
    end = behind ? (seat === 1 ? -1 : 1) : portrait ? 1 : 0;
    const intro = reduced.matches ? 0 : 1 - smooth(s.tick, 0, 200);
    const angle = behind ? (portrait ? 37 : 27) : (high ? 69 : portrait ? 55 : 44) - intro * 19;
    const pitch = (angle * Math.PI) / 180;
    const depth = end ? 16.2 : 9.65,
      span = end ? 9.78 : 16.74;
    const sin = Math.sin(pitch),
      cos = Math.cos(pitch);
    camera.fov = behind ? (portrait ? 46 : 48) : portrait ? 33 : 34;
    const tangent = Math.tan((camera.fov * Math.PI) / 360);
    const safeHeight = clamp(1 - 146 / height, 0.64, 0.88);
    let d = Math.max(
      span / (camera.aspect * tangent) + depth * cos,
      (depth * sin + 1.57 * cos) / (tangent * safeHeight) + 1.82,
    );
    // Allow extra room for the near edge in the low goal camera.
    if (behind) {
      const limit = tangent * safeHeight * 2;
      while (
        (depth * sin) / (d - depth * cos) +
          (depth * sin + 2.78 * cos) / (d + depth * cos - 2.78 * sin) >
        limit
      )
        d += 0.25;
    }
    const near = (depth * sin) / (d - depth * cos);
    const far = (depth * sin + 2.78 * cos) / (d + depth * cos - 2.78 * sin);
    const focus = s.game === 'hockey' ? s.puck : s.players[0];
    const drift = reduced.matches || high || s.game === 'rush' ? 0 : behind ? 0.052 : 0.027;
    look.lerp(aim.set(X(focus.x) * drift, 0, Z(focus.y) * drift), 1 - Math.exp(-dt * 4));
    camera.position.set(-end * d * cos, d * sin, end ? 0 : d * cos).add(look);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] = (far - near) / (2 * tangent);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  }

  const v = V();
  function label(text = '', className = '') {
    const tag = document.createElement('span');
    tag.className = 'ice-call ' + className;
    tag.textContent = text;
    field.append(tag);
    return tag;
  }
  function place(tag: HTMLElement, x: number, h: number, z: number, rise = 0) {
    v.set(x, h, z).project(camera);
    const u = clamp(((v.x + 1) * width) / 2, 35, width - 35);
    const y = clamp(((1 - v.y) * height) / 2 - rise, 68, height - 44);
    tag.style.transform = 'translate(' + u + 'px,' + y + 'px) translate(-50%,-50%)';
  }
  const tags = colors.map((color) => {
    const tag = label('', 'ice-skater');
    tag.style.backgroundColor = color;
    return tag;
  });
  const title = label('', 'ice-title');
  const calls: { node: HTMLElement; life: number; x: number; z: number; big: boolean }[] = [];
  const flakes: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    color: string;
    size: number;
  }[] = [];
  function spark(
    x: number,
    y: number,
    z: number,
    speed: number,
    color: string,
    size: number,
    life: number,
  ) {
    const a = Math.random() * tau;
    flakes.push({
      x,
      y,
      z,
      vx: speed * Math.cos(a),
      vy: speed * Math.random() * 1.7,
      vz: speed * Math.sin(a),
      color,
      life,
      size,
    });
  }
  function fx(e: Effect) {
    const goal = e.kind === 'goal' || e.kind === 'bank',
      big = goal || e.kind === 'go' || e.kind === 'overtime';
    const words: Record<string, string> = {
      goal: 'Goal!',
      bank: 'Bank shot!',
      smash: 'Smash!',
      go: 'Go!',
      overtime: 'Overtime!',
      ouch: 'Stunned!',
      star: '+' + e.n,
      break: 'Break! +' + e.n,
      comet: 'Air catch! +' + e.n,
    };
    const x = X(e.x),
      z = Z(e.y);
    if (words[e.kind]) {
      const node = label(words[e.kind], big ? 'ice-title' : '');
      node.style.color = goal ? coats[e.i] : '#ffdf73';
      calls.push({ node, x, z, big, life: goal ? 0.56 : e.kind === 'go' ? 0.4 : 0.635 });
    }
    if (goal) {
      cheer = 0.74;
      winner = e.i;
    }
    audio.cue(
      goal
        ? 'cheer'
        : e.kind === 'ouch'
          ? 'bonk'
          : e.kind === 'star' || e.kind === 'comet'
            ? 'gift'
            : e.kind === 'break'
              ? 'craft'
              : e.kind === 'dash'
                ? 'rush'
                : e.kind === 'hit' || e.kind === 'smash'
                  ? 'pinHit'
                  : e.kind === 'rail'
                    ? 'woodStep'
                    : 'bell',
    );
    if (reduced.matches) return;
    for (let j = 0; j < (goal ? 78 : 17); j++)
      spark(
        x,
        e.kind === 'comet' ? 3 : 0.53,
        z,
        Math.random() * (goal ? 10 : 5),
        j % 2 ? coats[e.i] || '#ffffff' : '#ffcb37',
        0.136,
        0.22 + Math.random() * 0.39,
      );
  }
  function effects(dt: number) {
    for (let i = flakes.length - 1; i >= 0; i--) {
      const p = flakes[i];
      if ((p.life -= dt) <= 0) {
        flakes.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y = Math.max(0.083, p.y + p.vy * dt);
      p.vy -= 19 * dt;
      instance(spray, p.x, p.y, p.z, p.size * Math.min(1, p.life * 6), p.color, p.life * 5);
    }
    for (let i = calls.length - 1; i >= 0; i--) {
      const c = calls[i];
      if ((c.life -= dt) <= 0) {
        c.node.remove();
        calls.splice(i, 1);
        continue;
      }
      c.node.style.opacity = String(Math.min(1, c.life * 7));
      if (!c.big) place(c.node, c.x, 2.93, c.z, reduced.matches ? 12 : 41 - c.life * 48);
    }
  }
  function reset() {
    calls.splice(0).forEach((c) => c.node.remove());
    flakes.length = 0;
    look.set(0, 0, 0);
    winner = -1;
    cheer = 0;
  }
  let dirty = true;
  function frame(dt: number) {
    dirty = true;
    time += reduced.matches ? 0 : dt;
    for (const pool of pools) pool.count = 0;
  }
  function lobby(dt: number, hockey: boolean) {
    frame(dt);
    const narrow = camera.aspect < 1.12;
    const d = narrow ? 9.6 : 10.2;
    camera.fov = narrow ? 54 : 39;
    camera.position.set(0, narrow ? 2.75 : 2.51, d);
    camera.lookAt(0, narrow ? -1.31 : 2.18, 0);
    camera.updateProjectionMatrix();
    cursor.visible = false;
    rings.forEach(({ ring }) => (ring.visible = false));
    const extent = d * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    skaters.forEach(({ root, pose }, i) => {
      const sign = i ? 1 : -1;
      const x = sign * (extent * (narrow ? 0.51 : 0.69) + Math.sin(time * 0.92) * 0.129);
      const scale = narrow ? Math.min(0.76, extent * 0.35) : Math.min(1.03, extent * 0.16);
      root.scale.setScalar(scale);
      root.position.set(x, 0, narrow ? -2 : 0.27 * Math.cos(time + i));
      pose(time, 0, -sign * 0.53, 0.37, false, false, !i, false, !!i);
      shadow(x, root.position.z, scale * 3.25);
    });
    trace.visible = false;
    disc.visible = !narrow;
    disc.position.set(skaters[0].root.position.x + 1.89, 0, 1.28);
    instance(
      pickups,
      skaters[1].root.position.x - 1.29,
      narrow ? 2.91 : 4.02 + 0.14 * Math.sin(time * 3),
      0,
      0.529,
      '#ffbc1c',
      0,
      0.39 * Math.sin(time),
      0.26,
    );
    venue.update(camera, time, hockey, true, false);
  }
  function draw(s: Rink, dt: number, seat: number, crown: boolean, target?: Point) {
    frame(dt);
    matchView(s, dt, seat);
    const hockey = s.game === 'hockey';
    cheer = Math.max(0, cheer - dt);
    venue.update(camera, time, hockey, false, cheer > 0, end);
    cursor.visible = !!target;
    if (target) cursor.position.set(X(target.x), 0.048, Z(target.y));
    skaters.forEach(({ root, pose }, i) => {
      const p = s.players[i],
        x = X(p.x),
        z = Z(p.y);
      const speed = Math.min(1, Math.hypot(p.vx, p.vy) / 355);
      const up = hockey ? 0 : vault(p.cool) / units;
      root.scale.setScalar(1);
      root.position.set(x, up, z);
      const dir = hockey
        ? Math.atan2(s.puck.x - p.x, s.puck.y - p.y)
        : speed > 0.08
          ? Math.atan2(p.vx, p.vy)
          : i
            ? -1.16
            : 1.16;
      pose(
        time,
        dt,
        dir,
        speed,
        !!p.dash,
        !!p.stun,
        hockey,
        crown && (seat === i || seat === -1),
        cheer > 0 && winner === i,
      );
      const { ring, meter } = rings[i];
      ring.visible = true;
      ring.position.set(x, 0.035, z);
      meter.geometry.setDrawRange(0, Math.floor((1 - p.cool / COOLDOWN) * 60) * 6);
      shadow(x, z, 3.28);
      const tag = tags[i];
      tag.hidden = !(p.stun || p.chain || s.ready);
      if (!tag.hidden) {
        const txt = p.stun
          ? '✦ ✦'
          : s.ready
            ? seat === i
              ? 'You'
              : i
                ? 'Teal'
                : 'Red'
            : '×' + p.chain;
        if (tag.textContent !== txt) tag.textContent = txt;
        tag.style.setProperty('--chain', String(p.window / 1.85));
        place(tag, x, up + 3.15, z, 10);
      }
      if (!reduced.matches && p.dash)
        for (let j = 0; j < 4; j++) spark(x, up + 0.16, z, 2.8, coats[i], 0.23, 0.28);
    });
    trace.visible = disc.visible = hockey;
    if (hockey) {
      const b = s.puck,
        x = X(b.x),
        z = Z(b.y),
        h = (b.height || 0) / units;
      disc.position.set(x, h, z);
      trace.quaternion.copy(camera.quaternion);
      trace.position.set(x, h + 0.18, z);
      trace.translateZ(0.59);
      disc.rotation.y = time * 5;
      shadow(x, z, 1.75);
      if (h > 0.1) instance(markers, x, 0.055, z, 0.63, '#4a4a80');
      if (!reduced.matches && !s.ready)
        spark(x, h + 0.15, z, 0, h > 0.14 || s.rally >= 3 ? '#ff882f' : '#25529a', 0.28, 0.18);
    }
    for (const d of s.drops) {
      const x = X(d.x),
        z = Z(d.y),
        bomb = d.kind === 'bomb',
        high = d.kind === 'comet',
        gold = d.kind === 'gold';
      const size = (bomb ? 1 : gold ? 0.924 : 0.75) * clamp(d.ttl * 2, 0.38, 1);
      const color = high ? '#b455ff' : gold ? '#ffac00' : '#fff3a1';
      const h = (bomb ? 0.806 : high ? 3.514 : 1.02) + Math.sin(time * 4 + x) * 0.13;
      shadow(x, z, 2.29);
      instance(
        markers,
        x,
        0.03,
        z,
        high ? 0.98 : 0.719,
        bomb ? '#be1536' : gold ? '#ec8805' : high ? '#9823e4' : '#397ab1',
      );
      instance(
        bomb ? mines : pickups,
        x,
        h,
        z,
        size,
        bomb ? undefined : color,
        -0.56,
        (-end * Math.PI) / 2 + 0.43 * Math.sin(time * 3 + z),
        0.19 * Math.sin(time * 4 + x),
      );
      if (high) for (let j = 1; j < 5; j++) instance(spray, x, j * 0.62, z, 0.099, '#a02ae8');
    }
    title.hidden = !(s.ready > 0 && (s.tick <= 287 || s.ready <= 105));
    if (!title.hidden) title.textContent = String(s.tick <= 287 ? Math.ceil(s.ready / 96) : 1);
    effects(dt);
  }
  const canvas = stage.renderer.domElement;
  const previous = canvas.parentElement!;
  root.prepend(canvas);
  resize();
  stage.setRenderOverride(() => {
    if (!dirty) return;
    dirty = false;
    for (const pool of pools) {
      pool.instanceMatrix.needsUpdate = true;
      if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
    }
    stage.renderer.render(scene, camera);
  });
  return {
    point,
    resize,
    draw,
    lobby,
    fx,
    reset,
    get end() {
      return end;
    },
    toggle() {
      view = (view + 1) % 3;
      look.set(0, 0, 0);
      return ['Wide', 'Goal', 'High'][view];
    },
    dispose() {
      stage.setRenderOverride(null);
      previous.append(canvas);
      venue.dispose();
    },
  };
}
