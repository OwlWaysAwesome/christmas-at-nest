import * as T from 'three';
import { haze, mesh, part } from '../world/timber';
import type { WorldBuildContext } from '../world/types';
import { ground } from './cast';

export type QuestActionEvent =
  | 'snowman'
  | 'lantern'
  | 'workshop'
  | 'bell'
  | 'fish'
  | 'card'
  | 'bonfire_warm'
  | 'skate_trail'
  | 'lake_emote'
  | 'wish_visit'
  | 'pet_jump'
  | 'gift_delivery'
  | 'cheer'
  | 'push_dori';

export type QuestStatus = 'available' | 'active' | 'ready' | 'completed';

export interface CollectibleSpot {
  x: number;
  z: number;
  label: string;
}

export interface CharacterQuestDef {
  id: string;
  name: string;
  group: 'boy' | 'girl' | 'cast';
  role: string;
  zone: string;
  questTitle: string;
  objective: string;
  kind: 'collect' | 'deliver' | 'action';
  goal: number;
  actions?: QuestActionEvent[];
  deliverTo?: string;
  deliveryItem?: string;
  collectibles?: CollectibleSpot[];
}

export const CHARACTER_QUESTS: CharacterQuestDef[] = [
  // Boys (9)
  {
    id: 'billu',
    name: 'Billu',
    group: 'boy',
    role: 'Gift Wrapper & Snowman Builder',
    zone: 'Grand Nest Lodge',
    questTitle: 'Finish the lodge snowman',
    objective: 'Build or dress the snowman beside the lodge (F at the snow mound).',
    kind: 'action',
    goal: 1,
    actions: ['snowman'],
  },
  {
    id: 'piyush',
    name: 'Piyush',
    group: 'boy',
    role: 'Lantern Keeper',
    zone: 'Lanternmaker’s Cabin',
    questTitle: 'Release two sky lanterns',
    objective: 'Release 2 sky lanterns over the valley (L).',
    kind: 'action',
    goal: 2,
    actions: ['lantern'],
  },
  {
    id: 'invuu',
    name: 'Invuu',
    group: 'boy',
    role: 'Post Courier',
    zone: 'West Lane',
    questTitle: 'Recover lost letters',
    objective: 'Collect 3 dropped letters along West Lane.',
    kind: 'collect',
    goal: 3,
    collectibles: [
      { x: -11.5, z: -5.8, label: 'Holiday letter' },
      { x: -15.2, z: -4.4, label: 'Postcard' },
      { x: -6.8, z: -7.2, label: 'Sealed envelope' },
    ],
  },
  {
    id: 'ofey',
    name: 'Ofey',
    group: 'boy',
    role: 'Firewood Gatherer',
    zone: 'Bonfire Camp',
    questTitle: 'Gather dry kindling',
    objective: 'Collect 3 bundles of firewood around Bonfire Camp.',
    kind: 'collect',
    goal: 3,
    collectibles: [
      { x: 31.2, z: 22.8, label: 'Oak bundle' },
      { x: 31.6, z: 26.8, label: 'Cedar kindling' },
      { x: 27.5, z: 29.2, label: 'Pinewood stack' },
    ],
  },
  {
    id: 'baby_bond',
    name: 'Baby Bond',
    group: 'boy',
    role: 'Workshop Toymaker',
    zone: 'Lodge Loft',
    questTitle: 'Run the loft workshop',
    objective: 'Wind the toy train or wrap a gift upstairs (F).',
    kind: 'action',
    goal: 1,
    actions: ['workshop'],
  },
  {
    id: 'ghostie',
    name: 'Ghostie',
    group: 'boy',
    role: 'Parcel Runner',
    zone: 'Wishing Trail',
    questTitle: 'Deliver parcel to Yukii',
    objective: 'Bring the ribbon parcel to Yukii near the Wishing Tree.',
    kind: 'deliver',
    goal: 1,
    deliverTo: 'Yukii',
    deliveryItem: 'Ribbon parcel',
  },
  {
    id: 'machi',
    name: 'Machi',
    group: 'boy',
    role: 'Overlook Cocoa Host',
    zone: 'Aurora Overlook',
    questTitle: 'Ring the summit bell',
    objective: 'Ring the holiday bell on Aurora Overlook (F).',
    kind: 'action',
    goal: 1,
    actions: ['bell'],
  },
  {
    id: 'chiggy',
    name: 'Chiggy',
    group: 'boy',
    role: 'Ice Skater',
    zone: 'Frozen Mirror Lake',
    questTitle: 'Catch a golden sunfish',
    objective: 'Reel in a sunfish at the red-flagged fishing hole.',
    kind: 'action',
    goal: 1,
    actions: ['fish'],
  },
  {
    id: 'meet',
    name: 'Meet',
    group: 'boy',
    role: 'Lakefront Lantern Keeper',
    zone: 'Frozen Mirror Lake',
    questTitle: 'Trim lakeside lanterns',
    objective: 'Check 3 frosty lantern points along the west lake shore.',
    kind: 'collect',
    goal: 3,
    collectibles: [
      { x: 24.5, z: -7.2, label: 'North shore lantern' },
      { x: 21.8, z: -5.2, label: 'Cove lantern' },
      { x: 19.4, z: -2.5, label: 'Bend lantern' },
    ],
  },

  // Girls (9)
  {
    id: 'scar',
    name: 'Scar',
    group: 'girl',
    role: 'Baker',
    zone: 'Bakery & Cocoa Cottage',
    questTitle: 'Deliver bread to Barry',
    objective: 'Bring a warm loaf to Barry at Bonfire Camp.',
    kind: 'deliver',
    goal: 1,
    deliverTo: 'Barry',
    deliveryItem: 'Warm loaf',
  },
  {
    id: 'billoti',
    name: 'Billoti',
    group: 'girl',
    role: 'Bookkeeper',
    zone: 'Storyteller’s Cabin',
    questTitle: 'Read the holiday card',
    objective: 'Open the holiday card in front of the lodge (F).',
    kind: 'action',
    goal: 1,
    actions: ['card'],
  },
  {
    id: 'cookie',
    name: 'Cookie',
    group: 'girl',
    role: 'Pastry Courier',
    zone: 'Bakery & West Lane',
    questTitle: 'Find dropped spice tins',
    objective: 'Collect 3 spice tins along West Lane.',
    kind: 'collect',
    goal: 3,
    collectibles: [
      { x: -19.8, z: -4.8, label: 'Nutmeg tin' },
      { x: -21.2, z: -0.8, label: 'Ginger jar' },
      { x: -23.1, z: 1.4, label: 'Vanilla tin' },
    ],
  },
  {
    id: 'chai',
    name: 'Chai',
    group: 'girl',
    role: 'Cocoa Brewer',
    zone: 'Bonfire Camp',
    questTitle: 'Warm up by the fire',
    objective: 'Sit by the bonfire (F) or warm your hands nearby (R).',
    kind: 'action',
    goal: 1,
    actions: ['bonfire_warm'],
  },
  {
    id: 'ananya',
    name: 'Ananya',
    group: 'girl',
    role: 'Pier Lantern Tender',
    zone: 'Lake Pier',
    questTitle: 'Skate the star trail',
    objective: 'Start at the pier (F) and skate through all 6 stars.',
    kind: 'action',
    goal: 1,
    actions: ['skate_trail'],
  },
  {
    id: 'luca',
    name: 'Luca',
    group: 'girl',
    role: 'Figure Skater',
    zone: 'Frozen Mirror Lake',
    questTitle: 'Gather ice crystals',
    objective: 'Skate across the south bay to collect 3 frost crystals.',
    kind: 'collect',
    goal: 3,
    collectibles: [
      { x: 24.5, z: 4.8, label: 'Ice crystal' },
      { x: 32.5, z: 4.2, label: 'Frost shard' },
      { x: 29.2, z: -1.8, label: 'Lake prism' },
    ],
  },
  {
    id: 'luna',
    name: 'Luna',
    group: 'girl',
    role: 'Ice Skater',
    zone: 'Frozen Mirror Lake',
    questTitle: 'Wave on the lake',
    objective: 'Wave (E) or cheer (R) out on Frozen Mirror Lake.',
    kind: 'action',
    goal: 1,
    actions: ['lake_emote'],
  },
  {
    id: 'yukii',
    name: 'Yukii',
    group: 'girl',
    role: 'Glade Lantern Keeper',
    zone: 'Wishing Tree',
    questTitle: 'Light the Wishing Tree',
    objective: 'Open the Wishing Tree (F) or release a lantern (L).',
    kind: 'action',
    goal: 1,
    actions: ['wish_visit', 'lantern'],
  },
  {
    id: 'kai',
    name: 'Kai',
    group: 'girl',
    role: 'Kindling Runner',
    zone: 'Stream Bridge',
    questTitle: 'Gather frosted pinecones',
    objective: 'Collect 3 pinecones along the wooden bridge.',
    kind: 'collect',
    goal: 3,
    collectibles: [
      { x: 14.8, z: 16.5, label: 'West bank pinecone' },
      { x: 18.6, z: 17.5, label: 'Bridge pinecone' },
      { x: 21.2, z: 16.6, label: 'Cedar cone' },
    ],
  },

  // Village Cast (7)
  {
    id: 'barry',
    name: 'Barry',
    group: 'cast',
    role: 'Bonfire Keeper',
    zone: 'Bonfire Camp',
    questTitle: 'Stoke the bonfire',
    objective: 'Warm your hands by the bonfire (R) or sit on a log.',
    kind: 'action',
    goal: 1,
    actions: ['bonfire_warm'],
  },
  {
    id: 'owl',
    name: 'Owl',
    group: 'cast',
    role: 'Wishing Tree Guardian',
    zone: 'Wishing Tree',
    questTitle: 'Collect fallen feathers',
    objective: 'Gather 3 starlight feathers around the Wishing Tree.',
    kind: 'collect',
    goal: 3,
    collectibles: [
      { x: -20.6, z: 26.5, label: 'Starlight feather' },
      { x: -27.2, z: 26.2, label: 'Aurora feather' },
      { x: -23.4, z: 19.6, label: 'Moonlit plume' },
    ],
  },
  {
    id: 'debs',
    name: 'Debs',
    group: 'cast',
    role: 'Pond Kitten',
    zone: 'Lodge & Pond',
    questTitle: 'Snow chase',
    objective: 'Jump 3 times (Space) while Debs follows you.',
    kind: 'action',
    goal: 3,
    actions: ['pet_jump'],
  },
  {
    id: 'lemon',
    name: 'Lemon',
    group: 'cast',
    role: 'Star Polisher',
    zone: 'Wishing Tree',
    questTitle: 'Send up a lantern',
    objective: 'Release a sky lantern (L) toward the aurora.',
    kind: 'action',
    goal: 1,
    actions: ['lantern'],
  },
  {
    id: 'maples',
    name: 'Maples',
    group: 'cast',
    role: 'Lodge Decorator',
    zone: 'Grand Nest Lodge',
    questTitle: 'Deliver West Lane gifts',
    objective: 'Pick up Santa’s gifts by the lodge and deliver all 3.',
    kind: 'action',
    goal: 3,
    actions: ['gift_delivery'],
  },
  {
    id: 'red',
    name: 'Red',
    group: 'cast',
    role: 'Lantern Lighter',
    zone: 'Valley Lanterns',
    questTitle: 'Scatter sparks',
    objective: 'Cheer twice (R) anywhere outdoors.',
    kind: 'action',
    goal: 2,
    actions: ['cheer'],
  },
  {
    id: 'dori',
    name: 'Dori',
    group: 'cast',
    role: 'Cedar Swing',
    zone: 'Grand Nest Lodge',
    questTitle: 'Push the cedar swing',
    objective: 'Give Dori’s swing 2 pushes.',
    kind: 'action',
    goal: 2,
    actions: ['push_dori'],
  },
];

