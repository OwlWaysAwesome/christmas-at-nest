import * as T from 'three';
import { terrainHeightAt } from '../world/terrainHeight';
import { hosts, type Keeper, type lanternNight } from './lanternNight';
import type { ValleyHandle } from './valley';
import { landmarks } from './layout';
import { sparkTrail } from './sparkTrail';

type Night = ReturnType<typeof lanternNight>['status'];
type Stop = Keeper | 'bell';
type Point = { x: number; z: number };
const stops = {
  Dori: landmarks.swing,
  Chai: { x: 26, z: 28.25 },
  Ananya: { x: 14.72, z: 2.5 },
  bell: landmarks.bell,
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const directions = {
  Dori: 'Dori needs a push on the swing by the lodge.',
  Chai: 'Share cocoa from the stump by the bonfire.',
  Ananya: 'Skate Ananya’s six stars from the pier.',
  bell: 'Ring the brass bell up at the Lookout!',
};

// A small network of village paths. Sample heights once, including the arched bridge.
function makePaths(valley: ValleyHandle) {
  const nodes: T.Vector3[] = [],
    links: number[][] = [];
  function add(x: number, z: number, from = -1) {
    const y = valley.bridgeDeckHeight(x, z) ?? terrainHeightAt(x, z);
    const id = nodes.push(new T.Vector3(x, Math.max(0, y) + 0.23, z)) - 1;
    links[id] = [];
    if (from >= 0) {
      links[from].push(id);
      links[id].push(from);
    }
    return id;
  }
  function path(from: number, ...bends: [number, number][]) {
    for (const [x, z] of bends) {
      const a = nodes[from];
      const steps = Math.ceil(distance(a, { x, z }) / 1.32);
      for (let j = 1; j <= steps; j++)
        from = add(a.x + ((x - a.x) * j) / steps, a.z + ((z - a.z) * j) / steps, from);
    }
    return from;
  }
  const lodge = add(0, -4);
  path(lodge, [-10, -5], [-18, -4], [-24, 1], [-29, 9]);
  path(lodge, [0, -11]);
  const swing = path(lodge, [5.9, -3.8]);
  const shore = path(swing, [5.8, 3.6], [10, 4]);
  const pier = path(shore, [14.9, 2.5]);
  path(pier, [18.8, 2.5], [23, 2], [26, -2]);
  const fork = path(shore, [9, 9], [7, 13]);
  const bridge = path(fork, [12, 17], [20, 17]);
  // Round the ends of the seating logs and pass between the fir and the benches.
  const camp = path(bridge, [21.05, 21], [21.05, 25.5], [22.15, 28.9], [24, 30], [26, 29.45]);
  path(camp, [28.7, 29.55], [30.95, 27.7], [31.1, 24.4]);
  const hill = path(fork, [0, 14]);
  const lane = path(lodge, [0, 2], [0, 8], [0, 13]);
  links[lane].push(hill);
  links[hill].push(lane);
  path(hill, [-7, 13], [-16, 13], [-23, 19]);
  const bell = path(hill, [0, 23], [2.8, 29], [3.7, 32.5]);
  function toward(end: number) {
    // Work backwards from the lamp so every fork takes the shorter route.
    const next = nodes.map(() => -1),
      steps = nodes.map(() => Infinity);
    steps[end] = 0;
    const queue = [end];
    for (const id of queue) {
      for (const child of links[id]) {
        if (steps[child] !== Infinity) continue;
        next[child] = id;
        steps[child] = steps[id] + 1;
        queue.push(child);
      }
    }
    return { next, steps };
  }
  return {
    nodes,
    Dori: toward(swing),
    Ananya: toward(pier),
    Chai: toward(camp),
    bell: toward(bell),
  };
}

// One batch of warm, four-point glints. The bright crest runs toward the next lamp.
function fireflies(valley: ValleyHandle, trail: ReturnType<typeof sparkTrail>) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, '#fffbd2');
  glow.addColorStop(0.26, '#ffae42b8');
  glow.addColorStop(1, '#ff9d2100');
  c.fillStyle = glow;
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#fffbd9';
  c.strokeStyle = '#e88a27';
  c.lineWidth = 3;
  const star = new Path2D('M64 23 Q67 60 97 64 Q67 68 64 105 Q61 68 31 64 Q61 60 64 23');
  c.stroke(star);
  c.fill(star);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const sparks = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    9,
  );
  sparks.name = 'Lantern sparks';
  sparks.frustumCulled = sparks.visible = false;
  valley.group.add(sparks);
  const paths = makePaths(valley);
  const pose = new T.Object3D();
  return function draw(
    camera: T.PerspectiveCamera,
    p: Point,
    target: Stop | null,
    dt: number,
    t: number,
    still: boolean,
  ) {
    sparks.visible = false;
    if (!target || !trail.opacity) return 0;
    let id = -1,
      nearest = 36;
    for (let i = 0; i < paths.nodes.length; i++) {
      const n = paths.nodes[i];
      const d = (p.x - n.x) ** 2 + (p.z - n.z) ** 2;
      if (d < nearest) {
        id = i;
        nearest = d;
      }
    }
    const { next, steps } = paths[target];
    const opacity = trail.update(dt, p, id < 0 ? Infinity : steps[id]);
    if (id < 0 || !opacity || distance(p, stops[target]) < (target === 'Chai' ? 1.45 : 2.4)) return 0;
    sparks.material.opacity = opacity * (1 - T.MathUtils.smoothstep(nearest, 10, 36));
    pose.quaternion.copy(camera.quaternion);
    sparks.count = 0;
    for (let i = 0; i < 9 && id >= 0; i++, id = next[id]) {
      const n = paths.nodes[id];
      if (distance(p, n) < 0.72) continue;
      const wave = still ? 0.52 : Math.max(0, Math.cos(t * 3.4 + steps[id] * 0.92)) ** 3;
      pose.position.copy(n);
      pose.position.y += wave * 0.21;
      pose.scale.setScalar((0.4 + 0.43 * wave) * (1 - T.MathUtils.smoothstep(i, 5, 9)));
      pose.updateMatrix();
      sparks.setMatrixAt(sparks.count++, pose.matrix);
    }
    sparks.visible = sparks.count > 0;
    sparks.instanceMatrix.needsUpdate = true;
    return sparks.visible ? sparks.material.opacity : 0;
  };
}

