'use strict';
/* =========================================================
   Goldshell – Notifications, Quick Pay, Campaigns, Profile,
   Onboarding and record sheets
   ========================================================= */

/* ================= Notifications ================= */
function reminderText(name, amt, date) {
  const t = S.tone;
  if (t === 'funny') return L(`Đủ nắng hoa sẽ nở, đủ ngày thì trả ${name} ${vshort(amt)} thôi 😆 (${fmtDate(date)})`, `Enough sunshine and flowers bloom – and ${name} ${vshort(amt)} is due ${fmtDate(date)} 😆`);
  if (t === 'serious') return L(`Khoản thanh toán ${name} ${vnd(amt)} đến hạn ngày ${fmtDate(date, true)}.`, `Payment to ${name} of ${vnd(amt)} is due on ${fmtDate(date, true)}.`);
  return L(`Nhớ trả ${name} ${vshort(amt)} vào ${fmtDate(date)} nhé 🐢`, `Remember to pay ${name} ${vshort(amt)} on ${fmtDate(date)} 🐢`);
}
function notifList() {
  const out = [], t = todayISO(), rd = S.prefs.reminderDays;
  const snoozed = k => S.snooze[k] && S.snooze[k] > t;
  for (const l of Engine.active(S.loans)) {
    const n = nextDue(l), d = daysBetween(t, n.date), key = `loan:${l.id}:${n.cycle}`;
    if ((n.overdue || d <= rd) && !snoozed(key)) out.push({ key, type: n.overdue ? 'overdue' : 'due', ts: Date.now() - d * 1000, icon: I.cal, color: n.overdue ? '#FDE7E2' : '#FFF5D6',
      title: n.overdue ? L(`${l.provider} đã quá hạn ${-d} ngày`, `${l.provider} is ${-d} days overdue`) : L(`Sắp đến hạn: ${l.provider}`, `Due soon: ${l.provider}`),
      body: n.overdue ? L(`Bạn cần trả ${vnd(Engine.dueAmount(l))}. Nếu đang khó khăn, Shelly có thể cùng bạn xem lại kế hoạch – không sao cả.`, `You need to pay ${vnd(Engine.dueAmount(l))}. If things are tight, Shelly can review your plan with you – it's okay.`) : reminderText(l.provider, Engine.dueAmount(l), n.date),
      actions: [['quickPay', L('Trả ngay', 'Pay now'), { kind: 'loan', id: l.id }, 'gold'], ['snooze', L('Nhắc tôi sau', 'Remind me later'), { key }], ['push', L('Xem chi tiết', 'Details'), { screen: 'loan', id: l.id }]] });
  }
  for (const r of S.informal.filter(r => r.status !== 'paid' && r.due)) {
    const d = daysBetween(t, r.due), key = `inf:${r.id}`;
    if (snoozed(key)) continue;
    if (r.dir === 'out' && d <= rd) out.push({ key, type: d < 0 ? 'overdue' : 'due', ts: Date.now() - d * 1000, icon: I.outArrow, color: '#FDE7E2', title: d < 0 ? L(`Quá hạn trả ${r.person}`, `Overdue: ${r.person}`) : L(`Sắp trả ${r.person}`, `Pay ${r.person} soon`), body: reminderText(r.person, r.amount, r.due),
      actions: [['quickPay', L('Trả ngay', 'Pay now'), { kind: 'informal', id: r.id }, 'gold'], ['snooze', L('Nhắc tôi sau', 'Remind me later'), { key }], ['recordSheet', L('Xem chi tiết', 'Details'), { id: r.id }]] });
    if (r.dir === 'in' && d < 0) out.push({ key, type: 'owed', ts: Date.now() - 2e6, icon: I.inArrow, color: '#E3F5EA', title: L(`${r.person} chưa trả ${vshort(r.amount)}`, `${r.person} hasn't paid ${vshort(r.amount)} yet`), body: L(`${tx(r.desc)} · hẹn ${fmtDate(r.due)}. Gửi lời nhắc nhẹ nhàng, riêng tư?`, `${tx(r.desc)} · due ${fmtDate(r.due)}. Send a gentle, private reminder?`),
      actions: [['remind', L('Nhắc nhẹ', 'Nudge'), { id: r.id }, 'gold'], ['markReceived', L('Đã nhận', 'Received'), { id: r.id }], ['snooze', L('Nhắc tôi sau', 'Later'), { key }]] });
  }
  if (S.prefs.groups) for (const g of S.groups) {
    for (const m of g.messages) if (m.type === 'expense' && m.expense.confirmations.me === 'pending') {
      const key = `conf:${m.id}`; if (snoozed(key)) continue;
      out.push({ key, type: 'confirm', ts: m.ts, icon: I.users, color: '#EDE7FF', title: L(`${memberName(g, m.from)} ghi chi tiêu trong ${g.name}`, `${memberName(g, m.from)} added an expense in ${g.name}`), body: L(`${tx(m.expense.desc)} · phần của bạn ${vnd(m.expense.shares.me)}`, `${tx(m.expense.desc)} · your share ${vnd(m.expense.shares.me)}`),
        actions: [['expConfirm', L('Xác nhận', 'Confirm'), { gid: g.id, mid: m.id }, 'gold'], ['expDispute', L('Không đúng', 'Not right'), { gid: g.id, mid: m.id }], ['push', L('Xem nhóm', 'Open group'), { screen: 'group', id: g.id }]] });
    }
    const sd = settleDate(g), dd = daysBetween(t, sd), tr = groupTransfers(g).filter(x => x.from === 'me' || x.to === 'me'), key = `settle:${g.id}:${sd}`;
    if (tr.length && dd <= 5 && !snoozed(key)) out.push({ key, type: 'settle', ts: Date.now() - 3e6, icon: I.refresh, color: '#E3F1FF', title: L(`Quyết toán ${g.name} ${relDate(sd).toLowerCase()}`, `${g.name} settles ${relDate(sd).toLowerCase()}`), body: L('Shelly đã bù trừ các khoản qua lại để giảm số lần chuyển khoản.', 'Shelly netted everything out to minimise transfers.'), actions: [['settle', L('Xem quyết toán', 'View settlement'), { id: g.id }, 'gold'], ['snooze', L('Nhắc tôi sau', 'Later'), { key }]] });
  }
  for (const e of S.events) {
    if (e.type === 'offer' && !S.prefs.offers) continue;
    if (e.type === 'milestone' && !S.prefs.milestones) continue;
    const key = 'ev:' + e.id;
    const ref = e.ref || {};
    out.push({ key, type: e.type, ts: e.ts, event: true, icon: e.type === 'paid' ? I.check : e.type === 'milestone' ? I.spark : I.tag, color: e.type === 'paid' ? '#E3F5EA' : e.type === 'milestone' ? '#FFF5D6' : '#F5F5F5', title: tx(e.title), body: tx(e.body), sponsored: e.type === 'offer',
      actions: ref.screen ? [['push', L('Xem chi tiết', 'Details'), { screen: ref.screen, id: ref.id }]] : ref.tab ? [['go', L('Xem', 'View'), { tab: ref.tab }]] : [] });
  }
  return out;
}
function notifsScreen() {
  const list = notifList();
  const todo = list.filter(n => !n.event), feed = list.filter(n => n.event).sort((a, b) => b.ts - a.ts);
  const card = n => `<div class="notif ${S.read[n.key] ? 'read' : ''}">
    <span class="n-ico" style="background:${n.color}">${n.icon}</span>
    <div class="n-main"><div class="n-title">${esc(n.title)}${n.sponsored ? ` <span class="tag-sp">${L('Tài trợ', 'Sponsored')}</span>` : ''}</div><div class="n-body">${esc(n.body)}</div>
      ${n.event ? `<div class="tiny muted">${timeAgo(n.ts)}</div>` : ''}
      ${n.actions.length ? `<div class="n-acts">${n.actions.map(([act, label, args, style]) => `<button class="btn btn-xs ${style === 'gold' ? 'btn-gold' : 'btn-ghost'}" data-act="${act}" ${Object.entries(args).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')} data-nkey="${n.key}">${label}</button>`).join('')}</div>` : ''}
    </div></div>`;
  return `<div class="layer-head"><button class="icon-btn" data-act="back" aria-label="${L('Quay lại', 'Back')}">${I.back}</button><h2>${L('Thông báo', 'Notifications')}</h2><div class="row-flex"><button class="link" data-act="readAll">${L('Đọc hết', 'Mark all read')}</button><button class="icon-btn" data-act="notifPrefs" aria-label="${L('Cài đặt thông báo', 'Notification settings')}">${I.gear}</button></div></div>
    <div class="layer-body">${demoNote()}
    ${todo.length ? `<div class="sec-head"><h2>${L('Cần làm', 'To do')} <span class="count">${todo.length}</span></h2></div><div class="notif-list">${todo.map(card).join('')}</div>`
      : `<div class="card cream center-col">${shelly(90, 'celebrate')}<b>${L('Không có gì cần làm. Tuyệt!', 'Nothing to do. Nice!')}</b></div>`}
    <div class="sec-head mt16"><h2>${L('Gần đây', 'Recent')}</h2></div>
    <div class="notif-list">${feed.map(card).join('')}</div>
    <p class="tiny muted center mt16">${L('Nhắc nhở chỉ gửi riêng cho bạn – Goldshell không bao giờ công khai khoản nợ của ai.', 'Reminders are private to you – Goldshell never exposes anyone\'s debts publicly.')}</p>
  </div>`;
}
function notifPrefsSheet() {
  const p = S.prefs;
  const tg = (k, label, sub) => `<label class="tgl-row"><span><b>${label}</b>${sub ? `<span class="tiny muted">${sub}</span>` : ''}</span><input type="checkbox" class="tgl" data-pref="${k}" ${p[k] ? 'checked' : ''}></label>`;
  openSheet(`<h2 class="sheet-title">${L('Cài đặt thông báo', 'Notification settings')}</h2>
    <div class="field"><label>${L('Nhắc trước hạn', 'Remind me before due date')}</label><div class="seg">${[1, 3, 5, 7].map(d => `<button class="${p.reminderDays === d ? 'on' : ''}" data-act="setReminder" data-d="${d}">${d} ${L('ngày', d > 1 ? 'days' : 'day')}</button>`).join('')}</div></div>
    ${tg('groups', L('Yêu cầu từ nhóm', 'Group requests'), L('Xác nhận chi tiêu, quyết toán', 'Expense confirmations, settlements'))}
    ${tg('milestones', L('Cột mốc & thành tích', 'Milestones & achievements'))}
    ${tg('offers', L('Ưu đãi đối tác', 'Partner offers'), L('Luôn được đánh dấu “Tài trợ”', 'Always labelled “Sponsored”'))}
    ${tg('quiet', L('Không làm phiền 22:00–07:00', 'Quiet hours 22:00–07:00'))}
    <div id="pushRow"></div>
    ${isLive() ? `<label class="tgl-row"><span><b>${L('Email nhắc hạn', 'Reminder emails')}</b><span class="tiny muted">${L(`Gửi tới ${esc(S.profile?.email || '')} khi có khoản sắp đến hạn`, `Sent to ${esc(S.profile?.email || '')} when something is coming due`)}</span></span><input type="checkbox" class="tgl" data-pref="emailReminders" ${p.emailReminders !== false ? 'checked' : ''}></label>` : ''}
    <button class="btn btn-ghost btn-block mt12" data-act="toneSheet">${I.smile} ${L('Phong cách nhắc nhở của Shelly', 'Shelly\'s reminder style')}</button>`);
  if (isLive()) pushRowHTML().then(h => { const el = $('#pushRow'); if (el) el.innerHTML = h; });
}
function toneSheet() {
  const opts = [['funny', '😆', P('Hài hước', 'Humorous')], ['friendly', '🐢', P('Thân thiện', 'Friendly')], ['serious', '📋', P('Nghiêm túc', 'Serious')]];
  const cur = S.tone;
  openSheet(`<h2 class="sheet-title">${L('Phong cách của Shelly', 'Shelly\'s style')}</h2>
    <div class="pick-list">${opts.map(([k, e, n]) => { const saved = S.tone; S.tone = k; const sample = reminderText('TPBank', 1900000, addDays(todayISO(), 3)); S.tone = saved; return `<button class="pick tone ${cur === k ? 'on' : ''}" data-act="setTone" data-t="${k}"><span class="tone-e">${e}</span><span class="row-main"><b>${esc(tx(n))}</b><span class="tiny muted">“${esc(sample)}”</span></span>${cur === k ? I.check : ''}</button>`; }).join('')}</div>
    <p class="tiny muted mt8">${L('Khi bạn gặp khó khăn tài chính, Shelly sẽ tự động dùng giọng điệu nhẹ nhàng, hỗ trợ.', 'When you\'re going through financial difficulty, Shelly automatically switches to a gentle, supportive tone.')}</p>`);
}

