import * as T from 'three';
import { terrainHeightAt } from '../world/env';

type Point = { x: number; z: number };
type Mark = 'wood' | 'plot' | 'home';

// A painted spruce pin. Its tip stays over the tree or clearing as the camera turns.
function pinTexture(axe: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const c = canvas.getContext('2d')!;
  c.translate(96, 82);
  c.lineCap = c.lineJoin = 'round';
  function path(d: string, fill: string, stroke?: string, width = 5) {
    const p = new Path2D(d);
    c.fillStyle = fill;
    c.fill(p);
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(p);
    }
  }
  c.shadowColor = '#0b152c99';
  c.shadowBlur = 12;
  c.shadowOffsetY = 6;
  path('M-18 64 A68 68 0 1 1 18 64 L0 89 Z', '#173d43', '#ffe4a1', 6);
  c.shadowColor = 'transparent';
  if (axe) {
    c.rotate(0.58);
    path('M-6 -41 Q-4 6 -12 44 L1 46 Q9 12 6 -41Z', '#efac5e', '#ffdc92', 3);
    path('M-32 -34 L17 -34 L17 -14 Q-7 -17 -32 0 Q-41 -17 -32 -34Z', '#f5ead2');
    path('M-32 -34 L-24 -34 Q-31 -16 -24 -5 L-32 0 Q-41 -17 -32 -34Z', '#8ecaca');
    path('M-6 -8 L6 -9 L5 3 L-7 4Z', '#ef6651');
  } else {
    path('M-31 33 V-5 L0 -31 L31 -5 V33 H8 V7 H-9 V33Z', '#ffedc8');
    path('M-44 -6 L0 -43 L19 -27 V-40 H30 V-17 L43 -6 L37 2 L0 -28 L-37 2Z', '#ffaa68');
    path('M-2 -12 H4 V-5 H-2Z', '#245058');
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// Reuse one pin, one instanced trail and one set of survey pegs for the whole visit.
export function buildTrail(parent: T.Group) {
  const group = new T.Group();
  group.name = 'First home trail';
  parent.add(group);
  const axe = pinTexture(true),
    cabin = pinTexture(false);
  const pin = new T.Sprite(
    new T.SpriteMaterial({
      map: axe,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
  );
  pin.renderOrder = 8;
  const shape = new T.Shape();
  shape.moveTo(0, 0.21);
  for (const [x, y] of [
    [0.24, -0.03],
    [0.2, -0.12],
    [0, 0.004],
    [-0.2, -0.12],
    [-0.24, -0.03],
    [0, 0.21],
  ])
    shape.lineTo(x, y);
  const tracks = new T.InstancedMesh(
    new T.ShapeGeometry(shape).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xffe496,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    7,
  );
  const pegs = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ toneMapped: false }),
    20,
  );
  tracks.frustumCulled = pegs.frustumCulled = false;
  group.add(tracks, pin, pegs);
  group.visible = false;
  const obj = new T.Object3D(),
    color = new T.Color();
  let lotX = NaN,
    lotZ = NaN;
  function stake(lot: Point) {
    if (lot.x === lotX && lot.z === lotZ) return;
    lotX = lot.x;
    lotZ = lot.z;
    let i = 0;
    function piece(x: number, y: number, z: number, w: number, h: number, d: number, tint: number) {
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.updateMatrix();
      pegs.setMatrixAt(i, obj.matrix);
      pegs.setColorAt(i++, color.setHex(tint));
    }
    obj.rotation.y = 0;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = lot.x + sx * 3.06,
          z = lot.z + sz * 3.06,
          y = terrainHeightAt(x, z);
        piece(x, y + 0.21, z, 0.104, 0.55, 0.104, 0x754638);
        piece(x, y + 0.39, z, 0.126, 0.14, 0.126, 0xce4642);
        piece(x, y + 0.51, z, 0.15, 0.11, 0.15, 0xffe3a0);
        piece(x - sx * 0.58, y + 0.068, z, 1.16, 0.036, 0.066, 0xffdc87);
        piece(x, y + 0.068, z - sz * 0.58, 0.066, 0.036, 1.16, 0xffdc87);
      }
    pegs.instanceMatrix.needsUpdate = true;
    pegs.instanceColor!.needsUpdate = true;
  }
  function show(
    mark: Mark,
    target: Point,
    p: Point,
    time: number,
    passive = false,
    guide = target,
  ) {
    group.visible = true;
    const dx = guide.x - p.x,
      dz = guide.z - p.z,
      d = Math.hypot(dx, dz);
    const tree = mark === 'wood';
    pin.visible =
      mark !== 'home' && (mark !== 'plot' || Math.hypot(target.x - p.x, target.z - p.z) < 24);
    pin.material.map = tree ? axe : cabin;
    pin.material.opacity = passive ? 1 - T.MathUtils.smoothstep(d, 7, 10) : 1;
    pin.position.set(
      target.x,
      terrainHeightAt(target.x, target.z) + (tree ? 3.75 : 1.82) + 0.06 * Math.sin(time * 2.5),
      target.z,
    );
    pin.scale.setScalar((passive ? 0.84 : 0.9) + Math.min(0.6, d * 0.017));
    pegs.visible = mark === 'plot' && pin.visible;
    if (pegs.visible) stake(target);
    obj.rotation.y = Math.atan2(-dx, -dz);
    tracks.count = 0;
    const end = d - (guide !== target ? 0 : tree ? 1.2 : mark === 'plot' ? 3.85 : 0.85);
    if (!passive)
      for (let i = 0; i < 7; i++) {
        const step = 1.05 + i * 0.92;
        if (step >= end) break;
        const x = p.x + (dx * step) / d,
          z = p.z + (dz * step) / d;
        obj.position.set(x, terrainHeightAt(x, z) + 0.115, z);
        const pulse = 0.76 + 0.24 * Math.cos(i * 1.06 - time * 3.6);
        obj.scale.setScalar(1.22 * pulse * Math.min(1, (end - step) * 2) * (1 - i * 0.062));
        obj.updateMatrix();
        tracks.setMatrixAt(tracks.count++, obj.matrix);
      }
    tracks.visible = tracks.count > 0;
    if (tracks.visible) tracks.instanceMatrix.needsUpdate = true;
  }
  return {
    show,
    hide: () => {
      group.visible = false;
    },
    hit: (ray: T.Raycaster) => group.visible && pin.visible && !!ray.intersectObject(pin).length,
  };
}
