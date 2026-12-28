import * as T from 'three';
import { type Plan, pitch, size } from '../../server/plan.mjs';
import { box, part, type Palette } from '../world/timber';
import { modularHome } from './modularHome';

// A small turntable uses the in-world mesh generator. Only draw on input or resize.
export function planModel(stage: HTMLElement) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '3D preview. Drag to turn your house.');
  stage.prepend(canvas);
  renderer.setPixelRatio(Math.min(1.7, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 60);
  const wood = (color: string) => new T.MeshStandardMaterial({ color });
  const m = {
    cedar: wood('#e59a60'),
    oak: wood('#b16844'),
    trim: wood('#68352b'),
    snow: wood('#fffafb'),
    stone: wood('#8788a1'),
    gold: wood('#ffd274'),
    honey: wood('#ffc978'),
    glass: new T.MeshBasicMaterial({ color: '#ffdc83' }),
    light: new T.MeshBasicMaterial({ color: '#fff4c6' }),
    pine: wood('#237458'),
    red: wood('#c54648'),
  } as Palette;
  const lamp = new T.DirectionalLight(0xfff1d2, 2.45);
  lamp.position.set(-5, 10, 7);
  lamp.castShadow = true;
  Object.assign(lamp.shadow.camera, {
    left: -10,
    right: 10,
    top: 10,
    bottom: -10,
    near: 0.5,
    far: 30,
  });
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.normalBias = 0.025;
  scene.add(lamp, new T.HemisphereLight(0xf0f7ff, 0xfbd5ce, 1.74));
  const span = size * pitch;
  const island = part(scene);
  box(island, m.trim, 0, -0.37, 0, span + 1.4, 0.39, span + 1.4, 0.16);
  box(island, m.gold, 0, -0.26, 0, span + 1.43, 0.044, span + 1.43, 0.02);
  box(island, m.snow, 0, -0.12, 0, span + 1.52, 0.26, span + 1.52, 0.115);
  for (let i = -size / 2; i <= size / 2; i++)
    for (const side of [false, true])
      box(
        island,
        m.stone,
        side ? 0 : i * pitch,
        0.012,
        side ? i * pitch : 0,
        side ? span + 0.05 : 0.018,
        0.005,
        side ? 0.018 : span + 0.05,
        0,
      );
  let model: ReturnType<typeof modularHome> | undefined,
    angle = 0.54,
    high = false,
    showRoof = true;
  function draw() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h || !model) return;
    const half = Math.max(((span * 0.72 + 1.25) * h) / w, high ? span * 0.84 : span * 0.73);
    camera.left = (-half * w) / h;
    camera.right = -camera.left;
    camera.top = half;
    camera.bottom = -half;
    camera.position.set(Math.sin(angle) * 13, high ? 24 : 10.6, Math.cos(angle) * 13);
    camera.lookAt(0, high ? 0.65 : 1.22, 0);
    camera.updateProjectionMatrix();
    model.roof.visible = showRoof;
    renderer.render(scene, camera);
  }
  const resize = () => {
    if (stage.clientWidth) {
      renderer.setSize(stage.clientWidth, stage.clientHeight, false);
      draw();
    }
  };
  new ResizeObserver(resize).observe(stage);
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      angle -= e.movementX * 0.017;
      draw();
    }
  };
  function clear() {
    if (!model) return;
    model.root.removeFromParent();
    model.root.traverse((o) => {
      if (o instanceof T.Mesh && (o.name.includes(' • ') || o.name === 'Gable'))
        o.geometry.dispose();
    });
    model.paint.dispose();
    model = undefined;
  }
  return {
    clear,
    turn() {
      angle += Math.PI / 2;
      draw();
    },
    toggle() {
      high = showRoof;
      showRoof = !showRoof;
      draw();
      return showRoof;
    },
    set(plan: Plan, accent: string) {
      clear();
      model = modularHome(m, plan, accent);
      scene.add(model.root);
      resize();
    },
    reset() {
      angle = 0.54;
      high = false;
      showRoof = true;
    },
  };
}
