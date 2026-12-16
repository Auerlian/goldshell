'use strict';
/* =========================================================
   Goldshell – product library UI: flip cards, library screen, comparison.
   Reusable: productCard(p) renders any product with `art`; kind-specific
   details come from DETAIL[p.kind], so new product types plug in later.
   Same list and order for everyone; only user-controlled sorting.
   ========================================================= */
UI.cmp = UI.cmp || [];          // ids selected for comparison (2–4)
UI.flipped = UI.flipped || {};  // id -> true when showing the back
UI.libSort = UI.libSort || 'default';
const CMP_MAX = 4;

const feeText = n => n == null ? L('Chưa công bố', 'Not published') : n === 0 ? L('Miễn phí', 'Free') : vnd(n);
const pctText = n => n == null ? L('Chưa công bố', 'Not published') : pct(n, 2).replace(/([.,]\d*?)0+%$/, '$1%').replace(/[.,]%$/, '%');
const tierLine = p => [p.bank, p.network, p.tier].filter(Boolean).join(' · ');
const hostOf = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return ''; } };

/* ---------- card faces ---------- */
function netMark(network, fg) {
  if (network === 'Mastercard') return `<svg viewBox="0 0 40 24" width="40" height="24" aria-label="Mastercard"><circle cx="15" cy="12" r="10" fill="#EB001B"/><circle cx="25" cy="12" r="10" fill="#F79E1B" fill-opacity=".9"/></svg>`;
  if (network === 'Visa') return `<span class="gsc-visa" style="color:${fg}">VISA</span>`;
  return network ? `<span class="gsc-visa" style="color:${fg}">${esc(network)}</span>` : '';
}
const PATTERNS = {
  waves: c => `<path d="M0 120 C80 80 160 160 320 90 V202 H0Z" fill="${c}" opacity=".18"/><path d="M0 150 C100 110 200 190 320 130 V202 H0Z" fill="${c}" opacity=".14"/>`,
  spark: c => `<circle cx="262" cy="48" r="70" fill="${c}" opacity=".14"/><circle cx="290" cy="170" r="90" fill="${c}" opacity=".10"/>`,
  lines: c => Array.from({ length: 9 }, (_, i) => `<path d="M${120 + i * 26} 0 L${40 + i * 26} 202" stroke="${c}" stroke-width="1" opacity=".16"/>`).join(''),
  rings: c => `<circle cx="250" cy="100" r="60" fill="none" stroke="${c}" stroke-width="1" opacity=".22"/><circle cx="250" cy="100" r="90" fill="none" stroke="${c}" stroke-width="1" opacity=".15"/><circle cx="250" cy="100" r="120" fill="none" stroke="${c}" stroke-width="1" opacity=".1"/>`,
  mesh: c => `<path d="M0 202 L180 0 H320 V60 L120 202Z" fill="${c}" opacity=".12"/>`
};
function cardFront(p) {
  const a = p.art || {}, fg = a.fg || '#fff';
  if (a.image_url) return `<img class="gsc-img" src="${esc(a.image_url)}" alt="${esc(p.name)}" loading="lazy">`;
  const bg = Array.isArray(a.bg) ? `linear-gradient(135deg, ${a.bg[0]}, ${a.bg[1] || a.bg[0]})` : (a.bg || '#1C1B18');
  return `<div class="gsc-art" style="background:${bg};color:${fg}">
      <svg class="gsc-pat" viewBox="0 0 320 202" preserveAspectRatio="none" aria-hidden="true">${(PATTERNS[a.pattern] || PATTERNS.mesh)(fg)}</svg>
      <span class="gsc-bank">${esc(p.bank)}</span>
      <span class="gsc-chip" aria-hidden="true"></span>
      <span class="gsc-name">${esc(p.name.replace(new RegExp('^' + p.bank + '\\s*'), ''))}</span>
      <span class="gsc-net">${netMark(p.network, fg)}</span>
    </div>`;
}
function cardBack(p) {
  const a = p.art || {}, bg = a.back || '#1C1B18';
  return `<div class="gsc-back-in" style="background:${bg}">
      <span class="gsc-strip" aria-hidden="true"></span>
      <div class="gsc-kv"><span>${L('Phí thường niên', 'Annual fee')}</span><b class="tnum">${feeText(p.annual_fee_vnd)}</b></div>
      <div class="gsc-kv"><span><i class="gsc-long">${L('Phí giao dịch ngoại tệ', 'Foreign transaction fee')}</i><i class="gsc-short">${L('Phí ngoại tệ', 'FX fee')}</i></span><b class="tnum">${pctText(p.fx_fee_pct)}</b></div>
      <ul class="gsc-ben">${(p.benefits || []).slice(0, 2).map(b => `<li>${esc(tx(b))}</li>`).join('')}</ul>
      <div class="gsc-foot">${p.verified_on ? `<span class="gsc-ver">${I.check} ${L('Đối chiếu', 'Checked')} ${fmtDate(p.verified_on, true)}</span>` : ''}
        <a class="gsc-link" href="${esc(Products.link(p))}" target="_blank" rel="noopener noreferrer">${L('Trang ngân hàng', 'Bank page')} ↗</a></div>
    </div>`;
}
/** One library card: artwork (flippable) + compact info row. */
function productCard(p) {
  const on = UI.cmp.includes(p.id), flipped = !!UI.flipped[p.id];
  return `<article class="gsc-card" data-pid="${esc(p.id)}">
    <div class="gsc-scene">
      <div class="gsc-flip ${flipped ? 'flipped' : ''}" role="button" tabindex="0" data-flip="${esc(p.id)}" aria-pressed="${flipped}"
           aria-label="${esc(p.name)}: ${flipped ? L('xem mặt trước', 'show front') : L('lật xem phí và quyền lợi', 'flip for fees and benefits')}">
        <div class="gsc-face gsc-front">${cardFront(p)}</div>
        <div class="gsc-face gsc-back" aria-hidden="${!flipped}">${cardBack(p)}</div>
      </div>
    </div>
    <div class="gsc-info">
      <b class="gsc-title">${esc(p.name)}</b>
      <span class="gsc-sub">${esc(tierLine(p))}${p.sponsored ? ` · <span class="tag-sp">${L('Tài trợ', 'Sponsored')}</span>` : ''}</span>
      <div class="gsc-row"><span class="gsc-fee tnum">${feeText(p.annual_fee_vnd)}<small>${p.annual_fee_vnd ? L('/năm', '/yr') : ''}</small></span>
        <span class="gsc-ctrls">
          <button class="gsc-ctl" data-act="pcFlip" data-id="${esc(p.id)}" aria-label="${L('Lật thẻ', 'Flip card')}">${I.refresh}</button>
          <label class="gsc-ctl gsc-cmp ${on ? 'on' : ''}"><input type="checkbox" data-cmp="${esc(p.id)}" ${on ? 'checked' : ''} aria-label="${L(`So sánh ${esc(p.name)}`, `Compare ${esc(p.name)}`)}"><span>${L('So sánh', 'Compare')}</span></label>
        </span></div>
    </div>
  </article>`;
}

