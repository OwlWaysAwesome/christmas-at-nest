// Pins follow the painted landmarks. The arrival pose keeps the landmark in view
// and puts the walker within reach of the first interaction.
import { lots, inMeadow } from '../../server/valley.mjs';
import { landmarks, lakeDistanceNorm } from './layout';
const { market, curling, bells } = landmarks;

type StopGroup = 'homes' | 'games' | 'places';
type Stop = {
  id: string;
  name: string;
  tip: string;
  group: StopGroup;
  pin: [number, number];
  pose: [number, number, number, number, number, number, number, number, number];
};
export const destinations: Stop[] = [
  {
    id: 'homes',
    name: 'Pine Meadow',
    tip: 'Build & decorate homes',
    group: 'homes',
    pin: [12.5, 44.5],
    pose: [-51, 10, -1.5, 1.25, -2.5, 21, 0.8, 0.43, 50],
  },
  {
    id: 'park',
    name: 'Northstar Games',
    tip: 'Bowling, archery & skiing',
    group: 'games',
    pin: [20.5, 34.8],
    pose: [-43, -26, 0, 2.6, -6, 24, 1.25, 0, 50],
  },
  {
    id: 'market',
    name: 'Winter Market',
    tip: 'Parcel rush minigame',
    group: 'games',
    pin: [54, 19.5],
    pose: [market.x, market.z + 3.9, 0, 2, -3.3, 15, 1.26, 0, 47],
  },
  {
    id: 'curling',
    name: 'Curling Rink',
    tip: 'Slide three stones',
    group: 'games',
    pin: [91.5, 62],
    pose: [curling.x, curling.z + 8, 0, 0.6, -7, 21, 0.83, 0.36, 46],
  },
  {
    id: 'bells',
    name: 'Bell Grove',
    tip: 'Echo the bells',
    group: 'games',
    pin: [87.8, 93],
    pose: [bells.x, bells.z + 3.6, 0, 2.7, -3.1, 13.6, 1.28, 0, 46],
  },
  {
    id: 'cottage',
    name: 'Grand Nest Lodge',
    tip: 'Great room, photos & workshop',
    group: 'places',
    pin: [50, 56],
    pose: [0, -3.1, 0, 5.72, -5, 23.8, 1.492, 0, 44],
  },
  {
    id: 'village',
    name: 'West Lane',
    tip: 'Activity cottages & deliveries',
    group: 'places',
    pin: [30.5, 56.8],
    pose: [-20, 4.4, -6, 2.4, -5.97, 24, 1.29, 0.91, 46],
  },
  {
    id: 'lake',
    name: 'Mirror Lake',
    tip: 'Skate, spin & ice fish',
    group: 'places',
    pin: [73.5, 50],
    pose: [14, 5.1, 8, 1.1, -5.8, 26, 1.22, -0.9, 48],
  },
  {
    id: 'wishing',
    name: 'Wishing Tree',
    tip: 'Hang a star & read wishes',
    group: 'places',
    pin: [33.5, 90.5],
    pose: [-23.8, 29.16, -0.2, 5.18, -4.9, 21.5, 1.315, 0.065, 45],
  },
  {
    id: 'bonfire',
    name: 'Bonfire Camp',
    tip: 'Fire, 4 swings & cocoa',
    group: 'places',
    pin: [72.5, 90.5],
    pose: [23.1, 28, 2.74, 1.32, -2.85, 13.2, 1.09, 0.21, 45],
  },
  {
    id: 'overlook',
    name: 'Aurora Overlook',
    tip: 'Release lanterns & ring bell',
    group: 'places',
    pin: [49.8, 92.2],
    pose: [0, 32.4, 0, -0.94, -10, 34, 1.125, 0, 61],
  },
];

