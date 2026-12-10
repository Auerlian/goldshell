import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();

test('Vietnamese mobile numbers normalise to +84', () => {
  const n = s => app.run(`normPhone(${JSON.stringify(s)})`);
  assert.equal(n('0912 345 678'), '+84912345678');
  assert.equal(n('+84 912345678'), '+84912345678');
  assert.equal(n('84912345678'), '+84912345678');
  assert.equal(n('0212345678'), null);   // landline prefix
  assert.equal(n('12345'), null);
});
