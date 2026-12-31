import {
  W,
  H,
  R,
  GOAL,
  COOLDOWN,
  type Effect,
  type Rink,
  type Skater,
} from '../../../server/rink.mjs';
import type { AudioModule } from '../../world/types';

type Paint = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const coats = ['#fa425c', '#00cbbb'];
const shade = ['#a21246', '#046988'];
function oval(
  c: Paint,
  x: number,
  y: number,
  r: number,
  h: number,
  color: string | CanvasGradient,
  angle = 0,
) {
  c.beginPath();
  c.ellipse(x, y, r, h, angle, 0, tau);
  c.fillStyle = color;
  c.fill();
}
function box(
  c: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string | CanvasGradient,
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = color;
  c.fill();
}
function line(c: Paint, x: number, y: number, a: number, b: number, w: number, color: string) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
function circle(c: Paint, x: number, y: number, r: number, w: number, color: string, amount = 1) {
  c.beginPath();
  c.arc(x, y, r, -Math.PI / 2, tau * amount - Math.PI / 2);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
function star(c: Paint, x: number, y: number, r: number, color: string, rot = 0) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10 + rot,
      d = r * (i % 2 ? 0.52 : 1);
    c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function shine(c: Paint, x: number, y: number, r: number, tint: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, tint);
  g.addColorStop(1, 'transparent');
  oval(c, x, y, r, r, g);
}
// Draw the frozen lake once per ruleset. No gradients or scratch geometry rebuilt per frame.
function lake(hockey: boolean) {
  const texture = document.createElement('canvas');
  texture.width = (W + 80) * 2;
  texture.height = (H + 80) * 2;
  const c = texture.getContext('2d')!;
  c.scale(2, 2);
  c.translate(40, 40);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  box(c, -18, -14, W + 36, H + 38, 54, '#042442');
  box(c, -15, -14, W + 30, H + 31, 50, '#457ca8');
  box(c, -14, -15, W + 28, H + 26, 47, '#d9f9ff');
  box(c, -8, -9, W + 16, H + 17, 40, '#2c6097');
  const ice = c.createRadialGradient(438, 172, 30, 450, 270, 555);
  ice.addColorStop(0, '#e4fbff');
  ice.addColorStop(0.58, '#abddf6');
  ice.addColorStop(0.91, '#73b1e3');
  ice.addColorStop(1, '#5999cd');
  box(c, 0, 0, W, H, 34, ice);
  c.save();
  c.clip();
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * W,
      y = Math.random() * H;
    line(
      c,
      x,
      y,
      x + Math.random() * 94,
      y + Math.random() * 62 - 40,
      Math.random() * 1.2,
      i % 4 ? '#ffffff26' : '#3f80a411',
    );
  }
  for (let i = 0; i < 250; i++)
    circle(
      c,
      Math.random() * W,
      Math.random() * H,
      40 + Math.random() * 140,
      0.9,
      '#ffffff40',
      Math.random(),
    );
  for (const side of [0, 1]) {
    const x = side ? W : 0,
      sign = side ? -1 : 1;
    const color = side ? '#00879a87' : '#ce376487';
    if (hockey) {
      line(c, x + sign * 62, 0, x + sign * 62, H, 3, color);
      line(c, x + sign * 307, 0, x + sign * 307, H, 6, '#3176af66');
      oval(c, x, 270, 98, 98, color);
      circle(c, x, 270, 99, 4, '#ffffffbe');
      for (const y of [127, 413]) {
        circle(c, x + sign * 184, y, 69, 3, color);
        circle(c, x + sign * 184, y, 12, 3, color);
        line(c, x + sign * 159, y, x + sign * 209, y, 3, color);
      }
    }
    for (let i = 0; i < 7; i++) shine(c, x + sign * 6, 24 + i * 84, 95, coats[side] + '55');
  }
  if (hockey) line(c, 450, 0, 450, H, 5, '#ce376470');
  oval(c, 450, 270, 89, 89, '#c9edff');
  circle(c, 450, 270, 90, 4, '#377eaf80');
  circle(c, 450, 270, 82, 2, '#ffffffbd');
  star(c, 450, 270, 70, '#70afd5');
  star(c, 450, 270, 55, '#a5d3ec');
  c.restore();
  for (let i = 0; i < 2; i++) {
    const x = i ? W : 0;
    for (let j = 0; j < 20; j++) {
      const u = 45 + j * 42.6,
        v = i ? H + 6 : -6;
      box(c, u - 16, v - 3, 32, 5, 2, j % 2 ? '#fff2be' : '#5dbee8');
    }
    for (const y of [28, 512])
      for (let j = 0; j < 3; j++) {
        const u = x + (i ? -1 : 1) * (30 + j * 19);
        oval(c, u, y, 5, 5, '#ffffffbc');
      }
    if (!hockey) continue;
    const l = x + (i ? 0 : -32),
      top = H / 2 - GOAL;
    box(c, l, top, 32, GOAL * 2, 8, '#103258');
    for (let j = 0; j < 14; j++) line(c, l, top + j * 16, l + 32, top + j * 16, 1, '#93ddff90');
    for (let j = 1; j < 4; j++) line(c, l + j * 8, top, l + j * 8, top + 2 * GOAL, 1, '#93ddff90');
    for (const y of [top, top + 2 * GOAL]) {
      line(c, l, y, l + 32, y, 11, shade[i]);
      line(c, l, y - 2, l + 32, y - 2, 7, coats[i]);
      oval(c, x, y, 7, 7, 'white');
    }
    line(c, x, top + 8, x, top + 2 * GOAL - 8, 4, coats[i]);
  }
  return texture;
}
function penguin(
  c: Paint,
  p: Skater,
  i: number,
  t: number,
  portrait: boolean,
  crown: boolean,
  hockey: boolean,
) {
  const color = coats[i],
    dark = shade[i],
    speed = Math.min(1, Math.hypot(p.vx, p.vy) / 355);
  const vx = portrait ? p.vy : p.vx;
  c.save();
  c.translate(p.x, p.y);
  if (portrait) c.rotate(Math.PI / 2);
  const flip = vx < -5 ? -1 : vx > 5 ? 1 : i ? -1 : 1;
  oval(c, 0, 9, 39, 28, '#1e50745c');
  circle(c, 0, 0, 36, 5, dark);
  circle(c, 0, 0, 36, 3, p.dash ? '#ffcf50' : 'white', 1 - p.cool / COOLDOWN);
  c.scale(flip, 1);
  c.rotate(p.stun ? Math.sin(t * 40) * 0.21 : 0.12 * speed);
  c.translate(0, Math.sin(t * 19) * 1.6 * speed - 4);
  const step = Math.sin(t * 19) * speed * 5;
  for (const j of [-1, 1]) {
    const y = 24 + step * j;
    oval(c, 13 * j, y + 4, 13, 5, '#172b4b');
    oval(c, 13 * j, y, 13, 6, '#ffac41');
    oval(c, 27 * j, 6, 9, 18, '#172744', j * (0.38 + speed * 0.55));
  }
  box(c, -45, 4 + step, 32, 11, 5, dark);
  const fur = c.createLinearGradient(0, -25, 0, 28);
  fur.addColorStop(0, '#324970');
  fur.addColorStop(1, '#101831');
  oval(c, 0, 2, 29, 28, fur);
  oval(c, 4, 8, 20, 19, '#fffbec');
  box(c, -26, 3, 52, 12, 6, dark);
  box(c, -26, 1, 52, 10, 5, color);
  oval(c, 2, -10, 28, 22, fur);
  for (const j of [-1, 1]) {
    const x = 7 + j * 10;
    oval(c, 5 + j * 9, -7, 13, 14, '#fff7eb');
    oval(c, x + 2, -7, 3.6, 5, '#172342');
    oval(c, x + 3, -9, 1.3, 1.6, 'white');
    oval(c, 5 + j * 16, -1, 4, 2, '#ffa69f');
  }
  oval(c, 9, -2, 6, 3.4, '#ff9526');
  oval(c, -1, -26, 24, 17, dark);
  oval(c, 0, -26, 22, 16, color);
  oval(c, -8, -43, 8, 8, '#fff5da');
  box(c, -26, -30, 55, 12, 6, dark);
  box(c, -26, -32, 55, 11, 5, color);
  for (let j = -19; j < 25; j += 6) line(c, j, -29, j, -24, 2, '#ffffff60');
  star(c, 6, -26, 6, '#ffe588');
  if (hockey) {
    // Tuck the blade into the contact ring so it reads as part of the hitbox.
    const h = p.dash ? 13 : 25 + step * 0.4;
    line(c, -18, -3, 17, h, 6, '#573234');
    line(c, -18, -4, 17, h - 1, 3, '#ffc578');
    line(c, 17, h, 30, h - 4, 8, '#0f2545');
    line(c, 22, h - 3, 23, h, 2, '#fff');
    oval(c, -11, 2, 6, 5, dark);
  }
  if (crown) {
    c.fillStyle = '#ffca39';
    c.beginPath();
    c.moveTo(-14, -48);
    c.lineTo(-6, -42);
    c.lineTo(0, -54);
    c.lineTo(6, -42);
    c.lineTo(15, -48);
    c.lineTo(12, -34);
    c.lineTo(-12, -34);
    c.fill();
    star(c, 0, -41, 5, '#fffddd');
  }
  c.restore();
}
export function ice(canvas: HTMLCanvasElement, audio: AudioModule) {
  const c = canvas.getContext('2d')!;
  let texture: HTMLCanvasElement | undefined,
    mode = '',
    portrait = false,
    ratio = 1,
    scale = 1;
  let particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] =
    [];
  let trail: { x: number; y: number; life: number; color: string; r: number }[] = [];
  let labels: { x: number; y: number; text: string; life: number; color: string }[] = [];
  let shake = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    ratio = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    portrait = w < h;
    scale = Math.min(w / ((portrait ? H : W) + 78), h / ((portrait ? W : H) + 78));
  }
  function point(x: number, y: number) {
    const rect = canvas.getBoundingClientRect(),
      dx = (x - rect.x - rect.width / 2) / scale,
      dy = (y - rect.y - rect.height / 2) / scale;
    return { x: 450 + (portrait ? -dy : dx), y: 270 + (portrait ? dx : dy) };
  }
  function fx(e: Effect) {
    const goal = e.kind === 'goal' || e.kind === 'bank';
    const color = e.i < 0 ? '#fff5c4' : coats[e.i];
    const title = goal
      ? e.kind === 'bank'
        ? 'Bank shot!'
        : 'Goal!'
      : e.kind === 'go'
        ? 'Go!'
        : e.kind === 'overtime'
          ? 'Overtime!'
          : e.kind === 'smash'
            ? 'Smash!'
            : e.kind === 'ouch'
              ? 'Stunned!'
              : e.n && ['star', 'break'].includes(e.kind)
                ? '+' + e.n
                : '';
    const big = goal || e.i < 0;
    if (title)
      labels.push({
        x: big ? 450 : e.x,
        y: big ? 270 : e.y,
        text: title,
        life: goal ? 0.56 : e.kind === 'go' ? 0.41 : 0.62,
        color: big ? color : '#ffdf72',
      });
    audio.cue(
      goal
        ? 'cheer'
        : e.kind === 'ouch'
          ? 'bonk'
          : e.kind === 'star'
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
    shake = goal ? 6 : e.kind === 'smash' ? 4 : shake;
    for (let i = 0; i < (goal ? 80 : 18); i++) {
      const a = Math.random() * tau,
        s = 60 + Math.random() * (goal ? 490 : 200);
      particles.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.15 + Math.random() * 0.37,
        color: i % 2 ? color : '#ffdd73',
      });
    }
  }
  function draw(
    s: Rink,
    dt: number,
    seat: number,
    crown: boolean,
    target?: { x: number; y: number },
  ) {
    if (!texture || mode !== s.game) {
      mode = s.game;
      texture = lake(mode === 'hockey');
    }
    if (!scale) return;
    const t = s.tick / 120;
    c.resetTransform();
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.translate(canvas.width / 2, canvas.height / 2);
    c.scale(scale * ratio, scale * ratio);
    if (portrait) c.rotate(-Math.PI / 2);
    c.translate(-450 + Math.sin(t * 105) * shake, -270 + Math.cos(t * 97) * shake);
    shake = Math.max(0, shake - 42 * dt);
    c.drawImage(texture, -40, -40, W + 80, H + 80);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    trail = trail.filter((a) => (a.life -= dt) > 0);
    for (const a of trail) {
      c.globalAlpha = a.life * 2.9;
      oval(c, a.x, a.y, a.r * a.life * 4, a.r * a.life * 4, a.color);
    }
    c.globalAlpha = 1;
    if (target && seat >= 0) {
      const p = s.players[seat];
      const side = mode === 'hockey';
      const x = Math.max(
        side && seat ? W / 2 + R : R,
        Math.min(side && !seat ? W / 2 - R : W - R, target.x),
      );
      const y = Math.max(R, Math.min(H - R, target.y));
      if (Math.hypot(x - p.x, y - p.y) > 48) {
        c.save();
        c.globalAlpha = 0.65;
        c.setLineDash([6, 11]);
        line(c, p.x, p.y, x, y, 4, shade[seat]);
        c.setLineDash([]);
        circle(c, x, y, 13, 4, shade[seat]);
        circle(c, x, y, 10, 3, 'white');
        c.restore();
      }
    }
    for (const d of s.drops) {
      c.save();
      c.translate(d.x, d.y);
      if (portrait) c.rotate(Math.PI / 2);
      if (d.ttl < 0.55) c.globalAlpha = 0.38 + d.ttl;
      const gold = d.kind === 'gold',
        bomb = d.kind === 'bomb',
        r = gold ? 28 : 21;
      oval(c, 0, 12, r, 8, '#1b487a49');
      if (bomb) {
        circle(c, 0, 0, 26, 3, '#f3445a');
        for (let j = 0; j < 8; j++) {
          c.rotate(tau / 8);
          box(c, -4, -24, 8, 11, 3, '#692048');
        }
        oval(c, 0, 0, 19, 19, '#391c43');
        oval(c, -6, -9, 6, 3, '#835e86', -0.3);
        for (const i of [-1, 1]) line(c, -6, i * 6, 6, -i * 6, 4, '#ff6775');
      } else {
        if (gold) shine(c, 0, 0, 60, '#ffca16ed');
        const a = 0.17 * Math.sin(t * 5 + d.x);
        star(c, 0, 1, r + 3, '#a05923', a);
        star(c, 0, -2, r + 2, '#fffad1', a);
        star(c, 0, -2, r - 2, gold ? '#ff9519' : '#ffcd30', a);
        if (gold) {
          c.font = '1000 16px Nunito';
          c.textAlign = 'center';
          c.fillStyle = '#833900';
          c.fillText('3', 0, 4);
        }
      }
      c.restore();
    }
    for (let i = 0; i < 2; i++) {
      const p = s.players[i];
      if (p.dash && !reduced.matches)
        trail.push({ x: p.x, y: p.y, r: 29, color: coats[i], life: 0.22 });
      penguin(c, p, i, t, portrait, crown && (seat === i || seat === -1), mode === 'hockey');
      if (p.chain || s.ready > 0 || p.stun) {
        c.save();
        c.translate(p.x, p.y);
        if (portrait) c.rotate(Math.PI / 2);
        const title = p.stun
          ? '✦ ✦'
          : s.ready
            ? seat === i
              ? 'You'
              : i
                ? 'Teal'
                : 'Red'
            : '×' + p.chain;
        box(c, -28, 42, 56, 25, 12, shade[i]);
        c.font = '900 17px Nunito';
        c.fillStyle = 'white';
        c.textAlign = 'center';
        c.fillText(title, 0, 60);
        if (p.chain) line(c, -18, 68, -18 + (36 * p.window) / 1.85, 68, 4, '#ffb927');
        c.restore();
      }
    }
    if (mode === 'hockey') {
      const { x, y } = s.puck;
      if (!reduced.matches && !s.ready)
        trail.push({ x, y, r: 17, color: s.rally >= 3 ? '#ff8b15' : '#3b82bd', life: 0.21 });
      oval(c, x, y + 4, 18, 17, '#052046');
      circle(c, x, y, 17, 3, 'white');
      oval(c, x, y, 16, 16, '#21355a');
      circle(c, x, y, 12, 2, '#557298');
      star(c, x, y, 9, '#ffdb74', t * 4);
    }
    particles = particles.filter((a) => (a.life -= dt) > 0);
    for (const a of particles) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.vy += 330 * dt;
      star(c, a.x, a.y, a.life * 14, a.color, a.life * 6);
    }
    labels = labels.filter((a) => (a.life -= dt) > 0);
    if (s.ready > 0 && (s.tick <= 287 || s.ready <= 105))
      label(450, 270, String(s.tick <= 287 ? Math.ceil(s.ready / 96) : 1), '#fff2bc', 82);
    for (const a of labels) {
      const big = a.x === 450 && a.y === 270;
      const rise = big
        ? a.text === 'Go!' || a.text === 'Overtime!'
          ? 114
          : 0
        : reduced.matches
          ? 45
          : 87 - 60 * a.life;
      c.globalAlpha = Math.min(1, a.life * 6);
      label(
        a.x + (portrait ? rise : 0),
        a.y - (portrait ? 0 : rise),
        a.text,
        a.color,
        big ? 62 : 32,
      );
    }
    c.globalAlpha = 1;
  }
  function label(x: number, y: number, text: string, color: string, font: number) {
    c.save();
    c.translate(x, y);
    if (portrait) c.rotate(Math.PI / 2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 ' + font + 'px Fredoka';
    c.lineWidth = font * 0.16;
    c.strokeStyle = '#102644';
    c.strokeText(text, 0, 0);
    c.fillStyle = color;
    c.fillText(text, 0, 0);
    c.restore();
  }
  return {
    point,
    resize,
    fx,
    draw,
    get portrait() {
      return portrait;
    },
    reset() {
      trail = [];
      labels = [];
      particles = [];
      shake = 0;
    },
  };
}
