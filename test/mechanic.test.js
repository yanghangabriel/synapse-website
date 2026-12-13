import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { actions, sample, states } from '../src/mechanic/sequence.js';
import { buildScene, gate, radius, travel } from '../src/mechanic/scene.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} != ${b}`);
const bytes = readFileSync(new URL('../public/mechanic/prison.bin', import.meta.url));
const mesh = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const scene = buildScene(mesh);

test('the guided route is continuous and requires both forms before pushing', () => {
  let key = 'normal';
  for (const next of ['shrunk', 'boulder', 'grown', 'portal', 'complete']) {
    assert.equal(actions[key][0], next);
    const finish = sample(key, 1);
    if (next !== 'complete') {
      const start = sample(next, 0);
      finish.pose.forEach((v, i) => close(v, start.pose[i]));
      close(finish.travel, start.travel);
      close(finish.energy, start.energy);
    }
    key = next;
  }
  assert.equal(states.boulder[0], 'Grow');
  assert.equal(states.grown[0], 'Push boulder');
  assert.equal(states.portal[0], 'Enter portal');
  assert.equal(actions.restore[0], 'normal');
  assert.deepEqual(sample('restore', 1).pose, sample('normal', 0).pose);
});

test('the camera shrinks to a fifth, stays under the arch, and grows in open space', () => {
  const standing = sample('normal', 0).pose;
  const low = sample('normal', 1).pose;
  close(low[1], standing[1] * 0.2);
  close(low[5], 50);
  close(standing[5], 75);
  for (let i = 0; i <= 1000; i++) {
    const [x, y, z] = sample('shrunk', i / 1000).pose;
    if (z >= 3.1 && z <= 5.65) {
      assert.ok(Math.abs(x) < 0.44);
      assert.ok(y > 0.1 && y < 0.58);
    }
    const growth = sample('boulder', i / 1000).pose;
    assert.ok(growth[2] > 5.9);
    assert.ok(growth[1] <= standing[1] + 0.00001);
  }
});

test('rolling angle, floor contact, gate clearance and activation order', () => {
  const { vertices, roll } = scene;
  const local = [];
  assert.ok(vertices.every(Number.isFinite));
  for (let i = 0; i < vertices.length; i += 12) {
    if (vertices[i + 9] === 2) local.push(vertices.subarray(i, i + 3));
  }
  assert.equal(local.length, 504);
  let last = 0;
  for (let i = 0; i <= 500; i++) {
    const { travel: t, energy, pose } = sample('grown', i / 500);
    assert.ok(t >= last);
    last = t;
    if (energy > 0) close(t, 1);
    const {
      center,
      rotation: [x, z, s, c],
    } = roll(t);
    close(Math.atan2(s, c), (Math.hypot(...travel) * t) / radius);
    const lowest = Math.min(...local.map(([u, v, w]) => center[1] + v * c - s * (x * u + z * w)));
    close(lowest, 0);
    assert.ok(Math.hypot(pose[0] - center[0], pose[2] - center[2]) > radius + 0.2);
  }
  assert.ok(roll(1).center[0] + radius < gate[0] - 1.24);
  assert.ok(sample('portal', 1).pose[2] > gate[2]);
});
