import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();

test('email validation and normalisation', () => {
  const v = s => app.run(`validEmail(${JSON.stringify(s)})`);
  assert.equal(v('linh@gmail.com'), true);
  assert.equal(v('a.b+c@example.com.vn'), true);
  assert.equal(v('linh@gmail'), false);
  assert.equal(v('no at sign'), false);
  assert.equal(v(''), false);
  assert.equal(app.run(`normEmail('  Linh@Gmail.COM ')`), 'linh@gmail.com');
});
