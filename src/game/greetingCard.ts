import { box, palette } from '../world/timber';
import type { WorldBuildContext } from '../world/types';
import * as T from 'three';

export interface GreetingCardHandle {
  group: T.Group;
  interactive: T.Object3D;
  leftPageUrl: string;
  rightPageDataUrl: string;
  update(dt: number, elapsed: number, playerDist: number): void;
}

function drawWatercolorPaperBase(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#fcf7ec');
  grad.addColorStop(0.5, '#f7efe0');
  grad.addColorStop(1, '#f2e6d0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle authentic cold-press watercolor paper tooth
  let s = 4219;
  const rnd = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 0.6 + rnd() * 2.2;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(176,149,116,0.048)' : 'rgba(255,255,255,0.075)';
    ctx.fillRect(x, y, r, r);
  }
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.24, w * 0.5, h * 0.5, w * 0.8);
  vig.addColorStop(0, 'rgba(255,250,240,0)');
  vig.addColorStop(1, 'rgba(164,132,96,0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function drawPainterlyHolly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  rot: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scaleX, scaleY);

  // Soft watercolor pale-blue frost wash behind corner sprig
  const wash = ctx.createRadialGradient(78, -6, 8, 78, -6, 108);
  wash.addColorStop(0, 'rgba(148,196,222,0.28)');
  wash.addColorStop(1, 'rgba(148,196,222,0)');
  ctx.fillStyle = wash;
  ctx.beginPath();
  ctx.ellipse(84, -8, 104, 52, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Watercolor evergreen branch
  ctx.strokeStyle = 'rgba(34,98,68,0.88)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(72, -26, 168, -16);
  ctx.stroke();

  for (let i = 0; i < 28; i++) {
    const t = i / 27;
    const bx = t * 164;
    const by = -22 * Math.sin(t * Math.PI * 0.85);
    for (const side of [-1, 1]) {
      const len = 24 + Math.sin(i * 2.1) * 10;
      const ang = side * (0.58 + 0.16 * Math.sin(i * 1.4)) - 0.1;
      ctx.strokeStyle = i % 2 ? 'rgba(32,114,72,0.8)' : 'rgba(56,144,96,0.68)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  for (const [bx, by, br] of [
    [52, -10, 8.5],
    [66, -2, 7.2],
    [116, -24, 8.2],
    [130, -14, 6.8],
  ] as [number, number, number][]) {
    ctx.fillStyle = '#cf3738';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,228,214,0.65)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hand-painted golden star
  ctx.save();
  ctx.translate(158, 18);
  ctx.fillStyle = '#e7a937';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 17 : 7.5;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function paintRightPageCanvas(canvas: HTMLCanvasElement) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  drawWatercolorPaperBase(ctx, w, h);

  // Watercolor holly sprigs in all four corners
  drawPainterlyHolly(ctx, 44, 132, 1.05, 1.0, -0.32);
  drawPainterlyHolly(ctx, w - 44, 132, -1.05, 1.0, 0.32);
  drawPainterlyHolly(ctx, 44, h - 78, 1.08, -1.0, 0.25);
  drawPainterlyHolly(ctx, w - 44, h - 78, -1.08, -1.0, -0.25);

  const script = '"Dancing Script", "Snell Roundhand", "Brush Script MT", cursive';

  ctx.textAlign = 'center';
  ctx.fillStyle = '#6f3524';
  ctx.font = `700 50px ${script}`;
  ctx.fillText('Hello fam,', w / 2, 198);

  ctx.fillStyle = '#8b2f2c';
  ctx.font = `700 32px ${script}`;
  ctx.fillText('a very Merry Christmas to all of you.', w / 2, 244);

  const paragraphs = [
    "These past few months have been a roller coaster, and I know I neglected things that never should have been neglected. I am truly sorry if I ever hurt, wronged, or even slightly bothered any of you. I don't know if everything I did is easy to forgive, but still my apologies. I am truly sorry.",
    "You guys stood by me countless times when I needed a wall to lean on, and I am endlessly grateful for you and for all the memories I'll carry with me for life. I know this year had its ups and downs for you too, so I really hope those rough days are behind you now. Wishing you happiness foremost, after that everything you deserve, and collectively the very best year ahead.",
  ];

  ctx.fillStyle = '#5c3629';
  ctx.font = `600 26.5px ${script}`;
  const maxWidth = 616;
  const lineHeight = 35;
  let y = 300;
  for (let i = 0; i < paragraphs.length; i++) {
    const wrapped = wrapText(ctx, paragraphs[i], maxWidth);
    for (const line of wrapped) {
      ctx.fillText(line, w / 2, y);
      y += lineHeight;
    }
    if (i < paragraphs.length - 1) y += 20;
  }

  y = Math.max(y + 22, 816);
  ctx.fillStyle = '#6f3524';
  ctx.font = `700 31px ${script}`;
  ctx.fillText('Thank you so much, fam. I love you people.', w / 2, y);

  ctx.save();
  ctx.translate(w / 2, y + 54);
  ctx.rotate(-0.03);
  ctx.fillStyle = '#c83c48';
  ctx.font = `700 44px ${script}`;
  ctx.fillText('Warm hugs <33', 0, 0);
  ctx.restore();
}

function buildRightPageCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  paintRightPageCanvas(canvas);
  return canvas;
}

