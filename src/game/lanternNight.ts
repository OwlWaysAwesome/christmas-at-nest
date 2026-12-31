// One memory per host. The invitation is optional and never has to be accepted.
export const hosts = [
  {
    name: 'Dori',
    color: '#ff987d',
    place: 'Lodge',
    stop: 'cottage',
    hint: 'Push my swing or help Billu finish the snowman.',
    arrival: 'Dori swings right of the lodge. The snowman is on the left.',
  },
  {
    name: 'Chai',
    color: '#ffd387',
    place: 'Bonfire',
    stop: 'bonfire',
    hint: 'Share a mug from the stump, serve a drink or deliver the mail.',
    arrival: 'Take cocoa from the stump by the fire and bring it to a friend.',
  },
  {
    name: 'Ananya',
    color: '#87e2ed',
    place: 'Skating Lake',
    stop: 'lake',
    hint: 'Skate my star trail, catch a fish or score in a winter game.',
    arrival: 'Start the star trail by the wooden pier. Skate through the brightest star.',
  },
] as const;

export type Keeper = (typeof hosts)[number]['name'];
const key = 'nest.lanternNight.v1';
type Memories = Partial<Record<Keeper, string>>;

export function lanternNight() {
  const memories: Memories = {};
  let celebrated = false;
  const ready = () => hosts.every((h) => memories[h.name]);
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    for (const { name } of hosts) {
      const memory = data?.memories?.[name];
      if (typeof memory === 'string' && memory.trim()) memories[name] = memory.slice(0, 120);
    }
    celebrated = ready() && data?.celebrated === true;
  } catch {
    /* Session only. */
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({ memories, celebrated }));
    } catch {
      /* Session only. */
    }
  }
  return {
    get status() {
      return {
        memories: { ...memories },
        count: Object.keys(memories).length,
        ready: ready(),
        celebrated,
      };
    },
    light(name: Keeper, memory: string) {
      if (memories[name] || !memory.trim()) return false;
      memories[name] = memory;
      save();
      return true;
    },
    ring() {
      if (!ready()) return false;
      if (!celebrated) {
        celebrated = true;
        save();
      }
      return true;
    },
  };
}

export function renderInvitations(
  journal: HTMLElement,
  state: ReturnType<typeof lanternNight>['status'],
  go: (destination: string, message: string) => void,
) {
  const heading = document.createElement('h3');
  heading.textContent = 'Lantern Night';
  const story = document.createElement('p');
  story.textContent = state.celebrated
    ? 'The whole valley sent lanterns up with Santa. Ring the bell to see it again.'
    : state.ready
      ? 'All three lanterns are glowing. Ring the bell at the Lookout to send them up together.'
      : 'The village lights three lanterns to guide Santa home. Choose where to begin.';
  journal.replaceChildren(heading, story);
  for (const host of hosts) {
    const memory = state.memories[host.name];
    const row = document.createElement(memory ? 'div' : 'button');
    row.className = 'night-entry' + (memory ? ' lit' : '');
    row.style.setProperty('--light', host.color);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('viewBox', '0 0 32 42');
    icon.innerHTML =
      '<path d="M12 8V6a4 4 0 0 1 8 0v2M16 33v6"/><path fill="currentColor" d="M9 8h14v3H9zM10 30h12v3H10z"/><path class="shade" d="M10 11h12q12 9 0 19H10Q-2 20 10 11Z"/><path class="spark" d="m16 14 1.5 5 4.5 1.5-4.5 1.5-1.5 5-1.5-5-4.5-1.5 4.5-1.5z"/>';
    const note = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = host.name + (memory ? ' · Lit' : '');
    note.append(name, memory ?? host.hint);
    row.append(icon, note);
    if (!memory) {
      const visit = document.createElement('span');
      visit.className = 'night-place';
      visit.textContent = host.place + ' ↗';
      row.append(visit);
      row.onclick = () => go(host.stop, host.arrival);
    }
    journal.append(row);
  }
  if (state.ready) {
    const bell = document.createElement('button');
    bell.textContent = 'Visit the Lookout';
    bell.onclick = () => go('overlook', 'Ring the brass bell to send up the lanterns.');
    journal.append(bell);
  }
}
