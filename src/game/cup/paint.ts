import { W, H } from '../../../server/rink.mjs';
import { makeCanvasTexture } from '../games/worldKit';
type Paint = CanvasRenderingContext2D;
const tau = Math.PI * 2;
export const coats = ['#fa425c', '#00cbbb'];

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
// Only the paint and skate scratches are a texture. The physical boards,
// goals, skaters, pickups and reflections all share the same world space.
export function icePaint(hockey: boolean) {
  return makeCanvasTexture(W * 2, H * 2, (c) => {
    c.scale(2, 2);
    c.lineCap = 'round';
    const ice = c.createRadialGradient(438, 172, 30, 450, 270, 555);
    ice.addColorStop(0, '#e4fbff');
    ice.addColorStop(0.58, '#abddf6');
    ice.addColorStop(0.91, '#73b1e3');
    ice.addColorStop(1, '#5999cd');
    c.fillStyle = ice;
    c.fillRect(0, 0, W, H);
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
  }).tex;
}
