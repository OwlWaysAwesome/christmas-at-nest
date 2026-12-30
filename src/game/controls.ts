import { Vector2 } from 'three';

export const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

interface Commands {
  view(): void;
  chat(): void;
  cafeChoice(n: number): void;
  bonk(): void;
  card(): void;
  jump(): void;
  wave(): void;
  interact(): void;
  alternate(): void;
  hug(): void;
  playTogether(): void;
  dance(): void;
  twirl(): void;
  special(): void;
  snowball(): void;
  warmOrCheer(): void;
  lantern(): void;
  pause(): void;
  sound(): void;
  visit(): void;
  map(): void;
  quests(): void;
  look(x: number, y: number): void;
}

export function controls(commands: Commands) {
  const keys = new Set<string>(),
    stick = element('stick'),
    thumb = element('thumb');
  const analog = new Vector2(),
    direction = new Vector2();
  let pointer: number | undefined,
    padKeys: boolean[] = [];

  function modalOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function release() {
    keys.clear();
    analog.set(0, 0);
    pointer = undefined;
    thumb.style.transform = '';
  }
  window.addEventListener('blur', release);

  function drag(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const { x, y, width } = stick.getBoundingClientRect(),
      r = width / 2;
    analog
      .set(e.clientX - x - r, e.clientY - y - r)
      .divideScalar(r * 0.75)
      .clampLength(0, 1);
  }
  stick.onpointerdown = (e) => {
    if (pointer !== undefined) return;
    pointer = e.pointerId;
    stick.setPointerCapture(pointer);
    drag(e);
  };
  stick.onpointermove = drag;
  stick.onlostpointercapture =
    stick.onpointercancel =
    stick.onpointerup =
      (e) => {
        if (e.pointerId === pointer) {
          pointer = undefined;
          analog.set(0, 0);
        }
      };

  const shortcuts: Record<string, () => void> = {
    KeyV: commands.view,
    Enter: commands.chat,
    Slash: commands.chat,
    KeyX: commands.bonk,
    KeyC: commands.card,
    Space: commands.jump,
    KeyE: commands.wave,
    KeyF: commands.interact,
    KeyN: commands.alternate,
    KeyG: commands.hug,
    KeyU: commands.playTogether,
    KeyJ: commands.dance,
    KeyK: commands.twirl,
    KeyH: commands.special,
    KeyT: commands.snowball,
    KeyR: commands.warmOrCheer,
    KeyL: commands.lantern,
    KeyM: commands.sound,
    KeyI: commands.visit,
    KeyQ: commands.quests,
    Tab: commands.map,
    Escape: commands.pause,
    KeyP: commands.pause,
  };

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }
    if (
      modalOpen() ||
      (e.code === 'Enter' &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(':focus-visible'))
    )
      return;
    if (
      e.code === 'Space' &&
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible')
    )
      return;
    if (e.code.startsWith('Arrow') || shortcuts[e.code]) e.preventDefault();
    if (e.repeat) return;
    if (/^Digit[1-5]$/.test(e.code)) commands.cafeChoice(Number(e.code.slice(-1)) - 1);
    keys.add(e.code);
    shortcuts[e.code]?.();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  const buttonBindings: Array<[string, () => void]> = [
    ['chatToggle', commands.chat],
    ['bonk', commands.bonk],
    ['jump', commands.jump],
    ['snowballBtn', commands.snowball],
    ['wave', commands.wave],
    ['cheerBtn', commands.warmOrCheer],
    ['lanternBtn', commands.lantern],
    ['sound', commands.sound],
    ['pause', commands.pause],
    ['mapBtn', commands.map],
    ['questJournalBtn', commands.quests],
    ['questTracker', commands.quests],
  ];
  for (const [id, fn] of buttonBindings) {
    const button = document.getElementById(id);
    if (!button) continue;
    button.onclick = () => {
      button.blur();
      fn();
    };
  }

  function read(dt: number) {
    if (modalOpen() || document.activeElement === element('chatLine')) {
      direction.set(0, 0);
      return { direction, run: false };
    }
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const axis = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    direction
      .set(
        axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft'),
        axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp'),
      )
      .normalize();
    if (pad) {
      const padEl = document.getElementById('padInfo');
      if (padEl) padEl.hidden = false;
      const pressed = pad.buttons.map((b) => b.pressed);
      const down = (i: number) => pressed[i] && !padKeys[i];
      if (down(9)) commands.pause();
      else {
        if (down(0)) commands.jump();
        if (down(1)) commands.interact();
        if (down(2)) commands.wave();
        if (down(3)) commands.visit();
        if (down(4)) commands.warmOrCheer();
        if (down(5)) commands.lantern();
        if (down(6)) commands.hug();
        if (down(7)) commands.special();
        if (down(12)) commands.snowball();
        if (down(13)) commands.alternate();
        if (Math.hypot(pad.axes[0], pad.axes[1]) > 0.18) {
          direction.set(pad.axes[0], pad.axes[1]).clampLength(0, 1);
        }
        const x = pad.axes[2] || 0,
          y = pad.axes[3] || 0;
        if (Math.hypot(x, y) > 0.19) commands.look(x * dt * 2, y * dt * 1.5);
      }
      padKeys = pressed;
    }
    if (analog.length() > 0.1) {
      direction.copy(analog);
    }
    thumb.style.transform = 'translate(' + direction.x * 52 + '%,' + direction.y * 52 + '%)';
    return { direction, run };
  }
  return { read, release, held: (key: string) => keys.has(key) };
}