export function createGreetingCard(
  x: number,
  y: number,
  z: number,
  haloMap: T.Texture,
  ctx: WorldBuildContext,
): GreetingCardHandle {
  const group = new T.Group();
  group.name = 'NestWatercolorGreetingCard';
  group.position.set(x, y, z);
  group.rotation.y = -0.36;

  const leftPageUrl = './assets/card_watercolor_art.webp';
  const leftTex = new T.TextureLoader().load(leftPageUrl);
  leftTex.colorSpace = T.SRGBColorSpace;
  leftTex.anisotropy = 4;

  const rightCanvas = buildRightPageCanvas();
  const rightTex = new T.CanvasTexture(rightCanvas);
  rightTex.colorSpace = T.SRGBColorSpace;
  rightTex.anisotropy = 4;

  let rightPageDataUrl = rightCanvas.toDataURL('image/jpeg', 0.92);
  if (typeof document !== 'undefined' && document.fonts) {
    void Promise.allSettled([
      document.fonts.load('600 28px "Dancing Script"'),
      document.fonts.load('700 50px "Dancing Script"'),
    ]).then(() => {
      paintRightPageCanvas(rightCanvas);
      rightTex.needsUpdate = true;
      rightPageDataUrl = rightCanvas.toDataURL('image/jpeg', 0.92);
      const img = document.getElementById('cardRightImg') as HTMLImageElement | null;
      if (img) img.src = rightPageDataUrl;
    });
  }

  const backPaperMat = new T.MeshStandardMaterial({
    color: '#f3e7d2',
    roughness: 0.88,
  });

  const leftFrontMat = new T.MeshStandardMaterial({
    map: leftTex,
    roughness: 0.82,
    emissive: new T.Color('#fff1d4'),
    emissiveMap: leftTex,
    emissiveIntensity: 0.16,
  });

  const rightFrontMat = new T.MeshStandardMaterial({
    map: rightTex,
    roughness: 0.82,
    emissive: new T.Color('#fff1d4'),
    emissiveMap: rightTex,
    emissiveIntensity: 0.16,
  });

  // Soft snow mound cushion supporting the standing folded watercolor card
  const mound = new T.Mesh(
    new T.CylinderGeometry(0.98, 1.28, 0.24, 24),
    new T.MeshStandardMaterial({ color: '#e6effa', roughness: 0.88 }),
  );
  mound.position.y = 0.07;
  mound.receiveShadow = true;
  group.add(mound);

  const pageW = 0.72;
  const pageH = 0.96;
  const thickness = 0.015;
  const cardPivot = new T.Group();
  cardPivot.position.set(0, 0.17 + pageH * 0.5, 0);
  cardPivot.rotation.x = -0.14;

  const leftGeo = new T.BoxGeometry(pageW, pageH, thickness);
  leftGeo.translate(-pageW * 0.5, 0, 0);
  const leftPanel = new T.Mesh(leftGeo, [
    backPaperMat,
    backPaperMat,
    backPaperMat,
    backPaperMat,
    leftFrontMat,
    backPaperMat,
  ]);
  leftPanel.rotation.y = 0.24;
  leftPanel.castShadow = true;
  leftPanel.receiveShadow = true;

  const rightGeo = new T.BoxGeometry(pageW, pageH, thickness);
  rightGeo.translate(pageW * 0.5, 0, 0);
  const rightPanel = new T.Mesh(rightGeo, [
    backPaperMat,
    backPaperMat,
    backPaperMat,
    backPaperMat,
    rightFrontMat,
    backPaperMat,
  ]);
  rightPanel.rotation.y = -0.24;
  rightPanel.castShadow = true;
  rightPanel.receiveShadow = true;

  cardPivot.add(leftPanel, rightPanel);
  group.add(cardPivot);
  const wood = palette(ctx);
  box(group, wood.oak, 0, 0.43, 0.02, 0.21, 0.81, 0.24);
  box(group, wood.cedar, 0, 0.8, 0.02, 1.73, 0.14, 0.53);
  box(group, wood.snow, 0, 0.86, 0.22, 1.72, 0.075, 0.17);
  cardPivot.position.y += 0.75;

  const aura = new T.Sprite(
    new T.SpriteMaterial({
      map: haloMap,
      color: new T.Color('#ffd68a'),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  aura.position.set(0, 0.75, 0.16);
  aura.scale.set(2.5, 2.3, 1);
  group.add(aura);

  const warmGlow = new T.PointLight('#ffca7a', 2.4, 4.5, 1.8);
  warmGlow.position.set(0, 0.78, 0.78);
  group.add(warmGlow);

  return {
    group,
    interactive: cardPivot,
    leftPageUrl,
    get rightPageDataUrl() {
      return rightPageDataUrl;
    },
    update(_dt: number, elapsed: number, playerDist: number) {
      const near = Math.max(0, 1 - playerDist / 4.5);
      const breath = Math.sin(elapsed * 1.9) * 0.03;
      leftPanel.rotation.y = 0.24 - near * 0.1 + breath;
      rightPanel.rotation.y = -0.24 + near * 0.1 - breath;
      leftFrontMat.emissiveIntensity = 0.15 + near * 0.16 + Math.sin(elapsed * 2.4) * 0.02;
      rightFrontMat.emissiveIntensity = leftFrontMat.emissiveIntensity;
      aura.material.opacity = 0.34 + near * 0.32 + Math.sin(elapsed * 2.1) * 0.06;
    },
  };
}
