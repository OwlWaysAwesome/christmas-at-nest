import type { Vector3 } from 'three';
import { nearbyForest, nearbyPines } from '../game/layout';
import { shop } from '../../server/cafe.mjs';

export function winterSpace(ctx: AudioContext, output: GainNode, noise: AudioBuffer) {
  const loops: AudioBufferSourceNode[] = [];
  let closed = false,
    earX = 0,
    earZ = 0,
    rightX = 1,
    rightZ = 0,
    next = 0,
    foot = 1;
  function source() {
    const filter = ctx.createBiquadFilter(),
      pan = ctx.createStereoPanner(),
      gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(pan).connect(gain).connect(output);
    function play(buffer: AudioBuffer, offset: number, rate: number) {
      if (closed) return;
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(filter);
      s.start(0, offset);
      loops.push(s);
    }
    function move(x: number, z: number, level: number, cutoff: number, radius: number) {
      const dx = x - earX,
        dz = z - earZ,
        d = Math.hypot(dx, dz),
        now = ctx.currentTime;
      const side = (dx * rightX + dz * rightZ) / Math.max(1, d);
      pan.pan.setTargetAtTime(0.87 * side, now, 0.125);
      gain.gain.setTargetAtTime(level * Math.max(0, 1 - d / radius) ** 1.6, now, 0.22);
      filter.frequency.setTargetAtTime(cutoff / (1 + d * 0.12), now, 0.18);
    }
    return { play, move, filter };
  }
  const room = source(),
    voices = source(),
    wind = [source(), source()];
  wind.forEach((w, i) => {
    w.filter.type = 'bandpass';
    w.filter.Q.value = 0.77;
    w.play(noise, 0.31 * i, 0.68 + i * 0.46);
  });
  void fetch('./assets/cafe-room.mp3')
    .then((r) => r.arrayBuffer())
    .then((b) => ctx.decodeAudioData(b))
    .then((buf) => {
      room.play(buf, 0, 1);
      voices.play(buf, 12, 0.962);
    })
    .catch(() => {
      /* Wind and footsteps still work if the browser cannot decode MP3. */
    });
  const trees = [
    { x: 0, z: 0, d: 100 },
    { x: 0, z: 0, d: 100 },
  ];
  function fir(x: number, z: number) {
    const d = Math.hypot(x - earX, z - earZ);
    const t = trees[(x - earX) * rightX + (z - earZ) * rightZ < 0 ? 0 : 1];
    if (d < t.d) {
      t.x = x;
      t.z = z;
      t.d = d;
    }
  }
  function listen(p: Vector3, az: number, indoor: boolean, cafe: boolean, company?: Vector3) {
    const now = ctx.currentTime;
    if (next > now) return;
    next = now + 0.075;
    earX = p.x;
    earZ = p.z;
    rightX = Math.cos(az);
    rightZ = -Math.sin(az);
    trees[0].d = trees[1].d = 100;
    for (const [x, z] of nearbyPines) fir(x, z);
    nearbyForest(p.x, p.z, fir);
    for (const [x, z] of [
      [-24, 24],
      [-6.48, 3.9],
      [-5.45, 1.75],
      [-11.3, -9.84],
      [-20.52, 8.96],
      [5.95, 6.8],
    ])
      fir(x, z);
    trees.forEach(({ x, z, d }, i) => {
      const swell =
        0.55 + 0.27 * Math.sin(now * 0.86 - i * 1.27 + x) + 0.17 * Math.sin(now * 1.63 + z * 0.37);
      wind[i].move(
        x,
        z,
        d > 18 ? 0 : (indoor ? 0.022 : 0.107) * swell,
        indoor ? 320 : 780 + 650 * swell,
        18,
      );
    });
    // Chatter behind glass loses its consonants. The second source follows a gathering.
    room.move(shop.x - 2, shop.z + 1, cafe ? 0.56 : 0.31, cafe ? 4200 : 570, 19);
    if (company && !cafe) voices.move(company.x, company.z, 0.25, indoor ? 1580 : 2450, 12);
    else voices.move(0, -17, indoor && !cafe ? 0.28 : 0.17, indoor ? 2800 : 590, 19);
  }
  function crunch(x?: number, z?: number) {
    const local = x === undefined || z === undefined;
    const dx = (x ?? earX) - earX,
      dz = (z ?? earZ) - earZ,
      d = Math.hypot(dx, dz);
    if (d > 9) return;
    const pan = ctx.createStereoPanner();
    pan.pan.value = local
      ? 0.16 * (foot *= -1)
      : (0.94 * (dx * rightX + dz * rightZ)) / Math.max(1, d);
    pan.connect(output);
    const now = ctx.currentTime,
      level = local ? 1 : 0.67 * (1 - d / 9) ** 2;
    for (let i = 0; i < 6; i++) {
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        g = ctx.createGain();
      src.buffer = noise;
      src.playbackRate.value = 0.76 + Math.random() * 0.44;
      filter.type = 'bandpass';
      filter.frequency.value = i === 0 ? 235 : i === 1 ? 1130 : 2100 + Math.random() * 2900;
      filter.Q.value = i < 2 ? 0.88 : 3;
      const start = now + (i < 2 ? 0 : 0.021 * i + Math.random() * 0.019),
        dur = i < 2 ? 0.15 : 0.047;
      g.gain.setValueAtTime(0.00001, start);
      g.gain.linearRampToValueAtTime(
        (i === 0 ? 0.19 : i === 1 ? 0.086 : 0.03) * level,
        start + 0.009,
      );
      g.gain.exponentialRampToValueAtTime(0.00001, start + dur);
      src.connect(filter).connect(g).connect(pan);
      src.start(start, Math.random() * 0.59, dur + 0.07);
    }
  }
  return {
    listen,
    crunch,
    dispose() {
      closed = true;
      for (const s of loops) s.stop();
    },
  };
}
