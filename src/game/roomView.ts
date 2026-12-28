import * as T from 'three';
import { BUILD_CATALOG, indoors, type BuilderHandle } from './builder';
import { floorBounds } from './furniture';
import { localPoint } from './homestead';
import {
  entrance,
  pieceExtent,
  mount,
  decorSpots,
  itemHeight,
  sameSpot,
  type DecorSpot,
} from '../../server/plan.mjs';
import type { BuildRecord, RoomItem } from './net';

// Render each catalog model once with the village renderer, then reuse the
// tiny transparent images in both lists. No extra WebGL context or tick loop.
export function catalogPictures(builder: BuilderHandle, renderer: T.WebGLRenderer) {
  const entries = BUILD_CATALOG.filter((entry) => indoors(entry.kind));
  const columns = 4,
    rows = Math.ceil(entries.length / columns),
    n = 176;
  const w = columns * n,
    h = rows * n;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(0, columns, rows, 0, 0.01, 30);
  camera.position.z = 10;
  const key = new T.DirectionalLight('#fff4dd', 2.45);
  key.position.set(3, 6, 4);
  scene.add(key, new T.HemisphereLight('#fff8ee', '#ffd5ae', 1.85));
  const images = new Map<string, string>();
  entries.forEach(({ kind }, i) => {
    const prop = builder.catalogModel(kind);
    const wall = mount(kind) === 'wall' || mount(kind) === 'trim';
    prop.rotation.set(kind === 'rug' ? 0.84 : wall ? 0.17 : 0.42, wall ? -0.19 : -0.47, 0);
    const box = new T.Box3().setFromObject(prop, true);
    const size = box.getSize(new T.Vector3()),
      center = box.getCenter(new T.Vector3());
    const scale = 0.93 / Math.max(size.x, size.y, 0.1);
    prop.scale.multiplyScalar(scale);
    prop.position
      .set((i % columns) + 0.5, rows - Math.floor(i / columns) - 0.5, 0)
      .addScaledVector(center, -scale);
    scene.add(prop);
  });
  const target = new T.WebGLRenderTarget(w, h);
  target.texture.colorSpace = T.SRGBColorSpace;
  const oldTarget = renderer.getRenderTarget(),
    oldAlpha = renderer.getClearAlpha(),
    oldColor = renderer.getClearColor(new T.Color());
  const rgba = new Uint8Array(w * h * 4);
  try {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, rgba);
  } finally {
    renderer.setRenderTarget(oldTarget);
    renderer.setClearColor(oldColor, oldAlpha);
    target.dispose();
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d')!,
    pixels = ctx.createImageData(n, n);
  entries.forEach(({ kind }, i) => {
    const ox = (i % columns) * n,
      oy = Math.floor(i / columns) * n;
    for (let row = 0; row < n; row++) {
      const start = ((h - oy - row - 1) * w + ox) * 4;
      pixels.data.set(rgba.subarray(start, start + n * 4), row * n * 4);
    }
    ctx.putImageData(pixels, 0, 0);
    images.set(kind, canvas.toDataURL());
  });
  return images;
}