const STORAGE_KEY = 'nest_christmas_quests_v1';

interface SavedQuestProgress {
  status: QuestStatus;
  progress: number;
  collected?: number[];
}

export interface QuestCardPayload {
  def: CharacterQuestDef;
  status: QuestStatus;
  progress: number;
  incomingDelivery?: CharacterQuestDef;
  isDori: boolean;
}

export interface QuestManagerHandle {
  defs: CharacterQuestDef[];
  getStatus(name: string): QuestStatus;
  getProgress(name: string): number;
  getCounts(): { completed: number; active: number; total: number };
  getTrackedQuest(): { def: CharacterQuestDef; status: QuestStatus; progress: number } | null;
  hasIncomingDeliveryFor(name: string): CharacterQuestDef | null;
  getPromptLabel(name: string): string;
  openQuestCard(name: string): QuestCardPayload | null;
  acceptQuest(name: string): CharacterQuestDef | null;
  completeQuest(name: string): CharacterQuestDef | null;
  markCompleted(name: string): CharacterQuestDef | null;
  completeIncomingDelivery(recipientName: string): CharacterQuestDef | null;
  recordAction(event: QuestActionEvent, count?: number): { completedAny: boolean; updated: CharacterQuestDef[] };
  update(
    dt: number,
    time: number,
    playerPos: T.Vector3,
    inside: boolean,
    npcPositions: Map<string, { pos: T.Vector3; visible: boolean; height: number }>,
    onPickup: (pos: T.Vector3, message: string, ready: boolean) => void,
  ): void;
  get status(): {
    completed: number;
    active: string[];
    ready: string[];
    total: number;
  };
}