/* ================= Quick Pay ================= */
function payTarget(ds) {
  if (ds.kind === 'loan' || ds.kind === 'extra') {
    const l = findLoan(ds.id); if (!l) return null;
    const n = nextDue(l);
    if (ds.kind === 'loan') return { kind: 'loan', id: l.id, cycle: n.cycle, due: n.date, name: l.provider, amount: Math.round(Engine.dueAmount(l)), account: `${l.provider} · ${L('Mã HĐ', 'Contract')} ${l.id.toUpperCase().slice(-4)}••••${String(l.payDay).padStart(2, '0')}`, memo: `GS ${l.provider.replace(/\s/g, '').toUpperCase()} ${n.cycle.replace('-', '')}` };
    const fee = (l.prepayFee || 0) / 100, amt = Math.min(+ds.amount, Math.round(l.balance * (1 + fee)));
    return { kind: 'extra', id: l.id, name: l.provider, amount: amt, fee: Math.round(amt - amt / (1 + fee)), account: `${l.provider} · ${L('Trả trước hạn', 'Early repayment')}`, memo: `GS ${l.provider.replace(/\s/g, '').toUpperCase()} TRA TRUOC` };
  }
  if (ds.kind === 'informal') { const r = findInf(ds.id); if (!r) return null; return { kind: 'informal', id: r.id, name: r.person, amount: r.amount, due: r.due, account: `${NLP.norm(r.person).toUpperCase()} · ••• ${(r.id.charCodeAt(4) * 97 % 1000).toString().padStart(3, '0')} (${L('mô phỏng', 'simulated')})`, memo: `GS ${NLP.norm(tx(r.desc)).toUpperCase().slice(0, 18)}` }; }
  if (ds.kind === 'group') { const g = findGroup(ds.gid); const nm = memberName(g, ds.to); return { kind: 'group', gid: g.id, to: ds.to, name: nm, amount: +ds.amount, account: `${NLP.norm(nm).toUpperCase()} · ••• 789 (${L('mô phỏng', 'simulated')})`, memo: `GS ${NLP.norm(g.name).toUpperCase().slice(0, 16)}` }; }
  return null;
}
function startQuickPay(ds) {
  const t = payTarget(ds); if (!t) return;
  if (t.kind === 'loan') { const l = findLoan(t.id); if ((l.paidCycles || []).includes(t.cycle)) return toast(L('Kỳ này đã được thanh toán', 'This instalment is already paid')); }
  UI.flow = { type: 'pay', step: 'review', t };
  renderPay(true);
}
const BANKS = ['SaoMai Bank', 'Lotus Bank', 'Sen Vàng Bank', 'Bamboo Bank', 'Mây Xanh Bank', 'Phượng Hồng Bank']; // fictional – simulation only
function renderPay(open) {
  const f = UI.flow, t = f.t; let h = '';
  if (isLive() && f.step === 'review') h = payLiveHTML(t);
  else if (f.step === 'review') {
    h = `<h2 class="sheet-title">${L('Trả nhanh', 'Quick Pay')}</h2>
      <div class="pay-card"><span class="muted tiny">${L('Số tiền', 'Amount')}</span><div class="pay-amt">${vnd(t.amount)}</div>
        <div class="kv"><div><span>${L('Người nhận', 'To')}</span><b>${esc(t.name)}</b></div><div><span>${L('Tài khoản', 'Account')}</span><b>${esc(t.account)}</b></div><div><span>${L('Nội dung', 'Reference')}</span><b>${esc(t.memo)}</b></div>${t.due ? `<div><span>${L('Hạn', 'Due')}</span><b>${fmtDate(t.due, true)}</b></div>` : ''}${t.fee ? `<div><span>${L('Gồm phí trả trước hạn', 'Incl. early repayment fee')}</span><b>${vnd(t.fee)}</b></div>` : ''}</div>
      </div>
      <div class="qr-wrap">${fakeQR(t.memo + t.amount, 132)}<span class="tiny muted">VietQR ${simTag(L('minh hoạ', 'illustrative'))}</span></div>
      <p class="tiny muted">${L('Thông tin đã được điền sẵn từ khoản nợ đã lưu. Bạn sẽ phê duyệt trong app ngân hàng của mình.', 'Details are prefilled from your saved record. You approve the payment in your own banking app.')}</p>
      <button class="btn btn-gold btn-block mt12" data-act="payStep" data-s="bank">${L('Mở app ngân hàng', 'Open banking app')}</button>`;
  } else if (f.step === 'bank') {
    h = `<button class="sheet-back" data-act="payStep" data-s="review">${I.back}</button><h2 class="sheet-title">${L('Chọn app ngân hàng', 'Choose your bank app')}</h2>
      <div class="bank-grid">${BANKS.map(b => `<button class="bank" data-act="payBank" data-b="${b}"><span>${b.split(' ')[0].slice(0, 3).toUpperCase()}</span>${b}</button>`).join('')}</div>
      <p class="tiny muted mt12">${simTag()} ${L('Bản mẫu mô phỏng liên kết (deep link) tới app ngân hàng.', 'The prototype simulates the bank app deep link.')}</p>`;
  } else if (f.step === 'auth') {
    h = `<div class="bank-sim"><div class="bs-banner">${L('MÔ PHỎNG · không phải app ngân hàng thật', 'SIMULATION · not a real banking app')}</div>
      <div class="bs-head">${esc(f.bank)}</div>
      <div class="bs-body"><span class="muted tiny">${L('Chuyển tiền tới', 'Transfer to')}</span><b>${esc(t.name)}</b><span class="tiny muted">${esc(t.account)}</span><div class="pay-amt">${vnd(t.amount)}</div><span class="tiny muted">${esc(t.memo)}</span></div>
      <div class="bs-note">${I.lock} ${L('Goldshell không bao giờ hỏi hay lưu mật khẩu, mã OTP của bạn. Bạn chỉ xác thực trong app ngân hàng.', 'Goldshell never asks for or stores your passwords or OTPs. You only authenticate inside your bank app.')}</div>
      <button class="btn btn-dark btn-block" data-act="payStep" data-s="verify">${L('Phê duyệt giao dịch (mô phỏng)', 'Approve payment (simulated)')}</button>
      <button class="btn btn-ghost btn-block mt8" data-act="closeSheet">${L('Huỷ', 'Cancel')}</button></div>`;
  } else if (f.step === 'verify') {
    h = `<div class="center-col pad">${shelly(90, 'think', 'bob')}<h2>${L('Đang kiểm tra giao dịch…', 'Checking the transaction…')}</h2><div class="spinner"></div><p class="tiny muted">${simTag()} ${L('Mô phỏng nhận dữ liệu giao dịch từ ngân hàng', 'Simulating bank transaction data')}</p></div>`;
    setTimeout(() => { if (UI.flow && UI.flow.type === 'pay' && UI.flow.step === 'verify') { UI.flow.step = 'confirm'; renderPay(); } }, 1300);
  } else if (f.step === 'confirm') {
    h = `<div class="center-col pad">${shelly(90, 'happy')}<h2>${L('Ngân hàng báo giao dịch thành công', 'The bank reports success')}</h2><p class="muted">${vnd(t.amount)} → ${esc(t.name)}</p><p class="tiny muted">${simTag()} ${L('Dữ liệu xác minh mô phỏng. Goldshell chỉ cập nhật khi bạn xác nhận.', 'Simulated verification data. Goldshell updates only after you confirm.')}</p>
      <button class="btn btn-gold btn-block mt12" data-act="payApply">${I.check} ${L('Cập nhật Goldshell', 'Update Goldshell')}</button><button class="btn btn-ghost btn-block mt8" data-act="closeSheet">${L('Giao dịch chưa thành công', 'It didn\'t go through')}</button></div>`;
  } else if (f.step === 'done') {
    h = `<div class="center-col pad">${shelly(110, 'celebrate', 'bounce')}<h2>${f.paidOff ? L('Hết nợ khoản này! 🎉', 'Loan paid off! 🎉') : L('Đã cập nhật ✓', 'All updated ✓')}</h2><p class="muted">${esc(tx(QUOTES[4]))}</p>
      ${f.remaining != null ? `<p>${L('Bạn còn phải trả', 'You still need to pay')} <b>${vnd(f.remaining)}</b></p>` : ''}
      <button class="btn btn-gold btn-block mt12" data-act="closeSheet">${L('Tuyệt', 'Great')}</button></div>`;
  }
  open ? openSheet(h) : setSheet(h);
}
function applyPayment() {
  const f = UI.flow, t = f.t, today = todayISO();
  if (t.kind === 'loan') {
    const l = findLoan(t.id);
    if (l.paidCycles.includes(t.cycle)) { closeSheet(); return toast(L('Kỳ này đã được ghi nhận', 'Already recorded')); }
    const i = Engine.interestOn(l, l.balance), pp = t.amount - i;
    l.balance = Math.max(0, l.balance - pp); l.paidCycles.push(t.cycle);
    S.payments.push({ id: uid('pay'), kind: 'loan', refId: l.id, name: l.provider, amount: t.amount, interest: Math.round(i), principalPart: Math.round(pp), date: today, onTime: today <= t.due, method: 'quickpay' });
    f.paidOff = l.balance <= 0.5; f.remaining = totalOwed();
  } else if (t.kind === 'extra') {
    const l = findLoan(t.id), fee = (l.prepayFee || 0) / 100, pp = Math.min(l.balance, t.amount / (1 + fee));
    l.balance = Math.max(0, l.balance - pp);
    S.payments.push({ id: uid('pay'), kind: 'loan', refId: l.id, name: l.provider, amount: t.amount, interest: 0, fee: t.amount - pp, principalPart: Math.round(pp), date: today, onTime: true, extra: true, method: 'quickpay' });
    if (S.finance) { const plan = Engine.plan(S.loans, S.finance, 'interest', null); const fromSavings = Math.max(0, t.amount - Math.max(0, plan.capacity)); S.finance.savings = Math.max(0, S.finance.savings - fromSavings); S.finance.extraPaid = { ym: ymKey(today), amount: t.amount }; }
    f.paidOff = l.balance <= 0.5; f.remaining = totalOwed();
  } else if (t.kind === 'informal') {
    const r = findInf(t.id); r.status = 'paid'; r.paidAt = today;
    S.payments.push({ id: uid('pay'), kind: 'paid', refId: r.id, name: r.person, amount: r.amount, date: today, onTime: !r.due || today <= r.due, method: 'quickpay' });
  } else if (t.kind === 'group') {
    recordSettlement(t.gid, 'me', t.to, t.amount, false);
  }
  S.events.unshift({ id: uid('ev'), type: 'paid', ts: Date.now(), title: P(`Đã thanh toán ${t.name} ${vshort(t.amount)}`, `Paid ${t.name} ${vshort(t.amount)}`), body: P('Thanh toán đã được xác nhận và cập nhật vào Goldshell.', 'Payment confirmed and updated in Goldshell.'), ref: t.kind === 'loan' || t.kind === 'extra' ? { screen: 'loan', id: t.id } : t.kind === 'group' ? { screen: 'group', id: t.gid } : {} });
  f.step = 'done';
  afterChange();
  celebrate();
  renderPay();
}

