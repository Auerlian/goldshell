import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
const list = app.run('PRODUCTS_FALLBACK');
const OFFICIAL = ['techcombank.com', 'acb.com.vn'];

test('six credit cards, unique ids and order', () => {
  assert.equal(list.length, 6);
  assert.equal(new Set(list.map(p => p.id)).size, 6);
  assert.equal(new Set(list.map(p => p.sort_order)).size, 6);
  for (const p of list) assert.equal(p.kind, 'credit_card');
});
test('links go to the banks\' official sites over https', () => {
  for (const p of list) {
    for (const u of [p.official_url, p.source_url]) {
      const h = new URL(u); assert.equal(h.protocol, 'https:');
      assert.ok(OFFICIAL.some(d => h.host === d || h.host.endsWith('.' + d)), `${p.id}: ${u}`);
    }
  }
});
test('no partnership implied: not sponsored, no affiliate links', () => {
  for (const p of list) { assert.equal(p.sponsored, false, p.id); assert.equal(p.affiliate_url, null, p.id); }
  assert.equal(app.run(`Products.link(PRODUCTS_FALLBACK[0])`), list[0].official_url);
});
test('figures are either verified numbers or null (never placeholder text)', () => {
  for (const p of list) {
    assert.ok(p.annual_fee_vnd === null || (Number.isInteger(p.annual_fee_vnd) && p.annual_fee_vnd >= 0), p.id);
    assert.ok(p.fx_fee_pct === null || (typeof p.fx_fee_pct === 'number' && p.fx_fee_pct < 20), p.id);
    assert.match(p.verified_on, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(p.benefits.length >= 1 && p.benefits.every(b => b.vi && b.en), p.id);
  }
});
test('artwork is illustrative (no third-party image reuse)', () => {
  for (const p of list) assert.equal(p.art.image_url, null, p.id);
});