/* ---------- home: horizontal strip after the Tết card ---------- */
// Sponsored listings (only ever set for a real commercial agreement) respect the Partner offers preference.
const visibleProducts = kind => Products.byKind(kind).filter(p => !p.sponsored || S.prefs.offers);
function productStrip() {
  const list = visibleProducts('credit_card');
  if (!list.length) return '';
  return `<section class="sec lib-strip">
    <div class="sec-head"><h2>${L('Thư viện thẻ tín dụng', 'Credit card library')}</h2><button class="link" data-act="push" data-screen="library">${L('Xem tất cả', 'View all')} ${I.right}</button></div>
    <div class="gsc-scroll">${list.map(productCard).join('')}</div>
    <p class="tiny muted">${L('Thông tin tham khảo từ trang chính thức của ngân hàng. Không phải quảng cáo hay khuyến nghị; Goldshell không hợp tác với các ngân hàng này.', 'Reference information from the banks\' official pages. Not advertising or a recommendation; Goldshell has no partnership with these banks.')}</p>
    ${cmpBar()}
  </section>`;
}

/* ---------- full library screen ---------- */
const SORTS = {
  default: { l: P('Mặc định', 'Default'), f: (a, b) => a.sort_order - b.sort_order },
  feeAsc: { l: P('Phí thấp → cao', 'Fee: low → high'), f: (a, b) => (a.annual_fee_vnd ?? 1e15) - (b.annual_fee_vnd ?? 1e15) },
  fxAsc: { l: P('Phí ngoại tệ thấp', 'Lowest FX fee'), f: (a, b) => (a.fx_fee_pct ?? 1e9) - (b.fx_fee_pct ?? 1e9) },
  bank: { l: P('Theo ngân hàng', 'By bank'), f: (a, b) => a.bank.localeCompare(b.bank) || a.sort_order - b.sort_order }
};
function libraryScreen() {
  const list = visibleProducts('credit_card').slice().sort(SORTS[UI.libSort].f);
  return `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button><h2>${L('Thư viện thẻ tín dụng', 'Credit card library')}</h2><span class="icon-btn ghost"></span></div>
    <div class="layer-body lib-body">
      <div class="chips lib-sort" role="group" aria-label="${L('Sắp xếp', 'Sort')}">${Object.entries(SORTS).map(([k, s]) => `<button class="chip ${UI.libSort === k ? 'on' : ''}" data-act="libSort" data-k="${k}">${esc(tx(s.l))}</button>`).join('')}</div>
      <p class="tiny muted">${L('Chạm vào thẻ để xem phí và quyền lợi. Chọn 2–4 thẻ để so sánh.', 'Tap a card to see fees and benefits. Pick 2–4 cards to compare.')}</p>
      <div class="gsc-grid">${list.map(productCard).join('')}</div>
      <div class="lib-note tiny muted">
        <p>${L('Thông tin chỉ để tham khảo, tổng hợp từ trang chính thức của từng ngân hàng tại ngày đối chiếu và có thể đã thay đổi. Hãy kiểm tra biểu phí chính thức trước khi mở thẻ. Đây không phải tư vấn tài chính. Goldshell không hợp tác, không được tài trợ và không nhận hoa hồng từ các ngân hàng trong danh sách.', 'Reference information only, collected from each bank\'s official site on the date shown and may have changed. Check the official fee schedule before applying. This is not financial advice. Goldshell has no partnership with, sponsorship from or commission from the banks listed.')}</p>
        <p>${L('Hình thẻ là thiết kế minh hoạ của Goldshell, không phải hình thẻ thật. Tên ngân hàng và thương hiệu thẻ thuộc về chủ sở hữu.', 'Card images are Goldshell illustrations, not the real card artwork. Bank names and card brands belong to their owners.')}</p>
      </div>
    </div>${cmpBar()}`;
}