/* ================= Campaign detail & expression of interest ================= */
function campaignScreen({ id }) {
  const c = CAMPAIGNS.find(x => x.id === id); if (!c) return '';
  let fit = '';
  if (c.consolidate) {
    const cards = Engine.active(S.loans).filter(l => l.kind === 'card');
    if (cards.length) {
      const bal = sum(cards.map(l => l.balance)), nowI = sum(cards.map(l => Engine.interestOn(l, l.balance))), newI = bal * c.rate / 1200, fee = bal * 0.01;
      fit = `<div class="card cream mt12"><div class="card-title">${shelly(30, 'think')} ${L('Shelly tính thử cho bạn', 'Shelly ran the numbers')}</div>
        <p>${L(`Thẻ của bạn còn ${vnd(bal)}, lãi khoảng ${vnd(nowI)}/tháng. Nếu gộp ở mức ${pct(c.rate)}, lãi tháng đầu khoảng ${vnd(newI)} (phí xử lý ${vnd(fee)}).`, `Your cards have ${vnd(bal)} left, costing about ${vnd(nowI)}/month in interest. At ${pct(c.rate)} the first month would be about ${vnd(newI)} (plus ${vnd(fee)} processing fee).`)}</p>
        <p class="tiny muted">${L('Chỉ là ước tính, chưa gồm lãi thả nổi sau 12 tháng. Kế hoạch trả nợ của Shelly độc lập với quảng cáo này.', 'Estimate only; excludes the floating rate after 12 months. Shelly\'s repayment plan is independent of this ad.')}</p></div>`;
    }
  }
  const sec = (t, v, ico) => v ? `<div class="kv-block"><span>${ico} ${t}</span><p>${esc(tx(v))}</p></div>` : '';
  const applied = S.applications.find(a => a.campaignId === c.id);
  return `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button><h2>${esc(c.partner)}</h2><span class="w40"></span></div>
  <div class="layer-body">
    <section class="camp-hero" style="background:${c.bg}"><span class="tag-sp">${L('Nội dung tài trợ', 'Sponsored content')}</span><span class="camp-emoji big">${c.emoji}</span><span class="camp-partner"><i style="background:${c.accent}"></i>${esc(c.partner)} · ${L('đối tác mẫu', 'sample partner')}</span><h2>${esc(tx(c.name))}</h2><p>${esc(tx(c.head))}</p></section>
    <div class="card mt12">
      ${c.rate != null ? `<div class="kv-block"><span>${I.chart} ${L('Lãi suất', 'Interest rate')}</span><p><b class="big-s">${pct(c.rate)}</b>/${L('năm', 'yr')}${c.method ? ' · ' + (c.method === 'flat' ? L('lãi phẳng', 'flat') : L('dư nợ giảm dần', 'reducing balance')) : ''}${c.term ? ` · ${c.term[0]}–${c.term[1]} ${L('tháng', 'months')}` : ''}</p></div>` : ''}
      ${sec(L('Phí', 'Fees'), c.fee, I.tag)}${sec(L('Trả trước hạn', 'Early repayment'), c.prepay, I.bolt)}${sec(L('Điều kiện', 'Eligibility'), c.eligibility, I.user)}${sec(L('Cách trả', 'Repayment'), c.repay, I.cal)}
    </div>
    <div class="card coral-bg mt12"><div class="card-title">${I.info} ${L('Rủi ro chính', 'Key risks')}</div><p>${esc(tx(c.risks))}</p></div>
    ${fit}
    <p class="tiny muted mt12">${L('Goldshell nhận phí hiển thị từ đối tác. Goldshell không đảm bảo được duyệt và không khuyến khích vay thêm nếu chưa cần. Ưu đãi không ảnh hưởng tới gợi ý trả nợ của Shelly.', 'Goldshell is paid for this placement. Approval is not guaranteed and we don\'t encourage borrowing you don\'t need. Offers never affect Shelly\'s repayment advice.')}</p>
    ${applied ? `<div class="banner-note mt12">${I.check} ${L('Bạn đã gửi đăng ký quan tâm', 'You\'ve expressed interest')} · ${fmtDate(applied.date)}</div>` : `<button class="btn btn-gold btn-block mt12" data-act="eoiStart" data-id="${c.id}">${L('Tôi quan tâm', 'I\'m interested')}</button>`}
  </div>`;
}
function renderEOI(open) {
  const f = UI.flow, c = CAMPAIGNS.find(x => x.id === f.cid), d = f.d; let h = '';
  const dots = `<div class="sheet-steps"><span>${L('Bước', 'Step')} ${f.step}/3</span><div class="dots">${[1, 2, 3].map(i => `<i class="${i <= f.step ? 'on' : ''}"></i>`).join('')}</div></div>`;
  if (f.step === 1) h = dots + `<h2 class="sheet-title">${L('Thông tin liên hệ', 'Contact details')}</h2><div class="field"><label>${L('Họ tên', 'Full name')}</label><input class="inp" id="eoiName" value="${esc(d.name)}"></div><div class="field"><label>${L('Số điện thoại', 'Phone number')}</label><input class="inp" id="eoiPhone" inputmode="tel" value="${esc(d.phone)}" placeholder="09xx xxx xxx"></div><button class="btn btn-gold btn-block mt12" data-act="eoiNext">${L('Tiếp tục', 'Continue')}</button>`;
  else if (f.step === 2) h = dots + `<h2 class="sheet-title">${L('Thu nhập hàng tháng', 'Monthly income')}</h2><div class="pick-list">${[P('Dưới 10 triệu', 'Under 10M'), P('10–20 triệu', '10–20M'), P('20–40 triệu', '20–40M'), P('Trên 40 triệu', 'Over 40M')].map((o, i) => `<button class="pick ${d.income === i ? 'on' : ''}" data-act="eoiIncome" data-i="${i}"><span>${esc(tx(o))}</span>${d.income === i ? I.check : ''}</button>`).join('')}</div>`;
  else if (f.step === 3) h = dots + `<h2 class="sheet-title">${L('Đồng ý chia sẻ', 'Consent')}</h2><label class="tgl-row"><span>${L(`Tôi đồng ý để Goldshell gửi họ tên, số điện thoại và khoảng thu nhập cho ${c.partner} để họ liên hệ tư vấn. Không chia sẻ dữ liệu khoản nợ.`, `I agree that Goldshell shares my name, phone and income range with ${c.partner} so they can contact me. No debt data is shared.`)}</span><input type="checkbox" class="tgl" id="eoiConsent"></label><button class="btn btn-gold btn-block mt12" data-act="eoiSubmit">${L('Gửi đăng ký quan tâm', 'Send expression of interest')}</button><p class="tiny muted mt8">${simTag()} ${L('Không gửi dữ liệu thật tới đối tác.', 'No data is actually sent to the partner.')}</p>`;
  else h = `<div class="center-col pad">${shelly(100, 'celebrate')}<h2>${L('Đã gửi!', 'Sent!')}</h2><p class="muted">${L(`${c.partner} có thể liên hệ bạn trong 1–2 ngày làm việc. Hãy đọc kỹ hợp đồng – được duyệt hay không là do đối tác quyết định.`, `${c.partner} may contact you within 1–2 working days. Read the contract carefully – approval is the partner's decision.`)}</p><button class="btn btn-gold btn-block" data-act="closeSheet">${L('Xong', 'Done')}</button></div>`;
  open ? openSheet(h) : setSheet(h);
}

