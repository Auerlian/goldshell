'use strict';
/* =========================================================
   Goldshell – formal vs informal debts: record sheet, edit form,
   partial repayments, settle/forgive, Loans-page sections and
   "what this plan includes". All amounts come from debts.js / engine.js.
   ========================================================= */

/* ---------- informal record sheet ---------- */
function recordSheet(id) {
  const r = findInf(id); if (!r) return;
  const out = Debts.outstanding(r), rep = Debts.repaid(r), intr = Debts.accruedInterest(r), closed = Debts.isClosed(r);
  const s = Debts.statusLabel(r), mine = r.dir === 'out';
  const acts = [];
  if (!closed) {
    if (mine) acts.push(`<button class="btn btn-gold btn-block" data-act="quickPay" data-kind="informal" data-id="${r.id}">${I.bolt} ${L('Trả ngay', 'Pay now')}</button>`);
    else acts.push(`<button class="btn btn-gold btn-block" data-act="markReceived" data-id="${r.id}">${I.check} ${L('Đã nhận đủ', 'Received in full')}</button>`);
    acts.push(`<div class="row-btns mt8"><button class="btn btn-ghost" data-act="repaySheet" data-id="${r.id}">${I.plus} ${mine ? L('Đã trả một phần', 'Paid part') : L('Nhận một phần', 'Got part')}</button><button class="btn btn-ghost" data-act="editRecord" data-id="${r.id}">${I.cal} ${L('Đổi thoả thuận', 'Change arrangement')}</button></div>`);
    if (!mine) acts.push(`<button class="btn btn-ghost btn-block mt8" data-act="remind" data-id="${r.id}">${I.bell} ${L(`Nhắc nhẹ ${r.person}`, `Nudge ${r.person}`)}</button>`);
    if (r.status === 'pending' || r.status === 'disputed') acts.push(`<button class="btn btn-ghost btn-block mt8" data-act="shareConfirm" data-id="${r.id}">${I.link} ${L('Gửi link xác nhận', 'Send confirmation link')}</button>`);
    acts.push(`<div class="row-btns mt8"><button class="btn btn-ghost" data-act="settleDebt" data-id="${r.id}">${I.check} ${L('Đánh dấu đã xong', 'Mark settled')}</button><button class="btn btn-ghost" data-act="forgiveDebt" data-id="${r.id}">${I.heart} ${mine ? L(`${r.person} cho luôn`, `${r.person} forgave it`) : L('Cho luôn khoản này', 'Forgive it')}</button></div>`);
  } else if (r.status === 'forgiven' || r.status === 'paid') acts.push(`<button class="btn btn-ghost btn-block" data-act="reopenDebt" data-id="${r.id}">${I.refresh} ${L('Mở lại khoản này', 'Reopen this debt')}</button>`);
  const review = r.needsReview === 'type' ? `<div class="banner-note mt12"><b>${L(`“${esc(r.person)}” là người hay công ty?`, `Is “${esc(r.person)}” a person or a company?`)}</b><span class="tiny muted">${L('Khoản vay từ ngân hàng hay công ty tài chính nên được ghi là khoản vay chính thức.', 'Money from a bank or finance company should be recorded as a formal loan.')}</span>
      <div class="row-btns mt8"><button class="btn btn-sm btn-ghost" data-act="reviewPerson" data-id="${r.id}">${L('Một người', 'A person')}</button><button class="btn btn-sm btn-dark" data-act="reviewFormal" data-id="${r.id}">${L('Khoản vay chính thức', 'A formal loan')}</button></div></div>` : '';
  const reps = (r.repayments || []).slice().sort((a, b) => b.date.localeCompare(a.date));
  openSheet(`<div class="rec-head">${avatar(r.person, 52)}<div><span class="pill ${mine ? 'coral' : 'green'}">${mine ? L('Bạn nợ', 'You owe') : L('Người khác nợ bạn', 'Owes you')}</span> <span class="pill grey">${L('Không chính thức', 'Informal')}</span><h2>${esc(r.person)} ${DemoData.isDemo(r) ? demoTag() : ''}</h2></div></div>
    ${review}
    <div class="ccard-amt">${vnd(out)}</div>
    <span class="pill ${s.c}">${s.t}</span>
    <div class="kv mt12">
      <div><span>${L('Nội dung', 'For')}</span><b>${esc(tx(r.desc))}</b></div>
      <div><span>${L('Số tiền ban đầu', 'Original amount')}</span><b>${vnd(r.amount)}</b></div>
      ${rep ? `<div><span>${L('Đã trả', 'Repaid')}</span><b>${vnd(rep)}</b></div>` : ''}
      ${r.interestRate ? `<div><span>${L('Lãi đã thoả thuận', 'Agreed interest')}</span><b>${pct(+r.interestRate)}/${L('năm', 'yr')} · ${vnd(intr)}</b></div>` : ''}
      <div><span>${L('Thoả thuận trả', 'Repayment arrangement')}</span><b>${Debts.arrangementName(Debts.arrangement(r))}${Debts.isFixed(r) ? ' · ' + fmtDate(r.due, true) : ''}</b></div>
      ${r.terms ? `<div><span>${L('Ghi chú thoả thuận', 'Terms')}</span><b>${esc(tx(r.terms))}</b></div>` : ''}
      ${r.notes ? `<div><span>${L('Ghi chú', 'Notes')}</span><b>${esc(r.notes)}</b></div>` : ''}
      ${r.reminder ? `<div><span>${L('Nhắc tôi', 'Remind me')}</span><b>${fmtDate(r.reminder, true)}</b></div>` : ''}
      <div><span>${L('Ghi ngày', 'Recorded')}</span><b>${fmtDate(r.created, true)}</b></div>
    </div>
    ${reps.length ? `<div class="card-title mt12">${L('Các lần trả', 'Repayments')}</div><div class="rows">${reps.map(p => `<div class="row"><span class="av av-ico" style="background:#E3F5EA">${I.check}</span><span class="row-main"><span class="row-title">${vnd(p.amount)}</span><span class="row-meta">${fmtDate(p.date, true)}${p.note ? ' · ' + esc(p.note) : ''}</span></span></div>`).join('')}</div>` : ''}
    <div class="mt16">${acts.join('')}</div>
    <div class="row-btns mt12"><button class="btn btn-ghost" data-act="editRecord" data-id="${r.id}">${I.edit} ${L('Sửa', 'Edit')}</button><button class="btn btn-ghost danger" data-act="deleteRecord" data-id="${r.id}">${I.trash} ${L('Xoá', 'Delete')}</button></div>`);
}

