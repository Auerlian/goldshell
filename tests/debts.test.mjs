import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
const run = c => JSON.parse(JSON.stringify(app.run(c) ?? null));
app.run(`S.loans = []; S.groups = []; S.payments = []; S.informal = [];`);
const reset = list => app.run(`S.informal = ${JSON.stringify(list)}; S.loans = []; S.groups = [];`);
const T = run('todayISO()'), D = n => run(`addDays(todayISO(), ${n})`);

test('outstanding = original + agreed interest − partial repayments', () => {
  reset([{ id: 'a', dir: 'out', person: 'Mai', amount: 1000000, created: T, arrangement: 'none', repayments: [{ id: 'p', amount: 300000, date: T }], status: 'confirmed' }]);
  assert.equal(run(`Debts.outstanding(S.informal[0])`), 700000);
  // 12%/yr simple interest for 365 days on 1,000,000 with no repayments = 120,000
  reset([{ id: 'b', dir: 'out', person: 'Mai', amount: 1000000, created: D(-365), interestRate: 12, arrangement: 'none', repayments: [], status: 'confirmed' }]);
  assert.equal(run(`Debts.accruedInterest(S.informal[0])`), 120000);
  assert.equal(run(`Debts.outstanding(S.informal[0])`), 1120000);
});
test('no agreed date is never overdue; a passed agreed date is', () => {
  reset([
    { id: 'n', dir: 'out', person: 'Mẹ', amount: 2e6, due: null, arrangement: 'affordable', status: 'confirmed', repayments: [] },
    { id: 'o', dir: 'out', person: 'Bố', amount: 5e6, due: D(-10), arrangement: 'optional', status: 'confirmed', repayments: [] },   // a stale date on a flexible debt
    { id: 'f', dir: 'in', person: 'Trang', amount: 350000, due: D(-6), arrangement: 'fixed', status: 'confirmed', repayments: [] }]);
  assert.deepEqual(run(`S.informal.map(r => Debts.isOverdue(r))`), [false, false, true]);
  assert.deepEqual(run(`outgoingItems().map(i => i.status)`), ['confirmed', 'confirmed']);
  assert.equal(run(`incomingItems()[0].status`), 'overdue');
});
test('forgiven and settled debts are excluded from totals', () => {
  reset([
    { id: '1', dir: 'out', person: 'A', amount: 100000, arrangement: 'none', status: 'forgiven', repayments: [] },
    { id: '2', dir: 'out', person: 'B', amount: 200000, arrangement: 'none', status: 'paid', repayments: [] },
    { id: '3', dir: 'out', person: 'C', amount: 300000, arrangement: 'none', status: 'confirmed', repayments: [] }]);
  assert.equal(run('Debts.informalOwed()'), 300000);
  assert.equal(run('totalOwed()'), 300000);
});
test('migration: classifies reliably, flags doubtful records, keeps everything, is idempotent', () => {
  app.run(`S.informal = [
    { id: 'x1', dir: 'out', person: 'Linh', amount: 50000, due: '${D(3)}', status: 'confirmed' },
    { id: 'x2', dir: 'out', person: 'Bố', amount: 5e6, due: null, status: 'confirmed' },
    { id: 'demo_inf_mum', dir: 'out', person: 'Mẹ', amount: 2e6, due: null, status: 'confirmed' },
    { id: 'x3', dir: 'out', person: 'Home Credit', amount: 20e6, due: null, status: 'confirmed' },
    { id: 'x4', dir: 'in', person: 'Huy', amount: 180000, due: null, status: 'paid', paidAt: '${T}' }];
    S.loans = [{ id: 'l1', provider: 'ACB', balance: 1e6, monthly: 1e5, rate: 20, payDay: 5, paidCycles: [] }];`);
  assert.equal(run('Debts.migrate(S)'), true);
  const r = run(`S.informal.map(r => [r.type, r.arrangement, r.needsReview || false, r.status, r.category])`);
  assert.deepEqual(r, [['informal', 'fixed', false, 'confirmed', 'personal'], ['informal', 'none', false, 'confirmed', 'family'], ['informal', 'affordable', false, 'confirmed', 'family'], ['informal', 'none', 'type', 'confirmed', 'personal'], ['informal', 'none', false, 'paid', 'owed']]);
  assert.deepEqual(run(`[S.loans[0].type, S.loans[0].frequency, S.loans[0].payment]`), ['formal', 'monthly', 1e5]);
  assert.equal(run('Debts.migrate(S)'), false, 'second run changes nothing');
  assert.equal(run('S.informal.length'), 5);
});
test('Shelly recognises formal, informal, receivable and forgiveness messages', () => {
  const i = t => run(`NLP.intent(${JSON.stringify(t)})`);
  assert.equal(i('I borrowed 2 million from Mum'), 'informal');
  assert.equal(i('I have a 20 million loan from Vietcombank'), 'loan');
  assert.equal(i('Linh owes me 50k for coffee'), 'informal');
  assert.equal(i("Dad said I don't need to pay him back anymore"), 'forgive');
  assert.equal(i('Bố bảo không cần trả nữa'), 'forgive');
  assert.equal(i('Linh paid me back 20k'), 'repay');
  assert.equal(run(`NLP.arrangement('when I can afford it')`), 'affordable');
  assert.equal(run(`NLP.arrangement('Không bắt buộc trả')`), 'optional');
  assert.equal(run(`NLP.arrangement('No fixed deadline')`), 'none');
  reset([{ id: 'd', dir: 'out', person: 'Bố', amount: 5e6, arrangement: 'none', status: 'confirmed', repayments: [] }]);
  assert.deepEqual(run(`Debts.findWith('dad').map(r => r.id)`), ['d'], '"Dad" finds the record named "Bố"');
  reset([{ id: 'm', dir: 'out', person: 'Mẹ', amount: 2e6, arrangement: 'none', status: 'confirmed', repayments: [] }]);
  assert.deepEqual(run(`Debts.findWith('me')`), [], 'English "me" is not Vietnamese "mẹ"');
  assert.deepEqual(run(`Debts.findWith('mum').map(r => r.id)`), ['m']);
});
test('planning: dated informal debts are required, flexible ones only when included', () => {
  const out = run(`Engine.informalOutflows([{ due: addDays(todayISO(), 40), amount: 500000 }], { total: 900000, monthly: 300000 }, 12)`);
  assert.equal(out.reduce((a, b) => a + b, 0), 1400000);
  const m = run(`monthsBetween(todayISO(), addDays(todayISO(), 40)) + 1`);
  assert.equal(out[m], 500000 + 300000, 'the dated debt lands in its due month');
  assert.deepEqual([out[1], out[2], out[3]].filter((_, k) => k + 1 !== m), [300000, 300000, 300000].slice(0, 2), 'flexible: 300k a month until 900k is paid');
  reset([
    { id: 'fx', dir: 'out', person: 'Ngọc', amount: 150000, due: D(10), arrangement: 'fixed', status: 'confirmed', repayments: [] },
    { id: 'fl', dir: 'out', person: 'Mẹ', amount: 2e6, due: null, arrangement: 'affordable', status: 'confirmed', repayments: [] }]);
  app.run(`S.loans = [{ id: 'l', provider: 'VCB', balance: 24e6, monthly: 1447000, payment: 1447000, rate: 10.5, method: 'reducing', payDay: 5, paidCycles: [], startDate: '2026-01-01' }];
    S.finance = { income: 14e6, expenses: 6.5e6, savings: 25e6, reserveMonths: 3, priority: 'interest' };`);
  const ob = run('planObligations()');
  assert.deepEqual(ob.fixed.map(o => o.person), ['Ngọc']);
  assert.deepEqual(ob.flex.list.map(r => r.person), ['Mẹ']);
  assert.equal(ob.includeFlex, false);
  const a = run('(() => { const p = currentPlan(); return p.runs.baseline.savLine.at(-1); })()');
  app.run('S.finance.includeFlex = true; S.finance.flexMonthly = 500000;');
  const b = run('(() => { const p = currentPlan(); return p.runs.baseline.savLine.at(-1); })()');
  assert.equal(Math.round(a - b), 2000000, 'including the flexible debt pays exactly its 2M over time');
});
