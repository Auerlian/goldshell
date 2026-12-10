import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
const Q = app.run('VietQR');

// Parse an EMVCo TLV string into { id: value }
function tlv(s) { const o = {}; let i = 0; while (i < s.length) { const id = s.slice(i, i + 2), n = +s.slice(i + 2, i + 4); o[id] = s.slice(i + 4, i + 4 + n); i += 4 + n; } return o; }

test('CRC-16/CCITT-FALSE check value', () => {
  assert.equal(Q.crc16('123456789'), '29B1');
});
test('payload structure follows the NAPAS VietQR spec', () => {
  const p = Q.payload({ bin: '970436', account: '0011001234567', amount: 60000, memo: 'Cà phê Linh' });
  const top = tlv(p);
  assert.equal(top['00'], '01');
  assert.equal(top['01'], '12');              // dynamic: has an amount
  assert.equal(top['53'], '704');             // VND
  assert.equal(top['54'], '60000');
  assert.equal(top['58'], 'VN');
  const acct = tlv(top['38']);
  assert.equal(acct['00'], 'A000000727');     // NAPAS GUID
  assert.equal(acct['02'], 'QRIBFTTA');       // transfer to account
  const ben = tlv(acct['01']);
  assert.equal(ben['00'], '970436'); assert.equal(ben['01'], '0011001234567');
  assert.equal(tlv(top['62'])['08'], 'CA PHE LINH');
  assert.equal(top['63'], Q.crc16(p.slice(0, -4)));
});
test('static QR without amount', () => {
  const top = tlv(Q.payload({ bin: '970415', account: '1234567890' }));
  assert.equal(top['01'], '11'); assert.equal(top['54'], undefined);
});
test('rejects invalid accounts', () => {
  assert.throws(() => Q.payload({ bin: '97', account: '1' }));
});
test('bank list has the major banks', () => {
  const bins = app.run('VN_BANKS.map(b => b[0])');
  for (const b of ['970436', '970415', '970418', '970407', '970422']) assert.ok(bins.includes(b), b);
});