/* ---------- create / edit form (only name, amount and direction are required) ---------- */
function recordForm(d, saveAct, title) {
  const a = Debts.arrangement(d.id ? d : Object.assign({ arrangement: d.arrangement || (d.due ? 'fixed' : d.dir ? 'none' : 'fixed') }, d));
  const arrBtn = k => `<button class="${a === k ? 'on' : ''}" data-act="rfArr" data-a="${k}">${Debts.arrangementName(k)}</button>`;
  return `<h2 class="sheet-title">${title}</h2>
    <div class="seg" id="rfDir"><button class="${d.dir === 'in' ? 'on' : ''}" data-act="rfDir" data-d="in">${L('Người khác nợ tôi', 'They owe me')}</button><button class="${d.dir === 'out' ? 'on' : ''}" data-act="rfDir" data-d="out">${L('Tôi nợ người khác', 'I owe them')}</button></div>
    <div class="field mt12"><label>${L('Người', 'Person')} *</label><input class="inp" id="rfPerson" value="${esc(d.person || '')}"></div>
    <div class="field"><label>${L('Số tiền (₫)', 'Amount (₫)')} *</label><input class="inp" id="rfAmount" inputmode="numeric" value="${d.amount ? Math.round(d.amount) : ''}" placeholder="60000"></div>
    <div class="field"><label>${L('Nội dung', 'For')}</label><input class="inp" id="rfDesc" value="${esc(tx(d.desc) || '')}"></div>
    <div class="field"><label>${L('Thoả thuận trả', 'Repayment arrangement')}</label><div class="seg wrap2" id="rfArr">${Debts.ARR.map(arrBtn).join('')}</div></div>
    <div class="field" id="rfDueWrap" ${a === 'fixed' ? '' : 'hidden'}><label>${L('Ngày hẹn trả', 'Due date')}</label><input class="inp" type="date" id="rfDue" value="${d.due || ''}"></div>
    <details class="det-plain"><summary>${L('Thêm: ghi chú, nhắc nhở, lãi', 'More: notes, reminder, interest')}</summary>
      <div class="field mt8"><label>${L('Ghi chú', 'Notes')}</label><input class="inp" id="rfNotes" value="${esc(d.notes || '')}" maxlength="200"></div>
      <div class="field"><label>${L('Nhắc tôi vào ngày', 'Remind me on')}</label><input class="inp" type="date" id="rfReminder" value="${d.reminder || ''}"></div>
      <div class="field"><label>${L('Lãi đã thoả thuận (%/năm, không bắt buộc)', 'Agreed interest (% a year, optional)')}</label><input class="inp" id="rfInterest" inputmode="decimal" value="${d.interestRate ?? ''}" placeholder="0"></div>
    </details>
    <button class="btn btn-gold btn-block mt12" data-act="${saveAct}" data-dir="${d.dir || ''}">${L('Lưu', 'Save')}</button>`;
}
function readRecordForm() {
  const dir = $('#rfDir .on')?.dataset.d;
  const amount = NLP.amount($('#rfAmount').value) || +$('#rfAmount').value.replace(/\D/g, '');
  const person = $('#rfPerson').value.trim(), descTxt = $('#rfDesc').value.trim();
  if (!person || !amount || !dir) { toast(L('Cần nhập người, số tiền và ai nợ ai', 'Person, amount and who owes whom are required')); return null; }
  const arrangement = $('#rfArr .on')?.dataset.a || 'none', due = $('#rfDue')?.value || null;
  if (arrangement === 'fixed' && !due) { toast(L('Chọn ngày hẹn trả, hoặc chọn “Không hẹn ngày”', 'Pick a due date, or choose “No fixed deadline”')); return null; }
  const ir = $('#rfInterest')?.value.trim().replace(',', '.');
  const interestRate = ir ? +ir : null;
  if (interestRate != null && !(interestRate >= 0 && interestRate <= 100)) { toast(L('Lãi suất từ 0 đến 100%/năm', 'Interest must be between 0 and 100% a year')); return null; }
  return { dir, person, amount, desc: descTxt ? P(descTxt, descTxt) : P('Khoản chi chung', 'Shared spending'), arrangement, due: arrangement === 'fixed' ? due : null,
    notes: $('#rfNotes')?.value.trim() || '', reminder: $('#rfReminder')?.value || null, interestRate: interestRate || null, type: 'informal' };
}
function repaySheet(id) {
  const r = findInf(id); if (!r) return;
  openSheet(`<h2 class="sheet-title">${r.dir === 'out' ? L(`Bạn đã trả ${esc(r.person)} bao nhiêu?`, `How much did you pay ${esc(r.person)}?`) : L(`${esc(r.person)} đã trả bạn bao nhiêu?`, `How much did ${esc(r.person)} pay you?`)}</h2>
    <p class="muted">${L('Còn lại', 'Still outstanding')}: <b>${vnd(Debts.outstanding(r))}</b></p>
    <div class="field"><label>${L('Số tiền (₫)', 'Amount (₫)')}</label><input class="inp big-inp" id="rpAmount" inputmode="numeric" placeholder="100000"></div>
    <div class="field"><label>${L('Ngày', 'Date')}</label><input class="inp" type="date" id="rpDate" value="${todayISO()}"></div>
    <div class="field"><label>${L('Ghi chú', 'Note')}</label><input class="inp" id="rpNote" maxlength="80"></div>
    <button class="btn btn-gold btn-block mt12" data-act="saveRepay" data-id="${r.id}">${L('Lưu', 'Save')}</button>`);
}
/** Deterministic: add a repayment; settle only when nothing is left. */
function addRepayment(r, amount, date = todayISO(), note = '') {
  const before = Debts.outstanding(r), amt = Math.min(Math.round(amount), before);
  if (!(amt > 0)) return 0;
  r.repayments = (r.repayments || []).concat([{ id: uid('rp'), amount: amt, date, note }]);
  S.payments.push({ id: uid('pay'), kind: r.dir === 'in' ? 'received' : 'paid', refId: r.id, name: r.person, amount: amt, date, onTime: !Debts.isFixed(r) || date <= r.due, method: 'manual', partial: amt < before });
  if (Debts.outstanding(r) <= 0) { r.status = 'paid'; r.paidAt = date; }
  return amt;
}

