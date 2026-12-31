// Friends are people you have met. Keep the original save key and resident ids.
const residents = [
  ['billu', 'Billu', 'Gift Wrapper & Snowman Builder', 'Lodge steps'],
  ['piyush', 'Piyush', 'Lantern Keeper', 'Post Office'],
  ['invuu', 'Invuu', 'Post Courier', 'Lodge path'],
  ['ofey', 'Ofey', 'Firewood Gatherer', 'Bonfire Camp'],
  ['baby_bond', 'Baby Bond', 'Workshop Toymaker', 'Lodge loft'],
  ['ghostie', 'Ghostie', 'Parcel Runner', 'By nestcafe'],
  ['machi', 'Machi', 'Overlook Cocoa Host', 'Lookout'],
  ['chiggy', 'Chiggy', 'Ice Skater', 'Skating Lake'],
  ['meet', 'Meet', 'Lakefront Lantern Keeper', 'Skating Lake'],
  ['scar', 'Scar', 'Baker', 'Bakery path'],
  ['billoti', 'Billoti', 'Bookkeeper', 'South of Bunny Hut'],
  ['cookie', 'Cookie', 'Pastry Courier', 'Bakery'],
  ['chai', 'Chai', 'Cocoa Brewer', 'Bonfire Camp'],
  ['ananya', 'Ananya', 'Pier Lantern Tender', 'Skating Lake pier'],
  ['luca', 'Luca', 'Figure Skater', 'Skating Lake'],
  ['luna', 'Luna', 'Ice Skater', 'Skating Lake'],
  ['yukii', 'Yukii', 'Glade Lantern Keeper', 'Wishing Tree'],
  ['kai', 'Kai', 'Kindling Runner', 'Stream Bridge'],
  ['barry', 'Barry', 'Bonfire Keeper', 'Bonfire Camp'],
  ['owl', 'Owl', 'Wishing Tree Guardian', 'Wishing Tree'],
  ['debs', 'Debs', 'Pond Kitten', 'Lodge yard'],
  ['lemon', 'Lemon', 'Star Polisher', 'Wishing Tree'],
  ['maples', 'Maples', 'Lodge Decorator', 'Grand Nest Lodge'],
  ['red', 'Red', 'Lantern Lighter', 'Lantern posts'],
  ['dori', 'Dori', 'Cedar Swing', 'Swing east of Lodge'],
] as const;

const friendsKey = 'nest_christmas_quests_v1';

export function createQuestManager() {
  const defs = residents.map(([id, name, role, zone]) => ({ id, name, role, zone }));
  const met = new Set<string>();
  try {
    const saved = JSON.parse(localStorage.getItem(friendsKey) || '{}');
    for (const { id, name } of defs) {
      if (saved?.[id]?.status === 'completed') met.add(name);
    }
  } catch {
    /* Guests can still play with storage disabled. */
  }

  return {
    defs,
    getStatus: (name: string) => (met.has(name) ? 'completed' : 'available'),
    getCounts: () => ({ completed: met.size, total: defs.length }),
    markCompleted(name: string) {
      if (met.has(name) || !defs.some((d) => d.name === name)) return false;
      met.add(name);
      try {
        const entries = defs
          .filter((d) => met.has(d.name))
          .map((d) => [d.id, { status: 'completed', progress: 1 }]);
        localStorage.setItem(friendsKey, JSON.stringify(Object.fromEntries(entries)));
      } catch {
        /* Session only. */
      }
      return true;
    },
    get status() {
      return this.getCounts();
    },
  };
}
export type QuestManagerHandle = ReturnType<typeof createQuestManager>;
