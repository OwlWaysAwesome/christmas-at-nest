import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { skate, bounce } from '../src/game/skating.ts';
import { powderField } from '../src/world/powder.ts';

function snowfield(width) {
  const group = new T.Group();
  group.position.x = 112;
  const positions = [],
    faces = [];
  for (let z = 0; z < 2; z++)
    for (let x = 0; x <= width; x++) {
      positions.push(x - 112, 0, z);
      if (z === 0 && x < width) {
        const b = x + width + 1;
        faces.push(x, b, x + 1, x + 1, b, b + 1);
      }
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((width + 1) * 4), 2));
  geometry.setAttribute(
    'spill',
    new T.Float32BufferAttribute(new Float32Array((width + 1) * 2), 1),
  );
  geometry.setIndex(faces);
  const powder = powderField(group, [new T.Mesh(geometry)], 1, width, 1, width + 1);
  const patch = group.getObjectByName('Soft snow');
  const height = () =>
    Math.min(...patch.geometry.attributes.position.array.filter((_, i) => i % 3 === 1));
  return { powder, geometry, faces, patch, height };
}

test('An impression straddling two terrain cells fills in and restores the exact source triangles', () => {
  const { powder, geometry, faces, patch, height } = snowfield(2);
  powder.dent(1, 0.5, 0, 0.15, 0.22, 0.12);
  powder.update(0.01);
  assert.equal(powder.count, 2);
  assert.ok(patch.visible && height() < -0.11);
  assert.ok(geometry.index.array.every((i) => i === 0));
  powder.update(10);
  assert.ok(height() > -0.05 && height() < 0);
  powder.update(17);
  assert.equal(powder.count, 0);
  assert.equal(patch.visible, false);
  assert.deepEqual([...geometry.index.array], faces);
});

test('Long trails recycle the detail pool without leaving holes', () => {
  const { powder, geometry, faces } = snowfield(121);
  for (let i = 0; i < 121; i++) {
    powder.stamp(i + 0.5, 0.5, 0);
    powder.update(0.05);
  }
  assert.ok(powder.count < 121);
  powder.clear();
  assert.deepEqual([...geometry.index.array], faces);
});

test('Skating carries speed across a turn, then coasts to rest at the same rate across frame rates', () => {
  const glide = (fps) => {
    const v = new T.Vector2(5, 0);
    for (let i = 0; i < fps / 2; i++) skate(v, new T.Vector2(0, 1), 5, 1 / fps);
    assert.ok(v.x > 2 && v.y > 3);
    for (let i = 0; i < fps * 9; i++) skate(v, new T.Vector2(), 5, 1 / fps);
    assert.ok(v.length() < 0.03);
    return v;
  };
  assert.ok(glide(30).distanceTo(glide(120)) < 1e-6);
});

test('Ice collisions reflect the normal component once and preserve sideways motion', () => {
  const v = new T.Vector2(-4, 2);
  assert.equal(bounce(v, 3, 0), 4);
  assert.ok(v.x > 0 && v.x < 4);
  assert.equal(v.y, 2);
  assert.equal(bounce(v, 3, 0), 0);
});
