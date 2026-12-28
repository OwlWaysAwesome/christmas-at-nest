import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blankPlan,
  roomLimit,
  migratePlan,
  migrateBuild,
  planError,
  entrance,
  hasFloor,
  floorAt,
  outer,
  seams,
  timber,
  furnitureFits,
  pieceFits,
} from '../server/plan.mjs';

function shape(rows, fill = 'w') {
  const { tiles } = migratePlan({ tiles: rows.join(''), edges: '.'.repeat(60) });
  const edges = seams.map((e) => (outer({ tiles }, e) ? fill : '.')).join('');
  return { tiles, edges };
}
function place(plan, index, type) {
  return { ...plan, edges: plan.edges.slice(0, index) + type + plan.edges.slice(index + 1) };
}

test('test the floor outline, openings and porch direction', () => {
  const l = shape(['.....', '.nn..', '.nn..', '.nnnn', '.....']);
  assert.match(planError(l), /door/);
  const h = place(l, 94, 'd');
  assert.equal(planError(h), '');
  assert.equal(entrance(h).yaw, Math.PI / 2);
  assert.equal(floorAt(h, 2.36, 1.25), true);
  assert.equal(floorAt(h, 2.36, 0), false);
  assert.equal(hasFloor(h, -1), false);
  assert.equal(planError(place(l, 94, 'p')), 'Add a door to an outside wall');
  assert.equal(planError(place(h, 0, 'w')), 'Place walls beside a floor');
});
test('room divisions and furniture agree with the walkable walls', () => {
  const full = shape(Array(5).fill('nnnnn'));
  let p = place(full, 45, 'd');
  assert.equal(planError(p), '');
  assert.equal(timber(p), 7);
  for (let j = 15; j < 20; j++) p = place(p, j, 'w');
  assert.match(planError(p), /sealed room/);
  assert.equal(planError(place(p, 17, 'd')), '');
  assert.equal(furnitureFits(p, 0, 0, 0.43), true);
  assert.equal(furnitureFits(p, 0, 3.15, 0.43), false);
  assert.match(planError(place(p, 17, 'd'), [{ kind: 'stool', x: 0, z: -2.35 }]), /furniture/);
});
test('courtyard access alone does not lead outside', () => {
  const courtyard = shape(['fffff', 'fffff', 'ff.ff', 'fffff', 'fffff']);
  const closed = place(courtyard, 31, 'd');
  assert.match(planError(closed), /outside/);
  const open = place(closed, 10, 'd');
  assert.equal(planError(open), '');
  assert.equal(entrance(open).index, 10);
});
test('unfinished work can be built, isolated and malformed pieces cannot', () => {
  assert.ok(planError(null));
  assert.ok(planError(blankPlan()));
  const pad = shape(['.....', '.....', '..f..', '.....', '.....'], '.');
  assert.equal(planError(pad), '');
  assert.equal(timber(pad), 1);
  assert.ok(planError({ ...pad, tiles: 'x'.repeat(25) }));
  assert.match(planError({ ...pad, tiles: 'n' + pad.tiles.slice(1) }), /Connect/);
});

test('49 tiles and 112 shared seams, centred legacy doors, ridge and furniture', () => {
  const plan = {
    tiles: 'n'.repeat(49),
    edges: seams.map((e) => (e.i === 52 ? 'd' : e.a < 0 || e.b < 0 ? 'w' : '.')).join(''),
  };
  assert.equal(plan.edges.length, 112);
  assert.equal(
    planError(
      plan,
      Array.from({ length: 30 }, (_, j) => ({
        x: (j % 6) * 1.5 - 4.5,
        z: Math.floor(j / 6) * 1.5 - 3,
        kind: 'stool',
      })),
    ),
    '',
  );
  assert.ok(planError(plan, Array(roomLimit + 1).fill({ x: 0, z: 0, kind: 'rug' })));
  const old = {
    layout: place({ tiles: 's'.repeat(25), edges: '.'.repeat(60) }, 27, 'd'),
    room: [{ x: 1.25, z: 0, kind: 'stool' }],
  };
  const b = migrateBuild(old);
  assert.equal(b.layout.tiles[8], 's');
  assert.equal(b.layout.tiles[0], '.');
  assert.equal(entrance(b.layout).index, 45);
  assert.equal(b.room[0].x, 1.5);
  assert.equal(migrateBuild(b), b);
  assert.equal(planError(b.layout, b.room), '');
});

test('A shelf can sit against the wall, rotate clear of it, and stay clear of doors', () => {
  const plan = place(shape(Array(5).fill('nnnnn')), 45, 'd');
  const shelf = { kind: 'bookcase', x: 0, z: -3.4, yaw: 0 };
  assert.equal(pieceFits(plan, shelf), true);
  assert.equal(planError(plan, [shelf]), '');
  assert.equal(pieceFits(plan, { ...shelf, yaw: Math.PI / 2 }), false);
  assert.equal(pieceFits(plan, { ...shelf, z: 3.4 }), false);
  assert.equal(pieceFits(plan, { ...shelf, x: 3.4, z: 0, yaw: Math.PI / 2 }), true);
  const oldRug = { kind: 'rug', x: 3.2, z: 0, yaw: 0 };
  assert.equal(pieceFits(plan, oldRug), false);
  assert.equal(planError(plan, [oldRug]), '');
});
