import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();

test('netting settles everyone with the fewest transfers', () => {
  const t = app.run("netTransfers({ a: 100000, b: -80000, c: -20000 })");
  assert.equal(t.length, 2);
  assert.equal(t.reduce((s, x) => s + x.amount, 0), 100000);
});
test('group balances sum to zero', () => {
  const sums = app.run("S.groups.map(g => Object.values(groupBalances(g).bal).reduce((a, b) => a + b, 0))");
  for (const s of sums) assert.ok(Math.abs(s) < 1);
});
test('ids are globally unique UUID-based', () => {
  const ids = app.run("Array.from({ length: 2000 }, () => uid('msg'))");
  assert.equal(new Set(ids).size, ids.length);
  assert.match(ids[0], /^msg_[0-9a-f-]{36}$/);
});
