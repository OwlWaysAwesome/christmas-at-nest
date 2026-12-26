import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blankPlan,
  planError,
  entrance,
  hasFloor,
  floorAt,
  outer,
  seams,
  timber,
  furnitureFits,
} from '../server/plan.mjs';

function shape(rows, fill = 'w') {
  const tiles = rows.join('');
  const edges = seams.map((e) => (outer({ tiles }, e) ? fill : '.')).join('');
  return { tiles, edges };
}
function place(plan, index, type) {
  return { ...plan, edges: plan.edges.slice(0, index) + type + plan.edges.slice(index + 1) };
}

test('test the floor outline, openings and porch direction', () => {
  const l = shape(['.....', '.nn..', '.nn..', '.nnnn', '.....']);
  assert.match(planError(l), /door/);
  const h = place(l, 53, 'd');
  assert.equal(planError(h), '');
  assert.equal(entrance(h).yaw, Math.PI / 2);
  assert.equal(floorAt(h, 2.36, 1.25), true);
  assert.equal(floorAt(h, 2.36, 0), false);
  assert.equal(hasFloor(h, -1), false);
  assert.equal(planError(place(l, 53, 'p')), 'Add a door to an outside wall');
  assert.equal(planError(place(h, 0, 'w')), 'Place walls beside a floor');
});
test('room divisions and furniture agree with the walkable walls', () => {
  const full = shape(Array(5).fill('nnnnn'));
  let p = place(full, 27, 'd');
  assert.equal(planError(p), '');
  assert.equal(timber(p), 8);
  for (let j = 5; j < 10; j++) p = place(p, j, 'w');
  assert.match(planError(p), /sealed room/);
  assert.equal(planError(place(p, 7, 'd')), '');
  assert.equal(furnitureFits(p, 0, 0, 0.43), true);
  assert.equal(furnitureFits(p, 0, 2.6, 0.43), false);
  assert.match(planError(place(p, 7, 'd'), [{ kind: 'stool', x: 0, z: -1.85 }]), /furniture/);
});
test('courtyard access alone does not lead outside', () => {
  const courtyard = shape(['fffff', 'fffff', 'ff.ff', 'fffff', 'fffff']);
  const closed = place(courtyard, 17, 'd');
  assert.match(planError(closed), /outside/);
  const open = place(closed, 2, 'd');
  assert.equal(planError(open), '');
  assert.equal(entrance(open).index, 2);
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
