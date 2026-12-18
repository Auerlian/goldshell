import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
const plain = v => JSON.parse(JSON.stringify(v));
const d = plain(app.run('DemoData.build()'));

test('15 records in 5 categories, 3 each, all marked demo', () => {
  const all = [...d.loans, ...d.informal];
  assert.equal(all.length, 15);
  const by = {}; for (const r of all) by[r.category] = (by[r.category] || 0) + 1;
  assert.deepEqual(by, { bank: 3, consumer: 3, family: 3, personal: 3, owed: 3 });
  for (const r of [...all, ...d.payments]) { assert.equal(r.demo, true); assert.match(r.id, /^demo_/); }
});
test('amounts match the brief', () => {
  const amt = Object.fromEntries([...d.loans.map(l => [l.provider, l.balance]), ...d.informal.map(r => [r.person, r.amount])]);
  assert.deepEqual(amt, { Vietcombank: 24e6, BIDV: 15e6, Techcombank: 8e6, 'FE Credit': 6e6, ACB: 3.5e6, MoMo: 850000, 'Mẹ': 2e6, 'Bố': 5e6, 'Chị gái': 500000, 'Thầy Minh': 1e6, 'Quang Minh': 250000, 'Ngọc': 150000, Linh: 50000, Huy: 180000, Trang: 350000 });
});
test('loan histories replay exactly to today\'s balance', () => {
  for (const l of d.loans) {
    const hist = d.payments.filter(p => p.refId === l.id).sort((a, b) => a.date.localeCompare(b.date));
    assert.equal(hist.length, l.paidCycles.length, l.provider);
    let bal = app.run(`(() => { const l = ${JSON.stringify(l)}; let b = l.balance; const h = ${JSON.stringify(hist)};
      for (let k = h.length - 1; k >= 0; k--) b = l.method === 'flat' ? b + l.monthly - l.principal * l.rate / 1200 : (b + l.monthly) / (1 + l.rate / 1200);
      for (const p of h) { const i = Engine.interestOn(l, b); b -= (l.monthly - i); } return b; })()`);
    assert.ok(Math.abs(bal - l.balance) < 1, `${l.provider}: ${bal}`);
    assert.ok(l.monthly > app.run(`Engine.interestOn(${JSON.stringify(l)}, ${l.balance})`), `${l.provider} amortises`);
  }
});
test('dates: upcoming payments, one overdue receivable, flexible arrangements', () => {
  const today = app.run('todayISO()');
  const overdueIn = d.informal.filter(r => r.dir === 'in' && r.due && r.due < today);
  assert.deepEqual(overdueIn.map(r => r.person), ['Trang']);
  assert.ok(d.informal.some(r => r.noDue && r.terms), 'a flexible, no-date arrangement');
  assert.ok(d.loans.every(l => app.run(`nextDue(${JSON.stringify(l)}).date`) >= today), 'every loan has an upcoming payment');
});
test('clear removes only demo records; restore is idempotent', () => {
  const r = plain(app.run(`(() => { const d = DemoData.build(); S.loans = d.loans.concat([{ id: 'ln_real', balance: 1e6, monthly: 1e5, rate: 10, payDay: 5, paidCycles: [] }]);
    S.informal = d.informal.concat([{ id: 'inf_real', dir: 'in', person: 'Real', amount: 1000 }]); S.payments = d.payments.slice(); S.finance = d.finance;
    DemoData.clear(); const afterClear = [S.loans.map(l => l.id), S.informal.map(x => x.id), S.payments.length, S.finance, S.demo.cleared];
    DemoData.restore(); DemoData.restore(); return { afterClear, after: [S.loans.length, S.informal.length, S.payments.length, S.demo.cleared] }; })()`));
  assert.deepEqual(r.afterClear, [['ln_real'], ['inf_real'], 0, null, true]);
  assert.deepEqual(r.after, [7, 10, d.payments.length, false]);
});
