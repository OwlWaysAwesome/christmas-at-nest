import {
  blankPlan,
  entrance,
  borders,
  hasFloor,
  outer,
  seams,
  timber,
  planError,
  pitch,
  size,
  migratePlan,
  timberPerFir,
  type Plan,
} from '../../server/plan.mjs';
import type { BuildRecord } from './net';
import { planModel } from './planModel';
import './planEditor.css';

const tools = [
  ['f', 'Floor', 'M2 8l10-5 10 5-10 5z M2 8v8l10 5 10-5V8 M12 13v8 M7 5.5l10 5 M7 10.5l10-5'],
  ['w', 'Wall', 'M2 4h20v16H2z M2 9h20 M2 15h20 M8 4v5m8 0v6m-8 0v5'],
  ['d', 'Door', 'M4 21h16M6 21V3h12v18M14 13h1 M9 6h6v4H9z'],
  ['p', 'Window', 'M4 4h16v15H4z M12 4v15 M4 11h16 M2 21h20'],
  ['n', 'Roof', 'M2 14l10-10 10 10M5 12v7h14v-7 M3 18h18 M9 8l3 3 3-3'],
  ['x', 'Erase', 'M3 13L14 2l8 8-10 11H9l-6-6z M8 8l8 8 M10 21h12'],
] as const;
type Tool = (typeof tools)[number][0];
const replace = (s: string, i: number, char: string) => s.slice(0, i) + char + s.slice(i + 1);
const surrounds = (plan: Plan) => ({
  ...plan,
  edges: seams
    .map((e) => (outer(plan, e) && plan.edges[e.i] === '.' ? 'w' : plan.edges[e.i]))
    .join(''),
});
function original(r?: BuildRecord): Plan {
  if (!r) return blankPlan();
  if (r.layout) return r.layout;
  const p = surrounds(migratePlan({ tiles: 'n'.repeat(25), edges: '.'.repeat(60) }));
  for (const e of seams)
    if (outer(p, e) && Math.abs(e.vertical ? e.z : e.x) === pitch)
      p.edges = replace(p.edges, e.i, 'p');
  p.edges = replace(p.edges, seams.find((e) => e.z === pitch * 2.5 && e.x === 0)!.i, 'd');
  return p;
}
export function createPlanEditor(
  show: (d: HTMLDialogElement) => void,
  hide: (d: HTMLDialogElement) => void,
  click: () => void,
) {
  const dlg = document.createElement('dialog');
  dlg.id = 'planEditor';
  dlg.setAttribute('aria-labelledby', 'planTitle');
  dlg.innerHTML = `
 <header><h2 id="planTitle">House plan</h2><div>
 <button id="undoPlan" title="Undo (Ctrl Z)" aria-label="Undo">↶</button>
 <button id="redoPlan" title="Redo" aria-label="Redo">↷</button>
 <button id="clearPlan">Clear</button>
 <button id="exitPlan" aria-label="Cancel" title="Cancel">×</button></div></header>
 <div class="draft-tools">${tools.map(([key, label, path]) => `<button data-tool="${key}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`).join('')}</div>
 <div class="draft-work">
  <section class="draft-page">
    <div id="floorGrid" aria-label="Floor plan"></div>
    <div class="shortcuts"><button id="outlinePlan">Outer walls</button><button id="coverPlan">Roof all</button><button id="ridgePlan" title="Change the direction of the next roof">Ridge ↕</button></div>
  </section>
  <section class="draft-stage">
    <div id="scaleHouse"></div>
    <div class="turntable"><button id="turnHouse">↻ Turn</button><button id="hideRoof">Lift roof</button></div>
  </section>
 </div>
 <div id="draftHelp" role="status"></div>
 <footer><div><strong id="woodDue"></strong><small id="woodLeft"></small></div>
 <button id="usePlan">Use layout</button></footer>`;
  document.body.append(dlg);
  const get = (id: string) => dlg.querySelector<HTMLButtonElement>('#' + id)!;
  const board = get('floorGrid');
  let stage: ReturnType<typeof planModel> | undefined;
  let data = blankPlan(),
    history: Plan[] = [],
    redo: Plan[] = [],
    tool: Tool = 'f',
    ridge = 'n';
  let record: BuildRecord | undefined,
    balance = 0,
    oldCost = 0,
    apply: (plan: Plan) => void;
  let stroke: Plan | undefined,
    visited = new Set<string>(),
    dragId = -1;
  let pending = false,
    prevX = 0,
    prevY = 0;
  board.style.setProperty('--cells', String(size));
  const cellBtns = Array.from({ length: size * size }, (_, i) => {
    const b = document.createElement('button');
    b.dataset.tile = String(i);
    board.append(b);
    return b;
  });
  const edgeBtns = seams.map((e) => {
    const b = document.createElement('button');
    b.dataset.edge = String(e.i);
    b.className = e.vertical ? 'edge upright' : 'edge';
    b.style.left = ((e.col + (e.vertical ? 0 : 0.5)) * 100) / size + '%';
    b.style.top = ((e.row + (e.vertical ? 0.5 : 0)) * 100) / size + '%';
    board.append(b);
    return b;
  });
  // Recompute from the actual drawing so undo, freehand walls and saved plans
  // all get the same next suggestion. Nothing is filled in or locked.
  function suggest(issue: string, short: boolean) {
    function mark(button: HTMLElement, text: string) {
      button.classList.add('suggested');
      return text;
    }
    const toolButton = (id: Tool) => dlg.querySelector<HTMLElement>('[data-tool="' + id + '"]')!;
    if (!timber(data)) {
      if (tool !== 'f') return mark(toolButton('f'), 'Start with the floor.');
      return mark(cellBtns[Math.floor((size * size) / 2)], 'Drag to draw a floor.');
    }
    if (tool === 'x') return 'Tap to remove a piece.';
    const boundary = seams.filter((e) => outer(data, e));
    const open = boundary.some((e) => data.edges[e.i] === '.');
    // Reuse the front door rule, which excludes enclosed courtyards.
    const outside = entrance({ ...data, edges: blankPlan().edges }).index;
    if (issue && (entrance(data).index >= 0 || planError({ ...data, edges: blankPlan().edges })))
      return issue;
    if (tool === 'w' && open) return 'Trace the edges for walls.';
    if (tool === 'p' && !data.edges.includes('p')) {
      const window =
        boundary.find((e) => !e.vertical && e.a >= 0 && data.edges[e.i] === 'w') ??
        boundary.find((e) => data.edges[e.i] === 'w');
      if (window) return mark(edgeBtns[window.i], 'Tap a wall to fit a window.');
    }
    if (open && tool === 'f') return mark(get('outlinePlan'), 'Add walls around the floor.');
    if (issue || (!data.edges.includes('d') && !open)) {
      if (tool === 'd' && outside >= 0)
        return mark(edgeBtns[outside], 'Tap an outer wall for the door.');
      return mark(toolButton('d'), 'Add a front door.');
    }
    if (tool === 'd' && !data.edges.includes('p') && boundary.some((e) => data.edges[e.i] === 'w'))
      return mark(toolButton('p'), 'Add windows or a roof.');
    if (data.tiles.includes('f'))
      return mark(get('coverPlan'), tool === 'n' ? 'Tap tiles or choose Roof all.' : 'Add a roof.');
    return mark(get('usePlan'), short ? 'Keep this plan for later.' : 'Ready to preview.');
  }
  function describe(message = '') {
    const issue = planError(data, record?.room);
    const diff = timber(data) - oldCost;
    dlg.querySelector('.suggested')?.classList.remove('suggested');
    const help = get('draftHelp');
    const editTip =
      tool === 'f'
        ? 'Drag to add floor tiles.'
        : tool === 'x'
          ? 'Tap to remove a piece.'
          : tool === 'n'
            ? 'Tap floor tiles to add roof sections.'
            : 'Tap an edge to change it.';
    help.textContent =
      message ||
      (!record
        ? suggest(issue, diff > balance)
        : issue ||
          (!record.layout && !history.length
            ? 'Saving replaces your old cabin with this layout. Your furniture stays.'
            : editTip));
    help.classList.toggle(
      'attention',
      !!message || (!!issue && timber(data) > 0 && !dlg.querySelector('.suggested')),
    );
    get('woodDue').textContent =
      diff < 0
        ? -diff + ' timber returned'
        : diff === 0 && record
          ? 'No extra timber'
          : diff + ' timber';
    get('woodLeft').textContent =
      diff > balance
        ? 'Chop ' +
          Math.ceil((diff - balance) / timberPerFir) +
          ' more fir' +
          (diff - balance > timberPerFir ? 's' : '')
        : balance + ' available';
    get('usePlan').disabled = !!issue || (!!record && diff > balance);
    get('usePlan').textContent = record
      ? 'Save layout'
      : diff > balance
        ? 'Keep plan'
        : 'Use layout';
  }
  function render(rebuild = true) {
    const edgeMode = 'wdp'.includes(tool);
    board.dataset.mode = tool;
    dlg
      .querySelectorAll<HTMLButtonElement>('button[data-tool]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    for (const [i, b] of cellBtns.entries()) {
      b.dataset.mat = data.tiles[i];
      b.tabIndex = edgeMode ? -1 : 0;
      b.setAttribute(
        'aria-label',
        'Row ' +
          (1 + Math.floor(i / size)) +
          ', column ' +
          ((i % size) + 1) +
          ', ' +
          (data.tiles[i] === '.' ? 'empty' : data.tiles[i] === 'f' ? 'floor' : 'roof'),
      );
    }
    for (const e of seams) {
      const b = edgeBtns[e.i],
        k = data.edges[e.i],
        possible = hasFloor(data, e.a) || hasFloor(data, e.b);
      b.dataset.mat = k;
      b.hidden = !possible || (k === '.' && !edgeMode);
      b.disabled = !edgeMode && tool !== 'x';
      b.setAttribute(
        'aria-label',
        (e.vertical ? 'Vertical' : 'Horizontal') +
          ' edge ' +
          (e.row + 1) +
          ', ' +
          (e.col + 1) +
          ', ' +
          ({ w: 'wall', d: 'door', p: 'window' }[k] ?? 'open'),
      );
    }
    get('undoPlan').disabled = !history.length;
    get('redoPlan').disabled = !redo.length;
    get('clearPlan').disabled = !timber(data);
    get('outlinePlan').disabled = get('coverPlan').disabled = !timber(data);
    get('ridgePlan').textContent = 'Ridge ' + (ridge === 'n' ? '↕' : '↔');
    describe();
    if (rebuild && !pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (dlg.open) stage?.set(data, record?.accent ?? '#af3345');
      });
    }
  }
  function commit(next: Plan) {
    if (next.edges === data.edges && next.tiles === data.tiles) return;
    if (!stroke || stroke === data) {
      history.push(data);
      if (history.length > 100) history.shift();
      redo = [];
      click();
    }
    data = next;
    render();
  }
  function paint(target: HTMLElement) {
    const i = target.dataset.tile,
      j = target.dataset.edge;
    if (i === undefined && j === undefined) return;
    const key = i !== undefined ? 't' + i : 'e' + j;
    if (visited.has(key)) return;
    visited.add(key);
    const next = { ...data };
    if (i !== undefined) {
      const a = Number(i);
      if (tool === 'x') {
        next.tiles = replace(data.tiles, a, 'ns'.includes(data.tiles[a]) ? 'f' : '.');
        for (const e of borders(a))
          if (!hasFloor(next, e.a) && !hasFloor(next, e.b))
            next.edges = replace(next.edges, e.i, '.');
      } else if (tool === 'n') {
        if (!hasFloor(data, a)) return describe('Lay a floor under the roof first.');
        next.tiles = replace(data.tiles, a, ridge);
      } else if (tool === 'f' && !hasFloor(data, a)) next.tiles = replace(data.tiles, a, 'f');
      else if ('wdp'.includes(tool)) return describe('Tap a line between the squares.');
    } else if (j !== undefined && 'wdpx'.includes(tool)) {
      next.edges = replace(data.edges, Number(j), tool === 'x' ? '.' : tool);
    }
    commit(next);
  }
  function stop() {
    stroke = undefined;
    visited.clear();
    dragId = -1;
  }
  board.onpointerdown = (e) => {
    if (e.button !== 0 || stroke) return;
    dragId = e.pointerId;
    prevX = e.clientX;
    prevY = e.clientY;
    board.setPointerCapture(dragId);
    stroke = data;
    paint(e.target as HTMLElement);
  };
  board.onpointermove = (e) => {
    if (e.pointerId !== dragId) return;
    const dx = e.clientX - prevX,
      dy = e.clientY - prevY;
    // Sample short intervals so a fast swipe cannot skip an entire bay.
    const steps = Math.min(64, Math.max(1, Math.ceil(Math.hypot(dx, dy) / 14)));
    for (let j = 1; j <= steps; j++) {
      const b = document.elementFromPoint(prevX + (dx * j) / steps, prevY + (dy * j) / steps);
      if (b instanceof HTMLElement && board.contains(b)) paint(b);
    }
    prevX = e.clientX;
    prevY = e.clientY;
  };
  board.onpointercancel = board.onlostpointercapture = board.onpointerup = stop;
  board.onclick = (e) => {
    if (e.detail === 0) {
      paint(e.target as HTMLElement);
      stop();
    }
  };
  dlg.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(
    (b) =>
      (b.onclick = () => {
        tool = b.dataset.tool as Tool;
        render(false);
      }),
  );
  function travel(from: Plan[], to: Plan[]) {
    const previous = from.pop();
    if (!previous) return;
    stop();
    to.push(data);
    data = previous;
    render();
  }
  get('undoPlan').onclick = () => travel(history, redo);
  get('redoPlan').onclick = () => travel(redo, history);
  dlg.onkeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      get(e.shiftKey ? 'redoPlan' : 'undoPlan').click();
    }
  };
  get('outlinePlan').onclick = () => {
    tool = 'd';
    commit(surrounds(data));
    render(false);
  };
  get('coverPlan').onclick = () => {
    tool = 'n';
    commit({ ...data, tiles: data.tiles.replace(/[^.]/g, ridge) });
    render(false);
  };
  get('ridgePlan').onclick = () => {
    ridge = ridge === 'n' ? 's' : 'n';
    tool = 'n';
    render(false);
  };
  get('turnHouse').onclick = () => stage?.turn();
  get('hideRoof').onclick = () =>
    (get('hideRoof').textContent = stage?.toggle() ? 'Lift roof' : 'Lower roof');
  get('clearPlan').onclick = () => {
    tool = 'f';
    commit(blankPlan());
  };
  function close() {
    stop();
    hide(dlg);
    stage?.clear();
  }
  get('exitPlan').onclick = close;
  dlg.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  get('usePlan').onclick = () => {
    close();
    apply(data);
  };
  return (
    existing: BuildRecord | undefined,
    draft: Plan | undefined,
    available: number,
    save: (p: Plan) => void,
  ) => {
    record = existing;
    data = existing ? original(existing) : (draft ?? blankPlan());
    history = [];
    redo = [];
    balance = available;
    oldCost = existing ? (existing.layout ? timber(existing.layout) : 8) : 0;
    apply = save;
    tool = 'f';
    ridge = 'n';
    board.querySelectorAll('i').forEach((i) => i.remove());
    for (const item of existing?.room ?? []) {
      const dot = document.createElement('i');
      dot.style.left = 50 + ((100 / size) * item.x) / pitch + '%';
      dot.style.top = 50 + ((100 / size) * item.z) / pitch + '%';
      board.append(dot);
    }
    get('planTitle').textContent = existing ? 'Remodel' : 'House plan';
    get('hideRoof').textContent = 'Lift roof';
    show(dlg);
    stage ??= planModel(get('scaleHouse'));
    stage.reset();
    render();
  };
}