/* ---------- comparison ---------- */
function cmpBar() {
  const n = UI.cmp.length; if (!n) return '';
  return `<div class="cmp-bar" role="status"><span><b>${n}</b> ${L('thẻ đã chọn', n > 1 ? 'cards selected' : 'card selected')}${n < 2 ? ` · ${L('chọn thêm', 'pick one more')}` : ''}</span>
    <span class="row-flex"><button class="link" data-act="cmpClear">${L('Bỏ chọn', 'Clear')}</button><button class="btn btn-sm btn-gold" data-act="cmpOpen" ${n < 2 ? 'disabled' : ''}>${L('So sánh', 'Compare')}</button></span></div>`;
}
function compareSheet() {
  const ps = UI.cmp.map(id => Products.find(id)).filter(Boolean);
  const row = (label, f) => `<tr><th scope="row">${label}</th>${ps.map(p => `<td>${f(p)}</td>`).join('')}</tr>`;
  openSheet(`<h2 class="sheet-title">${L('So sánh thẻ', 'Compare cards')}</h2>
    <div class="cmp-scroll"><table class="cmp-table" style="--cols:${ps.length}">
      <thead><tr><th></th>${ps.map(p => `<th scope="col"><div class="cmp-mini">${cardFront(p)}</div><b>${esc(p.name)}</b><span class="tiny muted">${esc(tierLine(p))}</span></th>`).join('')}</tr></thead>
      <tbody>
        ${row(L('Phí thường niên', 'Annual fee'), p => `<b class="tnum">${feeText(p.annual_fee_vnd)}</b>${p.annual_fee_note ? `<span class="tiny muted">${esc(tx(p.annual_fee_note))}</span>` : ''}`)}
        ${row(L('Phí giao dịch ngoại tệ', 'Foreign transaction fee'), p => `<b class="tnum">${pctText(p.fx_fee_pct)}</b>`)}
        ${row(L('Quyền lợi chính', 'Main benefits'), p => `<ul>${(p.benefits || []).map(b => `<li>${esc(tx(b))}</li>`).join('')}</ul>`)}
        ${row(L('Điều kiện', 'Eligibility'), p => p.eligibility ? esc(tx(p.eligibility)) : `<span class="muted">${L('Xem trang ngân hàng', 'See the bank\'s page')}</span>`)}
        ${row(L('Nguồn', 'Source'), p => `<a href="${esc(p.source_url || p.official_url)}" target="_blank" rel="noopener noreferrer">${esc(hostOf(p.source_url || p.official_url))}</a><span class="tiny muted">${p.verified_on ? fmtDate(p.verified_on, true) : ''}</span>`)}
        ${row('', p => `<a class="btn btn-sm btn-dark" href="${esc(Products.link(p))}" target="_blank" rel="noopener noreferrer">${L('Trang ngân hàng', 'Bank page')} ↗</a>`)}
      </tbody></table></div>
    <p class="tiny muted mt8">${L('Thông tin tham khảo, không phải khuyến nghị. Kiểm tra biểu phí chính thức trước khi mở thẻ.', 'Reference only, not a recommendation. Check the official fee schedule before applying.')}</p>`, 'wide');
}