/* ---------- Loans page: formal vs informal ---------- */
function debtTotalsHTML() {
  const formal = Debts.formalOwed(), inf = Debts.informalOwed(), req = sum(Debts.requiredInformal().map(Debts.outstanding)), groups = sum(outgoingItems().filter(i => i.kind === 'group').map(i => i.amount));
  return `<section class="card debt-totals">
    <div class="dt-row"><span class="dt-ico f">${I.wallet}</span><span class="row-main"><b>${L('Khoản vay chính thức', 'Formal debts')}</b><span class="row-meta">${L('Ngân hàng, thẻ, trả góp', 'Banks, cards, instalments')}</span></span><b class="tnum">${vnd(formal)}</b></div>
    <div class="dt-row"><span class="dt-ico i">${I.users}</span><span class="row-main"><b>${L('Nợ không chính thức', 'Informal debts')}</b><span class="row-meta">${L(`Có hạn ${vshort(req)} · linh hoạt ${vshort(inf - req)}`, `Dated ${vshort(req)} · flexible ${vshort(inf - req)}`)}</span></span><b class="tnum">${vnd(inf)}</b></div>
    ${groups ? `<div class="dt-row"><span class="dt-ico g">${I.users}</span><span class="row-main"><b>${L('Nhóm', 'Groups')}</b></span><b class="tnum">${vnd(groups)}</b></div>` : ''}
    <div class="dt-row total"><span class="row-main"><b>${L('Tổng bạn còn nợ', 'Total you owe')}</b></span><b class="tnum">${vnd(totalOwed())}</b></div>
  </section>`;
}
function informalRow(r) {
  const s = Debts.statusLabel(r);
  return `<button class="row" data-act="recordSheet" data-id="${r.id}">${avatar(r.person)}
    <span class="row-main"><span class="row-title">${esc(r.person)}${DemoData.isDemo(r) ? ' ' + demoTag() : ''}${r.needsReview ? ` <span class="pill gold">${L('Cần xác nhận', 'Check')}</span>` : ''}</span><span class="row-meta">${esc(tx(r.desc))}</span></span>
    <span class="row-end"><b class="amt ${r.dir === 'in' ? 'in' : ''}">${vnd(Debts.outstanding(r))}</b><span class="pill ${s.c}">${s.t}</span></span></button>`;
}
function informalSection() {
  const list = Debts.owe().sort((a, b) => (Debts.isFixed(b) - Debts.isFixed(a)) || (a.due || '9999').localeCompare(b.due || '9999'));
  const owed = Debts.owed();
  return `<section class="sec">
    <div class="sec-head"><h2>${I.users} ${L('Nợ không chính thức', 'Informal debts')} <span class="count">${list.length}</span></h2><button class="link" data-act="newRecord" data-dir="out">${I.plus} ${L('Thêm', 'Add')}</button></div>
    <p class="tiny muted">${L('Bạn bè, gia đình, đồng nghiệp. Khoản không hẹn ngày không bao giờ bị tính là quá hạn.', 'Friends, family, colleagues. Debts without an agreed date are never shown as overdue.')}</p>
    <div class="card"><div class="rows">${list.map(informalRow).join('') || `<div class="empty">${L('Bạn không nợ ai 🎉', 'You don\'t owe anyone 🎉')}</div>`}</div></div>
    ${owed.length ? `<button class="card soft-tile mt12" data-act="openAgg" data-tab="in"><span class="tile-ico" style="background:#E3F5EA">${I.inArrow}</span><span class="row-main"><b>${L('Người khác nợ bạn', 'Owed to you')}</b><span class="row-meta">${owed.length} ${L('khoản', 'debts')} · ${vnd(sum(owed.map(Debts.outstanding)))}</span></span>${I.right}</button>` : ''}
  </section>`;
}

