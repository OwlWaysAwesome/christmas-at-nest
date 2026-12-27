// Pins follow the painted landmarks. The arrival pose keeps the landmark in view
// and puts the walker within reach of the first interaction.
import { lots, inMeadow } from '../../server/valley.mjs';
import { landmarks } from './layout';
const { market, curling, bells } = landmarks;

type Stop = {
  id: string;
  name: string;
  tip: string;
  pin: [number, number];
  pose: [number, number, number, number, number, number, number, number, number];
};
export const destinations: Stop[] = [
  {
    id: 'homes',
    name: 'Pine Meadow',
    tip: 'Build a home',
    pin: [12.5, 49.5],
    pose: [-51, 10, -1.5, 1.25, -2.5, 21, 0.8, 0.43, 50],
  },
  {
    id: 'park',
    name: 'Northstar Games',
    tip: 'Bowling, archery & skiing',
    pin: [20.5, 34.8],
    pose: [-43, -26, 0, 2.6, -6, 24, 1.25, 0, 50],
  },
  {
    id: 'market',
    name: 'Winter Market',
    tip: 'Parcel rush',
    pin: [54, 19.5],
    pose: [market.x, market.z + 3.9, 0, 2, -3.3, 15, 1.26, 0, 47],
  },
  {
    id: 'curling',
    name: 'Curling Rink',
    tip: 'Slide three stones',
    pin: [91.5, 62],
    pose: [curling.x, curling.z + 8, 0, 0.6, -7, 21, 0.83, 0.36, 46],
  },
  {
    id: 'bells',
    name: 'Bell Grove',
    tip: 'Echo the bells',
    pin: [87.8, 93],
    pose: [bells.x, bells.z + 3.6, 0, 2.7, -3.1, 13.6, 1.28, 0, 46],
  },
  {
    id: 'cottage',
    name: 'Grand Nest Lodge',
    tip: 'Visit the workshop',
    pin: [50, 56],
    pose: [0, -3.1, 0, 5.72, -5, 23.8, 1.492, 0, 44],
  },
  {
    id: 'village',
    name: 'West Lane',
    tip: 'Cottages & deliveries',
    pin: [30.5, 56.8],
    pose: [-20, 4.4, -6, 2.4, -5.97, 24, 1.29, 0.91, 46],
  },
  {
    id: 'lake',
    name: 'Mirror Lake',
    tip: 'Skate & fish',
    pin: [73.5, 50],
    pose: [14, 5.1, 8, 1.1, -5.8, 26, 1.22, -0.9, 48],
  },
  {
    id: 'wishing',
    name: 'Wishing Tree',
    tip: 'Hang a wish',
    pin: [33.5, 90.5],
    pose: [-23.8, 29.16, -0.2, 5.18, -4.9, 21.5, 1.315, 0.065, 45],
  },
  {
    id: 'bonfire',
    name: 'Bonfire Camp',
    tip: 'Warm up by the fire',
    pin: [72.5, 90.5],
    pose: [23.1, 28, 2.74, 1.32, -2.85, 13.2, 1.09, 0.21, 45],
  },
  {
    id: 'overlook',
    name: 'Aurora Overlook',
    tip: 'Release a lantern',
    pin: [49.8, 92.2],
    pose: [0, 32.4, 0, -0.94, -10, 34, 1.125, 0, 61],
  },
];

export function villageAtlas(dialog: HTMLDialogElement) {
  const atlas = dialog.querySelector('.atlas')!;
  const nav = dialog.querySelector('nav')!;
  const image = atlas.querySelector('img')!;
  const fallback = () => dialog.classList.add('paper');
  image.addEventListener('error', fallback);
  if (image.complete && !image.naturalWidth) fallback();
  const location = dialog.querySelector('#mapLocation')!;
  let current = '';
  const entries = destinations.map(({ id, name, tip, pin }, i) => {
    const button = document.createElement('button');
    button.dataset.waypoint = id;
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
      location.textContent = tip;
    };
    const restore = () => {
      location.textContent = current;
    };
    marker.addEventListener('pointerenter', preview);
    marker.addEventListener('pointerleave', restore);
    marker.addEventListener('focus', preview);
    marker.addEventListener('blur', restore);
    atlas.append(marker);
    nav.append(button);
    return { button, marker };
  });
  return (p: { x: number; z: number }, occupied: number) => {
    const distance = ({ pose: [x, z] }: Stop) => Math.hypot(p.x - x, p.z - z);
    const nearest = inMeadow(p.x, p.z)
      ? destinations.find((stop) => stop.id === 'homes')!
      : destinations.reduce((a, b) => (distance(a) < distance(b) ? a : b));
    current = 'Near ' + nearest.name;
    location.textContent = current;
    for (const { button, marker } of entries) {
      for (const b of [button, marker]) {
        if (b.dataset.waypoint === 'homes') {
          const tip = occupied < lots.length ? lots.length - occupied + ' open' : 'All plots taken';
          b.querySelector('small')!.textContent = tip;
          b.setAttribute('aria-label', 'Travel to Pine Meadow · Build a home · ' + tip);
        }
      }
    }
  };
}
