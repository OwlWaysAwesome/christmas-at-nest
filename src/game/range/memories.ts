import * as T from 'three';
import { part, box, mesh, type Palette } from '../../world/timber';
import { terrainHeightAt } from '../../world/env';
import type { CottagePhotoFrame } from '../../world/christmasCottage';
import { rangeTime, weatherAt } from './climate';

type Card = {
  id: number;
  place: string;
  when: string;
  friends: string[];
  caption: string;
  image: string;
  print?: string;
};
type Frame = { x: number; z: number; yaw: number };
type Hooks = {
  open: (dlg: HTMLDialogElement) => void;
  close: (dlg: HTMLDialogElement) => void;
  camera: () => void;
  home: () => Frame | undefined;
  toast: (s: string) => void;
  records: () => { sled?: number; fish?: Record<string, number> };
};

// Photos stay on this device. One transaction stores the card, caption and cover
// selection together so a refresh never leaves a broken picture on the porch.
type Album = { cards: Card[]; cover?: number };
function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('nest-village-memories', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('album');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
export function makeMemories(scene: T.Scene, m: Palette, h: Hooks) {
  const dlg = document.createElement('dialog');
  dlg.id = 'villageMemories';
  dlg.setAttribute('aria-labelledby', 'albumTitle');
  dlg.innerHTML = `<header><h2 id="albumTitle">Memories</h2><button id="closeAlbum" aria-label="Close">×</button></header>
 <div id="albumRecords"></div><div id="albumPages"></div>
 <footer><span id="albumCount"></span><button id="newMemory">Snap</button></footer>`;
  document.body.append(dlg);
  const pages = dlg.querySelector<HTMLDivElement>('#albumPages')!;
  let album: Album = { cards: [] },
    db: IDBDatabase | undefined,
    cover: number | undefined;
  const stand = part(scene);
  stand.visible = false;
  const frame = part(stand, 0, 1.43, 0);
  box(stand, m.trim, 0, 0.64, 0, 0.16, 1.32, 0.15);
  box(frame, m.oak, 0, 0, 0, 1.98, 1.48, 0.13);
  box(frame, m.gold, 0, 0, 0.065, 1.88, 1.38, 0.04);
  box(frame, m.snow, 0, 0.78, 0, 2.04, 0.14, 0.22, 0.052);
  const material = new T.MeshBasicMaterial();
  const print = mesh(frame, new T.PlaneGeometry(1, 1), material, 0, 0, 0.093);
  function refreshFrame() {
    const item = album.cards.find((c) => c.id === album.cover);
    if (item?.id === cover) return;
    cover = item?.id;
    material.map?.dispose();
    material.map = null;
    stand.visible = false;
    if (item)
      new T.TextureLoader().load(item.image, (t) => {
        if (cover !== item.id) {
          t.dispose();
          return;
        }
        t.colorSpace = T.SRGBColorSpace;
        material.map = t;
        material.needsUpdate = true;
        const ratio = t.image.width / t.image.height;
        print.scale.set(Math.min(1.77, 1.27 * ratio), Math.min(1.27, 1.77 / ratio), 1);
      });
  }
  const ready = (async () => {
    try {
      db = await openLibrary();
      album = await new Promise<Album>((resolve, reject) => {
        const req = db!.transaction('album').objectStore('album').get('mine');
        req.onsuccess = () => resolve(req.result || { cards: [] });
        req.onerror = () => reject(req.error);
      });
      refreshFrame();
    } catch {
      db = undefined;
    }
  })();
  function persist() {
    refreshFrame();
    const fail = () => h.toast('Storage unavailable. This change will last until you refresh.');
    if (!db) return fail();
    try {
      const tx = db.transaction('album', 'readwrite');
      tx.onabort = fail;
      tx.objectStore('album').put(album, 'mine');
    } catch {
      fail();
    }
  }
  function action(parent: HTMLElement, label: string, fn: () => void) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = fn;
    parent.append(button);
    return button;
  }
  const snapshots = () => album.cards.filter((c) => !c.print).length;
  const collected = (id: string) => album.cards.some((c) => c.print === id);
  function render(item?: Card) {
    pages.replaceChildren();
    const records = h.records(),
      tags = [];
    if (records.sled) tags.push('Sled Hill · ' + records.sled);
    for (const [species, cm] of Object.entries(records.fish || {}))
      tags.push(species + ' · ' + cm + ' cm');
    dlg.querySelector('#albumRecords')!.textContent = tags.join('  ✦  ');
    dlg.querySelector('#albumCount')!.textContent =
      snapshots() +
      '/24 snaps' +
      (album.cards.length > snapshots()
        ? ' · ' + (album.cards.length - snapshots()) + ' found'
        : '') +
      (!db ? ' · Session' : '');
    pages.className = item ? 'memory-detail' : 'memory-grid';
    if (item) {
      const img = new Image();
      img.alt = item.place;
      img.src = item.image;
      const meta = document.createElement('p');
      meta.textContent = [item.place, item.when, item.friends.length ? item.friends.join(', ') : '']
        .filter(Boolean)
        .join(' · ');
      pages.append(img, meta);
      const row = document.createElement('div');
      action(row, '← Back', () => render());
      if (item.print) {
        const story = document.createElement('p');
        story.className = 'print-story';
        story.textContent = item.caption;
        pages.append(story);
      } else {
        const caption = document.createElement('input');
        caption.placeholder = 'Caption';
        caption.maxLength = 76;
        caption.value = item.caption;
        caption.setAttribute('aria-label', 'Caption');
        pages.append(caption);
        const save = action(row, 'Save', () => {
          item.caption = caption.value.trim();
          persist();
          save.textContent = 'Saved ✓';
        });
        caption.oninput = () => (save.textContent = 'Save');
        caption.onkeydown = (e) => {
          if (e.key === 'Enter') save.click();
        };
      }
      pages.append(row);
      const pin = action(row, item.id === album.cover ? 'Unpin' : 'Porch', () => {
        album.cover = album.cover === item.id ? undefined : item.id;
        persist();
        pin.textContent = album.cover ? 'Unpin' : 'Porch';
        if (album.cover && !h.home()) meta.textContent = 'Build a home first';
      });
      const download = document.createElement('a');
      download.textContent = 'Download';
      download.href = item.image;
      download.download = item.print ? item.place + '.webp' : 'Nest ' + item.id + '.jpg';
      row.append(download);
      const remove = action(row, 'Delete', () => {
        if (remove.textContent === 'Delete') {
          remove.textContent = 'Confirm?';
          return;
        }
        album.cards = album.cards.filter((c) => c !== item);
        if (album.cover === item.id) album.cover = undefined;
        persist();
        render();
      });
    } else if (!album.cards.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No photos yet';
      pages.append(empty);
    } else {
      for (const card of album.cards) {
        const tile = action(pages, '', () => render(card));
        const img = new Image();
        img.src = card.image;
        img.alt = card.place;
        img.loading = 'lazy';
        const text = document.createElement('strong');
        text.textContent =
          (card.id === album.cover ? '★ ' : '') +
          (card.print ? card.place : card.caption || card.place);
        const date = document.createElement('small');
        date.textContent = card.when;
        tile.append(img, text, date);
      }
    }
  }
  dlg.querySelector<HTMLButtonElement>('#newMemory')!.onclick = () => {
    h.close(dlg);
    h.camera();
  };
  dlg.querySelector<HTMLButtonElement>('#closeAlbum')!.onclick = () => h.close(dlg);
  dlg.oncancel = (e) => {
    e.preventDefault();
    h.close(dlg);
  };
  return {
    collected,
    async collect(frame: CottagePhotoFrame) {
      await ready;
      if (!collected(frame.id)) {
        album.cards.unshift({
          id: Date.now(),
          print: frame.id,
          place: frame.title,
          when: frame.foundAt ?? 'Grand Lodge',
          friends: [],
          caption: frame.caption,
          image: frame.imageUrl,
        });
        persist();
      }
      return !!db;
    },
    async open() {
      await ready;
      render();
      h.open(dlg);
    },
    async keep(canvas: HTMLCanvasElement, place: string, friends: string[]) {
      await ready;
      if (snapshots() >= 24) {
        h.toast('Album full. Delete a photo to make room.');
        return false;
      }
      const small = document.createElement('canvas');
      const scale = Math.min(1, 1440 / Math.max(canvas.width, canvas.height));
      small.width = canvas.width * scale;
      small.height = canvas.height * scale;
      small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height);
      const w = weatherAt(rangeTime()),
        date = new Date().toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      album.cards.unshift({
        id: Date.now(),
        place,
        when: date + ' · ' + w.clock + ' · ' + w.label,
        friends,
        caption: '',
        image: small.toDataURL('image/jpeg', 0.89),
      });
      persist();
      return !!db;
    },
    tick(p: T.Vector3) {
      if (!material.map) return;
      const home = h.home();
      stand.visible = !!home && p.distanceToSquared(stand.position) < 64 ** 2;
      if (!home) return;
      const { x, z, yaw } = home;
      stand.position.set(x + 1.94 * Math.cos(yaw), terrainHeightAt(x, z), z - 1.94 * Math.sin(yaw));
      stand.rotation.y = yaw;
    },
  };
}