/* ---------- interaction (flip without re-rendering, so nothing else moves) ---------- */
function flipCard(id) {
  UI.flipped[id] = !UI.flipped[id];
  $$(`[data-flip="${CSS.escape(id)}"]`).forEach(el => {
    el.classList.toggle('flipped', UI.flipped[id]); el.setAttribute('aria-pressed', UI.flipped[id]);
    el.querySelector('.gsc-back')?.setAttribute('aria-hidden', !UI.flipped[id]);
  });
}
function toggleCompare(id, on) {
  const i = UI.cmp.indexOf(id);
  if (on && i < 0) { if (UI.cmp.length >= CMP_MAX) { toast(L(`Tối đa ${CMP_MAX} thẻ`, `Up to ${CMP_MAX} cards`)); return false; } UI.cmp.push(id); }
  if (!on && i >= 0) UI.cmp.splice(i, 1);
  return true;
}
const PRODUCT_ACTIONS = {
  pcFlip: d => flipCard(d.id),
  libSort: d => { UI.libSort = d.k; render(); },
  cmpClear: () => { UI.cmp = []; render(); },
  cmpOpen: () => { if (UI.cmp.length >= 2) compareSheet(); }
};
// Card taps: the artwork flips; links, compare checkboxes and buttons never do.
document.addEventListener('click', e => {
  const f = e.target.closest('[data-flip]');
  if (!f || e.target.closest('a, button, input, label')) return;
  flipCard(f.dataset.flip);
});
document.addEventListener('keydown', e => {
  const f = e.target.closest?.('[data-flip]');
  if (f && (e.key === 'Enter' || e.key === ' ') && e.target === f) { e.preventDefault(); flipCard(f.dataset.flip); }
});
document.addEventListener('change', e => {
  const id = e.target.dataset?.cmp; if (!id) return;
  if (!toggleCompare(id, e.target.checked)) { e.target.checked = false; return; }
  render();
});