/* ================= Profile ================= */
function profileTab() {
  const u = S.user;
  const unlocked = ACHIEVEMENTS.filter(a => S.unlocked.includes(a.id));
  const item = (act, ico, label, sub, extra = '') => `<button class="set-row" data-act="${act}" ${extra}><span class="set-ico">${ico}</span><span class="row-main"><b>${label}</b>${sub ? `<span class="row-meta">${sub}</span>` : ''}</span>${I.right}</button>`;
  return `<div class="scr">
    <header class="top"><h1 class="title">${L('Cá nhân', 'Profile')}</h1>${bellBtn()}</header>
    <section class="card profile-card" data-act="editProfile">
      <span class="pf-photo">${u.photo ? `<img src="${u.photo}" alt="">` : shelly(56, 'happy')}</span>
      <span class="row-main"><b class="pf-name">${esc(u.name || L('Bạn', 'You'))}</b><span class="row-meta">${u.age ? L(`${u.age} tuổi`, `Age ${u.age}`) + ' · ' : ''}${L('Sửa hồ sơ', 'Edit profile')}</span></span>${I.edit}
    </section>
    <section class="sec">
      <div class="sec-head"><h2>${L('Thành tích', 'Achievements')} <span class="count">${unlocked.length}/${ACHIEVEMENTS.length}</span></h2><span class="pill grey">${I.lock} ${L('Riêng tư', 'Private')}</span></div>
      <div class="badges">${ACHIEVEMENTS.map(a => `<div class="badge ${S.unlocked.includes(a.id) ? 'on' : ''}"><span>${a.icon}</span><small>${esc(tx(a.name))}</small></div>`).join('')}</div>
    </section>
    <div class="set-group"><div class="set-title">${L('Tài chính', 'Money')}</div>
      ${item('editFinance', I.wallet, L('Thông tin tài chính', 'Financial info'), S.finance ? L(`Thu nhập ${vshort(S.finance.income)} · dự phòng ${vshort(S.finance.savings)}`, `Income ${vshort(S.finance.income)} · savings ${vshort(S.finance.savings)}`) : L('Chưa thiết lập', 'Not set up'))}
      ${item('openAgg', I.inArrow, L('Thống kê khoản thu', 'Money coming in'), vnd(sum(incomingItems().map(i => i.amount))), 'data-tab="in"')}
      ${item('openAgg', I.outArrow, L('Thống kê khoản vay', 'Loans & payments'), vnd(totalOwed()), 'data-tab="out"')}
      ${item('linkedAccounts', I.link, L('Tài khoản liên kết', 'Connected accounts'), L('Sắp ra mắt', 'Coming soon'))}
    </div>
    ${isLive() ? accountSection(item) : ''}
    <div class="set-group"><div class="set-title">${L('Cài đặt', 'Settings')}</div>
      <div class="set-row static"><span class="set-ico">${I.globe}</span><span class="row-main"><b>${L('Ngôn ngữ', 'Language')}</b></span><div class="seg sm"><button class="${S.lang === 'vi' ? 'on' : ''}" data-act="setLang" data-l="vi">VI</button><button class="${S.lang === 'en' ? 'on' : ''}" data-act="setLang" data-l="en">EN</button></div></div>
      ${item('notifPrefs', I.bell, L('Thông báo & nhắc nhở', 'Notifications & reminders'), L(`Nhắc trước ${S.prefs.reminderDays} ngày`, `${S.prefs.reminderDays} days before due`))}
      ${item('toneSheet', I.smile, L('Phong cách của Shelly', 'Shelly\'s style'), { funny: L('Hài hước', 'Humorous'), friendly: L('Thân thiện', 'Friendly'), serious: L('Nghiêm túc', 'Serious') }[S.tone])}
      ${item('privacySheet', I.shield, L('Quyền riêng tư & bảo mật', 'Privacy & security'))}
    </div>
    <div class="set-group"><div class="set-title">${L('Dữ liệu', 'Data')}</div>
      ${item('exportData', I.download, L('Xuất dữ liệu', 'Export my data'), 'JSON')}
      ${isLive() ? '' : item('resetDemo', I.refresh, L('Khôi phục dữ liệu mẫu', 'Restore sample data'))}
      ${isLive() && DemoData.hasDemo() ? item('clearDemo', I.trash, L('Xoá dữ liệu mẫu', 'Clear demo data'), L('Chỉ xoá các bản ghi hư cấu', 'Removes only the fictional records')) : ''}
      ${isLive() && !DemoData.hasDemo() && S.demo?.eligible ? item('restoreDemoData', I.refresh, L('Khôi phục dữ liệu mẫu', 'Restore demo data'), L('Thêm lại 15 bản ghi hư cấu', 'Add the 15 fictional records back')) : ''}
      ${!isLive() && Cloud.enabled ? item('leaveDemo', I.user, L('Đăng nhập với Google', 'Sign in with Google'), L('Thoát bản dùng thử', 'Leave the trial')) : ''}
      <button class="set-row danger" data-act="deleteData"><span class="set-ico">${I.trash}</span><span class="row-main"><b>${L('Xoá toàn bộ dữ liệu', 'Delete all my data')}</b></span></button>
    </div>
    <div class="set-group"><div class="set-title">${L('Về Goldshell', 'About')}</div>${item('aboutSheet', I.info, isLive() ? L('Về Goldshell', 'About Goldshell') : L('Về bản mẫu này', 'About this prototype'), L('Tính năng thật & mô phỏng', 'What\'s real vs simulated'))}</div>
    <p class="tiny muted center mt16">Goldshell · ${L('Nợ nhỏ, nợ to. Shelly nhớ cho.', 'Small debts. Big peace of mind.')}</p>
  </div>`;
}
function aboutSheet() {
  const real = [P('Tính toán trả nợ, so sánh 6 chiến lược, thử cú sốc', 'Repayment maths, 6-strategy comparison, stress tests'), P('Ghi nợ bằng ngôn ngữ tự nhiên (luật, không dùng AI thật)', 'Natural-language recording (rule-based, no real AI)'), P('Chia tiền nhóm, bù trừ & quyết toán', 'Group splitting, netting & settlement'), P('Lưu dữ liệu trên máy (localStorage)', 'On-device storage (localStorage)'), P('Song ngữ Việt – Anh', 'Vietnamese & English')];
  const sim = [P('Đọc ảnh hợp đồng/hoá đơn (dùng kết quả mẫu)', 'Contract/receipt reading (sample result)'), P('App ngân hàng, VietQR, xác minh giao dịch', 'Bank app, VietQR, transaction verification'), P('Bạn bè xác nhận qua link web', 'Friends confirming via web link'), P('Gửi đăng ký tới đối tác, quảng cáo', 'Partner applications, advertising'), P('SMS, thông báo đẩy', 'SMS & push notifications')];
  if (isLive()) {
    real.splice(0, real.length, P('Đăng nhập bằng Google, dữ liệu lưu trong tài khoản và đồng bộ giữa các thiết bị', 'Sign in with Google; data saved to your account and synced across devices'), P('Tính toán trả nợ, so sánh 6 chiến lược, thử cú sốc', 'Repayment maths, 6-strategy comparison, stress tests'), P('Nhóm chia tiền với thành viên thật, link mời, bù trừ & quyết toán', 'Groups with real members, invite links, netting & settlement'), P('Link xác nhận khoản nợ cho bạn bè (không cần tài khoản)', 'Debt confirmation links for friends (no account needed)'), P('Mã VietQR thật để chuyển khoản', 'Real VietQR codes for bank transfers'), P('Shelly dùng AI (Google Gemini) khi luật không hiểu tin nhắn, và để đọc ảnh hợp đồng/hoá đơn', 'Shelly uses AI (Google Gemini) when the rules can\'t parse a message, and to read contract/receipt photos'), P('Nhắc hạn trả qua thông báo đẩy và email; mời nhóm và gửi link xác nhận qua email', 'Due-date reminders by push and email; group invites and confirmation links by email'));
    sim.splice(0, sim.length, P('Xác minh giao dịch ngân hàng tự động (bạn tự bấm “đã trả”)', 'Automatic bank transaction checks (you mark payments yourself)'), P('Liên kết tài khoản ngân hàng', 'Connected bank accounts'), P('Ưu đãi đối tác (chưa có đối tác)', 'Partner offers (no partners yet)'), P('Khoá app bằng Face ID / vân tay', 'Face ID / fingerprint lock'));
  }
  openSheet(`<h2 class="sheet-title">${isLive() ? L('Về Goldshell', 'About Goldshell') : L('Về bản mẫu này', 'About this prototype')}</h2>
    <div class="card-title">✅ ${L('Hoạt động thật', 'Working for real')}</div><ul class="method">${real.map(x => `<li>${esc(tx(x))}</li>`).join('')}</ul>
    <div class="card-title mt12">🧪 ${isLive() ? L('Chưa có', 'Not yet available') : L('Mô phỏng (tích hợp tương lai)', 'Simulated (future integrations)')}</div><ul class="method">${sim.map(x => `<li>${esc(tx(x))}</li>`).join('')}</ul>
    <p class="tiny muted mt12">${L('Đối tác trong bản mẫu (SaoMai Bank, Lotus Wallet, Bamboo Finance) là hư cấu. Goldshell không cung cấp tư vấn đầu tư.', 'Partners in this prototype (SaoMai Bank, Lotus Wallet, Bamboo Finance) are fictional. Goldshell does not provide investment advice.')}</p>`);
}
function privacySheet() {
  openSheet(`<h2 class="sheet-title">${L('Quyền riêng tư & bảo mật', 'Privacy & security')}</h2>
    <label class="tgl-row"><span><b>${L('Cho phép chia sẻ thành tích', 'Allow sharing achievements')}</b><span class="tiny muted">${L('Mặc định tắt. Thẻ chia sẻ không bao giờ hiện số tiền.', 'Off by default. Share cards never show amounts.')}</span></span><input type="checkbox" class="tgl" data-pref="shareAchievements" ${S.prefs.shareAchievements ? 'checked' : ''}></label>
    <label class="tgl-row"><span><b>${L('Khoá app bằng Face ID / vân tay', 'Lock with Face ID / fingerprint')}</b><span class="tiny muted">${simTag()}</span></span><input type="checkbox" class="tgl" data-pref="appLock" ${S.prefs.appLock ? 'checked' : ''}></label>
    <ul class="method mt12">
      <li>${L('Goldshell không bán dữ liệu khoản nợ và không dùng dữ liệu tài chính để quảng cáo nhắm mục tiêu.', 'Goldshell never sells debt data or uses financial data for targeted ads.')}</li>
      <li>${L('Không lưu mật khẩu ngân hàng, mã OTP hay thông tin đăng nhập.', 'No bank passwords, OTPs or login credentials are stored.')}</li>
      <li>${L('Nhà tuyển dụng (gói phúc lợi tài chính) không bao giờ thấy khoản nợ cá nhân.', 'Employers (wellness plans) never see individual debts.')}</li>
    </ul>`);
}

