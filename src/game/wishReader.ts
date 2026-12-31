import type { WishRecord } from './valley';

export function wishReader(
  list: HTMLElement,
  device: WishRecord[],
  review: (wish: WishRecord) => void,
) {
  // A live star can arrive while an older HTTP response or welcome snapshot is in flight.
  const shared = new Map<string, WishRecord>();
  let selected = '';
  let loading = false;
  let failed = false;
  const status = document.getElementById('wishStatus')!;
  const retry = document.getElementById('retryWishes')!;
  function describe() {
    retry.hidden = !failed;
    status.textContent = failed
      ? 'Couldn’t refresh shared wishes.'
      : shared.size
        ? ''
        : loading
          ? 'Looking for wishes…'
          : 'No shared wishes yet.';
    document.getElementById('wishGalleryLabel')!.textContent =
      shared.size === 1
        ? '1 wish from Nest'
        : shared.size
          ? `${shared.size} wishes from Nest`
          : 'Wishes from Nest';
  }

  function card(w: WishRecord, local: boolean, canSend: boolean) {
    const article = document.createElement('article');
    article.className = 'wish-card';
    article.style.setProperty('--star', w.color || '#ffd875');
    const star = document.createElement('span');
    star.className = 'wish-star';
    star.textContent = '✦';
    const body = document.createElement('p');
    const title = document.createElement('strong');
    title.textContent = !w.recipient
      ? 'A wish for Nest'
      : w.recipient === 'Myself'
        ? 'A wish for myself'
        : 'For ' + w.recipient;
    body.append(title, w.text);
    if (local) {
      const note = document.createElement('small');
      note.textContent = 'Saved on this device';
      if (canSend) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Review to share';
        button.onclick = () => review(w);
        note.append(button);
      }
      body.append(note);
    }
    article.append(star, body);
    return article;
  }

  return {
    get wishes() {
      return [...shared.values()];
    },
    add(incoming: WishRecord[]) {
      for (const w of incoming) {
        if (w?.id && typeof w.text === 'string') shared.set(w.id, w);
      }
      document.getElementById('wishCount')!.textContent = String(shared.size);
      document.getElementById('wishNoun')!.textContent = shared.size === 1 ? 'Wish' : 'Wishes';
    },
    select(id = '') {
      selected = id;
      list.scrollTop = 0;
    },
    pending(value: boolean, error = false) {
      loading = value;
      failed = error;
      describe();
    },
    render(canSend: boolean) {
      describe();
      const wishes = [...shared.values()].sort((a, b) => b.slot - a.slot);
      const pinned = shared.get(selected);
      if (pinned) wishes.unshift(...wishes.splice(wishes.indexOf(pinned), 1));
      const copies = device.filter(
        (w) =>
          !wishes.some(
            (other) =>
              w.text.trim().replace(/\s+/g, ' ') === other.text && w.recipient === other.recipient,
          ),
      );
      const previous = list.scrollTop;
      list.replaceChildren(
        ...wishes.map((w) => card(w, false, canSend)),
        ...copies.map((w) => card(w, true, canSend)),
      );
      list.scrollTop = previous;
      list.hidden = !list.childElementCount;
    },
  };
}
