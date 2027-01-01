import * as T from 'three';
import { bake, box, lamp, mesh, part, puff, type Palette } from '../world/timber';
import { starflowers } from '../world/starflower';
import { terrainHeightAt } from '../world/env';
import { rangeTime, weatherAt } from './range/climate';
import { contact } from './yard';
import type { CottagePhotoFrame } from '../world/christmasCottage';
import type { AudioModule } from '../world/types';

function hart(root: T.Group, m: Palette, shadow: T.Texture, young = false) {
  const deer = part(root),
    body = part(deer, 0, 0.96);
  deer.name = young ? 'Starflower fawn' : 'The winter hart';
  if (young) deer.scale.setScalar(0.61);
  const coat = new T.MeshStandardMaterial({
    color: young ? 0xd18c56 : 0xfffafa,
    emissive: young ? 0x522819 : 0x758899,
    emissiveIntensity: 0.58,
  });
  const nose = new T.MeshStandardMaterial({ color: 0x372630 });
  puff(body, coat, 0, 0.03, 0, 0.265, 0.341, 0.69);
  const neck = part(deer, 0, 1.112, 0.326);
  puff(neck, coat, 0, 0.202, 0.114, 0.209, 0.513, 0.19).rotation.x = 0.47;
  puff(body, coat, 0, 0.198, -0.625, 0.097, 0.193, 0.1).rotation.x = -0.78;
  const head = part(neck, 0, 0.603, 0.319);
  puff(head, coat, 0, 0, 0, 0.19, 0.218, 0.241);
  puff(head, coat, 0, -0.075, 0.198, 0.139, 0.122, 0.169);
  puff(head, nose, 0, -0.034, 0.34, 0.074, 0.049, 0.045);
  const legs: T.Group[] = [];
  for (const s of [-1, 1]) {
    puff(head, nose, 0.146 * s, 0.017, 0.138, 0.034);
    puff(head, m.light, 0.156 * s, 0.031, 0.16, 0.009);
    puff(head, coat, 0.216 * s, 0.138, -0.05, 0.075, 0.184, 0.053).rotation.z = -0.94 * s;
    if (young)
      for (let i = 0; i < 6; i++)
        puff(body, m.snow, s * 0.225, 0.156 + (i % 2) * 0.047, -0.346 + i * 0.12, 0.037);
    else
      for (const points of [
        [
          [0.091, 0.138],
          [0.193, 0.37],
          [0.351, 0.487],
          [0.383, 0.691],
        ],
        [
          [0.194, 0.371],
          [0.18, 0.548],
        ],
        [
          [0.34, 0.48],
          [0.541, 0.601],
        ],
      ])
        mesh(
          head,
          new T.TubeGeometry(
            new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x * s, y, -0.085))),
            9,
            0.022,
            6,
            false,
          ),
          m.gold,
          0,
          0,
          0,
        );
    for (const end of [-1, 1]) {
      const leg = part(deer, 0.137 * s, 0.926, 0.432 * end);
      puff(leg, coat, 0, -0.174, 0, 0.106, 0.268, 0.131);
      puff(leg, coat, 0, -0.585, 0, 0.051, 0.322, 0.052).rotation.x = end * 0.09;
      puff(leg, m.trim, 0, -0.873, 0.013, 0.063, 0.068, 0.087);
      bake(leg);
      legs.push(leg);
    }
  }
  bake(body);
  bake(neck);
  deer.add(contact(shadow, 1.8, 2.1, 0.53));
  return {
    deer,
    gait(t: number, moving: boolean, bow = 0) {
      neck.rotation.x = bow;
      body.position.y =
        0.96 + (moving ? 0.052 * Math.abs(Math.sin(t * 8)) : 0.017 * Math.sin(t * 2));
      neck.position.y = body.position.y + 0.152;
      legs.forEach(
        (leg, i) =>
          (leg.rotation.x = moving ? (i === 0 || i === 3 ? 1 : -1) * Math.sin(t * 8) * 0.52 : 0),
      );
    },
  };
}

