import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
const E = app.run('Engine');

test('annuity payment matches the standard formula', () => {
  // 20M over 12 months at 12%/yr reducing balance -> 1,776,975.8 per month
  assert.ok(Math.abs(E.annuity(20e6, 12, 12) - 1776975.8) < 1);
  assert.equal(E.annuity(12e6, 0, 12), 1e6);
});
test('impliedRate inverts annuity', () => {
  const m = E.annuity(30e6, 18, 24);
  assert.ok(Math.abs(E.impliedRate(30e6, m, 24) - 18) < 0.05);
});
test('flat interest charges on the original principal', () => {
  const l = { method: 'flat', principal: 30e6, balance: 10e6, rate: 24, monthly: 2e6 };
  assert.equal(Math.round(E.interestOn(l, 10e6)), 600000);
});
test('repayment plan compares strategies on sample data', () => {
  const p = app.run("Engine.plan(S.loans, { income: 28e6, expenses: 12e6, savings: 40e6, reserveMonths: 3 }, 'interest')");
  assert.ok(['ok', 'buildReserve'].includes(p.status));
  assert.ok(p.rec && p.rec.key);
  for (const k of E.STRATS) assert.ok(p.runs[k], 'missing run ' + k);
});