type Point = { x: number; z: number };
type Visitor = Point & { id: string; name: string; place: string; color: string };
const anchors = destinations.map(({ id, pose, pin }) => {
  const pos = (
    {
      cottage: landmarks.cottage,
      market,
      curling,
      bells,
      bonfire: landmarks.bonfire,
      lake: landmarks.lake,
      wishing: landmarks.wishingTree,
      overlook: landmarks.overlook,
    } as Record<string, Point>
  )[id] ?? { x: pose[0], z: pose[1] };
  return [pos.x, pos.z, ...pin];
});
anchors.push(
  [-120, -80, 2, 3],
  [-120, 75, 2, 96],
  [106, 75, 98, 96],
  [106, -80, 98, 3],
  [-113, 10, 3, 51],
  [-80, 64, 8, 89],
  [0, 75, 50, 97],
  [0, -80, 53, 4],
  [0, -3, 50, 65],
);
export function mapPoint({ x, z }: Point) {
  let left = 0,
    top = 0,
    total = 0;
  // Blend local affine estimates so walking through an anchor keeps moving the pin.
  for (const [u, v, l, t] of anchors) {
    const dx = x - u,
      dz = z - v,
      w = 1 / Math.max(0.000001, dx * dx + dz * dz) ** 1.4;
    left += (l + dx * (u < -44 ? 0.15 : 0.54)) * w;
    top += (t + dz * (u < -44 ? 0.48 : 0.66)) * w;
    total += w;
  }
  return [Math.max(2, Math.min(98, left / total)), Math.max(5, Math.min(96, top / total))];
}
export function zone(p: Point) {
  if (inMeadow(p.x, p.z)) return 'Pine Meadow';
  if (lakeDistanceNorm(p.x, p.z) <= 1) return 'Mirror Lake';
  const dist = ({ pose: [x, z] }: Stop) => Math.hypot(x - p.x, z - p.z);
  return destinations.reduce((a, b) => (dist(a) < dist(b) ? a : b)).name;
}
export function villageAtlas(
  dialog: HTMLDialogElement,
  act: (id: string, follow: boolean) => void,
) {
  const atlas = dialog.querySelector('.atlas')!;
  const nav = dialog.querySelector('nav')!;
  const image = atlas.querySelector('img')!;
  const fallback = () => dialog.classList.add('paper');
  image.addEventListener('error', fallback);
  if (image.complete && !image.naturalWidth) fallback();
  const location = dialog.querySelector('#mapLocation')!;
  const tipSlot = dialog.querySelector('#mapTip')!;
  const entries = destinations.map(({ id, name, tip, group, pin }, i) => {
    const button = document.createElement('button');
    button.dataset.waypoint = id;
    button.dataset.group = group;
    button.setAttribute('aria-label', 'Travel to ' + name + ' · ' + tip);
    const number = document.createElement('b');
    number.textContent = String(i + 1);
    const title = document.createElement('span');
    title.textContent = name;
    const description = document.createElement('small');
    description.textContent = tip;
    title.appendChild(description);
    button.append(number, title);
    const marker = button.cloneNode(true) as HTMLButtonElement;
    marker.className = 'pin';
    marker.style.left = pin[0] + '%';
    marker.style.top = pin[1] + '%';
    const preview = () => {
      tipSlot.textContent = name + ': ' + tip;
    };
    const restore = () => {
      tipSlot.textContent = '';
    };
    marker.addEventListener('pointerenter', preview);
    marker.addEventListener('pointerleave', restore);
    marker.addEventListener('focus', preview);
    marker.addEventListener('blur', restore);
    atlas.append(marker);
    nav.append(button);
    return { id, name, button, marker };
  });
  const strip = dialog.querySelector<HTMLElement>('#mapFriends')!,
    list = strip.querySelector('div')!,
    actions = dialog.querySelector<HTMLElement>('#findFriend')!;
  const pins = new Map<string, { pin: HTMLButtonElement; chip: HTMLButtonElement }>();
  let selected = '';
  actions.querySelectorAll('button').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        if (i < 2) act(selected, i === 1);
        selected = '';
        actions.hidden = true;
      }),
  );
  dialog.addEventListener('close', () => {
    selected = '';
    actions.hidden = true;
  });
  function live(visitors: Visitor[]) {
    for (const [id, { pin, chip }] of pins)
      if (!visitors.some((v) => v.id === id)) {
        pin.remove();
        chip.remove();
        pins.delete(id);
        if (selected === id) selected = '';
      }
    strip.hidden = visitors.length < 2;
    const width = atlas.clientWidth || 800,
      height = atlas.clientHeight || (width * 2) / 3;
    const points = destinations.map(({ pin: [u, v] }) => [(u * width) / 100, (v * height) / 100]);
    for (const v of visitors) {
      const me = v.id === 'you';
      let item = pins.get(v.id);
      if (!item) {
        const pin = document.createElement('button'),
          chip = document.createElement('button');
        pin.className = 'walker' + (me ? ' self' : '');
        pin.dataset.player = v.id;
        if (me) {
          pin.tabIndex = -1;
          pin.textContent = 'You';
        } else {
          list.append(chip);
          pin.onclick = chip.onclick = () => {
            selected = v.id;
            actions.hidden = false;
            actions.querySelector('strong')!.textContent = v.name;
            actions.querySelector('button')!.focus({ preventScroll: true });
          };
        }
        atlas.append(pin);
        item = { pin, chip };
        pins.set(v.id, item);
      }
      const { pin, chip } = item,
        title = v.name + ' · ' + v.place;
      if (pin.dataset.tip !== title) {
        pin.dataset.tip = title;
        pin.ariaLabel = title;
        pin.style.setProperty('--coat', v.color);
        if (!me) {
          const dot = document.createElement('i');
          const label = document.createElement('span');
          label.textContent = v.name.split(/\s+/)[0].slice(0, 10);
          pin.replaceChildren(dot, label);
          const small = document.createElement('span');
          small.textContent = v.place;
          chip.replaceChildren(v.name, small);
          chip.style.setProperty('--coat', v.color);
        }
      }
      pin.setAttribute('aria-pressed', String(selected === v.id));
      chip.setAttribute('aria-pressed', String(selected === v.id));
      const [l, t] = mapPoint(v);
      let x = 0,
        y = 0;
      const compact = width < 540;
      for (let i = 0; i < 120; i++) {
        const radius = i ? 30 * Math.sqrt(1 + (i - 1) / 3.5) : 0;
        x = Math.min(width - 36, Math.max(36, (l * width) / 100 + radius * Math.sin(i * 2.4)));
        y = Math.min(
          height - 20,
          Math.max(18, (t * height) / 100 - 24 + radius * Math.cos(i * 2.4)),
        );
        const clear = points.every(([a, b], idx) => {
          const isLandmark = idx < destinations.length;
          if (isLandmark && !compact) return Math.abs(x - a) > 74 || Math.abs(y - b) > 30;
          return Math.hypot(x - a, y - b) > 34;
        });
        if (clear) break;
      }
      points.push([x, y]);
      pin.classList.toggle('low-tip', y < 52);
      pin.style.left = (x / width) * 100 + '%';
      pin.style.top = (y / height) * 100 + '%';
      pin.style.setProperty(
        '--tip-shift',
        Math.max(-86, Math.min(86, Math.max(0, 96 - x) - Math.max(0, 96 + x - width))) + 'px',
      );
    }
    actions.hidden = !selected;
  }
  return {
    live,
    open(p: Point, occupied: number) {
      const near = zone(p);
      location.textContent = 'Near ' + near;
      tipSlot.textContent = '';
      for (const { name, button, marker } of entries) {
        const isCurrent = name === near;
        button.classList.toggle('current', isCurrent);
        marker.classList.toggle('current', isCurrent);
        for (const b of [button, marker]) {
          if (b.dataset.waypoint === 'homes') {
            const tip =
              occupied < lots.length ? lots.length - occupied + ' open' : 'All plots taken';
            b.querySelector('small')!.textContent = tip;
            b.setAttribute('aria-label', 'Travel to Pine Meadow · Build & decorate homes · ' + tip);
          }
        }
      }
    },
  };
}