export function midnight(
  root: T.Group,
  m: Palette,
  shadow: T.Texture,
  audio: AudioModule,
  toast: (text: string) => void,
  open: (photo: CottagePhotoFrame) => void,
  burst: (x: number, y: number, z: number, n: number) => void,
  collected: (id: string) => boolean,
  reduced: MediaQueryList,
  help: (point: T.Vector3, commit: () => void) => void,
) {
  const { deer, gait } = hart(root, m, shadow);
  const path = [
    [-7.8, 32.4],
    [-8.1, 38.5],
    [-9, 41.5],
    [-15, 42.7],
    [-19.53, 44.97],
  ];
  const flowers = starflowers(root, m, -19, 45.6);
  const calf = hart(root, m, shadow, true);
  const drift = part(root, -17.75, terrainHeightAt(-17.75, 47.1), 47.1);
  const slope = part(drift);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    puff(
      slope,
      m.snow,
      0.439 * Math.sin(a),
      0.16,
      0.439 * Math.cos(a),
      0.555,
      0.43 + 0.13 * Math.sin(a * 4),
      0.587,
    );
  }
  bake(slope);
  const trail = part(root);
  const lights = Array.from({ length: 13 }, (_, i) => {
    const x = i < 11 ? (i % 2 ? 0.75 : -0.75) : -(i - 10) * 2.46,
      z = Math.min(32, -6 + i * 3.71);
    const light = part(trail, x, terrainHeightAt(x, z) + 1.01, z);
    lamp(light, m, 0, 0, 0, 0.78);
    box(light, m.oak, 0, -0.608, 0, 0.072, 0.884, 0.072);
    puff(light, m.snow, 0, -0.98, 0, 0.219, 0.14, 0.192);
    bake(light);
    return light;
  });
  const stranger = part(root, 2.64, terrainHeightAt(2.64, -9.62), -9.62, -0.34);
  stranger.name = 'Midnight lamplighter';
  const velvet = new T.MeshStandardMaterial({ color: 0x283760, emissive: 0x161330 });
  mesh(stranger, new T.CylinderGeometry(0.215, 0.515, 1.21, 14), velvet, 0, 0.762, 0);
  puff(stranger, velvet, 0, 1.52, 0, 0.396, 0.461, 0.389);
  puff(stranger, m.trim, 0, 1.504, 0.199, 0.296, 0.319, 0.236);
  for (const s of [-1, 1]) {
    puff(stranger, m.light, s * 0.104, 1.544, 0.422, 0.032, 0.049, 0.028);
    puff(stranger, velvet, s * 0.289, 1.084, 0.127, 0.13, 0.312, 0.146).rotation.z = s * 0.31;
    puff(stranger, m.trim, s * 0.19, 0.112, 0, 0.143, 0.118, 0.184);
  }
  puff(stranger, m.gold, 0, 1.236, 0.055, 0.39, 0.073, 0.36);
  lamp(stranger, m, 0.413, 0.671, 0.32, 0.67);
  bake(stranger);
  const photos: CottagePhotoFrame[] = [];
  const loader = new T.TextureLoader();
  for (const [id, name, caption, foundAt, x, z, yaw] of [
    [
      'boy_striped',
      'Billu’s first snowfall',
      'Billu tried three carrots before he found one with the right bend.',
      'Lodge steps',
      -11.86,
      -8.1,
      0.52,
    ],
    [
      'grandpa',
      'Barry’s night off',
      '“That side’s for me,” said Barry. “You can have the golden half.”',
      'Bonfire Camp',
      29.54,
      27.88,
      -1.9,
    ],
    [
      'kitten',
      'The warmest seat in the bakery',
      'The flour on Debs’ nose solved the mystery of the tiny footprints.',
      'West Lane Bakery',
      -24.21,
      -4.92,
      0.44,
    ],
    [
      'scar',
      'Scar’s lucky star',
      '“I made you a star,” said Scar. “You’ll have to eat it before you make a wish.”',
      'Bakery path',
      -15.32, -4.88, 0.42,
    ],
    [
      'lemon',
      'Lemon’s last star',
      'Lemon polished the last star until she could see the whole village in it.',
      'Wishing Tree',
      -29.1, 25.65, 0.86,
    ],
    [
      'maples',
      'A bow for the lodge',
      'Maples tied the bow three times. The first two were too neat.',
      'Lodge porch',
      -5.62, -9.98, 0.31,
    ],
    [
      'owl',
      'Stars in Owl’s eyes',
      'Owl counted the stars twice. The two extra ones were in the reflection.',
      'Wishing Tree',
      -18.67, 26.04, -0.72,
    ],
    [
      'red',
      'Red’s first light',
      'One spark for the lantern. One more for the walk home.',
      'Lantern path',
      -8.54, 11.52, 0.61,
    ],
    [
      'dori',
      'One more push',
      '“Just one more,” Dori said, for the seventh time.',
      'Cedar swing',
      10.78, -2.41, -0.62,
    ],
  ] as const) {
    const print = part(root, x, terrainHeightAt(x, z) + 0.266, z, yaw);
    const url = './assets/memory-' + id + '.webp';
    const map = loader.load(url);
    map.colorSpace = T.SRGBColorSpace;
    print.rotation.x = -0.62;
    print.position.y -= 0.075;
    print.rotation.z = 0.135;
    box(print, m.snow, 0, -0.033, 0, 0.56, 0.495, 0.032, 0.01);
    mesh(print, new T.PlaneGeometry(0.485, 0.364), new T.MeshBasicMaterial({ map }), 0, 0, 0.019);
    puff(print, m.light, 0.223, 0.182, 0.047, 0.036);
    photos.push({ id, foundAt, title: name, caption, imageUrl: url, mesh: print });
  }
  let guiding = false,
    arrived = false,
    next = 1,
    clock = '',
    lit = 0,
    unlocked = false,
    rescued = false;
  let elapsed = 0,
    bloom = 0;
  try {
    unlocked = localStorage.getItem('nest.starflower') === 'yes';
    rescued = localStorage.getItem('nest.fawn') === 'safe';
  } catch {}
  function locate() {
    const [x, z] = path[0];
    deer.position.set(x, terrainHeightAt(x, z), z);
    deer.rotation.y = 1.72;
  }
  locate();
  function tick(dt: number, t: number, p: T.Vector3, outdoor: boolean) {
    const w = weatherAt(rangeTime());
    clock = w.clock;
    const midnight = clock.startsWith('00:');
    stranger.visible = outdoor && midnight;
    if (stranger.visible)
      stranger.position.y =
        terrainHeightAt(2.64, -9.62) + 0.078 + (reduced.matches ? 0 : 0.057 * Math.sin(2 * t));
    if (lit > 0) lit = Math.max(0, lit - dt);
    trail.visible = outdoor && lit > 0 && !guiding;
    if (trail.visible)
      lights.forEach((light, i) => {
        const age = 60 - lit - i * 0.28;
        light.visible = age >= 0 && p.z < light.position.z + 4;
        light.position.y =
          terrainHeightAt(light.position.x, light.position.z) +
          1.01 * (reduced.matches ? 1 : T.MathUtils.smoothstep(age, 0, 0.48));
      });
    const visiting = w.phase >= 23 / 24 || midnight || lit > 0;
    const nearHollow = p.distanceToSquared(drift.position) < 14 ** 2;
    if (
      !visiting &&
      ((arrived && !nearHollow) || (guiding && deer.position.distanceToSquared(p) > 32 ** 2))
    ) {
      arrived = guiding = false;
      next = 1;
      locate();
    }
    deer.visible = outdoor && (visiting || guiding);
    let moving = false;
    const q = deer.position;
    if (deer.visible && !arrived) {
      const d = p.distanceTo(q);
      if (!guiding && d < 5.4) {
        guiding = true;
        lit = 0;
        toast('The white deer looks back at you.');
      }
      if (guiding) {
        const [x, z] = path[next],
          dx = x - q.x,
          dz = z - q.z,
          r = Math.hypot(dx, dz);
        moving = d < 6.6;
        const angle = moving ? Math.atan2(dx, dz) : Math.atan2(p.x - q.x, p.z - q.z);
        deer.rotation.y +=
          Math.atan2(Math.sin(angle - deer.rotation.y), Math.cos(angle - deer.rotation.y)) *
          Math.min(1, dt * 6);
        if (moving) {
          const advance = Math.min(1, (dt * 2.19) / Math.max(0.001, r));
          q.x += dx * advance;
          q.z += dz * advance;
          q.y = terrainHeightAt(q.x, q.z);
          if (r < 0.19 && ++next === path.length) {
            arrived = true;
            elapsed = rescued ? 2.5 : 0;
            if (!rescued) toast('A little head pokes out of the snowdrift.');
          }
        }
      }
    }
    const active = outdoor && arrived;
    drift.visible = active && (!rescued || elapsed < 0.84);
    calf.deer.visible = active;
    if (active) {
      deer.rotation.y +=
        Math.atan2(Math.sin(0.699 - deer.rotation.y), Math.cos(0.699 - deer.rotation.y)) *
        Math.min(1, dt * 5);
      if (rescued) elapsed += dt;
      const free = rescued ? T.MathUtils.smoothstep(elapsed, 0, 0.84) : 0;
      slope.scale.y = 1 - free * 0.95;
      const walk = rescued ? T.MathUtils.smoothstep(elapsed, 0.72, 2.1) : 0;
      const x = drift.position.x - 0.69 * walk,
        z = drift.position.z - 0.826 * walk;
      calf.deer.position.set(
        x,
        terrainHeightAt(x, z) +
          (reduced.matches ? 0 : 0.096 * Math.abs(Math.sin(walk * Math.PI * 2))),
        z,
      );
      calf.deer.rotation.y = Math.PI + 0.699;
      calf.gait(t, walk > 0 && walk < 1, walk * -0.14);
    }
    const nuzzle = active && rescued ? T.MathUtils.smoothstep(elapsed, 1.33, 2.25) : 0;
    gait(t, moving, nuzzle * (0.65 + 0.062 * Math.sin(t * 2)));
    if (unlocked) bloom = Math.min(2.4, bloom + dt);
    flowers(outdoor && unlocked, bloom, t, p, reduced.matches);
    photos.forEach((photo) => {
      photo.mesh.visible = outdoor && !collected(photo.id);
    });
  }
  function action(p: T.Vector3) {
    if (stranger.visible && stranger.position.distanceTo(p) < 2.52 && !lit && !guiding) {
      return {
        label: 'Ask the lamplighter for directions',
        run() {
          lit = 60;
          audio.cue('lantern');
          toast('“Follow the lights south. She’s by the lookout.”');
        },
      };
    }
    if (drift.visible && !rescued && drift.position.distanceTo(p) < 2.91) {
      return {
        label: 'Dig the fawn out',
        run() {
          help(drift.position, () => {
            if (rescued || !arrived) return;
            rescued = unlocked = true;
            elapsed = bloom = 0;
            audio.cue('wishCrown');
            burst(drift.position.x, drift.position.y + 0.51, drift.position.z, 23);
            try {
              localStorage.setItem('nest.starflower', 'yes');
              localStorage.setItem('nest.fawn', 'safe');
            } catch {}
          });
        },
      };
    }
    const photo = photos.find((f) => f.mesh.visible && f.mesh.position.distanceTo(p) < 1.24);
    if (photo)
      return {
        label: 'Look at photograph',
        run() {
          open(photo);
        },
      };
  }
  return {
    tick,
    action,
    pick(ray: T.Raycaster, player: T.Vector3) {
      return photos.find(
        (photo) =>
          photo.mesh.visible &&
          photo.mesh.position.distanceToSquared(player) < 5 ** 2 &&
          ray.intersectObject(photo.mesh, true).length > 0,
      );
    },
    get reunion() {
      return calf.deer.visible && rescued ? deer.position : undefined;
    },
    get status() {
      return {
        clock,
        visitor: stranger.visible,
        lit,
        deer: deer.visible ? deer.position.toArray() : null,
        guiding,
        arrived,
        unlocked,
        rescued,
        fawn: calf.deer.visible ? calf.deer.position.toArray() : null,
        bloom,
      };
    },
  };
}