export function lanternWalk(
  valley: ValleyHandle,
  position: (name: string) => T.Vector3,
  current: () => Night,
  reduced: MediaQueryList,
  wave: (name: string) => void,
) {
  const trail = sparkTrail();
  const draw = fireflies(valley, trail);
  let lead: Stop | undefined;
  let visibleOpacity = 0;
  function beginLeg(requested = false) {
    lead = undefined;
    trail.beginLeg(requested);
  }
  const bubble = document.getElementById('lanternVoice')!;
  const speaker = bubble.querySelector('strong')!;
  const words = bubble.querySelector('span')!;
  const head = new T.Vector3();
  const origin = new T.Vector3();
  let state = current(),
    target: Stop = 'Dori';
  let talking = '',
    remaining = 0,
    linger = 0;
  let pending: Keeper | 'early' | undefined;
  let lastArea = '';
  const heard = new Set<string>();

  function choose(p: Point) {
    if (state.ready) return 'bell';
    // Let the visitor change the order just by exploring. Keep the current lead at forks.
    let best = Infinity,
      choice: Stop = 'Dori';
    for (const { name } of hosts) {
      if (state.memories[name]) continue;
      const d = distance(p, stops[name]) - (target === name ? 2 : 0);
      if (d < best) {
        best = d;
        choice = name;
      }
    }
    return choice;
  }
  function line(name: string, carrying: boolean) {
    if (name === 'Machi' && state.ready) return 'Santa can see us now! Ring the bell and look up.';
    if (state.ready) return trail.quiet ? '' : 'All three are glowing! ' + directions.bell;
    if (name === 'Dori' && !state.memories.Dori)
      return 'Can you push me high enough to light my lantern?';
    if (name === 'Billu' && !state.memories.Dori)
      return 'Help me finish this snowman to light Dori’s lantern!';
    if ((name === 'Chai' || name === 'Barry' || name === 'Ofey') && !state.memories.Chai)
      return carrying
        ? 'Bring that over to someone by the fire to light our lantern!'
        : 'See the mugs on the stump? Share one to light our lantern.';
    if (name === 'Ananya' && !state.memories.Ananya)
      return 'Start at the pier. Skate all six stars to light my lantern!';
    if (name === 'Kai' && target === 'Chai')
      return 'Across the bridge! Chai left cocoa by the fire.';
    if (name === 'Machi') return 'Three lanterns guide Santa home. ' + directions[target];
    return trail.quiet ? '' : 'Follow the sparks! ' + directions[target];
  }
  function speak(name: string, text: string, p: T.Vector3) {
    origin.copy(p);
    talking = name;
    speaker.textContent = name;
    bubble.dataset.speaker = name;
    words.textContent = text;
    remaining = 6;
  }
  function local(p: Point, carrying: boolean): [string, string, string] | undefined {
    const near = (key: Stop, r: number) => distance(p, stops[key]) < r;
    if (near('bell', 6)) return ['bell', 'Machi', line('Machi', carrying)];
    if (near('Dori', 4.7)) return ['swing', 'Dori', line('Dori', carrying)];
    if (near('Ananya', 5.3)) return ['pier', 'Ananya', line('Ananya', carrying)];
    if (distance(p, landmarks.bonfire) < 6.4) {
      const name = distance(position('Chai'), p) < 6 ? 'Chai' : 'Barry';
      return ['fire', name, line(name, carrying)];
    }
    if (distance(p, landmarks.bridge) < 4.1) return ['bridge', 'Kai', line('Kai', carrying)];
    if (Math.hypot(p.x + 9.5, p.z + 8) < 3.6) return ['snowman', 'Billu', line('Billu', carrying)];
    if (Math.hypot(p.x, p.z + 5) < 6.8) {
      const name =
        distance(position('Billu'), p) < distance(position('Invuu'), p) ? 'Billu' : 'Invuu';
      return [
        'steps',
        name,
        state.count || trail.quiet
          ? line('Invuu', carrying)
          : 'It’s Lantern Night! Three lights guide Santa home. See the sparks by Dori’s swing?',
      ];
    }
  }

  // Anchor the tail to the actual head, including Dori's separate swing rig.
  // A short subtitle keeps a nearby voice readable when the player turns away.
  function place(camera: T.PerspectiveCamera) {
    const w = innerWidth,
      h = innerHeight;
    bubble.hidden = false;
    if (talking) {
      head.copy(position(talking));
      head.y += talking === 'Dori' ? 1.8 : 2.04;
      camera.updateMatrixWorld();
      head.project(camera);
      const x = ((head.x + 1) * w) / 2,
        y = ((1 - head.y) * h) / 2 - 25;
      if (head.z < 1 && head.z > -1 && x > 18 && x < w - 18 && y > 177 && y < h - 135) {
        bubble.classList.remove('aside');
        const half = bubble.offsetWidth / 2;
        const mid = T.MathUtils.clamp(x, half + 9, w - half - 9);
        bubble.style.left = Math.round(mid) + 'px';
        bubble.style.top = Math.round(y) + 'px';
        bubble.style.setProperty('--tail', Math.round(x - mid) + 'px');
        return;
      }
    }
    bubble.classList.add('aside');
    bubble.style.left = bubble.style.top = '';
  }

  return {
    requestTrail() {
      beginLeg(true);
    },
    progress(name: Keeper | 'early') {
      state = current();
      beginLeg();
      pending = name;
      remaining = 0;
    },
    greet(name: string, p: T.Vector3, carrying: boolean, waved: boolean) {
      if (
        state.celebrated ||
        pending ||
        !['Dori', 'Ananya', 'Chai', 'Machi', 'Billu', 'Kai', 'Barry', 'Ofey', 'Invuu'].includes(
          name,
        )
      )
        return;
      if (waved) beginLeg(true);
      if (trail.quiet) return;
      target = choose(p);
      const area = local(p, carrying)?.[0];
      if (area) heard.add(area);
      speak(name, line(name, carrying), p);
    },
    frame(
      camera: T.PerspectiveCamera,
      dt: number,
      t: number,
      p: T.Vector3,
      blocked: boolean,
      carrying: boolean,
    ) {
      if (state.celebrated || blocked) {
        bubble.hidden = true;
        visibleOpacity = draw(camera, p, null, dt, t, reduced.matches);
        return;
      }
      target = choose(p);
      // Keep this invitation anchored to its original route while the visitor decides.
      lead ??= target;
      const guide = lead === 'Chai' && carrying && distance(p, landmarks.bonfire) < 7 ? null : lead;
      const wasQuiet = trail.quiet;
      visibleOpacity = draw(camera, p, guide, dt, t, reduced.matches);
      if (!wasQuiet && trail.quiet) remaining = 0;
      remaining -= dt;

      const nearby = local(p, carrying);
      const area = nearby?.[0] ?? '';
      if (area !== lastArea) {
        linger = 0;
        lastArea = area;
        if (area && !heard.has(area)) remaining = 0;
      }
      linger += dt;
      if (pending) {
        const name = pending;
        pending = undefined;
        const close = name !== 'early' && distance(p, position(name)) < 7;
        const intro =
          name === 'early'
            ? 'Three lanterns guide Santa home.'
            : state.ready
              ? 'All three lanterns are lit!'
              : close
                ? 'My lantern’s glowing!'
                : name + '’s lantern glows!';
        const message =
          close && name === 'Dori' && target === 'Ananya'
            ? 'Look, my lantern’s glowing! Ananya has six stars for you to skate at the pier.'
            : intro + ' ' + directions[target];
        const acknowledge = trail.quiet && name !== 'early' && !state.ready;
        speak(close ? name : '', acknowledge ? intro : message, p);
        if (area) heard.add(area);
      } else if (nearby?.[2] && !heard.has(area) && linger > (area === 'steps' ? 1.8 : 0.38)) {
        heard.add(area);
        if (!reduced.matches && distance(position(nearby[1]), p) < 8) wave(nearby[1]);
        speak(nearby[1], nearby[2], p);
      }
      if (remaining > 0 && distance(origin, p) >= 8) remaining = 0;
      if (remaining > 0) place(camera);
      else bubble.hidden = true;
    },
    finish() {
      state = current();
      bubble.hidden = true;
    },
    get opacity() {
      return visibleOpacity;
    },
    get target() {
      return state.celebrated || trail.quiet ? null : lead ?? target;
    },
  };
}
