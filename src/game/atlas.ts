// Pins follow the painted landmarks. The arrival pose keeps the landmark in view
// and puts the walker within reach of the first interaction.
import { lots, inMeadow } from '../../server/valley.mjs';
import { landmarks, lakeDistanceNorm } from './layout.ts';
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
    name: 'Homes',
    tip: 'Build & decorate',
    group: 'homes',
    pin: [12.5, 55.5],
    pose: [-41, 11.1, -4, 2.25, -1.1, 12.3, 1.3, 1.28, 54],
  },
  {
    id: 'park',
    name: 'Games Park',
    tip: 'Bowling, archery, skiing',
    group: 'games',
    pin: [21.5, 32],
    pose: [landmarks.park.x, landmarks.park.z, 0, 2.5, -6, 25.2, 1.2, 0, 54],
  },
  {
    id: 'market',
    name: 'Market',
    tip: 'Parcel game',
    group: 'games',
    pin: [55, 16],
    pose: [market.x, market.z + 3.9, 0, 2, -3.3, 15, 1.26, 0, 47],
  },
  {
    id: 'curling',
    name: 'Curling',
    tip: 'Ice curling',
    group: 'games',
    pin: [91.5, 52.5],
    pose: [curling.x, curling.z + 8, 0, 0.6, -7, 21, 0.83, 0.36, 46],
  },
  {
    id: 'bells',
    name: 'Bells',
    tip: 'Bell memory',
    group: 'games',
    pin: [86.5, 92],
    pose: [bells.x, bells.z + 3.6, 0, 2.7, -3.1, 13.6, 1.28, 0, 46],
  },
  {
    id: 'cottage',
    name: 'Lodge',
    tip: 'Hearth & workshop',
    group: 'places',
    pin: [52.5, 58],
    pose: [0, -3.1, 0, 5.72, -5, 23.8, 1.492, 0, 44],
  },
  {
    id: 'village',
    name: 'West Lane',
    tip: 'Bakery, post office & bunny hut',
    group: 'places',
    pin: [31, 59],
    pose: [-24.2, 1.4, -4.7, 2.15, -2.1, 21, 1.07, 0.68, 55],
  },
  {
    id: 'lake',
    name: 'Skating Lake',
    tip: 'Skating, cocoa & fishing',
    group: 'places',
    pin: [73.5, 45],
    pose: [14, 5.1, 8, 1.1, -5.8, 26, 1.22, -0.9, 48],
  },
  {
    id: 'wishing',
    name: 'Wishing Tree',
    tip: 'Read or make a wish',
    group: 'places',
    pin: [29.5, 91.5],
    pose: [-23.8, 29.16, -0.2, 4.85, -4.9, 23.8, 1.315, 0.065, 46],
  },
  {
    id: 'bonfire',
    name: 'Bonfire',
    tip: 'Fire, playground & snowball toss',
    group: 'places',
    pin: [64.5, 61.5],
    pose: [23.52, 28.72, 2.33, 1.44, 7.08, 20.4, 1.1, -0.16, 48],
  },
  {
    id: 'overlook',
    name: 'Lookout',
    tip: 'Fireworks & lanterns',
    group: 'places',
    pin: [52, 92.5],
    pose: [-1.81, 33.24, 0, 1.45, 0.36, 9.8, 1.19, -2.72, 49],
  },
  {
    id: 'cafe',
    name: 'nestcafe',
    tip: 'Drinks, tables & barista shifts',
    group: 'places',
    pin: [41.5, 76.5],
    pose: [-13, 11.52, 0, 2.45, -2.24, 14.2, 1.35, 0, 46],
  },
  {
    id: 'rail',
    name: 'Train Station',
    tip: 'Ride the train',
    group: 'places',
    pin: [28, 70],
    pose: [133.5, 71.4, 2.5, 1.6, 1.1, 17.8, 1.21, Math.PI + 0.23, 50],
  },
  {
    id: 'ice',
    name: 'Fishing Lake',
    tip: 'Ice fishing',
    group: 'games',
    pin: [33.5, 43.5],
    pose: [145, -40.5, 0, 1.1, -2, 12, 1.17, -0.39, 48],
  },
  {
    id: 'fort',
    name: 'Snow Fort',
    tip: 'Snowball battle',
    group: 'games',
    pin: [56, 50.5],
    pose: [218, 27, 4, 1.6, 0, 13, 1.16, -Math.PI / 2, 49],
  },
  {
    id: 'sled',
    name: 'Sled Hill',
    tip: 'Downhill sledding',
    group: 'games',
    pin: [74.5, 49.5],
    pose: [282, -69, 0, 0.5, 3.6, 11, 1.12, Math.PI, 51],
  },
];

