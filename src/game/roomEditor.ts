import './roomEditor.css';
import type * as T from 'three';
import {
  roomLimit,
  exteriorOf,
  exteriorTargets,
  type Exterior,
  mount,
  decorSpots,
  editPiece,
  sameSpot,
  type DecorSpot,
} from '../../server/plan.mjs';
import { BUILD_CATALOG, getSpec, indoors, type BuilderHandle } from './builder';
import type { BuildRecord, RoomItem, createNestNetwork } from './net';
import { nearestSpace } from './furniture';
import { catalogPictures, roomView } from './roomView';

type Change =
  | { before: RoomItem[]; after: RoomItem[]; timber: number }
  | { before: Exterior; after: Exterior; timber: 0 };
type Point = { x: number; z: number };
const byId = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const button = (id: string) => byId<HTMLButtonElement>(id);

export function createRoomEditor(
  builder: BuilderHandle,
  net: ReturnType<typeof createNestNetwork>,
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  exit: () => void,
  chime: () => void,
) {
  const hud = byId('hud'),
    editor = byId('roomEditor'),
    surface = byId('roomSurface'),
    list = byId('roomList');
  const view = roomView(builder, camera, surface);
  const history: Change[] = [],
    future: Change[] = [];
  let pictures: Map<string, string>,
    id = '',
    historyId = '',
    outside = false,
    placed = false,
    christmas = false,
    saving = false,
    recycling = false;
  let item: RoomItem | undefined, index: number | undefined;
  let previous: RoomItem[] | undefined,
    message = '',
    timer = 0;
  const home = () => builder.getRecord(id)!;
  const room = () => home().room ?? [];
  let previousExterior: Exterior | undefined;
  const exteriorPanel = byId('outsideDecor');
  const trims = [
    {
      key: 'lights',
      button: button('outsideLights'),
      icon: 'fairy_lights',
      name: 'Roof edges',
      missing: 'Add a roof',
    },
    {
      key: 'garlands',
      button: button('outsideGarlands'),
      icon: 'garland',
      name: 'Windows',
      missing: 'Add windows',
    },
    {
      key: 'wreath',
      button: button('outsideWreath'),
      icon: 'wreath',
      name: 'Front door',
      missing: 'Add a door',
    },
  ] as const;
  const palettes = exteriorPanel.querySelectorAll<HTMLButtonElement>('[data-palette]');
  function setExterior(next: Exterior) {
    const current = exteriorOf(home());
    if (saving || !outside || JSON.stringify(current) === JSON.stringify(next)) return;
    if (JSON.stringify(current) !== JSON.stringify(previousExterior))
      return note('Your house changed. Reopen Decorate.');
    void change({ before: current, after: next, timber: 0 }, 'add');
  }
  for (const trim of trims) {
    trim.button.onclick = () => {
      const current = exteriorOf(home());
      setExterior({ ...current, [trim.key]: !current[trim.key] });
    };
  }
  for (const choice of palettes) {
    choice.onclick = () =>
      setExterior({ ...exteriorOf(home()), style: choice.dataset.palette as Exterior['style'] });
  }
  button('outsideAll').onclick = () => {
    const current = exteriorOf(home()),
      available = exteriorTargets(home().layout);
    const next = { ...current };
    const enable = trims.some(({ key }) => available[key] && !current[key]);
    for (const { key } of trims) if (available[key]) next[key] = enable;
    setExterior(next);
  };
  function exteriorControls() {
    const current = exteriorOf(home()),
      available = exteriorTargets(home().layout);
    const any = trims.some(({ key }) => available[key]);
    for (const trim of trims) {
      const enabled = !!available[trim.key];
      const b = trim.button;
      b.disabled = saving || !enabled;
      b.setAttribute('aria-pressed', String(enabled && current[trim.key]));
      b.querySelector('small')!.textContent = !enabled
        ? trim.missing
        : trim.key === 'garlands'
          ? available.garlands + (available.garlands === 1 ? ' window' : ' windows')
          : trim.name;
    }
    for (const choice of palettes) {
      choice.setAttribute('aria-pressed', String(current.style === choice.dataset.palette));
      choice.disabled = saving || !any;
    }
    const all = button('outsideAll');
    all.disabled = saving || !any;
    all.textContent =
      any && trims.every(({ key }) => !available[key] || current[key])
        ? 'Take all down'
        : 'Hang all';
    byId('roomHint').textContent = saving
      ? 'Saving…'
      : message ||
        (!any
          ? 'Add a roof, window or door in Layout'
          : 'Drag to look around · Changes save automatically');
  }
  function switchSide(on: boolean) {
    if (saving) return;
    outside = on;
    editor.classList.toggle('outside', on);
    button('roomSide').textContent = on ? 'Inside' : 'Outside';
    button('roomTurn').textContent = on ? 'Turn house' : 'Turn room';
    button('roomTurn').title = on ? 'Turn house 90°' : 'Turn room 90°';
    button('roomFit').title = on ? 'Fit house' : 'Fit room';
    button('roomFit').setAttribute('aria-label', on ? 'Fit house' : 'Fit room');
    button('roomAngle').textContent = on ? 'Front door' : 'Top view';
    byId('roomShelf').querySelector('strong')!.textContent = on ? 'Outside' : 'Decorate';
    exteriorPanel.hidden = !on;
    for (const trim of trims) trim.button.querySelector('img')!.src = pictures.get(trim.icon)!;
    view.exterior(on);
    pointers.clear();
    drag = undefined;
    cancel();
    catalog();
  }
  button('roomSide').onclick = () => switchSide(!outside);

  const price = () => (item && index === undefined ? getSpec(item.kind).cost.timber! : 0);
  const afford = () => builder.inventory.timber >= price();
  const spots = () => (item ? decorSpots(home().layout, room(), item.kind, index) : []);
  const wood = (items: RoomItem[]) =>
    items.reduce((sum, o) => sum + getSpec(o.kind).cost.timber!, 0);
  function removalHint() {
    const remaining = editPiece(room(), index!);
    const n = room().length - remaining.length;
    return (
      'Recycle ' +
      (n === 1
        ? 'this piece'
        : 'this piece and ' + (n - 1) + (n === 2 ? ' ornament' : ' ornaments')) +
      ' for ' +
      (wood(room()) - wood(remaining)) +
      ' timber?'
    );
  }
  function note(text: string) {
    clearTimeout(timer);
    message = text;
    timer = window.setTimeout(() => {
      message = '';
      if (id) refresh();
    }, 2300);
    refresh();
  }
  function refresh() {
    if (!id) return;
    button('roomSide').disabled = saving;
    const state = item ? builder.getGhostState() : undefined;
    const error = outside
      ? ''
      : !item && room().length === roomLimit
        ? 'Room full. Recycle a piece to add another.'
        : !item && !builder.inventory.timber
          ? 'Earn timber at Northstar Games or chop a fir'
          : !afford()
            ? 'Need ' + (price() - builder.inventory.timber) + ' more timber'
            : state?.reason;
    const layer = item && mount(item.kind);
    const hint = byId('roomHint');
    const targets = spots();
    view.setFestiveMode(christmas || (placed && !!layer));
    view.targets(recycling ? [] : targets, item);
    let action = christmas
      ? 'Hang a decoration or pick a keepsake for a shelf'
      : 'Choose furniture or drag a piece in the room';
    if (item) action = 'Drag or tap the floor to move';
    if (layer) {
      if (targets.length === 1) action = 'Only one spot fits here';
      else if (targets.filter(view.facesViewer).length === 1)
        action = 'Turn the room to see more spots';
      else
        action =
          layer === 'surface'
            ? 'Tap a gold dot on a table, shelf or mantel'
            : 'Tap a gold dot or turn the room for more walls';
    }
    const text = saving ? 'Saving…' : message || (recycling ? removalHint() : error || action);
    hint.textContent = text;
    hint.classList.toggle('problem', !!error && !message);
    byId('roomCount').textContent = room().length + ' / ' + roomLimit;
    byId('roomWood').textContent = String(builder.inventory.timber);
    byId('roomActions').hidden = !item;
    button('roomUndo').disabled = saving || !history.length;
    button('roomRedo').disabled = saving || !future.length;
    button('roomExit').disabled = saving;
    button('roomTurn').disabled = saving || recycling;
    if (outside) {
      view.mark();
      exteriorControls();
      return;
    }
    if (item) {
      view.mark(item, !!state?.valid && afford());
      byId('roomPiece').textContent =
        getSpec(item.kind).name + (price() ? ' · ' + price() + ' timber' : '');
      button('roomPlace').textContent = recycling
        ? 'Recycle'
        : index !== undefined
          ? 'Save'
          : 'Place';
      button('roomPlace').disabled = saving || (!recycling && (!state?.valid || !afford()));
      button('roomPlace').classList.toggle('reclaim', recycling);
      button('roomRecycle').hidden = button('roomCopy').hidden = index === undefined || recycling;
      button('roomCopy').disabled =
        room().length >= roomLimit || builder.inventory.timber < getSpec(item.kind).cost.timber!;
      for (const side of ['Left', 'Right']) {
        const control = button('room' + side);
        control.hidden = recycling;
        const step = !!layer && layer !== 'surface';
        control.classList.toggle('step', step);
        control.disabled = step && targets.length < 2;
        control.title = step
          ? side === 'Left'
            ? 'Previous spot'
            : 'Next spot'
          : 'Rotate ' + side.toLowerCase() + ' · ' + (side === 'Left' ? 'Q' : 'E') + ' for 15°';
        control.setAttribute('aria-label', control.title.split(' · ')[0]);
      }
    } else view.mark();
    for (const b of list.querySelectorAll('button')) {
      const active =
        !!item &&
        (placed
          ? index === Number(b.dataset.index)
          : index === undefined && b.dataset.kind === item.kind);
      b.setAttribute('aria-pressed', String(active));
    }
  }
  function catalog() {
    const offset =
      placed === list.classList.contains('placed') &&
      christmas === list.classList.contains('christmas')
        ? [list.scrollTop, list.scrollLeft]
        : [0, 0];
    list.classList.toggle('placed', placed);
    list.classList.toggle('christmas', christmas);
    button('roomPlaced').setAttribute('aria-pressed', String(placed));
    button('roomCatalog').setAttribute('aria-pressed', String(!placed && !christmas));
    button('roomChristmas').setAttribute('aria-pressed', String(christmas));
    list.replaceChildren();
    const contents = placed
      ? room()
      : BUILD_CATALOG.filter((s) => indoors(s.kind) && (s.category === 'christmas') === christmas);
    if (!contents.length) list.textContent = 'Add your first piece from Furniture.';
    contents.forEach(({ kind }, i) => {
      const spec = getSpec(kind);
      const b = document.createElement('button'),
        img = document.createElement('img');
      const title = document.createElement('span'),
        sub = document.createElement('small');
      img.alt = '';
      img.draggable = false;
      img.src = pictures.get(kind)!;
      b.dataset.kind = kind;
      if (placed) b.dataset.index = String(i);
      const shortNames: Record<string, string> = {
        painting: 'Winter painting',
        dining: 'Dining table',
        rug: 'Wool rug',
      };
      title.textContent = shortNames[kind] ?? spec.name;
      const label = mount(kind) === 'surface' ? 'Mini' : 'Wall';
      sub.textContent = placed
        ? '#' + (i + 1)
        : (christmas ? label + ' · ' : '') + spec.cost.timber + ' timber';
      b.title = spec.name + ' · ' + sub.textContent;
      b.append(img, title, sub);
      b.disabled = !placed && (!builder.canAfford(kind) || room().length >= roomLimit);
      b.onclick = () => {
        if (!draggedCard) placed ? select(i, true) : create(kind);
      };
      b.onpointerenter = () => {
        if (placed && !item) view.mark(room()[i], true, true);
      };
      b.onpointerleave = () => {
        if (!item) view.mark();
      };
      b.onpointerdown = (e) => startCard(e, b, kind, i);
      list.append(b);
    });
    list.scrollTo(offset[1], offset[0]);
    refresh();
  }
  function cancel() {
    if (saving) return;
    item = undefined;
    index = undefined;
    recycling = false;
    message = '';
    builder.setRemoveMode(true);
    refresh();
  }
  function select(i: number, center = false) {
    if (saving || !room()[i]) return;
    message = '';
    recycling = false;
    item = { ...room()[i] };
    index = i;
    builder.selectKind(item.kind, { record: home(), index: i });
    const spot = spots().find((s) => sameSpot(s, item!));
    if (spot && !view.facesViewer(spot)) view.face(spot.face!);
    if (center && view.zoom > 1) view.center(item.x, item.z);
    refresh();
  }
  function preview(candidate: RoomItem, snap = true, initial = false) {
    if (saving) return;
    message = '';
    recycling = false;
    item =
      snap && !mount(candidate.kind) ? nearestSpace(home(), candidate, index, initial) : candidate;
    builder.previewFurniture(item.x, item.z, item.yaw);
    refresh();
  }
  function placeAt(kind: string, spot: DecorSpot, yaw?: number) {
    const wall = mount(kind) !== 'surface';
    if (!view.facesViewer(spot)) view.face(spot.face!);
    const from = item && item.kind === kind ? spots().find((s) => sameSpot(s, item!)) : undefined;
    const rotation = yaw === undefined ? spot.yaw : yaw + spot.yaw - (from?.yaw ?? spot.yaw);
    preview({ kind, x: spot.x, z: spot.z, yaw: wall ? spot.yaw : rotation });
  }
  function stepSpot(delta: number) {
    if (!item) return;
    const targets = spots();
    if (targets.length < 2) return;
    if (mount(item.kind) !== 'surface') {
      const direction = (s: DecorSpot) => (s.yaw + 2 * Math.PI) % (2 * Math.PI);
      const along = (s: DecorSpot) => s.x * Math.cos(s.yaw) - s.z * Math.sin(s.yaw);
      targets.sort((a, b) => direction(a) - direction(b) || along(a) - along(b));
    }
    const i = targets.findIndex((s) => sameSpot(s, item!));
    const to = targets[(i + delta + targets.length) % targets.length];
    placeAt(item.kind, to, item.yaw);
    if (view.zoom > 1) view.center(to.x, to.z);
  }
  function create(kind: string, copy?: RoomItem) {
    if (saving) return;
    if (!builder.canAfford(kind)) return note('Collect more timber to add this piece');
    if (room().length >= roomLimit) return note('Room full. Recycle a piece to make space.');
    const layer = mount(kind);
    const origin = copy ?? view.focus;
    const score = (s: DecorSpot) =>
      (view.facesViewer(s) ? 0 : 30) + Math.hypot(s.x - origin.x, s.z - origin.z);
    const target = decorSpots(home().layout, room(), kind).sort((a, b) => score(a) - score(b))[0];
    if (layer && !target) {
      cancel();
      if (
        layer === 'surface' &&
        christmas &&
        decorSpots(home().layout, room(), 'wall_shelf').length
      ) {
        list
          .querySelector('[data-kind="wall_shelf"]')
          ?.scrollIntoView({ block: 'nearest', inline: 'center' });
        return note('Place a wall shelf first. It holds three ornaments.');
      }
      return note(
        layer === 'surface'
          ? 'Add a table, a shelf or a fireplace for more space'
          : layer === 'trim'
            ? 'Add a wall or window for more space'
            : 'Add a solid wall for more space',
      );
    }
    index = undefined;
    builder.selectKind(kind);
    if (target) placeAt(kind, target, copy?.yaw);
    else preview(copy ?? { kind, ...view.focus, yaw: view.angle }, true, true);
    if (view.zoom > 1 && item) view.center(item.x, item.z);
  }
  function turn(by: number) {
    if (!item || saving) return;
    const layer = mount(item.kind);
    if (layer && layer !== 'surface') return stepSpot(by > 0 ? -1 : 1);
    preview({ ...item, yaw: item.yaw + by });
  }
  async function change(entry: Change, mode: 'add' | 'undo' | 'redo') {
    if (saving || !id) return;
    const r = home();
    const undo = mode === 'undo',
      next = undo ? entry.before : entry.after;
    const delta = undo ? -entry.timber : entry.timber;
    if (builder.inventory.timber + delta < 0)
      return note('You need more timber to restore this piece');
    const indoorEdit = Array.isArray(next);
    if (
      JSON.stringify(indoorEdit ? room() : exteriorOf(r)) !==
      JSON.stringify(undo ? entry.after : entry.before)
    ) {
      return note('The room changed. Reopen Decorate.');
    }
    saving = true;
    refresh();
    try {
      const changes = Array.isArray(next) ? { room: next } : { exterior: next };
      const result = await net.placeBuild({ ...r, ...changes, replaceId: r.id });
      if (!result.ok) {
        message = result.message;
        return;
      }
      builder.spendAndRefund({ timber: Math.abs(delta) }, delta > 0);
      builder.addRecord(result.build);
      if (undo) future.push(history.pop()!);
      else {
        if (mode === 'redo') future.pop();
        else future.length = 0;
        history.push(entry);
        if (history.length > 40) history.shift();
      }
      previous = result.build.room ?? [];
      previousExterior = exteriorOf(result.build);
      chime();
      saving = false;
      if (outside === indoorEdit) switchSide(!indoorEdit);
      else {
        cancel();
        if (indoorEdit) catalog();
      }
      note(
        undo
          ? 'Undone'
          : mode === 'redo'
            ? 'Redone'
            : delta > 0
              ? 'Recycled · +' + delta + ' timber'
              : delta < 0
                ? 'Placed'
                : 'Saved',
      );
    } finally {
      saving = false;
      refresh();
    }
  }
  function commit() {
    if (saving || !item) return;
    if (JSON.stringify(room()) !== JSON.stringify(previous))
      return note('The room changed. Reopen Decorate.');
    if (!recycling && (!builder.getGhostState().valid || !afford())) return;
    const before = room();
    const after =
      recycling && index !== undefined
        ? editPiece(before, index)
        : editPiece(before, index, { ...item });
    const timber = wood(before) - wood(after);
    if (JSON.stringify(before) === JSON.stringify(after)) return cancel();
    void change({ before, after, timber }, 'add');
  }
  function undo() {
    if (history.length) void change(history[history.length - 1], 'undo');
  }
  function redo() {
    if (future.length) void change(future[future.length - 1], 'redo');
  }
  function recycle() {
    if (index === undefined || saving) return;
    recycling = true;
    message = '';
    refresh();
  }
  button('roomPlace').onclick = commit;
  button('roomUndo').onclick = undo;
  button('roomRedo').onclick = redo;
  button('roomCancel').onclick = cancel;
  button('roomExit').onclick = exit;
  button('roomRecycle').onclick = recycle;
  button('roomCopy').onclick = () => {
    if (item) create(item.kind, item);
  };
  button('roomLeft').onclick = () => turn(Math.PI / 2);
  button('roomRight').onclick = () => turn(-Math.PI / 2);
  for (const tab of ['roomCatalog', 'roomChristmas', 'roomPlaced']) {
    button(tab).onclick = () => {
      placed = tab === 'roomPlaced';
      christmas = tab === 'roomChristmas';
      message = '';
      catalog();
    };
  }
  button('roomIn').onclick = () => {
    if (item) view.center(item.x, item.z);
    view.zoomBy(1.25);
  };
  button('roomOut').onclick = () => view.zoomBy(0.8);
  button('roomFit').onclick = view.reset;
  button('roomAngle').onclick = () => {
    if (outside) return view.frontDoor();
    view.tilt();
    const spot = spots().find((s) => sameSpot(s, item!));
    if (spot && !view.facesViewer(spot)) view.face(spot.face!);
    button('roomAngle').textContent = view.top ? '3D view' : 'Top view';
    refresh();
  };
  button('roomTurn').onclick = () => {
    if (saving) return;
    if (outside) return view.face(view.angle + Math.PI / 2);
    const targets = spots();
    const current = targets.find((s) => sameSpot(s, item!));
    if (!view.top && current?.face !== undefined && item) {
      for (let step = 1; step < 4; step++) {
        const a = view.angle + (step * Math.PI) / 2;
        const next = targets.find((s) => s.face !== undefined && Math.cos(a - s.face) > 0.99);
        if (!next) continue;
        placeAt(item.kind, next, item.yaw);
        if (view.zoom > 1) view.center(next.x, next.z);
        return;
      }
      const stand = targets.find((s) => s.face === undefined);
      if (stand) {
        view.face(view.angle + Math.PI / 2);
        placeAt(item.kind, stand, item.yaw);
        if (view.zoom > 1) view.center(stand.x, stand.z);
        return;
      }
      return note('No other walls have space for this piece');
    }
    view.face(view.angle + Math.PI / 2);
    refresh();
  };

  function moveAt(e: PointerEvent, offset: Point = { x: 0, z: 0 }) {
    const p = view.aim(e.clientX, e.clientY);
    if (!item || !p) return;
    if (mount(item.kind)) {
      const spot = view.closest(e.clientX, e.clientY);
      if (spot && !sameSpot(spot, item)) placeAt(item.kind, spot, item.yaw);
      return;
    }
    preview({ ...item, x: p.x + offset.x, z: p.z + offset.z });
  }
  // On touch the shelf scrolls along one axis. Drag across it to take a piece.
  let draggedCard = false;
  function startCard(e: PointerEvent, b: HTMLButtonElement, kind: string, i: number) {
    if (saving || e.button !== 0) return;
    draggedCard = false;
    b.setPointerCapture(e.pointerId);
    b.onpointermove = (ev) => {
      if (!b.hasPointerCapture(ev.pointerId)) return;
      if (!draggedCard) {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 9) return;
        draggedCard = true;
        if (placed) select(i);
        else create(kind);
      }
      if (surface.parentElement!.contains(document.elementFromPoint(ev.clientX, ev.clientY)))
        moveAt(ev);
    };
    b.onlostpointercapture = () => {
      b.onpointermove = null;
      window.setTimeout(() => (draggedCard = false), 0);
    };
  }
  const pointers = new Map<number, PointerEvent>();
  let drag:
    | { start: PointerEvent; offset: Point; anchor?: Point; moving: boolean; pan: boolean }
    | undefined;
  const pinch = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  const canvas = byId('roomCanvas');
  canvas.onpointerdown = (e) => {
    if (saving || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    if (pointers.size > 1) {
      drag = undefined;
      return;
    }
    if (outside) return;
    const anchor = view.aim(e.clientX, e.clientY);
    if (!anchor) return;
    const hit = view.pick(e.clientX, e.clientY);
    const near =
      item &&
      (view.onPreview(e.clientX, e.clientY) ||
        Math.hypot(anchor.x - item.x, anchor.z - item.z) < 0.24);
    // While moving a chair or table, a rug is also a usable floor target.
    if (
      hit !== undefined &&
      !near &&
      (!item || (index !== undefined && !mount(item.kind) && room()[hit].kind !== 'rug'))
    )
      select(hit);
    const held = !!item && (near || (index !== undefined && hit === index));
    const offset = held ? { x: item!.x - anchor.x, z: item!.z - anchor.z } : { x: 0, z: 0 };
    drag = { start: e, anchor, offset, moving: false, pan: !item || e.shiftKey };
  };
  canvas.onpointermove = (e) => {
    if (outside && pointers.size <= 1) {
      const prev = pointers.get(e.pointerId);
      if (prev) {
        view.orbit(e.clientX - prev.clientX, e.clientY - prev.clientY);
        pointers.set(e.pointerId, e);
      }
      return;
    }
    if (pointers.size === 0) {
      if (!item && e.pointerType === 'mouse') {
        const hit = view.pick(e.clientX, e.clientY);
        view.mark(hit === undefined ? undefined : room()[hit], true, true);
        canvas.style.cursor = hit !== undefined ? 'grab' : view.zoom > 1 ? 'move' : 'default';
      }
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.size === 2 ? pinch() : 0;
    pointers.set(e.pointerId, e);
    if (prev > 0) {
      const [a, b] = [...pointers.values()];
      view.zoomBy(pinch() / prev, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      return;
    }
    if (!drag) return;
    if (
      !drag.moving &&
      Math.hypot(e.clientX - drag.start.clientX, e.clientY - drag.start.clientY) < 4
    )
      return;
    drag.moving = true;
    if (drag.pan) {
      const p = view.aim(e.clientX, e.clientY);
      if (p && drag.anchor) {
        view.center(view.focus.x + drag.anchor.x - p.x, view.focus.z + drag.anchor.z - p.z);
        view.frame();
      }
    } else moveAt(e, drag.offset);
  };
  canvas.onpointerup = (e) => {
    if (drag && !drag.pan && !drag.moving && !drag.offset.x && !drag.offset.z) moveAt(e);
    pointers.delete(e.pointerId);
    drag = undefined;
  };
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    pointers.delete(e.pointerId);
    drag = undefined;
  };
  canvas.onpointerleave = () => {
    if (!item) view.mark();
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    view.zoomBy(Math.exp(-Math.sign(e.deltaY) * 0.13), e.clientX, e.clientY);
  };
  function key(e: KeyboardEvent) {
    if (!id) return;
    e.stopImmediatePropagation();
    const k = e.code;
    if (e.ctrlKey || e.metaKey) {
      if (k === 'KeyZ') {
        e.preventDefault();
        if (!e.repeat) e.shiftKey ? redo() : undo();
      }
      return;
    }
    if (
      k === 'Tab' ||
      ((k === 'Enter' || k === 'Space') &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(':focus-visible'))
    )
      return;
    e.preventDefault();
    if (saving) return;
    if (
      item &&
      (k.startsWith('Arrow') || k === 'KeyQ' || k === 'KeyE') &&
      e.target instanceof HTMLButtonElement
    )
      e.target.blur();
    if (k.startsWith('Arrow') && item) {
      if (mount(item.kind)) return stepSpot(k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1);
      const step = e.shiftKey ? 0.5 : 0.1;
      const dx = Number(k === 'ArrowRight') - Number(k === 'ArrowLeft'),
        dz = Number(k === 'ArrowDown') - Number(k === 'ArrowUp');
      const c = Math.cos(view.angle),
        s = Math.sin(view.angle);
      preview(
        {
          ...item,
          x: item.x + step * (dx * c + dz * s),
          z: item.z + step * (dz * c - dx * s),
        },
        false,
      );
    }
    if (e.repeat) return;
    if (outside && (k === 'ArrowLeft' || k === 'ArrowRight'))
      view.face(view.angle + ((k === 'ArrowLeft' ? -1 : 1) * Math.PI) / 2);
    if (k === 'Escape' && item) cancel();
    else if (k === 'KeyB' || k === 'Escape') exit();
    else if (k === 'KeyQ' || k === 'KeyE') turn(((k === 'KeyQ' ? 1 : -1) * Math.PI) / 12);
    else if (k === 'Enter' || k === 'KeyF') commit();
    else if (k === 'Backspace' || k === 'Delete') recycle();
  }
  window.addEventListener('keydown', key, true);
  return {
    open(r: BuildRecord, i?: number, startOutside = false) {
      if (!builder.mine(r)) return;
      if (
        historyId !== r.id ||
        JSON.stringify(previousExterior) !== JSON.stringify(exteriorOf(r)) ||
        JSON.stringify(previous) !== JSON.stringify(r.room ?? [])
      ) {
        history.length = future.length = 0;
      }
      previous = r.room ?? [];
      previousExterior = exteriorOf(r);
      historyId = id = r.id;
      builder.setDecorating(id);
      hud.classList.add('decorating');
      list.scrollTo(0, 0);
      editor.hidden = false;
      placed = i !== undefined;
      christmas = false;
      pictures ??= catalogPictures(builder, renderer);
      view.open(r);
      switchSide(startOutside);
      if (i !== undefined) select(i);
    },
    close() {
      if (saving) return false;
      if (!id) return true;
      pointers.clear();
      drag = undefined;
      view.close();
      clearTimeout(timer);
      builder.setDecorating('');
      id = '';
      editor.hidden = true;
      hud.classList.remove('decorating');
      return true;
    },
    frame() {
      if (id) {
        if (home()) view.frame();
        else exit();
      }
    },
  };
}
