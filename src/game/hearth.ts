import * as T from 'three';
import { bake, part, puff, type Palette } from '../world/timber';
import type { buildLodge } from '../world/lodge';
import type { AudioModule } from '../world/types';
import type { BuilderHandle } from './builder';
import type { Actor } from './cast';

type Dish = 'cookies' | 'chocolate';
type Rest = { x: number; y: number; z: number; yaw: number; kind: string; node?: T.Object3D };
type Action = { label: string; run: () => void; alt?: { label: string; run: () => void } };

export function recline(a: Actor, t: number) {
  a.model.rotation.x = -Math.PI / 2;
  a.model.position.y = 0.263 + 0.012 * Math.sin(t * 2.6);
  a.pose.tilt('Head', 0.18, 0.14);
  a.pose.tilt('ArmR', 0, 0, -0.13);
  a.pose.tilt('ArmL', 0, 0, 0.13);
}

export function hearth(
  root: T.Group,
  m: Palette,
  lodge: Awaited<ReturnType<typeof buildLodge>>,
  builder: BuilderHandle,
  audio: AudioModule,
  toast: (text: string) => void,
  reduced: MediaQueryList,
) {
  const { attic } = lodge.workshop;
  const quilt = part(root);
  const cloth = new T.PlaneGeometry(1.45, 1, 60, 50);
  const pos = cloth.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getY(i) - 0.5;
    const y =
      0.077 +
      0.431 * Math.exp(-((x / 0.555) ** 6)) +
      0.012 * Math.cos(26 * x) +
      0.016 * Math.cos(8 * z);
    pos.setXYZ(i, x, y, z);
    const edge = Math.abs(x) > 0.599 || z < -0.919;
    const stripe = Math.abs(Math.sin(x * 13)) < 0.29 || Math.abs(Math.sin(z * 12)) < 0.25;
    colors.push(...new T.Color(edge ? '#fff4d2' : stripe ? '#bd4343' : '#268271').toArray());
  }
  cloth.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  cloth.computeVertexNormals();
  quilt.add(
    new T.Mesh(cloth, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })),
  );
  const covers = new WeakMap<Actor, T.Group>();
  function showCover(actor: Actor, visible: boolean) {
    let blanket = covers.get(actor);
    if (!blanket && visible) {
      blanket = quilt.clone();
      actor.root.add(blanket);
      blanket.position.set(0, 0, 0.98);
      blanket.rotation.set(0, 0, 0);
      blanket.scale.set(1, Math.max(0.8, actor.scale / 1.59), 0.97 + actor.scale * 0.174);
      covers.set(actor, blanket);
    }
    if (blanket) blanket.visible = visible;
  }
  const plate = part(root);
  puff(plate, m.snow, 0, 0, 0, 0.231, 0.027, 0.231);
  for (let i = 0; i < 3; i++) {
    const x = 0.107 * Math.sin(i * 2.09),
      z = 0.107 * Math.cos(i * 2.09);
    puff(plate, m.cedar, x, 0.047, z, 0.087, 0.033, 0.087);
    for (let j = 0; j < 3; j++)
      puff(plate, m.trim, x + 0.034 * Math.sin(j * 2), 0.078, z + 0.04 * Math.cos(j * 2), 0.014);
  }
  bake(plate);
  quilt.visible = plate.visible = false;
  let seat: Rest | undefined,
    back = new T.Vector3(),
    home: ReturnType<typeof builder.nearbyUse>;
  let covered = false,
    extent = 0,
    recipe: Dish | undefined,
    carried: Dish | undefined,
    elapsed = 0;
  const stage = () =>
    !recipe
      ? 'empty'
      : elapsed < (recipe === 'cookies' ? 5 : 3)
        ? 'heating'
        : elapsed < (recipe === 'cookies' ? 12 : 9)
          ? 'ready'
          : 'burnt';
  const dish = (r: Dish) => (r === 'cookies' ? 'cookies' : 'hot chocolate');
  function start(r: Dish) {
    recipe = r;
    elapsed = 0;
    audio.cue('craft');
    toast(
      r === 'cookies'
        ? 'Cookies in! Take them out when the bell rings.'
        : 'Heating the milk. Listen for the bell.',
    );
  }
  function leave(a: Actor) {
    if (!seat) return;
    if (seat.node) seat.node.rotation.x = 0;
    seat = home = undefined;
    covered = false;
    extent = 0;
    quilt.visible = false;
    a.play('Idle', 1, 0.18);
    a.step(0, back.x, back.z, a.root.rotation.y, 0, true, back.y);
  }
  function action(a: Actor, inside: boolean): Action | { label: string; waiting: true } | undefined {
    const p = a.root.position,
      near = (x: number, z: number, r: number) => Math.hypot(p.x - x, p.z - z) < r;
    if (seat) {
      if (seat.kind === 'bed' && !covered)
        return {
          label: 'Pull up blanket',
          run() {
            covered = true;
            audio.cue('sit');
          },
        };
      return { label: 'Get up', run: () => leave(a) };
    }
    function rest(target: Rest, item?: typeof home) {
      return {
        label: target.kind === 'bed' ? 'Lie down' : 'Rock in chair',
        run() {
          seat = target;
          home = item;
          back = p.clone();
          audio.cue('sit');
          if (seat.node) seat.node.rotation.reorder('YXZ');
        },
      };
    }
    if (!inside && builder.room) {
      const item = builder.nearbyUse(p);
      if (item && (item.kind === 'bed' || item.kind === 'armchair')) return rest(item, item);
    }
    if (!inside) return;
    if (!a.upstairs) {
      if (near(-6.58, -16.96, 1.98))
        return rest({
          kind: 'armchair',
          x: -6.58,
          y: 0.94,
          z: -16.96,
          yaw: 1.95,
          node: lodge.rocker,
        });
      return;
    }
    if (near(-4.28, -20.24, 1.53) && !attic.open)
      return {
        label: 'Pull the red book',
        run() {
          attic.reveal();
          audio.cue('doorbell');
          toast('A bedroom behind the shelves!');
        },
      };
    if (attic.open && p.z < -20.6 && near(-6.55, -21.94, 1.97))
      return rest({ kind: 'bed', x: -6.55, y: 4.325, z: -21.94, yaw: 0 });
    if (p.x > 1.13 && near(2, -22.8, 1.92))
      return {
        label: attic.pantry ? 'Close cupboard' : 'Open cupboard',
        run() {
          attic.toggle();
          audio.cue('woodStep');
          if (attic.pantry) toast('Cocoa, sugar and a recipe tucked inside. Try the stove.');
        },
      };
    if (!near(0.18, -22.66, 1.95)) return;
    if (carried) return snack();
    if (!recipe)
      return {
        label: 'Bake cookies',
        run: () => start('cookies'),
        alt: { label: 'Make cocoa', run: () => start('chocolate') },
      };
    if (stage() === 'heating')
      return {
        label:
          (recipe === 'cookies' ? 'Baking' : 'Heating') +
          ' · ' +
          Math.ceil((recipe === 'cookies' ? 5 : 3) - elapsed) +
          's',
        waiting: true,
      };
    if (stage() === 'burnt')
      return {
        label: 'Clear burnt ' + dish(recipe),
        run() {
          recipe = undefined;
          audio.cue('woodStep');
        },
      };
    return {
      label: 'Take ' + dish(recipe),
      run() {
        carried = recipe;
        recipe = undefined;
        audio.cue('cup');
        toast('Find a friend to serve, or enjoy it here.');
      },
    };
  }
  function snack(): Action | undefined {
    if (!carried) return;
    return {
      label: carried === 'cookies' ? 'Eat cookies' : 'Drink chocolate',
      run() {
        carried = undefined;
        audio.cue('cup');
      },
    };
  }
  function tick(dt: number, time: number, a: Actor, free: boolean) {
    const previous = stage();
    if (recipe) elapsed += dt;
    if (stage() !== previous) {
      const ready = stage() === 'ready';
      audio.cue(ready ? 'bell' : 'bonk');
      toast(ready ? 'Ready! Take it off the heat.' : 'Burnt! Clear the stove to try again.');
    }
    attic.cook(recipe ?? '', stage(), time);
    plate.visible = free && carried === 'cookies';
    if (plate.visible) {
      a.pose.reach(1, a.pose.point(0.29, 0.92, 0.41), 1);
      plate.position.copy(a.pose.arms ? a.pose.palm(1) : a.pose.point(0.25, 0.67, 0.41));
      plate.position.y += 0.044;
    }
  }
  function pose(dt: number, t: number, a: Actor) {
    if (!seat) return 'idle';
    const bed = seat.kind === 'bed';
    a.play(bed ? 'Idle' : 'Sit', 1, 0.15);
    a.step(dt, seat.x, seat.z, seat.yaw, 0, true, seat.y);
    if (bed) {
      recline(a, t);
      extent = reduced.matches ? 1 : T.MathUtils.damp(extent, 1, 6, dt);
      quilt.visible = covered;
      quilt.rotation.y = seat.yaw;
      quilt.position.copy(a.pose.point(0, 0, 0.98));
      quilt.scale.set(1, Math.max(0.8, a.scale / 1.59), extent * (0.97 + a.scale * 0.174));
      return covered ? 'blanket' : 'bed';
    }
    const angle = reduced.matches ? 0 : Math.sin(t * 2.75) * 0.132;
    a.model.rotation.x = angle;
    if (seat.node) seat.node.rotation.x = angle;
    return 'rock';
  }
  return {
    action,
    pose,
    leave,
    tick,
    showCover,
    get resting() {
      return seat?.kind;
    },
    get invalid() {
      return home && builder.getRecord(home.record.id) !== home.record;
    },
    get carrying() {
      return carried;
    },
    snack,
    takeCocoa() {
      if (!carried) carried = 'chocolate';
    },
    takeCookies() {
      if (!carried) carried = 'cookies';
    },
    serve() {
      carried = undefined;
      audio.cue('cup');
    },
    get status() {
      return {
        seat: seat?.kind,
        covered,
        recipe,
        stage: stage(),
        carried,
        passage: attic.passable,
        pantry: attic.pantry,
      };
    },
  };
}
