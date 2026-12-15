import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
const N = app.run('NLP');

test('amounts in Vietnamese shorthand', () => {
  assert.equal(N.amount('60k'), 60000);
  assert.equal(N.amount('20 triệu'), 20e6);
  assert.equal(N.amount('2tr'), 2e6);
});
test('everyday debt from the demo script', () => {
  const t = 'Hôm nay mua cafe cho Linh 60k, cuối tháng Linh trả';
  assert.equal(N.intent(t), 'informal');
  const r = N.parseInformal(t);
  assert.equal(r.person, 'Linh'); assert.equal(r.amount, 60000); assert.equal(r.dir, 'in');
});
test('bank loan from the demo script', () => {
  const t = 'T vay Home Credit 20 triệu, mỗi tháng trả 2 triệu vào ngày 15';
  assert.equal(N.intent(t), 'loan');
  const l = N.parseLoan(t);
  assert.equal(l.provider, 'Home Credit'); assert.equal(l.monthly, 2e6); assert.equal(l.balance, 20e6); assert.equal(l.payDay, 15);
});
test('unrelated text is unknown (goes to the AI fallback when signed in)', () => {
  assert.equal(N.intent('xyz abc'), 'unknown');
});
test('credit card at a bank is a card, not a bank loan (regression)', () => {
  const l = N.parseLoan('thẻ tín dụng TPBank còn nợ 12 triệu');
  assert.equal(l.provider, 'TPBank'); assert.equal(l.kind, 'card'); assert.equal(l.balance, 12e6);
  assert.equal(N.parseLoan('Vay TPBank 50 triệu').kind, 'bank');
});