const byName = new Map(CHARACTER_QUESTS.map((q) => [q.name, q]));

export function createQuestManager(ctx: WorldBuildContext): QuestManagerHandle {
  const state = new Map<string, SavedQuestProgress>();
  let trackedId: string | null = null;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, SavedQuestProgress>;
      for (const q of CHARACTER_QUESTS) {
        const s = parsed[q.id];
        if (s && ['available', 'active', 'ready', 'completed'].includes(s.status)) {
          state.set(q.id, {
            status: s.status,
            progress: Number(s.progress) || 0,
            collected: Array.isArray(s.collected) ? s.collected : [],
          });
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  function getEntry(def: CharacterQuestDef): SavedQuestProgress {
    let e = state.get(def.id);
    if (!e) {
      e = { status: 'available', progress: 0, collected: [] };
      state.set(def.id, e);
    }
    return e;
  }

  function save() {
    try {
      const out: Record<string, SavedQuestProgress> = {};
      for (const [id, s] of state) {
        if (s.status !== 'available') out[id] = s;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
    } catch {
      // ignore
    }
  }

  for (const q of CHARACTER_QUESTS) {
    const st = getEntry(q).status;
    if (st === 'ready' || st === 'active') {
      trackedId = q.id;
      if (st === 'ready') break;
    }
  }

  const root = part(ctx.scene);
  root.name = 'ChristmasQuestVisuals';

  const starShape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const r = i % 2 ? 0.14 : 0.31;
    if (i === 0) starShape.moveTo(0, r);
    else starShape.lineTo(r * Math.sin(a), r * Math.cos(a));
  }
  starShape.closePath();
  const starGeo = new T.ExtrudeGeometry(starShape, {
    depth: 0.06,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  starGeo.center();

  const goldGlow = new T.MeshBasicMaterial({ color: new T.Color(4.4, 2.55, 0.55) });
  const mintGlow = new T.MeshBasicMaterial({ color: new T.Color(1.2, 3.8, 2.7) });
  const ringGeo = new T.RingGeometry(0.46, 0.56, 28);
  ringGeo.rotateX(-Math.PI / 2);

  interface CollectibleNode {
    def: CharacterQuestDef;
    index: number;
    x: number;
    z: number;
    baseY: number;
    label: string;
    group: T.Group;
    star: T.Mesh;
    ring: T.Mesh;
  }

  const collectibleNodes: CollectibleNode[] = [];
  for (const def of CHARACTER_QUESTS) {
    if (def.kind !== 'collect' || !def.collectibles) continue;
    def.collectibles.forEach((spot, index) => {
      const y = ground(spot.x, spot.z);
      const g = part(root, spot.x, y, spot.z);
      g.visible = false;
      const st = mesh(g, starGeo, goldGlow, 0, 0.95, 0);
      st.userData.stageblock = { role: 'atmosphere' };
      haze(g, ctx.pbr.warmHaloMap, 0, 0.95, 0.04, 1.75, 1.75, 0.65);
      const rg = mesh(g, ringGeo, goldGlow, 0, 0.06, 0);
      collectibleNodes.push({
        def,
        index,
        x: spot.x,
        z: spot.z,
        baseY: y,
        label: spot.label,
        group: g,
        star: st,
        ring: rg,
      });
    });
  }

  const npcBeacons = new Map<string, T.Group>();
  function getBeacon(name: string, delivery: boolean): T.Group {
    let b = npcBeacons.get(name);
    if (!b) {
      b = part(root);
      const st = mesh(b, starGeo, delivery ? mintGlow : goldGlow, 0, 0, 0);
      st.scale.setScalar(0.72);
      st.userData.stageblock = { role: 'atmosphere' };
      haze(b, ctx.pbr.warmHaloMap, 0, 0, 0.04, 1.35, 1.35, 0.55);
      npcBeacons.set(name, b);
    }
    const mat = delivery ? mintGlow : goldGlow;
    const starMesh = b.children[0];
    if (starMesh instanceof T.Mesh) starMesh.material = mat;
    return b;
  }

  function hasIncomingDeliveryFor(name: string): CharacterQuestDef | null {
    for (const q of CHARACTER_QUESTS) {
      if (q.kind === 'deliver' && q.deliverTo === name) {
        if (getEntry(q).status === 'active') return q;
      }
    }
    return null;
  }

  function getStatus(name: string): QuestStatus {
    const def = byName.get(name);
    return def ? getEntry(def).status : 'available';
  }

  function getProgress(name: string): number {
    const def = byName.get(name);
    return def ? getEntry(def).progress : 0;
  }

  function getCounts() {
    let completed = 0;
    let active = 0;
    for (const q of CHARACTER_QUESTS) {
      const s = getEntry(q).status;
      if (s === 'completed') completed++;
      else if (s === 'active' || s === 'ready') active++;
    }
    return { completed, active, total: CHARACTER_QUESTS.length };
  }

  function getTrackedQuest() {
    if (trackedId) {
      const def = CHARACTER_QUESTS.find((q) => q.id === trackedId);
      if (def) {
        const e = getEntry(def);
        if (e.status === 'active' || e.status === 'ready') {
          return { def, status: e.status, progress: e.progress };
        }
      }
    }
    for (const q of CHARACTER_QUESTS) {
      const e = getEntry(q);
      if (e.status === 'ready') {
        trackedId = q.id;
        return { def: q, status: e.status, progress: e.progress };
      }
    }
    for (const q of CHARACTER_QUESTS) {
      const e = getEntry(q);
      if (e.status === 'active') {
        trackedId = q.id;
        return { def: q, status: e.status, progress: e.progress };
      }
    }
    return null;
  }

  function getPromptLabel(name: string): string {
    const delivery = hasIncomingDeliveryFor(name);
    if (delivery) return `Deliver to ${name}`;
    const st = getStatus(name);
    if (st === 'ready') return `Complete · ${name}`;
    return `Talk to ${name}`;
  }

  function openQuestCard(name: string): QuestCardPayload | null {
    const def = byName.get(name);
    if (!def) return null;
    const e = getEntry(def);
    return {
      def,
      status: e.status,
      progress: e.progress,
      incomingDelivery: hasIncomingDeliveryFor(name) ?? undefined,
      isDori: name === 'Dori',
    };
  }

  function acceptQuest(name: string): CharacterQuestDef | null {
    const def = byName.get(name);
    if (!def) return null;
    const e = getEntry(def);
    if (e.status === 'available') {
      e.status = 'active';
      e.progress = 0;
      e.collected = [];
      trackedId = def.id;
      save();
    }
    return def;
  }

  function completeQuest(name: string): CharacterQuestDef | null {
    const def = byName.get(name);
    if (!def) return null;
    const e = getEntry(def);
    if (e.status === 'ready') {
      e.status = 'completed';
      e.progress = def.goal;
      if (trackedId === def.id) trackedId = null;
      save();
      return def;
    }
    return null;
  }

  function markCompleted(name: string): CharacterQuestDef | null {
    const def = byName.get(name);
    if (!def) return null;
    const e = getEntry(def);
    if (e.status === 'completed') return null;
    e.status = 'completed';
    e.progress = def.goal;
    if (trackedId === def.id) trackedId = null;
    save();
    return def;
  }

  function completeIncomingDelivery(recipientName: string): CharacterQuestDef | null {
    const fromDef = hasIncomingDeliveryFor(recipientName);
    if (!fromDef) return null;
    const e = getEntry(fromDef);
    e.status = 'completed';
    e.progress = fromDef.goal;
    if (trackedId === fromDef.id) trackedId = null;
    save();
    return fromDef;
  }

  function recordAction(event: QuestActionEvent, count = 1) {
    const updated: CharacterQuestDef[] = [];
    let completedAny = false;
    for (const def of CHARACTER_QUESTS) {
      if (def.kind !== 'action' || !def.actions?.includes(event)) continue;
      const e = getEntry(def);
      if (e.status !== 'active') continue;
      e.progress = Math.min(def.goal, e.progress + count);
      if (e.progress >= def.goal) {
        e.status = 'ready';
        trackedId = def.id;
        completedAny = true;
      }
      updated.push(def);
    }
    if (updated.length > 0) save();
    return { completedAny, updated };
  }

  function update(
    _dt: number,
    time: number,
    playerPos: T.Vector3,
    inside: boolean,
    npcPositions: Map<string, { pos: T.Vector3; visible: boolean; height: number }>,
    onPickup: (pos: T.Vector3, message: string, ready: boolean) => void,
  ) {
    for (const node of collectibleNodes) {
      const e = getEntry(node.def);
      const alreadyPicked = e.collected?.includes(node.index) ?? false;
      const shouldShow = !inside && e.status === 'active' && !alreadyPicked;
      node.group.visible = shouldShow;
      if (!shouldShow) continue;

      node.star.position.y = 0.92 + 0.14 * Math.sin(time * 2.8 + node.index * 1.4);
      node.star.rotation.y = time * 1.7 + node.index;
      node.ring.scale.setScalar(1 + 0.14 * Math.sin(time * 3.1 + node.index));

      const d = Math.hypot(playerPos.x - node.x, playerPos.z - node.z);
      if (d < 1.85) {
        if (!e.collected) e.collected = [];
        e.collected.push(node.index);
        e.progress = Math.min(node.def.goal, e.collected.length);
        const nowReady = e.progress >= node.def.goal;
        if (nowReady) {
          e.status = 'ready';
          trackedId = node.def.id;
        }
        save();
        node.group.visible = false;
        const msg = nowReady
          ? `${node.label} (${e.progress}/${node.def.goal}) · Return to ${node.def.name}`
          : `${node.label} (${e.progress}/${node.def.goal})`;
        onPickup(new T.Vector3(node.x, node.baseY + 1.0, node.z), msg, nowReady);
      }
    }

    const shownBeacons = new Set<string>();
    for (const q of CHARACTER_QUESTS) {
      const e = getEntry(q);
      let targetName: string | null = null;
      let isDelivery = false;
      if (e.status === 'ready') {
        targetName = q.name;
      } else if (e.status === 'active' && q.kind === 'deliver' && q.deliverTo) {
        targetName = q.deliverTo;
        isDelivery = true;
      }
      if (!targetName) continue;
      const info = npcPositions.get(targetName);
      if (!info || !info.visible) continue;
      const beacon = getBeacon(targetName, isDelivery);
      beacon.visible = true;
      beacon.position.set(
        info.pos.x,
        info.pos.y + info.height + 0.55 + 0.12 * Math.sin(time * 3.2),
        info.pos.z,
      );
      beacon.rotation.y = time * 1.8;
      shownBeacons.add(targetName);
    }

    for (const [name, b] of npcBeacons) {
      if (!shownBeacons.has(name)) b.visible = false;
    }
  }

  return {
    defs: CHARACTER_QUESTS,
    getStatus,
    getProgress,
    getCounts,
    getTrackedQuest,
    hasIncomingDeliveryFor,
    getPromptLabel,
    openQuestCard,
    acceptQuest,
    completeQuest,
    markCompleted,
    completeIncomingDelivery,
    recordAction,
    update,
    get status() {
      const active: string[] = [];
      const ready: string[] = [];
      let completed = 0;
      for (const q of CHARACTER_QUESTS) {
        const s = getEntry(q).status;
        if (s === 'active') active.push(q.name);
        else if (s === 'ready') ready.push(q.name);
        else if (s === 'completed') completed++;
      }
      return { completed, active, ready, total: CHARACTER_QUESTS.length };
    },
  };
}