/* ================= Onboarding ================= */
function renderOnboarding() {
  const step = UI.onb || 1;
  $('#main').innerHTML = ''; $('#nav').innerHTML = '';
  $('#layer').classList.remove('open');
  const o = $('#onb'); o.classList.add('open');
  if (step === 1) o.innerHTML = `<div class="onb-in">
      <div class="onb-art">${shelly(190, 'happy', 'bob')}<div class="onb-glow"></div></div>
      <h1 class="onb-brand">Goldshell</h1>
      <p class="onb-tag">Nợ nhỏ, nợ to. Shelly nhớ cho.<br><span>Small debts. Big peace of mind.</span></p>
      <div class="onb-langs"><button class="btn btn-gold btn-block" data-act="onbLang" data-l="vi">🇻🇳 Tiếng Việt</button><button class="btn btn-dark btn-block" data-act="onbLang" data-l="en">🇬🇧 English</button></div>
    </div>`;
  else o.innerHTML = `<div class="onb-in">
      <div class="onb-art">${shelly(150, 'wink', 'bob')}</div>
      <div class="onb-bubble">${L('Chào bạn! Mình là <b>Shelly</b>, chú rùa vàng giữ chữ tín. Mình nhớ giúp bạn ai nợ ai, nhắc hạn trả và tính cách trả nợ đỡ tốn lãi nhất – không phán xét gì đâu. 💛', 'Hi! I\'m <b>Shelly</b>, a golden turtle who never forgets. I remember who owes whom, remind you of due dates and work out the cheapest way to repay – no judgement. 💛')}</div>
      <div class="field"><label>${L('Mình nên gọi bạn là gì? (không bắt buộc)', 'What should I call you? (optional)')}</label><input class="inp big-inp" id="onbName" placeholder="${L('Tên của bạn', 'Your name')}" maxlength="30" value="${esc(S.user.name || '')}"></div>
      ${isLive() && S.profile?.email ? `<p class="tiny muted">${L(`Bạn bè có thể thêm bạn vào nhóm bằng ${esc(S.profile.email)}.`, `Friends can add you to groups with ${esc(S.profile.email)}.`)}</p>` : ''}
      <button class="btn btn-gold btn-block" data-act="onbDone">${L('Bắt đầu', 'Let\'s go')}</button>
      <button class="link center mt8" data-act="onbSkip">${L('Bỏ qua', 'Skip')}</button>
      <p class="tiny muted center">${isLive() ? L('Dữ liệu được lưu an toàn trong tài khoản Goldshell của bạn.', 'Your data is saved securely in your Goldshell account.') : L('Dữ liệu chỉ lưu trên máy của bạn. Bản mẫu có sẵn dữ liệu ví dụ.', 'Data stays on your device. The prototype comes with sample data.')}</p>
    </div>`;
}

