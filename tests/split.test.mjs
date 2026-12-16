import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
const C = spec => JSON.parse(JSON.stringify(app.run(`Split.compute(${JSON.stringify(spec)})`)));
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

test('equal split of 600k between 3, rounded to 1,000 ₫, adds up', () => {
  const r = C({ total: 600000, payers: [{ id: 'me' }], parts: [{ id: 'me' }, { id: 'an' }, { id: 'mai' }] });
  assert.ok(r.ok); assert.deepEqual(r.shares, { me: 200000, an: 200000, mai: 200000 }); assert.equal(r.payer, 'me');
});
test('uneven total: leftover goes 1,000 ₫ at a time, still exact', () => {
  const r = C({ total: 100000, payers: [{ id: 'me' }], parts: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
  assert.ok(r.ok); assert.equal(sum(r.shares), 100000); assert.deepEqual(Object.values(r.shares).sort(), [33000, 33000, 34000]);
});
test('one person takes multiple shares; exact + percent + shares together', () => {
  const r = C({ total: 1000000, payers: [{ id: 'me' }], parts: [{ id: 'mai', mode: 'shares', value: 2 }, { id: 'an', mode: 'equal' }, { id: 'me', mode: 'equal' }] });
  assert.deepEqual(r.shares, { mai: 500000, an: 250000, me: 250000 });
  const m = C({ total: 1000000, payers: [{ id: 'me' }], parts: [{ id: 'a', mode: 'exact', value: 100000 }, { id: 'b', mode: 'percent', value: 50 }, { id: 'c', mode: 'shares', value: 1 }, { id: 'c', mode: 'shares', value: 1 }, { id: 'd' }] });
  assert.ok(m.ok); assert.equal(m.shares.a, 100000); assert.equal(m.shares.b, 500000); assert.equal(sum(m.shares), 1000000);
  assert.ok(m.shares.c > m.shares.d, 'duplicate entries add up (2 shares vs 1)');
});
test('several payers with and without amounts', () => {
  const r = C({ total: 900000, payers: [{ id: 'me', amount: 500000 }, { id: 'an' }], parts: [{ id: 'me' }, { id: 'an' }, { id: 'mai' }] });
  assert.ok(r.ok); assert.deepEqual(r.payers, { me: 500000, an: 400000 }); assert.equal(r.payer, 'me');
  assert.ok(!C({ total: 900000, payers: [{ id: 'me', amount: 500000 }, { id: 'an', amount: 300000 }], parts: [{ id: 'me' }] }).ok, 'payers must cover the total');
});
test('problems are reported, never papered over', () => {
  const codes = spec => C(spec).problems.map(p => p.code);
  assert.deepEqual(codes({ total: 0, parts: [] }), ['no_total']);
  assert.ok(codes({ total: 500000, payers: [{ id: 'me' }], parts: [{ id: 'a', mode: 'exact', value: 300000 }, { id: 'b', mode: 'exact', value: 300000 }] }).includes('over'));
  assert.ok(codes({ total: 500000, payers: [{ id: 'me' }], parts: [{ id: 'a', mode: 'exact', value: 200000 }] }).includes('under'));
  assert.ok(codes({ total: 500000, payers: [], parts: [{ id: 'a' }] }).includes('no_payer'));
});
