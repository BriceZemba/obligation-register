import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/lib/pool.js';

test('pool runs every task, keeps the order, and never runs more than `size` at once', async () => {
  let running = 0;
  let most = 0;
  const tasks = [30, 5, 20, 1, 10, 2].map((ms, i) => async () => {
    running++;
    most = Math.max(most, running);
    await new Promise((r) => setTimeout(r, ms));
    running--;
    return i;
  });
  assert.deepEqual(await pool(tasks, 2), [0, 1, 2, 3, 4, 5]);
  assert.ok(most <= 2);
});

test('pool does not start tasks after the deadline and marks them skipped', async () => {
  let clock = 0;
  const now = () => clock;
  const tasks = [0, 1, 2, 3].map((i) => async () => {
    clock += 10; // each task takes 10 "ms" of the fake clock
    return i;
  });
  const out = await pool(tasks, 1, { deadline: 20, skipped: 'skipped', now });
  assert.deepEqual(out, [0, 1, 'skipped', 'skipped']);
});
