import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { loadApp } from './load.mjs';
const app = loadApp();
const id = name => app.run(`Lenders.find(${JSON.stringify(name)})?.id ?? null`);
const vis = rec => JSON.parse(JSON.stringify(app.run(`(() => { const v = Lenders.visual(${JSON.stringify(rec)}); return { type: v.type, id: v.entry?.id, product: v.product?.id }; })()`)));
test('every registry logo exists on disk', () => {
  for (const e of app.run('Lenders.LIST')) assert.ok(existsSync(e.src), e.src);
});
test('name variations, case, accents and abbreviations resolve to the same lender', () => {
  for (const n of ['Techcombank', 'TECHCOMBANK', 'techcom bank', 'TCB', 'Ngân hàng Kỹ Thương', 'Techcombank Spark']) assert.equal(id(n), 'techcombank', n);
  for (const n of ['Vietcombank', 'VCB', 'Ngân hàng Ngoại thương', 'vietcom']) assert.equal(id(n), 'vietcombank', n);
  for (const n of ['ACB', 'acb bank', 'Ngân hàng Á Châu']) assert.equal(id(n), 'acb', n);
  for (const n of ['FE Credit', 'FECredit', 'fe credit vay tieu dung']) assert.equal(id(n), 'fe-credit', n);
  for (const n of ['MoMo', 'Ví MoMo', 'momo trả sau']) assert.equal(id(n), 'momo', n);
  assert.equal(id('BIDV'), 'bidv'); assert.equal(id('TPBank'), 'tpbank'); assert.equal(id('VietinBank'), 'vietinbank');
});
test('unknown lenders and look-alike words do not match', () => {
  for (const n of ['SaoMai Bank', 'Lotus Bank', 'Coffee shop', 'Mr Feng', '', null]) assert.equal(id(n), null, String(n));
});
test('asset selection: bank logo, identified card, provider logo, contact initials, neutral icon', () => {
  assert.deepEqual(vis({ provider: 'Vietcombank', kind: 'bank' }), { type: 'logo', id: 'vietcombank' });
  assert.deepEqual(vis({ provider: 'Techcombank', kind: 'card', label: 'Thẻ Spark' }), { type: 'card', product: 'tcb-spark' });
  assert.deepEqual(vis({ provider: 'ACB', kind: 'card', label: 'ACB Visa Gold' }), { type: 'card', product: 'acb-visa-gold' });
  assert.deepEqual(vis({ provider: 'ACB', kind: 'card', productId: 'acb-visa-platinum' }), { type: 'card', product: 'acb-visa-platinum' });
  assert.deepEqual(vis({ provider: 'ACB', kind: 'card', label: 'Credit card' }), { type: 'logo', id: 'acb' }, 'card not identified → bank logo, never a guessed product');
  assert.deepEqual(vis({ provider: 'TPBank', kind: 'card', label: 'Spark' }), { type: 'logo', id: 'tpbank' }, 'a product of another bank is not borrowed');
  assert.deepEqual(vis({ provider: 'FE Credit', kind: 'consumer' }), { type: 'logo', id: 'fe-credit' });
  assert.deepEqual(vis({ person: 'Mẹ', amount: 1 }), { type: 'avatar' });
  assert.deepEqual(vis({ provider: 'Hung pawn shop', kind: 'consumer' }), { type: 'unknown' });
});
test('markup: logo with a hidden fallback icon; unknown shows the neutral icon', () => {
  const h = app.run(`Lenders.html({ provider: 'BIDV', kind: 'bank' })`);
  assert.match(h, /<img class="ld-img" src="assets\/lenders\/bidv.png" alt="BIDV" width="40" height="40"/); assert.match(h, /ld-fb/);
  assert.match(app.run(`Lenders.html({ provider: 'Unknown Ltd' })`), /ld-none/);
});