export function roomView(
  builder: BuilderHandle,
  camera: T.PerspectiveCamera,
  surface: HTMLElement,
) {
  const ray = new T.Raycaster(),
    ndc = new T.Vector2(),
    point = new T.Vector3(),
    plane = new T.Plane(new T.Vector3(0, 1, 0));
  const marker = new T.Group();
  builder.group.add(marker);
  marker.visible = false;
  const line = new T.MeshBasicMaterial({
    color: 0xffda83,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.93,
  });
  const ring = new T.Mesh(new T.RingGeometry(0.94, 1, 80).rotateX(-Math.PI / 2), line);
  const pointer = new T.Mesh(new T.ConeGeometry(0.11, 0.21, 3).rotateX(Math.PI / 2), line);
  ring.renderOrder = pointer.renderOrder = 100;
  marker.add(ring, pointer);
  const focus = new T.Vector3(),
    axis = new T.Vector3();
  const originalNear=camera.near;
  let house: BuildRecord,
    bounds: ReturnType<typeof floorBounds>,
    outside = false,
    front = 0,
    elevation = 0.26,
    festive = false,
    angle = 0,
    zoom = 1,
    top = false,
    panX = 0,
    panZ = 0;
  const targets = document.createElement('div');
  targets.className = 'room-targets';
  targets.setAttribute('aria-hidden', 'true');
  surface.after(targets);
  let spots: DecorSpot[] = [];
  let selection: RoomItem | undefined;
  let cachedRoom: RoomItem[] | undefined;
  let mounts: ({ index: number; spot: DecorSpot } | undefined)[] = [];
  const facesViewer = (spot: DecorSpot) =>
    top || spot.face === undefined || Math.cos(spot.face - angle) > 0.99;
  function project(spot: DecorSpot) {
    const c = Math.cos(house.yaw),
      s = Math.sin(house.yaw);
    point
      .set(
        house.x + spot.x * c + spot.z * s,
        builder.roomBase + spot.y,
        house.z - spot.x * s + spot.z * c,
      )
      .project(camera);
    return { x: (1 + point.x) * 0.5 * innerWidth, y: (1 - point.y) * 0.5 * innerHeight };
  }
  function updateTargets() {
    while (targets.childElementCount > spots.length) targets.lastElementChild!.remove();
    spots.forEach((spot, i) => {
      const dot =
        (targets.children[i] as HTMLElement) ?? targets.appendChild(document.createElement('i'));
      dot.hidden = !facesViewer(spot) || (!!selection && sameSpot(spot, selection));
      if (dot.hidden) return;
      const { x, y } = project(spot);
      dot.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    });
  }
  function reset() {
    zoom = 1;
    panX = panZ = 0;
    if (outside) elevation = 0.26;
  }
  function center(x: number, z: number) {
    panX = T.MathUtils.clamp(x - bounds.x, -bounds.width / 2, bounds.width / 2);
    panZ = T.MathUtils.clamp(z - bounds.z, -bounds.depth / 2, bounds.depth / 2);
  }
  // Fit the rotated footprint and roof to the visible area beside the controls.
  function exteriorFrame(width: number, height: number) {
    const c = Math.cos(house.yaw),
      s = Math.sin(house.yaw);
    const h = builder.houseTop;
    const pad = house.layout ? 0.9 : 1.62;
    const across = Math.abs(Math.cos(angle)),
      along = Math.abs(Math.sin(angle));
    const w = (bounds.width + pad) * across + (bounds.depth + pad) * along;
    const d = (bounds.depth + pad) * across + (bounds.width + pad) * along;
    camera.fov = 38;
    const scale = Math.max(
      w / width,
      (h * Math.cos(elevation) + d * Math.sin(elevation) + 0.65) / height,
    );
    const distance =
      (innerHeight * scale) / (2 * Math.tan((camera.fov * Math.PI) / 360)) / zoom + d * 0.44;
    focus.set(
      house.x + bounds.x * c + bounds.z * s,
      builder.roomBase + h * 0.41,
      house.z - bounds.x * s + bounds.z * c,
    );
    axis.set(
      Math.sin(house.yaw + angle) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(house.yaw + angle) * Math.cos(elevation),
    );
    const eye=Math.max(distance,d*0.58+1.5);
    // Clip the scenery in front of this plot, with room for the steps and roof overhang.

    camera.near=Math.max(originalNear,eye-0.5*d*Math.cos(elevation)-0.63*h*Math.sin(elevation)-1.15);
    camera.position.copy(focus).addScaledVector(axis, eye);
    camera.lookAt(focus);
  }
  function frame() {
    const { width, height, left, top: y } = surface.getBoundingClientRect();
    if (!width || !height) return;
    const sw = innerWidth,
      sh = innerHeight;
    if (outside) {
      exteriorFrame(width, height);
      camera.setViewOffset(sw, sh, (sw - width) * 0.5 - left, (sh - height) * 0.5 - y, sw, sh);
      camera.updateMatrixWorld();
      return;
    }
    const tilt = top ? 0.001 : festive ? 0.88 : 0.59;
    const c = Math.cos(house.yaw),
      s = Math.sin(house.yaw);
    const x = bounds.x + panX,
      z = bounds.z + panZ;
    const margin = top ? 0.56 : 1;
    const sideways = Math.abs(Math.sin(angle)) > 0.5;
    const depth = sideways ? bounds.width : bounds.depth;
    const scale = Math.max(
      ((sideways ? bounds.depth : bounds.width) + margin) / width,
      (depth * Math.cos(tilt) + margin + Math.sin(tilt) * 1.85) / height,
    );
    camera.fov = 28;
    const dist =
      (sh * scale) / (2 * Math.tan((camera.fov * Math.PI) / 360) * zoom) +
      depth * Math.sin(tilt) * 0.42;
    focus.set(
      house.x + x * c + z * s,
      builder.roomBase + (top ? 0 : 0.42),
      house.z - x * s + z * c,
    );
    builder.setRoomAngle(top ? undefined : angle);
    axis.set(
      Math.sin(house.yaw + angle) * Math.sin(tilt),
      Math.cos(tilt),
      Math.cos(house.yaw + angle) * Math.sin(tilt),
    );
    camera.position.copy(focus).addScaledVector(axis, Math.max(5.6, dist));
    camera.lookAt(focus);
    camera.setViewOffset(sw, sh, (sw - width) * 0.5 - left, (sh - height) * 0.5 - y, sw, sh);
    camera.updateMatrixWorld();
    updateTargets();
  }
  function aim(x: number, y: number) {
    ndc.set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight);
    ray.setFromCamera(ndc, camera);
    plane.constant = -builder.roomBase;
    if (!ray.ray.intersectPlane(plane, point)) return;
    return localPoint(house, point.x, point.z);
  }
  function mark(item?: RoomItem, valid = true, hover = false) {
    marker.visible = !!item;
    if (!item) return;
    const { x, z, yaw, kind } = item,
      c = Math.cos(house.yaw),
      s = Math.sin(house.yaw);
    const layer = mount(kind),
      wall = layer === 'wall' || layer === 'trim';
    const base = itemHeight(house.layout, builder.getRecord(house.id)?.room ?? [], item);
    marker.position.set(
      house.x + x * c + z * s,
      builder.roomBase + base + (layer === 'trim' ? -0.11 : 0.042),
      house.z - x * s + z * c,
    );
    marker.rotation.y = house.yaw + yaw;
    line.color.setHex(hover ? 0xffdd92 : valid ? 0x82f2c1 : 0xff786e);
    const dims = pieceExtent(kind);
    ring.rotation.x = wall && !top ? Math.PI / 2 : 0;
    const wide = layer === 'trim' || kind === 'wall_shelf';
    if (wall) ring.scale.set(wide ? 0.83 : 0.55, 1, top ? 0.21 : wide ? 0.31 : 0.54);
    else if (layer === 'surface') ring.scale.set(0.242, 1, 0.242);
    else ring.scale.set(dims.x + 0.15, 1, dims.z + 0.15);
    pointer.position.z = dims.z + 0.26;
    pointer.visible = !hover && !layer;
  }
  return {
    exterior(on: boolean) {
      outside = on;camera.near=originalNear;
      builder.setExteriorView(on);
      front = house.layout ? entrance(house.layout).yaw : 0;
      angle = on ? front + 0.31 : 0;
      elevation = 0.26;
      top = false;
      reset();
      frame();
    },
    frontDoor() {
      angle = front;
      elevation = 0.14;
      reset();
      frame();
    },
    orbit(dx: number, dy: number) {
      angle -= dx * 0.011;
      elevation = T.MathUtils.clamp(elevation + dy * 0.006, 0.035, 1.2);
      frame();
    },
    open(r: BuildRecord) {
      outside = false;
      house = r;
      bounds = floorBounds(r);
      top = false;
      angle = 0;
      reset();
      frame();
    },
    close() {
      marker.visible = false;
      spots = [];
      updateTargets();
      camera.near=originalNear;camera.clearViewOffset();
    },
    aim,
    mark,
    get angle() {
      return angle;
    },
    face(yaw: number) {
      angle = yaw;
      frame();
    },
    facesViewer,
    setFestiveMode(on: boolean) {
      if (on === festive) return;
      festive = on;
      frame();
    },
    targets(next: DecorSpot[], active?: RoomItem) {
      selection = active;
      spots = next;
      updateTargets();
    },
    closest(x: number, y: number) {
      let best: DecorSpot | undefined,
        d = Infinity;
      for (const spot of spots) {
        if (!facesViewer(spot)) continue;
        const screen = project(spot);
        const distance = Math.hypot(screen.x - x, screen.y - y);
        if (distance < d) {
          d = distance;
          best = spot;
        }
      }
      return best;
    },
    frame,
    reset,
    center,
    get focus() {
      return { x: bounds.x + panX, z: bounds.z + panZ };
    },
    get zoom() {
      return zoom;
    },
    get top() {
      return top;
    },
    tilt() {
      top = !top;
      frame();
    },
    zoomBy(amount: number, x?: number, y?: number) {
      const anchor = !outside && x !== undefined && y !== undefined ? aim(x, y) : undefined;
      zoom = T.MathUtils.clamp(zoom * amount, 0.85, 3);
      if (zoom <= 1) panX = panZ = 0;
      frame();
      if (anchor && zoom > 1) {
        const next = aim(x!, y!);
        if (next) center(bounds.x + panX + anchor.x - next.x, bounds.z + panZ + anchor.z - next.z);
      }
    },
    onPreview(x: number, y: number) {
      aim(x, y);
      return builder.hitPreview(ray);
    },
    pick(x: number, y: number) {
      aim(x, y);
      const hit = builder.pickPlaced(ray)?.index;
      const room = builder.getRecord(house.id)?.room ?? [];
      if (hit !== undefined && mount(room[hit].kind)) return hit;
      // Keep tiny keepsakes and the empty centre of a wreath easy to grab.
      // A direct ornament hit always wins, even with three on one shelf.
      let closest = hit,
        radius = 14;
      const record = builder.getRecord(house.id)!;
      if (cachedRoom !== room) {
        cachedRoom = room;
        mounts = room.map((o, index) => {
          const layer = mount(o.kind);
          if (!layer) return;
          const spot = decorSpots(record.layout, room, o.kind, index).find((s) => sameSpot(s, o));
          if (!spot) return;
          spot.y += layer === 'surface' ? 0.16 : layer === 'trim' ? -0.16 : 0;
          return { spot, index };
        });
      }
      for (const match of mounts) {
        if (!match || !facesViewer(match.spot)) continue;
        const screen = project(match.spot);
        const d = Math.hypot(x - screen.x, y - screen.y);
        if (d < radius) {
          radius = d;
          closest = match.index;
        }
      }
      return closest;
    },
  };
}