const eastern = (p: Point) => p.x >= 99;

type Point = { x: number; z: number };
type Visitor = Point & { id: string; name: string; place: string; color: string };
const anchors = destinations
  .filter((s) => s.pose[0] < 99)
  .map(({ id, pose, pin }) => {
    const pos = (
      {
        cottage: landmarks.cottage,
        homes: { x: -65, z: 10 },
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
  [0, -3, 52.5, 63.5],
);

export function mapPoint({ x, z }: Point) {
  let left = 0,
    top = 0,
    total = 0;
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

function eastMapPoint({ x, z }: Point): [number, number] {
  const left = Math.max(8, Math.min(92, 10 + (x - 95) * 0.345));
  const top = Math.max(20, Math.min(89, 27 + (z + 98) * 0.342));
  return [left, top];
}

export function zone(p: Point) {
  if (inMeadow(p.x, p.z)) return 'Homes';
  if (lakeDistanceNorm(p.x, p.z) <= 1) return 'Skating Lake';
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
    button.setAttribute('aria-label', name + ' · ' + tip);
    const number = document.createElement('b');
    number.textContent = String(i + 1);
    const title = document.createElement('span');
    title.textContent = name;
    const description = document.createElement('small');
    description.textContent = '';
    title.appendChild(description);
    button.append(number, title);
    const marker = button.cloneNode(true) as HTMLButtonElement;
    marker.className = 'pin';
    marker.style.left = pin[0] + '%';
    marker.style.top = pin[1] + '%';
    const preview = () => {
      tipSlot.textContent = tip;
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

  let east = false;
  const sheet = dialog.querySelector<HTMLButtonElement>('#rangeSheet')!;
  const trailBtn = dialog.querySelector<HTMLButtonElement>('#showTrail');
  const original = image.src,
    description = image.alt;

  function selectSheet(showEast: boolean) {
    east = showEast;
    sheet.textContent = east ? '← Village' : 'East Valley →';
    dialog.querySelector('h2')!.textContent = east ? 'East Valley' : 'Village';
    image.src = east ? './assets/east-valley.webp' : original;
    image.alt = east
      ? 'East Valley map: Fishing Lake, Sled Hill, Snow Fort, and Train Station.'
      : description;
    if (trailBtn) trailBtn.hidden = east;
    entries.forEach(({ marker, button }, i) => {
      marker.hidden = button.hidden = destinations[i].pose[0] >= 99 !== east;
    });
    tipSlot.textContent = '';
  }

  let visitorsNow: Visitor[] = [];
  sheet.onclick = () => {
    selectSheet(!east);
    live(visitorsNow);
  };
  selectSheet(false);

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
    visitorsNow = visitors;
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
    const points = destinations
      .filter((s) => s.pose[0] >= 99 === east)
      .map(({ pin: [u, v] }) => [(u * width) / 100, (v * height) / 100]);
    const landmarkCount = points.length;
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
      pin.hidden = eastern(v) !== east;
      if (pin.hidden) continue;
      const [l, t] = east ? eastMapPoint(v) : mapPoint(v);
      let x = 0,
        y = 0;
      const compact = width < 540;
      for (let i = 0; i < 120; i++) {
        const radius = i ? 30 * Math.sqrt(1 + (i - 1) / 3.5) : 0;
        x = Math.min(width - 36, Math.max(36, (l * width) / 100 + radius * Math.sin(i * 2.4)));
        y = Math.min(
          height - 20,
          Math.max(18, (t * height) / 100 - 26 + radius * Math.cos(i * 2.4)),
        );
        const clear = points.every(([a, b], idx) => {
          const isLandmark = idx < landmarkCount;
          if (isLandmark && !compact) return Math.abs(x - a) > 74 || Math.abs(y - b) > 32;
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
      selectSheet(eastern(p));
      const near = zone(p);
      location.textContent = near;
      tipSlot.textContent = '';
      for (const { name, button, marker } of entries) {
        const isCurrent = name === near;
        button.classList.toggle('current', isCurrent);
        marker.classList.toggle('current', isCurrent);
        for (const b of [button, marker]) {
          if (b.dataset.waypoint === 'homes') {
            const tip = occupied < lots.length ? lots.length - occupied + ' open' : 'Full';
            b.querySelector('small')!.textContent = tip;
            b.setAttribute('aria-label', 'Homes · ' + tip);
          }
        }
      }
    },
  };
}
