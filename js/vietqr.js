'use strict';
/* =========================================================
   Goldshell – VietQR (NAPAS 247) payment QR codes.
   Builds the standard EMVCo payload that every Vietnamese banking app can scan:
   payee bank BIN + account number + amount + transfer note. No bank partnership needed.
   Goldshell cannot see whether the transfer happened; the user marks it paid.
   Depends on vendor/qrcode-generator (global `qrcode`) for drawing.
   ========================================================= */
const VietQR = (() => {
  const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
  function crc16(s) {                     // CRC-16/CCITT-FALSE
    let c = 0xFFFF;
    for (let i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (let k = 0; k < 8; k++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
    }
    return c.toString(16).toUpperCase().padStart(4, '0');
  }
  /** Transfer note: ASCII only (banks reject diacritics), max 25 chars. */
  const cleanMemo = m => String(m || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 25);
  const validBin = b => /^\d{6}$/.test(b || '');
  const validAccount = a => /^[0-9A-Za-z]{4,19}$/.test(a || '');
  function payload({ bin, account, amount, memo }) {
    if (!validBin(bin) || !validAccount(account)) throw new Error('invalid bank account');
    const acct = tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', account)) + tlv('02', 'QRIBFTTA');
    const amt = Math.round(+amount || 0);
    const note = cleanMemo(memo);
    let p = tlv('00', '01') + tlv('01', amt > 0 ? '12' : '11') + tlv('38', acct) + tlv('53', '704')
      + (amt > 0 ? tlv('54', String(amt)) : '') + tlv('58', 'VN') + (note ? tlv('62', tlv('08', note)) : '') + '6304';
    return p + crc16(p);
  }
  /** SVG markup for the QR code, or '' if the account is invalid. */
  function svg(opts, size = 180) {
    if (typeof qrcode === 'undefined') return '';
    let data; try { data = payload(opts); } catch (e) { return ''; }
    const q = qrcode(0, 'M'); q.addData(data); q.make();
    const n = q.getModuleCount(), m = 2, cells = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) cells.push(`M${c + m} ${r + m}h1v1h-1z`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="VietQR"><rect width="100%" height="100%" fill="#fff"/><path d="${cells.join('')}" fill="#1C1B18"/></svg>`;
  }
  return { payload, svg, crc16, cleanMemo, validBin, validAccount };
})();
if (typeof module !== 'undefined') module.exports = { VietQR };