/* ================= Sheets: records, loans, finance, profile ================= */
function recordSheet(id) {
  const r = findInf(id); if (!r) return;
  const st = recStatus(r);
  const stLabel = { confirmed: L('Đã xác nhận', 'Confirmed'), pending: L('Chờ xác nhận', 'Pending'), disputed: L('Bị báo chưa đúng', 'Disputed'), overdue: L('Quá hạn', 'Overdue'), paid: r.dir === 'in' ? L('Đã nhận', 'Received') : L('Đã trả', 'Paid') }[st];
  const acts = [];
  if (st !== 'paid' && r.dir === 'in') { acts.push(`<button class="btn btn-gold btn-block" data-act="markReceived" data-id="${r.id}">${I.check} ${L('Đã nhận tiền', 'Mark as received')}</button>`); acts.push(`<button class="btn btn-ghost btn-block mt8" data-act="remind" data-id="${r.id}">${I.bell} ${L(`Nhắc nhẹ ${r.person}`, `Nudge ${r.person}`)}</button>`); }
  if (st !== 'paid' && r.dir === 'out') acts.push(`<button class="btn btn-gold btn-block" data-act="quickPay" data-kind="informal" data-id="${r.id}">${I.bolt} ${L('Trả ngay', 'Pay now')}</button>`);
  if (r.status === 'pending' || r.status === 'disputed') acts.push(`<button class="btn btn-ghost btn-block mt8" data-act="shareConfirm" data-id="${r.id}">${I.link} ${L('Gửi link xác nhận', 'Send confirmation link')}</button>`);
  openSheet(`<div class="rec-head">${avatar(r.person, 52)}<div><span class="pill ${r.dir === 'in' ? 'green' : 'coral'}">${r.dir === 'in' ? L('Người khác nợ bạn', 'Owes you') : L('Bạn nợ', 'You owe')}</span><h2>${esc(r.person)} ${DemoData.isDemo(r) ? demoTag() : ''}</h2></div></div>
    <div class="ccard-amt">${vnd(r.amount)}</div>
    <div class="kv"><div><span>${L('Nội dung', 'For')}</span><b>${esc(tx(r.desc))}</b></div><div><span>${r.dir === 'in' ? L('Ngày nhận', 'Expected') : L('Ngày cần trả', 'Due date')}</span><b>${r.due ? fmtDate(r.due, true) : L('Không hẹn', 'No date')}</b></div><div><span>${L('Trạng thái', 'Status')}</span><b>${stLabel}${r.paidAt ? ' · ' + fmtDate(r.paidAt) : ''}</b></div><div><span>${L('Ghi ngày', 'Recorded')}</span><b>${fmtDate(r.created, true)}</b></div>${r.terms ? `<div><span>${L('Thoả thuận', 'Arrangement')}</span><b>${esc(tx(r.terms))}</b></div>` : ''}</div>
    <div class="mt16">${acts.join('')}</div>
    <div class="row-btns mt12"><button class="btn btn-ghost" data-act="editRecord" data-id="${r.id}">${I.edit} ${L('Sửa', 'Edit')}</button><button class="btn btn-ghost danger" data-act="deleteRecord" data-id="${r.id}">${I.trash} ${L('Xoá', 'Delete')}</button></div>`);
}
function recordForm(d, saveAct, title) {
  return `<h2 class="sheet-title">${title}</h2>
    <div class="seg" id="rfDir"><button class="${d.dir === 'in' ? 'on' : ''}" data-act="rfDir" data-d="in">${L('Người khác nợ tôi', 'They owe me')}</button><button class="${d.dir === 'out' ? 'on' : ''}" data-act="rfDir" data-d="out">${L('Tôi nợ người khác', 'I owe them')}</button></div>
    <div class="field mt12"><label>${L('Người', 'Person')}</label><input class="inp" id="rfPerson" value="${esc(d.person || '')}"></div>
    <div class="field"><label>${L('Số tiền (₫)', 'Amount (₫)')}</label><input class="inp" id="rfAmount" inputmode="numeric" value="${d.amount ? Math.round(d.amount) : ''}" placeholder="60000"></div>
    <div class="field"><label>${L('Nội dung', 'For')}</label><input class="inp" id="rfDesc" value="${esc(tx(d.desc) || '')}"></div>
    <div class="field"><label>${L('Ngày hẹn trả', 'Due date')}</label><input class="inp" type="date" id="rfDue" value="${d.due || ''}"></div>
    <button class="btn btn-gold btn-block mt12" data-act="${saveAct}" data-dir="${d.dir}">${L('Lưu', 'Save')}</button>`;
}
function readRecordForm() {
  const dir = $('#rfDir .on')?.dataset.d || 'in';
  const amount = NLP.amount($('#rfAmount').value) || +$('#rfAmount').value.replace(/\D/g, '');
  const person = $('#rfPerson').value.trim(), descTxt = $('#rfDesc').value.trim();
  if (!person || !amount) { toast(L('Cần nhập tên và số tiền', 'Name and amount are required')); return null; }
  return { dir, person, amount, desc: descTxt ? P(descTxt, descTxt) : P('Khoản chi chung', 'Shared spending'), due: $('#rfDue').value || null };
}
function loanForm(d, saveAct, title, id = '') {
  const n = (k, v, ph, extra = '') => `<input class="inp" id="lf_${k}" inputmode="decimal" value="${v ?? ''}" placeholder="${ph}" ${extra}>`;
  return `<h2 class="sheet-title">${title}</h2>
    <div class="field"><label>${L('Bên cho vay', 'Lender')}</label><input class="inp" id="lf_provider" value="${esc(d.provider || '')}" placeholder="VD: Home Credit"></div>
    <div class="field"><label>${L('Loại', 'Type')}</label><select class="inp" id="lf_kind">${['bank', 'consumer', 'card', 'bnpl'].map(k => `<option value="${k}" ${d.kind === k ? 'selected' : ''}>${esc(tx(kindLabel(k)))}</option>`).join('')}</select></div>
    <div class="inline2"><div class="field"><label>${L('Bạn còn phải trả', 'Still to pay')}</label>${n('balance', d.balance ? Math.round(d.balance) : '', '20000000')}</div><div class="field"><label>${L('Mỗi tháng trả', 'Monthly payment')}</label>${n('monthly', d.monthly ? Math.round(d.monthly) : '', '2000000')}</div></div>
    <div class="inline2"><div class="field"><label>${L('Lãi suất %/năm', 'Rate % / year')}</label>${n('rate', d.rate, '20')}</div><div class="field"><label>${L('Ngày trả hàng tháng', 'Day due each month')}</label>${n('payDay', d.payDay, '15')}</div></div>
    <div class="inline2"><div class="field"><label>${L('Cách tính lãi', 'Interest method')}</label><select class="inp" id="lf_method"><option value="reducing" ${d.method !== 'flat' ? 'selected' : ''}>${L('Dư nợ giảm dần', 'Reducing')}</option><option value="flat" ${d.method === 'flat' ? 'selected' : ''}>${L('Lãi phẳng', 'Flat')}</option></select></div><div class="field"><label>${L('Phí trả trước %', 'Early fee %')}</label>${n('prepayFee', d.prepayFee ?? '', '0')}</div></div>
    <div class="field"><label>${L('Ngày kết thúc (nếu có)', 'Final repayment date (if any)')}</label><input class="inp" type="date" id="lf_endDate" value="${d.endDate || ''}"></div>
    <button class="btn btn-gold btn-block mt12" data-act="${saveAct}" data-id="${id}">${L('Lưu', 'Save')}</button>`;
}
function readLoanForm() {
  const v = k => $('#lf_' + k).value.trim();
  const num = k => { const x = v(k); if (x === '') return null; const a = NLP.amount(x); return a && /[a-z]/i.test(x) ? a : +x.replace(/[^\d.]/g, ''); };
  const d = { provider: v('provider'), kind: v('kind'), balance: num('balance'), monthly: num('monthly'), rate: v('rate') === '' ? null : +v('rate').replace(',', '.'), payDay: +v('payDay') || null, method: v('method'), prepayFee: v('prepayFee') === '' ? null : +v('prepayFee').replace(',', '.'), endDate: v('endDate') || null };
  if (!d.provider || !d.balance || !d.monthly || d.rate == null || !d.payDay) { toast(L('Cần: bên cho vay, số tiền, mỗi tháng, lãi suất, ngày trả', 'Need: lender, balance, monthly, rate, due day')); return null; }
  return d;
}
function financeSheet() {
  const f = S.finance || {};
  const fld = (k, label, ph) => `<div class="field"><label>${label}</label><input class="inp" id="ff_${k}" inputmode="numeric" value="${f[k] != null ? Math.round(f[k]) : ''}" placeholder="${ph}"></div>`;
  openSheet(`<h2 class="sheet-title">${L('Thông tin tài chính', 'Financial info')}</h2>
    ${fld('income', L('Thu nhập thực nhận mỗi tháng', 'Monthly take-home income'), '28000000')}
    ${fld('expenses', L('Chi tiêu thiết yếu mỗi tháng (không gồm trả nợ)', 'Essential monthly costs (excl. debt)'), '12000000')}
    ${fld('savings', L('Tiền tiết kiệm dùng được ngay', 'Savings you can access now'), '40000000')}
    <div class="field"><label>${L('Giữ dự phòng đủ sống', 'Keep an emergency cushion of')}</label><div class="seg" id="ffMonths">${[1, 3, 6].map(m => `<button class="${(f.reserveMonths || 3) === m ? 'on' : ''}" data-act="segPick" data-v="${m}">${m} ${L('tháng', 'mo')}</button>`).join('')}</div></div>
    <p class="tiny muted">${L(`Trả nợ bắt buộc (${vshort(Engine.mandatory(S.loans))}/tháng) được lấy tự động từ Ví vay.`, `Required repayments (${vshort(Engine.mandatory(S.loans))}/month) come from your wallet automatically.`)}</p>
    <button class="btn btn-gold btn-block mt12" data-act="saveFinance">${L('Lưu & tính lại', 'Save & recalculate')}</button>
    ${S.finance ? '' : `<button class="btn btn-ghost btn-block mt8" data-act="sampleFinance">${L('Dùng số liệu ví dụ', 'Use example numbers')}</button>`}`);
}
function profileSheet() {
  openSheet(`<h2 class="sheet-title">${L('Hồ sơ', 'Profile')}</h2>
    <div class="center-col"><label class="pf-photo big" for="photoInput">${S.user.photo ? `<img src="${S.user.photo}" alt="">` : shelly(70, 'happy')}<span class="pf-edit">${I.camera}</span></label></div>
    <div class="field"><label>${L('Tên', 'Name')}</label><input class="inp" id="pfName" value="${esc(S.user.name)}"></div>
    <div class="field"><label>${L('Tuổi (không bắt buộc)', 'Age (optional)')}</label><input class="inp" id="pfAge" inputmode="numeric" value="${esc(S.user.age)}"></div>
    <button class="btn btn-gold btn-block mt12" data-act="saveProfile">${L('Lưu', 'Save')}</button>`);
}
function addLoanSheet() {
  openSheet(`<h2 class="sheet-title">${L('Thêm khoản vay', 'Add a loan')}</h2>
    <div class="pick-list">
      <button class="pick" data-act="starterOpen" data-s="loan"><span class="set-ico">${I.chat}</span><span class="row-main"><b>${L('Kể cho Shelly', 'Tell Shelly')}</b><span class="tiny muted">${L('“Vay Home Credit 20 triệu, mỗi tháng 2 triệu…”', '“Home Credit 20M, 2M a month…”')}</span></span>${I.right}</button>
      <button class="pick" data-act="pickFileChat"><span class="set-ico">${I.doc}</span><span class="row-main"><b>${L('Tải hợp đồng / sao kê', 'Upload contract / statement')}</b><span class="tiny muted">${L('Shelly đọc giúp bạn', 'Shelly reads it for you')} · ${isLive() ? 'AI' : L('mô phỏng', 'simulated')}</span></span>${I.right}</button>
      <button class="pick" data-act="manualLoan"><span class="set-ico">${I.edit}</span><span class="row-main"><b>${L('Nhập tay', 'Enter manually')}</b></span>${I.right}</button>
    </div>`);
}
function remindSheet(id) {
  const r = findInf(id); if (!r) return;
  const m = { funny: L(`Ê ${r.person}, Shelly nhắc nhẹ: ${tx(r.desc).toLowerCase()} ${vshort(r.amount)} nè 🐢 Tình bạn là mãi mãi, khoản nợ thì không nên 😆`, `Hey ${r.person}, Shelly here with a tiny nudge: ${tx(r.desc).toLowerCase()} ${vshort(r.amount)} 🐢 Friendship is forever, debts shouldn't be 😆`),
    friendly: L(`Chào ${r.person}, nhắc nhẹ khoản ${tx(r.desc).toLowerCase()} ${vshort(r.amount)} hôm trước nhé. Cảm ơn bạn nhiều! 🐢`, `Hi ${r.person}, just a gentle reminder about the ${tx(r.desc).toLowerCase()} – ${vshort(r.amount)}. Thanks so much! 🐢`),
    serious: L(`Chào ${r.person}, mình nhắc khoản ${vnd(r.amount)} (${tx(r.desc)})${r.due ? ' hẹn ngày ' + fmtDate(r.due, true) : ''}. Cảm ơn bạn.`, `Hi ${r.person}, a reminder about ${vnd(r.amount)} (${tx(r.desc)})${r.due ? ' due ' + fmtDate(r.due, true) : ''}. Thank you.`) }[S.tone];
  openSheet(`<h2 class="sheet-title">${L(`Nhắc nhẹ ${r.person}`, `Nudge ${r.person}`)}</h2>
    <div class="reminder-card">${shelly(48, 'wink')}<p id="remindText">${esc(m)}</p></div>
    <p class="tiny muted">${L('Tin nhắn riêng, chỉ gửi cho người này. Không bao giờ đăng công khai.', 'A private message to this person only. Never posted publicly.')}</p>
    <button class="btn btn-gold btn-block mt12" data-act="copyRemind">${L('Sao chép tin nhắn', 'Copy message')}</button>
    <button class="btn btn-ghost btn-block mt8" data-act="shareConfirm" data-id="${r.id}">${I.link} ${L('Gửi kèm link xác nhận', 'Send with a confirmation link')} ${isLive() ? '' : simTag()}</button>`);
}
