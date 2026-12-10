'use strict';
/* Public page behind a confirmation link: a friend confirms or disputes a debt without an account.
   The token travels in the URL fragment (#t=...), so it never reaches server logs. */
(function () {
  const root = document.getElementById('cf');
  const en = (navigator.language || '').toLowerCase().startsWith('en');
  const L = (vi, e) => en ? e : vi;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const vnd = n => new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' ₫';
  const desc = d => typeof d === 'string' ? d : d ? (en ? d.en || d.vi : d.vi || d.en) : '';
  const date = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '';
  const token = new URLSearchParams(location.hash.slice(1)).get('t') || '';
  const C = typeof GS_CONFIG !== 'undefined' ? GS_CONFIG : {};

  async function call(body) {
    const r = await fetch(`${C.SUPABASE_URL}/functions/v1/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: C.SUPABASE_ANON_KEY, Authorization: `Bearer ${C.SUPABASE_ANON_KEY}` },
      body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'failed');
    return j;
  }
  const footer = `<p class="tiny muted center mt16">${L('Goldshell giúp ghi nhớ ai nợ ai. Goldshell không bao giờ hỏi mật khẩu hay mã OTP ngân hàng.', 'Goldshell helps people remember who owes whom. It never asks for bank passwords or OTPs.')}<br><a href="./">${L('Dùng Goldshell', 'Try Goldshell')}</a></p>`;
  const fail = () => { root.innerHTML = `<h1>${L('Link không hợp lệ', 'Invalid link')}</h1><p class="muted">${L('Link này đã hết hạn hoặc không đúng. Hãy nhờ người gửi tạo link mới.', 'This link has expired or is wrong. Ask the sender for a new one.')}</p>${footer}`; };

  function show(d) {
    const owner = esc(d.ownerName || L('Bạn của bạn', 'Your friend'));
    const head = d.dir === 'in'
      ? L(`${owner} ghi lại: bạn nợ ${owner}`, `${owner} recorded that you owe them`)
      : L(`${owner} ghi lại: ${owner} nợ bạn`, `${owner} recorded that they owe you`);
    const answered = d.responded || (d.status !== 'pending' ? d.status : null);
    const qr = d.payTo ? VietQR.svg({ bin: d.payTo.bin, account: d.payTo.account, amount: d.amount, memo: 'GS ' + desc(d.desc) }, 200) : '';
    const bank = d.payTo ? bankByBin(d.payTo.bin) : null;
    root.innerHTML = `<div class="cf-brand"><img src="icon.svg" alt="" width="40" height="40"><b>Goldshell</b></div>
      <p class="muted">${head}</p>
      <div class="cf-amt">${vnd(d.amount)}</div>
      <p><b>${esc(desc(d.desc))}</b>${d.due ? ` · ${L('hẹn', 'due')} ${date(d.due)}` : ''}</p>
      ${answered === 'confirmed' ? `<div class="banner-note">${L('Bạn đã xác nhận khoản này ✓', 'You confirmed this ✓')}</div>`
        : answered === 'disputed' ? `<div class="banner-note">${L('Bạn đã báo khoản này chưa đúng.', 'You said this isn\'t right.')}</div>`
        : answered === 'paid' ? `<div class="banner-note">${L('Khoản này đã được trả ✓', 'This has been paid ✓')}</div>`
        : `<div class="row-btns mt12"><button class="btn btn-gold" data-a="confirmed">${L('Đúng rồi', 'Yes, that\'s right')}</button><button class="btn btn-ghost" data-a="disputed">${L('Không đúng', 'Not right')}</button></div>`}
      ${qr ? `<div class="qr-wrap mt16">${qr}<span class="tiny muted">${L('Quét bằng app ngân hàng để trả', 'Scan with your banking app to pay')}<br>${esc(bank ? bank[1] : '')} · ${esc(d.payTo.account)}${d.payTo.name ? ' · ' + esc(d.payTo.name) : ''}</span></div>` : ''}
      ${footer}`;
  }
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    root.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; });
    try { await call({ t: token, action: b.dataset.a }); show(await call({ t: token })); } catch (err) { fail(); }
  });
  if (!C.SUPABASE_URL || !token) return fail();
  call({ t: token }).then(show).catch(fail);
})();
