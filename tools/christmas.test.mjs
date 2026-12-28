import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  seams,
  outer,
  decorSpots,
  decorError,
  editPiece,
  itemHeight,
  planError,
  exteriorTargets,
  validExterior,
  exteriorOf,
} from '../server/plan.mjs';

const plan = { tiles: 'n'.repeat(49) };
plan.edges = seams
  .map((e) => (e.i === 52 ? 'd' : e.i === 2 ? 'p' : e.i === 26 || outer(plan, e) ? 'w' : '.'))
  .join('');
const piece = (kind, { x, z, yaw }) => ({ kind, x, z, yaw });
const at = (kind, room = [], i = 0) => piece(kind, decorSpots(plan, room, kind)[i]);

test('trim runs over windows, hangings use solid walls and cannot share a hook', () => {
  const lights = decorSpots(plan, [], 'fairy_lights');
  const hooks = decorSpots(plan, [], 'wreath');
  assert.equal(lights.length, hooks.length + 1);
  assert(hooks.some((s) => s.z > 0 && s.z < 5));
  assert(!lights.some((s) => s.x === 0 && s.z > 5));
  const wreath = at('wreath');
  const room = [wreath, piece('garland', wreath), piece('fairy_lights', lights[2])];
  assert.equal(planError(plan, room), '');
  assert.match(planError(plan, [...room, piece('stockings', wreath)]), /wall/);
  assert.match(planError(plan, [piece('wreath', lights[2])]), /wall/);
  assert.match(planError(plan, [{ ...wreath, yaw: Math.PI }]), /wall/);
  assert.match(planError({ ...plan, edges: '.' + plan.edges.slice(1) }, room), /wall/);
  assert.match(
    planError(plan, [wreath, { kind: 'bookcase', x: wreath.x, z: -4.9, yaw: 0 }]),
    /wall/,
  );
});
test('both faces of a partition are available and turn toward the room', () => {
  const edge = seams[26];
  const hooks = decorSpots(plan, [], 'stockings').filter(
    (s) => s.x === edge.x && Math.abs(s.z - edge.z) < 0.2,
  );
  assert.equal(hooks.length, 2);
  assert.equal(Math.cos(hooks[0].yaw - hooks[1].yaw), -1);
  assert.equal(
    planError(
      plan,
      hooks.map((s) => piece('stockings', s)),
    ),
    '',
  );
});
test('tabletop keepsakes follow the support through rotation and group recycling', () => {
  for (const kind of ['bookcase', 'table', 'dining', 'fireplace', 'wall_shelf']) {
    const base = kind === 'wall_shelf' ? at(kind) : { kind, x: 0, z: 0, yaw: Math.PI / 6 };
    const one = at('mini_tree', [base]);
    const two = at('snow_globe', [base, one]);
    const room = [one, base, two];
    assert.equal(planError(plan, room), '');
    assert(itemHeight(plan, room, one) > 0.65);
    assert.match(planError(plan, [...room, one]), /free spot/);
    assert.match(planError(plan, [one]), /free spot/);
    const next =
      kind === 'wall_shelf'
        ? piece(
            kind,
            decorSpots(plan, room, kind).find((s) => s.yaw === Math.PI / 2),
          )
        : { ...base, x: 1, yaw: Math.PI / 2 };
    const moved = editPiece(room, 1, next);
    assert.equal(planError(plan, moved), '');
    assert.deepEqual(moved[0], at('mini_tree', [next]));
    assert.deepEqual(editPiece(moved, 1), []);
    assert.equal(room[1], base);
  }
});
test('the original cabins still support the built-in mantel and side walls', () => {
  const mint = piece('cocoa', decorSpots(undefined, [], 'cocoa')[0]);
  const shelf = piece('wall_shelf', decorSpots(undefined, [], 'wall_shelf')[0]);
  const globe = piece('snow_globe', decorSpots(undefined, [shelf], 'snow_globe')[0]);
  assert.equal(decorError(undefined, [mint, shelf, globe]), '');
  assert.equal(itemHeight(undefined, [], mint), 1.355);
  assert.match(decorError(undefined, [globe]), /free spot/);
});

test('exterior decorations detect roofs, outer windows, doors and validate palettes', () => {
  assert.deepEqual(exteriorTargets(plan), { lights: true, garlands: 1, wreath: true });
  assert.deepEqual(exteriorTargets(undefined), { lights: true, garlands: 6, wreath: true });

  const openDeck = {
    tiles: 'f'.repeat(49),
    edges: seams.map((e) => (e.i === 26 ? 'p' : '.')).join(''),
  };
  assert.deepEqual(exteriorTargets(openDeck), { lights: false, garlands: 0, wreath: false });

  assert.deepEqual(exteriorOf({ layout: plan }), {
    lights: false,
    garlands: false,
    wreath: false,
    style: 'classic',
  });
  assert.deepEqual(exteriorOf({}), {
    lights: false,
    garlands: false,
    wreath: true,
    style: 'classic',
  });

  const frost = { lights: true, garlands: true, wreath: false, style: 'frost' };
  assert.equal(validExterior(frost), true);
  assert.deepEqual(exteriorOf({ layout: plan, exterior: frost }), frost);
  assert.equal(validExterior({ lights: true, garlands: false, wreath: true, style: 'gold' }), true);
  assert.equal(validExterior({ lights: true, garlands: false, wreath: true, style: 'neon' }), false);
  assert.equal(validExterior({ lights: 1, garlands: false, wreath: true, style: 'classic' }), false);
  assert.equal(
    validExterior({ lights: true, garlands: false, wreath: true, style: 'classic', extra: true }),
    false,
  );
  assert.equal(validExterior(null), false);
  assert.equal(validExterior([]), false);
});