/* ---------- what each simulation includes ---------- */
function planIncludesHTML(p, editable = true) {
  const ob = p?.obligations || planObligations(), ls = Engine.active(S.loans);
  const unknown = ls.filter(l => l.rate == null);
  const flexTotal = ob.flex.total;
  return `<div class="card mt12 includes">
    <div class="card-title">${L('Kế hoạch này tính những gì', 'What this plan includes')}</div>
    <div class="inc-row"><span class="inc-ico req">${I.check}</span><span class="row-main"><b>${L('Bắt buộc', 'Required')}</b>
      <span class="row-meta">${ls.length ? L(`${ls.length} khoản vay chính thức · ${vshort(Engine.mandatory(S.loans))}/tháng`, `${ls.length} formal debts · ${vshort(Engine.mandatory(S.loans))}/month`) : L('Không có khoản vay chính thức', 'No formal debts')}</span>
      ${ob.fixed.length ? `<span class="row-meta">${L('Nợ không chính thức có hạn', 'Informal debts with a date')}: ${ob.fixed.map(o => `${esc(o.person)} ${vshort(o.amount)} (${fmtDate(o.due)})`).join(', ')}</span>` : ''}</span></div>
    <div class="inc-row"><span class="inc-ico ${ob.includeFlex ? 'req' : 'opt'}">${ob.includeFlex ? I.check : I.x}</span><span class="row-main"><b>${L('Linh hoạt (không bắt buộc)', 'Flexible (optional)')}</b>
      <span class="row-meta">${flexTotal ? (ob.flex.list.map(r => `${esc(r.person)} ${vshort(Debts.outstanding(r))}`).join(', ') + ' · ' + (ob.includeFlex ? L(`đang trả ${vshort(ob.flex.monthly)}/tháng`, `paying ${vshort(ob.flex.monthly)}/month`) : L('chưa tính vào kế hoạch', 'not in the plan'))) : L('Không có', 'None')}</span></span></div>
    ${editable && flexTotal ? `<label class="tgl-row mt8"><span><b>${L('Tính khoản linh hoạt vào kế hoạch', 'Include flexible repayments')}</b><span class="tiny muted">${L('Tuỳ bạn chọn. Không ai bắt buộc.', 'Your choice – nobody requires it.')}</span></span><input type="checkbox" class="tgl" data-flex="1" ${ob.includeFlex ? 'checked' : ''}></label>
      ${ob.includeFlex ? `<div class="field mt8"><label>${L('Trả mỗi tháng', 'Pay each month')}</label><div class="inline"><input class="inp" id="flexMonthly" inputmode="numeric" value="${ob.flex.monthly}"><button class="btn btn-dark" data-act="saveFlex">${L('Cập nhật', 'Update')}</button></div></div>` : ''}` : ''}
    <div class="inc-row"><span class="inc-ico opt">${I.x}</span><span class="row-main"><b>${L('Không tính', 'Not included')}</b><span class="row-meta">${L('Khoản đã trả xong hoặc đã được cho luôn; tiền người khác nợ bạn.', 'Settled or forgiven debts; money others owe you.')}</span></span></div>
    ${unknown.length ? `<p class="tiny coral-t mt8">${L(`Chưa biết lãi suất: ${unknown.map(l => esc(l.provider)).join(', ')}. Khoản này được tính lãi 0% cho tới khi bạn xác nhận, nên tổng lãi có thể thấp hơn thực tế.`, `Interest rate unknown: ${unknown.map(l => esc(l.provider)).join(', ')}. It's counted at 0% until you confirm it, so total interest may be understated.`)} <button class="link tiny" data-act="editLoan" data-id="${unknown[0].id}">${L('Xác nhận', 'Confirm')}</button></p>` : ''}
  </div>`;
}

/* ---------- actions ---------- */
const DEBT_ACTIONS = {
  rfArr: (d, el) => { $$('#rfArr button').forEach(b => b.classList.toggle('on', b === el)); const w = $('#rfDueWrap'); if (w) w.hidden = d.a !== 'fixed'; },
  repaySheet: d => repaySheet(d.id),
  saveRepay: d => {
    const r = findInf(d.id); if (!r) return;
    const a = NLP.amount($('#rpAmount').value) || +$('#rpAmount').value.replace(/\D/g, '');
    if (!(a > 0)) return toast(L('Nhập số tiền', 'Enter an amount'));
    const done = addRepayment(r, a, $('#rpDate').value || todayISO(), $('#rpNote').value.trim());
    closeSheet(); afterChange();
    toast(Debts.isClosed(r) ? L('Đã trả đủ 🎉', 'Fully settled 🎉') : L(`Đã ghi ${vnd(done)} · còn ${vnd(Debts.outstanding(r))}`, `Recorded ${vnd(done)} · ${vnd(Debts.outstanding(r))} left`));
  },
  markReceived: d => {
    const r = findInf(d.id); if (!r || Debts.isClosed(r)) return;
    const amt = addRepayment(r, Debts.outstanding(r), todayISO(), '');
    closeSheet(); afterChange(); toast(L(`Đã nhận ${vshort(amt)} từ ${r.person} 🎉`, `Received ${vshort(amt)} from ${r.person} 🎉`));
  },
  settleDebt: d => {
    const r = findInf(d.id);
    confirmSheet(L('Đánh dấu đã xong?', 'Mark as settled?'), L(`Khoản ${vnd(Debts.outstanding(r))} với ${r.person} sẽ không còn tính vào số dư.`, `${vnd(Debts.outstanding(r))} with ${r.person} will no longer count in your balances.`),
      () => { addRepayment(r, Debts.outstanding(r), todayISO(), L('Đã thanh toán', 'Settled')); afterChange(); toast(L('Đã xong ✓', 'Settled ✓')); });
  },
  forgiveDebt: d => {
    const r = findInf(d.id), mine = r.dir === 'out';
    confirmSheet(mine ? L(`${r.person} đã cho luôn khoản này?`, `Did ${r.person} forgive this debt?`) : L(`Cho ${r.person} luôn khoản này?`, `Forgive ${r.person}'s debt?`),
      L(`${vnd(Debts.outstanding(r))} sẽ được đánh dấu “đã xoá nợ” và không còn tính vào số dư. Bạn có thể mở lại sau.`, `${vnd(Debts.outstanding(r))} will be marked as forgiven and removed from your balances. You can reopen it later.`),
      () => forgive(r));
  },
  reopenDebt: d => { const r = findInf(d.id); r.status = 'confirmed'; r.forgivenAt = null; if (Debts.outstanding(r) <= 0) r.repayments = []; closeSheet(); afterChange(); toast(L('Đã mở lại', 'Reopened')); },
  reviewPerson: d => { const r = findInf(d.id); r.needsReview = false; afterChange(); recordSheet(r.id); },
  reviewFormal: d => {
    const r = findInf(d.id);
    UI.flow = { type: 'loanForm', id: null, convertFrom: r.id };
    openSheet(loanForm({ provider: r.person, balance: Debts.outstanding(r), kind: 'bank' }, 'saveLoanForm', L('Chuyển thành khoản vay', 'Convert to a formal loan')));
  },
  saveFlex: () => { const v = NLP.amount($('#flexMonthly').value) || +$('#flexMonthly').value.replace(/\D/g, ''); if (!(v > 0)) return; S.finance.flexMonthly = v; afterChange(); toast(L('Đã cập nhật kế hoạch', 'Plan updated')); }
};
function forgive(r) {
  r.status = 'forgiven'; r.forgivenAt = todayISO();
  S.events.unshift({ id: uid('ev'), type: 'paid', ts: Date.now(), title: r.dir === 'out' ? P(`${r.person} đã cho luôn ${vshort(Debts.outstanding({ ...r, status: 'confirmed' }))}`, `${r.person} forgave ${vshort(Debts.outstanding({ ...r, status: 'confirmed' }))}`) : P(`Bạn đã cho ${r.person} luôn khoản nợ`, `You forgave ${r.person}'s debt`), body: P('Khoản này không còn tính vào số dư.', 'It no longer counts in your balances.'), ref: {} });
  closeSheet(); afterChange(); toast(L('Đã đánh dấu đã xoá nợ', 'Marked as forgiven'));
}
document.addEventListener('change', e => {
  if (!e.target.dataset?.flex || !S.finance) return;
  S.finance.includeFlex = e.target.checked; afterChange();
});
