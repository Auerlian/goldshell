'use strict';
/* =========================================================
   Goldshell – Smart Loan Wallet, Debt Aggregation, Loan detail,
   Repayment Planner and Stress Test
   ========================================================= */

function debtChart(height = 170) {
  const hist = balanceHistory(6);
  const plan = currentPlan();
  const base = plan && plan.runs ? plan.runs.baseline.balLine : null;
  const rec = plan && plan.rec ? plan.runs[plan.rec.key].balLine : null;
  const proj = (UI.projMode === 'plan' && rec) ? rec : base || projectBaseline();
  const N = 6, ahead = 6;
  const pts = hist.map((h, i) => ({ v: h.v, label: fmtMonth(h.ym), tip: `${fmtMonth(h.ym)}: ${vnd(h.v)}`, mark: h.now }));
  const fut = [];
  for (let k = 1; k <= ahead; k++) { const ym = shiftYM(ymKey(todayISO()), k); const v = proj[Math.min(k, proj.length - 1)]; fut.push({ i: N + k, v, tip: `${fmtMonth(ym)} (${L('dự kiến', 'projected')}): ${vnd(v)}` }); }
  const series = [
    { name: 'hist', color: '#1C1B18', area: true, points: pts },
    { name: 'proj', color: '#E0A800', dashed: true, points: [{ i: N, v: hist[N].v, tip: `${L('Hôm nay', 'Today')}: ${vnd(hist[N].v)}` }, ...fut] }
  ];
  if (UI.projMode === 'plan' && rec && base) series.push({ name: 'base', color: '#C9C4B5', dashed: true, width: 1.8, hideDots: true, points: [{ i: N, v: hist[N].v }, ...Array.from({ length: ahead }, (_, k) => ({ i: N + k + 1, v: base[Math.min(k + 1, base.length - 1)], tip: `${L('Theo lịch cũ', 'Current plan')}: ${vnd(base[Math.min(k + 1, base.length - 1)])}` }))] });
  const labels = [...hist.map((h, i) => i % 2 === 0 ? fmtMonth(h.ym) : ''), ...Array.from({ length: ahead }, (_, k) => (k % 2 === 1 ? fmtMonth(shiftYM(ymKey(todayISO()), k + 1)) : ''))];
  const vals = series.flatMap(s => s.points.map(p => p.v)).filter(v => v != null);
  const yMin = Math.max(0, Math.floor(Math.min(...vals) * 0.85 / 1e6) * 1e6);
  return Charts.line({ series, height, xLabels: labels, nowIndex: N, yMin }) +
    `<div class="legend"><span><i class="lg solid"></i>${L('Đã qua', 'History')}</span><span><i class="lg dash"></i>${UI.projMode === 'plan' && rec ? L('Theo kế hoạch Shelly', 'Shelly\'s plan') : L('Dự kiến theo lịch', 'Projected')}</span>${UI.projMode === 'plan' && rec ? `<span><i class="lg dash grey"></i>${L('Lịch hiện tại', 'Current schedule')}</span>` : ''}</div>`;
}
function projectBaseline() {
  const ls = Engine.active(S.loans).map(l => ({ l, bal: l.balance })); const out = [sum(ls.map(x => x.bal))];
  for (let m = 1; m <= 12; m++) { for (const x of ls) { if (x.bal <= 0) continue; const i = Engine.interestOn(x.l, x.bal); x.bal = Math.max(0, x.bal - (Math.min(x.l.monthly, x.bal + i) - i)); } out.push(sum(ls.map(x => x.bal))); }
  return out;
}

/* ================= Wallet tab ================= */
/** The black "still to pay" box. Used on the Loans tab and (tappable) on Home. */
function loanHeroHTML(link) {
  const ls = Engine.active(S.loans);
  const owe = totalLoanBalance(), paid = totalPaidPrincipal(), orig = sum(S.loans.map(l => l.principal || l.balance));
  const progress = orig ? clamp(1 - owe / orig, 0, 1) : 0;
  const plan = currentPlan(), rec = plan?.rec;
  const debtFree = rec?.debtFree || (() => { const m = Math.max(0, ...ls.map(l => Engine.remMonths(l))); return isFinite(m) && m > 0 ? addMonths(todayISO(), m) : null; })();
  return `<section class="card dark hero${link ? ' hero-link' : ''}"${link ? ' data-act="go" data-tab="wallet" role="button" tabindex="0"' : ''}>
      <div class="hero-row">
        <div><span class="muted-l">${L('Khoản vay còn phải trả', 'Loans still to pay')}</span><div class="hero-amt">${vnd(owe)}</div>
        <span class="muted-l">${L('Đã trả', 'Repaid')} <b class="gold-t">${vnd(paid)}</b> ${L('tiền gốc', 'principal')}</span></div>
        ${Charts.ring(progress, 78, 9, '#FFC400', '#3A3833', `${Math.round(progress * 100)}%`)}
      </div>
      <div class="hero-stats">
        <div><span>${L('Hết nợ dự kiến', 'Debt-free by')}</span><b>${debtFree ? fmtMonthYear(debtFree) : '—'}</b></div>
        <div><span>${L('Mỗi tháng', 'Monthly')}</span><b>${vshort(Engine.mandatory(S.loans))}</b></div>
        <div><span>${L('Tiết kiệm lãi', 'Interest saved')}</span><b class="gold-t">${rec && rec.interestSaved > 0 ? vshort(rec.interestSaved) : '—'}</b></div>
      </div>
    </section>`;
}
function walletTab() {
  const ls = Engine.active(S.loans), done = S.loans.filter(l => l.balance <= 0.5);
  const owe = totalLoanBalance(), paid = totalPaidPrincipal(), orig = sum(S.loans.map(l => l.principal || l.balance));
  const progress = orig ? clamp(1 - owe / orig, 0, 1) : 0;
  const plan = currentPlan(), rec = plan?.rec;
  const debtFree = rec?.debtFree || (() => { const m = Math.max(0, ...ls.map(l => Engine.remMonths(l))); return isFinite(m) && m > 0 ? addMonths(todayISO(), m) : null; })();
  const nexts = outgoingItems().filter(i => i.kind === 'loan').slice(0, 3);
  return `<div class="scr">
    <header class="top"><h1 class="title">${L('Ví vay thông minh', 'Smart Loan Wallet')}</h1><div class="row-flex">${bellBtn()}<button class="icon-btn gold" data-act="addLoan" aria-label="${L('Thêm khoản vay', 'Add loan')}">${I.plus}</button></div></header>

    ${demoNote()}
    ${loanHeroHTML()}
    ${debtTotalsHTML()}

    ${plannerEntry(plan)}

    <section class="sec">
      <div class="sec-head"><h2>${L('Diễn biến khoản nợ', 'Debt progress')}</h2>${rec ? `<div class="seg sm"><button class="${UI.projMode === 'plan' ? 'on' : ''}" data-act="projMode" data-m="plan">${L('Kế hoạch', 'Plan')}</button><button class="${UI.projMode !== 'plan' ? 'on' : ''}" data-act="projMode" data-m="base">${L('Theo lịch', 'Schedule')}</button></div>` : ''}</div>
      <div class="card">${debtChart()}</div>
    </section>

    <section class="sec">
      <div class="sec-head"><h2>${L('Sắp đến hạn', 'Coming up')}</h2></div>
      <div class="card lw-up"><div class="rows">${nexts.map(i => { const l = findLoan(i.id); return `<div class="row">
          <span class="lw-media" data-act="push" data-screen="loan" data-id="${i.id}">${Lenders.html(l)}</span>
          <span class="row-main" data-act="push" data-screen="loan" data-id="${i.id}"><span class="row-title">${esc(i.name)}</span><span class="row-meta ${i.status === 'overdue' ? 'coral-t' : ''}"><b class="lw-amt">${vshort(i.amount)}</b> · <span class="lw-when">${relDate(i.due) === fmtDate(i.due) ? fmtDate(i.due) : relDate(i.due)}</span>${relDate(i.due) === fmtDate(i.due) ? '' : ` · <span class="lw-when">${fmtDate(i.due)}</span>`}</span></span>
          ${payButton(l)}</div>`; }).join('') || `<div class="empty">${L('Không có khoản nào', 'Nothing due')}</div>`}</div></div>
    </section>

    <section class="sec">
      <div class="sec-head"><h2>${I.wallet} ${L('Khoản vay chính thức', 'Formal debts')} <span class="count">${ls.length}</span></h2><button class="link" data-act="openAgg" data-tab="out">${L('Thống kê', 'Statistics')} ${I.right}</button></div>
      <div class="loan-list">${ls.map(loanCard).join('')}${done.map(l => `<div class="loan-card done" data-act="push" data-screen="loan" data-id="${l.id}"><div class="lc-top"><b>${esc(l.provider)}</b><span class="pill green">${L('Đã trả xong 🎉', 'Paid off 🎉')}</span></div></div>`).join('')}</div>
      <button class="btn btn-ghost btn-block mt12" data-act="addLoan">${I.plus} ${L('Thêm khoản vay', 'Add a loan')}</button>
    </section>

    ${informalSection()}
    <section class="card soft-tile" data-act="push" data-screen="stress">
      <span class="tile-ico" style="background:#E3F1FF">${I.umbrella}</span>
      <span class="row-main"><b>${L('Thử cú sốc tài chính', 'Financial stress test')}</b><span class="row-meta">${L('Nếu mất việc hoặc lãi tăng, tiền dự phòng đủ dùng bao lâu?', 'If you lose income or rates rise, how long will your money last?')}</span></span>${I.right}
    </section>
  </div>`;
}

/** "Pay now" only when a real payment route exists (a saved lender account for VietQR); otherwise the user records it. */
const canPayLoan = l => !!(l && isLive() && l.payAccount && l.payAccount.bin && l.payAccount.account);
function payButton(l) {
  return canPayLoan(l)
    ? `<button class="btn btn-sm btn-dark" data-act="quickPay" data-kind="loan" data-id="${l.id}">${L('Trả ngay', 'Pay now')}</button>`
    : `<button class="btn btn-sm btn-ghost lw-rec" data-act="recordLoanPay" data-id="${l.id}">${L('Ghi nhận đã trả', 'Record payment')}</button>`;
}
/** Share of the borrowed amount repaid: from the original principal, or from recorded repayments when it isn't known. */
function loanProgress(l) {
  const repaid = sum(S.payments.filter(p => p.kind === 'loan' && p.refId === l.id).map(p => p.principalPart || 0));
  const orig = l.principal || (l.balance + repaid);
  return orig > 0 ? clamp(1 - l.balance / orig, 0, 1) : 0;
}
const LOAN_KIND = { bank: P('Vay ngân hàng', 'Bank loan'), card: P('Thẻ tín dụng', 'Credit card'), consumer: P('Vay tiêu dùng', 'Consumer finance'), bnpl: P('Mua trước trả sau', 'Pay later') };
function loanCard(l) {
  const n = nextDue(l), er = Engine.effRate(l), p = loanProgress(l);
  const kind = tx(l.label) || tx(LOAN_KIND[l.kind] || '') || '';
  return `<div class="loan-card lw-card" data-act="push" data-screen="loan" data-id="${l.id}">
    <div class="lc-top"><span class="lw-media">${Lenders.html(l)}</span><span class="lc-name"><b>${esc(l.provider)}${DemoData.isDemo(l) ? ' ' + demoTag() : ''}</b><span class="row-meta">${esc(kind)}</span></span>${l.rate == null ? `<span class="pill gold">${L('Chưa rõ lãi suất', 'Rate unknown')}</span>` : `<span class="pill ${er >= 25 ? 'coral' : er >= 15 ? 'gold' : 'grey'}" title="${L('Chi phí vay mỗi năm', 'Annual borrowing cost')}"><span class="lw-costw">${L('Chi phí', 'Cost')} </span>≈${pct(er, 0)}/${L('năm', 'yr')}</span>`}</div>
    <div class="lc-mid"><div><span class="muted tiny">${L('Bạn còn phải trả', 'You still need to pay')}</span><b class="lc-amt">${vnd(l.balance)}</b></div><div class="r"><span class="muted tiny">${L('Kỳ tới', 'Next')}</span><b>${vshort(Engine.dueAmount(l))} · ${fmtDate(n.date)}</b></div></div>
    <div class="prog" role="progressbar" aria-label="${L('Đã trả', 'Repaid')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}"><i style="width:${p * 100}%"></i></div>
  </div>`;
}
/** Record an instalment paid outside Goldshell (no payment route): same update as a completed payment. */
function recordLoanPaySheet(id) {
  const t = payTarget({ kind: 'loan', id }); if (!t) return;
  const l = findLoan(id); if ((l.paidCycles || []).includes(t.cycle)) return toast(L('Kỳ này đã được thanh toán', 'This instalment is already paid'));
  UI.flow = { type: 'pay', step: 'record', t };
  openSheet(`<h2 class="sheet-title">${L('Ghi nhận khoản đã trả', 'Record a payment')}</h2>
    <div class="pay-card"><div class="lw-pay-head">${Lenders.html(l)}<span class="row-main"><b>${esc(l.provider)}</b><span class="row-meta">${esc(tx(l.label) || '')}</span></span></div>
      <span class="muted tiny">${L('Số tiền kỳ này', 'This instalment')}</span><div class="pay-amt">${vnd(t.amount)}</div>
      <div class="kv"><div><span>${L('Hạn', 'Due')}</span><b>${fmtDate(t.due, true)}</b></div></div></div>
    <p class="tiny muted">${L('Goldshell không thấy được giao dịch ngân hàng. Chỉ ghi nhận khi bạn đã trả xong cho bên cho vay.', 'Goldshell can\'t see bank transactions. Only record it once you have paid the lender.')}</p>
    <button class="btn btn-gold btn-block mt12" data-act="payApply">${I.check} ${L('Tôi đã trả kỳ này', 'I\'ve paid this instalment')}</button>
    <button class="btn btn-ghost btn-block mt8" data-act="quickPay" data-kind="loan" data-id="${l.id}">${isLive() ? L('Thêm tài khoản để trả bằng VietQR', 'Add the lender\'s account to pay by VietQR') : L('Thử thanh toán mô phỏng', 'Try the simulated payment')}</button>`);
}
function plannerEntry(plan) {
  if (!plan) return `<section class="card cream planner-entry" data-act="starterOpen" data-s="plan">
      ${shelly(54, 'think')}<div class="row-main"><b>${L('Nên trả khoản nào trước?', 'Which loan should you pay first?')}</b><span class="row-meta">${L('Trả lời 5 câu hỏi nhanh, Shelly tính giúp bạn.', 'Answer 5 quick questions and Shelly will work it out.')}</span></div>${I.right}</section>`;
  if (plan.status === 'shortfall') return `<section class="card coral-bg planner-entry" data-act="push" data-screen="planner">${shelly(54, 'worried')}<div class="row-main"><b>${L('Thu nhập đang chưa đủ', 'Income isn\'t covering everything')}</b><span class="row-meta">${L(`Thiếu ${vshort(plan.shortfall)}/tháng. Xem cách xử lý an toàn.`, `Short ${vshort(plan.shortfall)}/month. See safe next steps.`)}</span></div>${I.right}</section>`;
  return `<section class="card cream planner-entry" data-act="push" data-screen="planner">
    ${shelly(54, 'happy')}<div class="row-main"><span class="tiny muted">${L('Shelly gợi ý tháng này', 'Shelly suggests this month')}</span><b>${esc(recSentence(plan))}</b></div>${I.right}</section>`;
}

/* ================= Debt aggregation ================= */
function aggScreen(params) {
  const tab = UI.aggTab = params.tab || UI.aggTab || 'in';
  return `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button><h2>${L('Tất cả tiền nong', 'All money in one place')}</h2><span class="w40"></span></div>
  <div class="layer-body">
    ${demoNote()}
    <div class="tabs"><button class="${tab === 'in' ? 'on' : ''}" data-act="aggTab" data-tab="in">${L('Thống kê khoản thu', 'Money coming in')}</button><button class="${tab === 'out' ? 'on' : ''}" data-act="aggTab" data-tab="out">${L('Thống kê khoản vay', 'Loans & payments')}</button></div>
    ${tab === 'in' ? aggIn() : aggOut()}
  </div>`;
}

function aggIn() {
  const items = incomingItems(), f = UI.inFilter;
  const shown = items.filter(i => f === 'all' || i.status === f);
  const tot = sum(items.map(i => i.amount));
  // chart: received (history) & expected (future), by month
  const cur = ymKey(todayISO()), bars = [];
  for (let k = -3; k <= 2; k++) {
    const ym = shiftYM(cur, k);
    const got = sum(S.informal.filter(r => r.dir === 'in' && r.status === 'paid' && r.paidAt && ymKey(r.paidAt) === ym).map(r => r.amount));
    const exp = sum(items.filter(i => i.due && (k === 0 ? ymKey(i.due) <= ym : ymKey(i.due) === ym)).map(i => i.amount));
    bars.push({ label: fmtMonth(ym), v: got, v2: k >= 0 ? exp : 0, now: k === 0, tip: `${fmtMonth(ym)} · ${L('Đã nhận', 'Received')} ${vnd(got)}${k >= 0 ? ` · ${L('Sắp nhận', 'Expected')} ${vnd(exp)}` : ''}` });
  }
  const byPerson = {};
  items.forEach(i => byPerson[i.name] = (byPerson[i.name] || 0) + i.amount);
  const people = Object.entries(byPerson).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const hist = S.informal.filter(r => r.dir === 'in' && r.status === 'paid').sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''));
  const cnt = s => items.filter(i => i.status === s).length;
  return `
    <div class="card"><div class="total"><span class="muted">${L('Tổng tiền người khác nợ bạn', 'Total others owe you')}</span><b class="big in">${vnd(tot)}</b></div>
      <div class="mini-stats"><span><b>${cnt('confirmed')}</b> ${L('đã xác nhận', 'confirmed')}</span><span><b>${cnt('pending')}</b> ${L('chờ xác nhận', 'pending')}</span><span class="coral-t"><b>${cnt('overdue')}</b> ${L('quá hạn', 'overdue')}</span></div>
    </div>
    <div class="card mt12"><div class="card-title">${L('Theo tháng', 'By month')} <span class="tiny muted">${L('Chạm vào cột để xem', 'Tap a bar')}</span></div>
      ${Charts.bars({ bars, color: '#3BAA74', color2: '#BFE6CF' })}
      <div class="legend"><span><i class="lg box" style="background:#3BAA74"></i>${L('Đã nhận', 'Received')}</span><span><i class="lg box" style="background:#BFE6CF"></i>${L('Sắp nhận', 'Expected')}</span></div></div>
    ${people.length ? `<div class="card mt12"><div class="card-title">${L('Theo người & nhóm', 'By person & group')}</div>${Charts.hbars(people.map(([n, v], i) => ({ label: esc(n), v, color: i === 0 ? '#3BAA74' : '#BFE6CF' })))}</div>` : ''}
    <div class="sec-head mt16"><h2>${L('Danh sách', 'Records')}</h2><button class="link" data-act="newRecord" data-dir="in">${I.plus} ${L('Thêm', 'Add')}</button></div>
    <div class="chips"><button class="chip ${f === 'all' ? 'on' : ''}" data-act="inFilter" data-f="all">${L('Tất cả', 'All')}</button><button class="chip ${f === 'confirmed' ? 'on' : ''}" data-act="inFilter" data-f="confirmed">${L('Đã xác nhận', 'Confirmed')}</button><button class="chip ${f === 'pending' ? 'on' : ''}" data-act="inFilter" data-f="pending">${L('Chờ xác nhận', 'Pending')}</button><button class="chip ${f === 'overdue' ? 'on' : ''}" data-act="inFilter" data-f="overdue">${L('Quá hạn', 'Overdue')}</button></div>
    <div class="card mt8"><div class="rows">${shown.map(i => itemRow(i, 'in')).join('') || `<div class="empty">${L('Không có bản ghi', 'No records')}</div>`}</div></div>
    <div class="sec-head mt16"><h2>${L('Lịch sử đã nhận', 'Received history')}</h2></div>
    <div class="card"><div class="rows">${hist.slice(0, 8).map(r => `<button class="row" data-act="recordSheet" data-id="${r.id}">${avatar(r.person)}<span class="row-main"><span class="row-title">${esc(r.person)}</span><span class="row-meta">${esc(tx(r.desc))} · ${fmtDate(r.paidAt)}</span></span><b class="amt muted">${vnd(r.amount)}</b></button>`).join('') || `<div class="empty">—</div>`}</div></div>`;
}

function aggOut() {
  const items = outgoingItems();
  const ls = Engine.active(S.loans);
  const infOut = Debts.owe().map(r => Object.assign({}, r, { amount: Debts.outstanding(r) }));
  const grp = items.filter(i => i.kind === 'group');
  const rows = [...ls.map(l => ({ label: `${esc(l.provider)} <span class="tiny muted">${esc(tx(l.label))}</span>`, v: l.balance, color: '#1C1B18' })), ...(infOut.length ? [{ label: L('Bạn bè & người thân', 'Friends & family'), v: sum(infOut.map(r => r.amount)), color: '#F59C86' }] : []), ...(grp.length ? [{ label: L('Nhóm', 'Groups'), v: sum(grp.map(i => i.amount)), color: '#B9A8FF' }] : [])].sort((a, b) => b.v - a.v);
  const hist = S.payments.filter(p => p.kind === 'loan' || p.kind === 'paid').sort((a, b) => b.date.localeCompare(a.date));
  return `
    <div class="card"><div class="total"><span class="muted">${L('Tổng bạn còn phải trả', 'Total you still need to pay')}</span><b class="big">${vnd(totalOwed())}</b></div>
      <div class="mini-stats"><span>${L('Vay chính thức', 'Formal loans')} <b>${vshort(totalLoanBalance())}</b></span><span>${L('Vay bạn bè', 'Informal')} <b>${vshort(sum(infOut.map(r => r.amount)))}</b></span><span>${L('Nhóm', 'Groups')} <b>${vshort(sum(grp.map(i => i.amount)))}</b></span></div></div>
    <div class="card mt12"><div class="card-title">${L('Diễn biến khoản nợ', 'Debt progress')} <span class="tiny muted">${L('Chạm để xem', 'Tap points')}</span></div>${debtChart(160)}</div>
    <div class="card mt12"><div class="card-title">${L('Theo bên cho vay', 'By lender')}</div>${Charts.hbars(rows)}</div>
    <div class="sec-head mt16"><h2>${L('Khoản sắp trả', 'Upcoming payments')}</h2><button class="link" data-act="newRecord" data-dir="out">${I.plus} ${L('Thêm', 'Add')}</button></div>
    <div class="card"><div class="rows">${items.map(i => itemRow(i, 'out')).join('') || `<div class="empty">—</div>`}</div></div>
    <div class="sec-head mt16"><h2>${L('Lịch sử trả nợ', 'Repayment history')}</h2></div>
    <div class="card"><div class="rows">${hist.slice(0, 10).map(p => `<div class="row"><span class="av av-ico" style="background:#E3F5EA">${I.check}</span><span class="row-main"><span class="row-title">${esc(p.name)}</span><span class="row-meta">${fmtDate(p.date, true)}${p.method === 'quickpay' ? ' · ' + L('Trả nhanh', 'Quick Pay') : ''}${p.extra ? ' · ' + L('trả thêm', 'extra') : ''}</span></span><b class="amt">${vnd(p.amount)}</b></div>`).join('') || `<div class="empty">—</div>`}</div></div>`;
}

/* ================= Loan detail ================= */
function loanScreen({ id }) {
  const l = findLoan(id);
  if (!l) return `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button><h2>—</h2><span class="w40"></span></div>`;
  const n = nextDue(l), done = l.balance <= 0.5;
  const prog = l.principal ? clamp(1 - l.balance / l.principal, 0, 1) : 0;
  const pays = S.payments.filter(p => p.refId === l.id).sort((a, b) => b.date.localeCompare(a.date));
  const proj = Engine.projection(l, 6);
  const flag = t => ` <span class="flag">${t}</span>`;
  return `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button><h2>${esc(l.provider)}</h2><button class="icon-btn" data-act="editLoan" data-id="${l.id}" aria-label="${L('Sửa', 'Edit')}">${I.edit}</button></div>
  <div class="layer-body">${demoNote()}
    <section class="card dark hero">
      <span class="muted-l">${esc(tx(l.label))}</span>
      <span class="muted-l">${L('Bạn còn phải trả', 'You still need to pay')}</span><div class="hero-amt">${vnd(l.balance)}</div>
      <div class="prog dark"><i style="width:${prog * 100}%"></i></div>
      <div class="hero-stats"><div><span>${L('Đã trả gốc', 'Principal repaid')}</span><b>${Math.round(prog * 100)}%</b></div><div><span>${L('Mỗi tháng', 'Monthly')}</span><b>${vshort(l.monthly)}</b></div><div><span>${L('Trả xong', 'Payoff')}</span><b>${l.endDate ? fmtMonthYear(l.endDate) : '—'}</b></div></div>
    </section>
    ${done ? `<div class="card cream center mt12">${shelly(90, 'celebrate')}<h3>${L('Khoản vay này đã trả xong!', 'This loan is paid off!')}</h3></div>` : `
    <div class="card mt12 next-pay">
      <div><span class="muted tiny">${L('Kỳ tới', 'Next payment')}</span><b class="big-s">${vnd(Engine.dueAmount(l))}</b><span class="row-meta ${n.overdue ? 'coral-t' : ''}">${relDate(n.date)} · ${fmtDate(n.date, true)}</span></div>
      <button class="btn btn-gold" data-act="quickPay" data-kind="loan" data-id="${l.id}">${I.bolt} ${L('Trả ngay', 'Pay now')}</button>
    </div>`}
    <details class="card mt12 det">
      <summary><b>${L('Chi tiết hợp đồng', 'Contract details')}</b>${I.down}</summary>
      <div class="kv">
        <div><span>${L('Số tiền vay ban đầu', 'Original amount')}</span><b>${vnd(l.principal)}</b></div>
        <div><span>${L('Lãi suất', 'Interest rate')}</span><b>${l.rate == null ? flag(L('chưa rõ – hãy xác nhận', 'unknown – please confirm')) : pct(l.rate) + '/' + L('năm', 'yr')}${l.rateDerived ? flag(L('ước tính', 'estimated')) : ''}</b></div>
        <div><span>${L('Số tiền mỗi kỳ', 'Repayment')}</span><b>${vnd(l.payment || l.monthly)} · ${{ monthly: L('hàng tháng', 'monthly'), fortnightly: L('2 tuần/lần', 'every 2 weeks'), weekly: L('hàng tuần', 'weekly'), quarterly: L('hàng quý', 'quarterly') }[l.frequency || 'monthly']}</b></div>
        <div><span>${L('Phí thường niên', 'Annual fee')}</span><b>${l.fees?.annual != null ? vnd(l.fees.annual) : flag(L('chưa rõ', 'unknown'))}</b></div>
        <div><span>${L('Phí trễ hạn', 'Late fee')}</span><b>${l.fees?.latePct != null ? pct(l.fees.latePct, 1) : flag(L('chưa rõ', 'unknown'))}</b></div>
        <div><span>${L('Cách tính lãi', 'Interest method')}</span><b>${l.method === 'flat' ? L('Lãi phẳng', 'Flat rate') : L('Dư nợ giảm dần', 'Reducing balance')}${l.methodUnknown ? flag(L('chưa xác nhận', 'unconfirmed')) : ''}</b></div>
        <div><span>${L('Chi phí thực tế hiện tại', 'Current effective cost')}</span><b>~${pct(Engine.effRate(l))}/${L('năm', 'yr')}</b></div>
        <div><span>${L('Kỳ trả tiếp theo', 'Next payment date')}</span><b>${fmtDate(nextDue(l).date, true)}</b></div>
        <div><span>${L('Phí trả trước hạn', 'Early repayment fee')}</span><b>${l.prepayUnknown ? flag(L('chưa có thông tin', 'not provided')) : pct(l.prepayFee || 0, 1)}</b></div>
        <div><span>${L('Ngày kết thúc', 'Final repayment')}</span><b>${l.endDate ? fmtDate(l.endDate, true) : L('Không cố định (thẻ)', 'Revolving (card)')}${l.endEstimated ? flag(L('ước tính', 'estimate')) : ''}</b></div>
        <div><span>${L('Nguồn dữ liệu', 'Data source')}</span><b>${{ chat: L('Shelly chat', 'Shelly chat'), upload: L('Ảnh hợp đồng (mô phỏng)', 'Contract photo (simulated)'), manual: L('Nhập tay', 'Manual'), seed: L('Dữ liệu mẫu', 'Sample data') }[l.source] || '—'}</b></div>
      </div>
      <p class="tiny muted mt8">${L('Cách tính lãi phẳng: lãi tính trên số tiền vay ban đầu đến khi trả hết, nên trả bớt một phần chỉ rút ngắn thời gian.', 'Flat-rate loans charge interest on the original amount until fully repaid, so partial prepayment mainly shortens the term.')}</p>
    </details>
    ${proj.length ? `<div class="card mt12"><div class="card-title">${L('Lịch trả 6 kỳ tới', 'Next 6 payments')}</div>
      <div class="sched"><div class="sh"><span>${L('Ngày', 'Date')}</span><span>${L('Trả', 'Pay')}</span><span>${L('Lãi', 'Interest')}</span><span>${L('Còn lại', 'Left')}</span></div>
      ${proj.map(r => `<div><span>${fmtDate(r.date)}</span><span>${vshort(r.pay)}</span><span class="muted">${vshort(r.interest)}</span><span>${vshort(r.bal)}</span></div>`).join('')}</div></div>` : ''}
    <div class="card mt12"><div class="card-title">${L('Lịch sử thanh toán', 'Payment history')}</div><div class="rows">${pays.slice(0, 8).map(p => `<div class="row"><span class="av av-ico" style="background:#E3F5EA">${I.check}</span><span class="row-main"><span class="row-title">${vnd(p.amount)}${p.extra ? ' · ' + L('trả thêm', 'extra') : ''}</span><span class="row-meta">${fmtDate(p.date, true)} · ${L('lãi', 'interest')} ${vshort(p.interest || 0)}</span></span>${p.onTime ? `<span class="pill green">${L('Đúng hạn', 'On time')}</span>` : ''}</div>`).join('') || `<div class="empty">${L('Chưa có thanh toán nào', 'No payments yet')}</div>`}</div></div>
    <button class="btn btn-ghost btn-block mt12 danger" data-act="deleteLoan" data-id="${l.id}">${I.trash} ${L('Xoá khoản vay', 'Delete loan')}</button>
  </div>`;
}

/* ================= Planner ================= */
const PRIORITIES = [['interest', '💰', P('Tiết kiệm tiền lãi', 'Pay less interest')], ['fast', '🏁', P('Hết nợ nhanh hơn', 'Pay off faster')], ['safe', '☂️', P('An tâm tài chính', 'Stay safe')]];
function plannerScreen(params) {
  if (params.why) { UI.showWhy = true; params.why = 0; }
  const head = `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button><h2>${L('Kế hoạch trả nợ', 'Repayment plan')}</h2><button class="icon-btn" data-act="editFinance" aria-label="${L('Sửa thông tin', 'Edit info')}">${I.edit}</button></div>`;
  if (!S.finance) return head + `<div class="layer-body center-col">${demoNote()}${shelly(120, 'think', 'bob')}<h2>${L('Shelly cần biết thêm một chút', 'Shelly needs a little more info')}</h2><p class="muted">${L('Thu nhập, chi tiêu, tiền tiết kiệm và mức dự phòng bạn muốn giữ. Chỉ 5 câu hỏi.', 'Your income, living costs, savings and the safety cushion you want. Just 5 questions.')}</p><button class="btn btn-gold btn-block mt16" data-act="starterOpen" data-s="plan">${L('Trả lời cùng Shelly', 'Answer with Shelly')}</button></div>`;
  const p = currentPlan(), f = S.finance, pr = UI.priority || f.priority || 'interest';
  const scen = Engine.scenarioActive(UI.scenario) ? `<div class="scen-chip">${I.umbrella} ${L('Đang tính với cú sốc:', 'Planning for a shock:')} <b>${scenarioLabel(UI.scenario)}</b><button data-act="clearScenario" aria-label="${L('Bỏ', 'Clear')}">${I.x}</button></div>` : '';
  const seg = `<div class="seg prio">${PRIORITIES.map(([k, e, n]) => `<button class="${pr === k ? 'on' : ''}" data-act="priority" data-p="${k}"><span>${e}</span>${esc(tx(n))}</button>`).join('')}</div>`;
  let body = '';
  if (p.status === 'noloans') body = `<div class="empty">${L('Chưa có khoản vay nào.', 'No loans yet.')}</div>`;
  else if (p.status === 'shortfall') {
    body = `<section class="card coral-bg rec">
      <div class="rec-say">${shelly(56, 'worried')}<p>${L(`Mỗi tháng bạn đang thiếu khoảng <b>${vnd(p.shortfall)}</b> sau chi tiêu thiết yếu và tiền trả nợ bắt buộc. Không nên trả thêm nợ lúc này.`, `You're about <b>${vnd(p.shortfall)}</b> short each month after essentials and required repayments. Don't make extra repayments right now.`)}</p></div>
      <div class="kv"><div><span>${L('Thu nhập', 'Income')}</span><b>${vnd(f.income)}</b></div><div><span>${L('Chi tiêu thiết yếu', 'Essentials')}</span><b>−${vnd(f.expenses)}</b></div><div><span>${L('Trả nợ bắt buộc', 'Required repayments')}</span><b>−${vnd(p.mand)}</b></div><div class="hl"><span>${L('Còn lại mỗi tháng', 'Left each month')}</span><b class="coral-t">−${vnd(p.shortfall)}</b></div><div><span>${L('Tiền tiết kiệm đủ bù trong', 'Savings cover the gap for')}</span><b>${p.lastsMonths ? num1(p.lastsMonths) + L(' tháng', ' months') : '0'}</b></div></div>
      <ol class="steps"><li>${L('Ưu tiên trả đúng các khoản bắt buộc để tránh phí phạt và nợ xấu.', 'Keep up required payments first to avoid penalties and bad-debt records.')}</li><li>${L('Liên hệ sớm với bên cho vay để hỏi giãn nợ hoặc kéo dài kỳ hạn.', 'Contact lenders early to ask about restructuring or longer terms.')}</li><li>${L('Xem lại chi tiêu thiết yếu – mỗi 500k tiết kiệm được đều giúp ích.', 'Review essentials – every 500k saved helps.')}</li><li>${L('Đừng vay thêm để trả nợ cũ nếu chưa so sánh tổng chi phí.', 'Don\'t borrow more to repay old debt without comparing total costs.')}</li></ol>
    </section>`;
  } else {
    const r = p.rec, run = p.runs[r.key];
    body = `<section class="card cream rec">
      <div class="rec-say">${shelly(56, p.status === 'buildReserve' ? 'think' : 'happy')}<p>${esc(recSentence(p))}</p></div>
      ${p.status === 'buildReserve' ? `<div class="note">${I.info} ${L(`Tiền dự phòng (${vshort(f.savings)}) đang thấp hơn mức an toàn ${vshort(p.reserveKeep)}. Shelly ưu tiên để dành trước, phần còn lại mới trả thêm.`, `Your savings (${vshort(f.savings)}) are below the safe level of ${vshort(p.reserveKeep)}. Shelly saves first and only then pays extra.`)}</div>` : ''}
      <div class="rec-grid">
        <div><span>${I.flag} ${L('Trả trước', 'Pay first')}</span><b>${r.firstLoan ? esc(r.firstLoan.provider) : L('Chỉ trả theo lịch', 'Scheduled only')}</b></div>
        <div><span>${I.wallet} ${L('Trả thêm tháng này', 'Extra this month')}</span><b>${vnd(r.extraTotal)}</b></div>
        <div><span>${I.cal} ${L('Khi nào', 'When')}</span><b>${r.when ? L('Trước ', 'By ') + fmtDate(r.when, true) : '—'}</b></div>
        <div><span>${I.umbrella} ${L('Giữ cho khẩn cấp', 'Keep for emergencies')}</span><b>${vnd(r.keep)}</b></div>
      </div>
      ${r.allocs.length > 1 ? `<div class="tiny muted mt8">${r.allocs.map(a => `${esc(a.loan.provider)}: ${vshort(a.amount)}`).join(' · ')}</div>` : ''}
      <div class="rec-wins">
        <div><b>${r.interestSaved > 0 ? vshort(r.interestSaved) : '—'}</b><span>${L('tiền lãi & phí tiết kiệm', 'interest & fees saved')}</span></div>
        <div><b>${r.debtFree ? fmtMonthYear(r.debtFree) : '—'}</b><span>${L('hết nợ', 'debt-free')}${r.monthsSaved > 0 ? ` (${L('sớm', '')} ${r.monthsSaved} ${L('tháng', 'months sooner')})` : ''}</span></div>
        <div><b>${num1(r.survivalNow)} ${L('th', 'mo')}</b><span>${L('dự phòng đủ sống', 'savings would last')}</span></div>
      </div>
      ${r.firstLoan && r.extraTotal > 0 ? `<button class="btn btn-dark btn-block mt12" data-act="quickPay" data-kind="extra" data-id="${r.firstLoan.id}" data-amount="${r.allocs[0].amount}">${I.bolt} ${L(`Trả thêm ${vshort(r.allocs[0].amount)} cho ${r.firstLoan.provider}`, `Pay ${vshort(r.allocs[0].amount)} extra to ${r.firstLoan.provider}`)}</button>` : ''}
    </section>
    <div class="row-btns mt12">
      <button class="btn btn-ghost" data-act="toggleWhy">${I.info} ${UI.showWhy ? L('Ẩn giải thích', 'Hide details') : L('Vì sao?', 'Why?')}</button>
      <button class="btn btn-ghost" data-act="push" data-screen="stress">${I.umbrella} ${L('Thử cú sốc', 'Stress test')}</button>
      <button class="btn btn-ghost" data-act="askShelly">${I.chat} ${L('Hỏi Shelly', 'Ask Shelly')}</button>
    </div>
    ${UI.showWhy ? whyPanel(p) : ''}
    ${planIncludesHTML(p)}`;
  }
  return head + `<div class="layer-body">${demoNote()}${seg}${scen}${body}
    <p class="tiny muted mt16 center">${L('Gợi ý mang tính tham khảo, được tính bằng công thức minh bạch – không phải tư vấn đầu tư. Ưu đãi đối tác không ảnh hưởng kết quả.', 'Guidance only, calculated with transparent formulas – not investment advice. Partner offers never influence results.')}</p></div>`;
}
function scenarioLabel(sc) {
  const a = [];
  if (sc.incomeDrop) a.push(sc.incomeDrop >= 100 ? L('mất thu nhập', 'income lost') : L(`thu nhập −${sc.incomeDrop}%`, `income −${sc.incomeDrop}%`));
  if (sc.rateUp) a.push(L(`lãi +${sc.rateUp}%`, `rates +${sc.rateUp}%`));
  if (sc.oneOff) a.push(L(`chi bất ngờ ${vshort(sc.oneOff)}`, `surprise cost ${vshort(sc.oneOff)}`));
  if (sc.extraMonthly) a.push(L(`chi thêm ${vshort(sc.extraMonthly)}/th`, `+${vshort(sc.extraMonthly)}/mo costs`));
  return a.join(', ');
}

function whyPanel(p) {
  const f = S.finance, r = p.rec;
  const keys = Engine.STRATS;
  const rows = keys.map(k => {
    const run = p.runs[k], feas = p.feasible.includes(k);
    return { label: `${esc(tx(Engine.NAMES[k]))}${k === r.key ? ` <span class="pill gold">${L('Shelly chọn', 'Chosen')}</span>` : ''}${!feas ? ` <span class="pill grey">${L('không đạt mức dự phòng', 'breaks safety rule')}</span>` : ''}`, v: run.cost, hi: k === r.key, color: k === r.key ? '#FFC400' : k === 'baseline' ? '#C9C4B5' : '#E6E2D6', note: `${L('Hết nợ', 'Debt-free')}: ${run.months ? run.months + L(' tháng', ' mo') : '>' + p.horizon + L(' tháng', ' mo')} · ${L('Dự phòng thấp nhất', 'Lowest savings')}: ${vshort(run.minSav)} · ${L('Tài sản ròng cuối kỳ', 'Net position at end')}: ${vshort(run.net)}` };
  });
  return `<section class="card mt12 why">
    <div class="card-title">${L('Bước 1 · Khả năng trả nợ', 'Step 1 · Repayment capacity')}</div>
    <div class="kv"><div><span>${L('Thu nhập', 'Net income')}</span><b>${vnd(f.income)}</b></div><div><span>${L('Chi tiêu thiết yếu', 'Essential expenses')}</span><b>−${vnd(f.expenses)}</b></div><div><span>${L('Trả nợ bắt buộc', 'Required repayments')}</span><b>−${vnd(p.mand)}</b></div><div class="hl"><span>${L('Có thể trả thêm mỗi tháng', 'Available for extra each month')}</span><b>${vnd(p.capacity)}</b></div></div>
    <div class="card-title mt16">${L('Bước 2 · Mức dự phòng tối thiểu', 'Step 2 · Minimum safety cushion')}</div>
    <div class="kv"><div><span>${L(`${f.reserveMonths} tháng chi tiêu`, `${f.reserveMonths} months of essentials`)}</span><b>${vnd(p.reserveBase)}</b></div>${p.shockNeed ? `<div><span>${L('Cần cho cú sốc đang thử', 'Needed for tested shock')}</span><b>${vnd(p.shockNeed)}</b></div>` : ''}<div class="hl"><span>${L('Luôn giữ ít nhất', 'Always keep at least')}</span><b>${vnd(p.reserveKeep)}</b></div></div>
    <div class="card-title mt16">${L(`Bước 3 · So sánh 6 cách trả trong ${p.horizon} tháng`, `Step 3 · 6 strategies compared over ${p.horizon} months`)}</div>
    <p class="tiny muted">${L('Tổng tiền lãi + phí trả trước. Ngắn hơn là tốt hơn.', 'Total interest + early repayment fees. Shorter is better.')}</p>
    ${Charts.hbars(rows)}
    <div class="card-title mt16">${L('Cách Shelly tính', 'How Shelly calculates')}</div>
    <ul class="method tiny">
      <li>${L('Mô phỏng từng tháng: trả đủ các khoản bắt buộc trước, phần dư trả thêm theo thứ tự của từng cách hoặc để dành.', 'Month-by-month simulation: required payments first, then surplus goes to extra repayments (per strategy) or savings.')}</li>
      <li>${L('Trả thêm có tính phí trả trước hạn; lãi phẳng tính trên số tiền vay ban đầu.', 'Extra payments include early repayment fees; flat-rate interest is on the original amount.')}</li>
      <li>${L('Chỉ dùng phần tiết kiệm VƯỢT mức dự phòng để trả một lần; không cách nào được làm tiền dự phòng thấp hơn mức an toàn.', 'Only savings ABOVE the safety cushion can be used as a lump sum; no strategy may push savings below it.')}</li>
      <li>${L('Tiền bạn bè nợ bạn không được tính là thu nhập chắc chắn.', 'Money friends owe you is never counted as guaranteed income.')}</li>
      <li>${L('Kết quả là lựa chọn tốt nhất trong 6 cách được so sánh theo ưu tiên của bạn – không khẳng định là tối ưu tuyệt đối.', 'The result is the best of the 6 compared strategies for your priority – not claimed to be a global optimum.')}</li>
    </ul>
  </section>`;
}

/* ================= Stress test ================= */
function stressScreen() {
  const head = `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button><h2>${L('Thử cú sốc tài chính', 'Stress test')}</h2><span class="w40"></span></div>`;
  if (!S.finance) return head + `<div class="layer-body center-col">${demoNote()}${shelly(110, 'think')}<p class="muted">${L('Cần thu nhập và tiền tiết kiệm của bạn trước.', 'Shelly needs your income and savings first.')}</p><button class="btn btn-gold btn-block" data-act="starterOpen" data-s="plan">${L('Trả lời cùng Shelly', 'Answer with Shelly')}</button></div>`;
  const sc = UI.stressDraft = UI.stressDraft || Object.assign({ incomeDrop: 30, rateUp: 0, oneOff: 0, extraMonthly: 0 }, UI.scenario || {});
  return head + `<div class="layer-body" id="stressBody">${demoNote()}${stressBody(sc)}</div>`;
}
function stressBody(sc) {
  const f = S.finance, st = Engine.stress(S.loans, f, sc);
  const plan = Engine.plan(S.loans, f, UI.priority || f.priority || 'interest', null);
  const planSav = plan.rec ? plan.rec.keep : f.savings;
  const planSurv = st.deficit > 0 ? Math.max(0, planSav - sc.oneOff) / st.deficit : Infinity;
  const safe = !st.binding || st.survival >= f.reserveMonths;
  const big = st.binding ? `${num1(st.survival)}` : '∞';
  const bars = [];
  for (let m = 0; m <= 12; m += 1) {
    const v = Math.max(0, st.liquid - Math.max(0, st.deficit) * m);
    bars.push({ label: m % 3 === 0 ? (m === 0 ? L('Nay', 'Now') : `${m}${L('th', 'm')}`) : '', v, tip: `${L('Tháng', 'Month')} ${m}: ${vnd(v)}` });
  }
  const slider = (k, min, max, step, label, fmt) => `<div class="sl"><div class="sl-top"><span>${label}</span><b id="sv_${k}">${fmt(sc[k])}</b></div><input type="range" min="${min}" max="${max}" step="${step}" value="${sc[k]}" data-sl="${k}" aria-label="${esc(label)}"></div>`;
  return `
    <div class="chips"><button class="chip" data-act="preset" data-p="job">💼 ${L('Mất việc', 'Job loss')}</button><button class="chip" data-act="preset" data-p="cut">📉 ${L('Giảm 30% thu nhập', 'Income −30%')}</button><button class="chip" data-act="preset" data-p="rate">📈 ${L('Lãi tăng 3%', 'Rates +3%')}</button><button class="chip" data-act="preset" data-p="health">🏥 ${L('Viện phí 20tr', 'Hospital bill 20M')}</button></div>
    <div id="stressTop"><section class="card ${safe ? 'mint-bg' : 'coral-bg'} mt12 surv">
      <div class="surv-top"><div><span class="muted tiny">${L('Tiền dự phòng đủ dùng', 'Your money would last')}</span><div class="surv-big">${big}<small>${st.binding ? L(' tháng', ' months') : ''}</small></div></div>${shelly(64, safe ? 'happy' : 'worried')}</div>
      <p class="surv-say">${st.binding
        ? L(`Theo giả định này, mỗi tháng bạn thiếu khoảng <b>${vnd(st.deficit)}</b>. Tiền dự phòng của bạn có thể đủ dùng trong khoảng <b>${num1(st.survival)} tháng</b>.`, `Under these assumptions you'd be short about <b>${vnd(st.deficit)}</b> a month. Your savings could last about <b>${num1(st.survival)} months</b>.`)
        : L(`Thu nhập vẫn đủ trang trải (dư ${vnd(-st.deficit)}/tháng), nên giới hạn thời gian sống bằng tiền dự phòng không bị ràng buộc.`, `Your income still covers everything (${vnd(-st.deficit)}/month left), so the survival-period limit isn't binding.`)}</p>
      ${plan.rec && st.binding && plan.rec.lump > 0 ? `<p class="tiny">${L(`Nếu làm theo kế hoạch hiện tại (giữ ${vshort(planSav)}), con số này là ${num1(planSurv)} tháng.`, `If you follow the current plan (keeping ${vshort(planSav)}), this becomes ${num1(planSurv)} months.`)}</p>` : ''}
    </section></div>
    <div class="card mt12">
      ${slider('incomeDrop', 0, 100, 5, L('Thu nhập giảm', 'Income drop'), v => v + '%')}
      ${slider('rateUp', 0, 6, 0.5, L('Lãi suất thả nổi tăng', 'Floating rate rise'), v => '+' + num1(+v) + '%')}
      ${slider('oneOff', 0, 100e6, 5e6, L('Khoản chi bất ngờ (một lần)', 'Unexpected cost (one-off)'), v => vshort(+v))}
      ${slider('extraMonthly', 0, 10e6, 5e5, L('Chi tiêu tăng mỗi tháng', 'Extra monthly costs'), v => vshort(+v))}
    </div>
    <div id="stressBottom"><div class="card mt12"><div class="card-title">${L('Tiền dự phòng còn lại theo tháng', 'Savings left, month by month')}</div>${Charts.bars({ bars, color: safe ? '#3BAA74' : '#E5735F' })}</div>
    <div class="card mt12"><div class="kv">
      <div><span>${L('Thu nhập sau cú sốc', 'Income after shock')}</span><b>${vnd(st.income)}</b></div>
      <div><span>${L('Chi tiêu + trả nợ', 'Costs + repayments')}</span><b>${vnd(st.outflow)}</b></div>
      <div><span>${L('Tiền dự phòng sau khoản chi bất ngờ', 'Savings after one-off cost')}</span><b>${vnd(st.liquid)}</b></div>
      <div class="hl"><span>${L('Thiếu hụt mỗi tháng', 'Monthly gap')}</span><b class="${st.binding ? 'coral-t' : ''}">${st.binding ? vnd(st.deficit) : L('Không thiếu', 'None')}</b></div>
    </div><p class="tiny muted mt8">${L('Công thức: thời gian = tiền dự phòng còn lại ÷ thiếu hụt mỗi tháng. Tiền người khác nợ bạn không được tính. Lãi tăng chỉ áp dụng cho khoản vay dư nợ giảm dần.', 'Formula: months = remaining savings ÷ monthly gap. Money owed to you is not counted. Rate rises apply to reducing-balance loans only.')}</p></div></div>
    ${planIncludesHTML(currentPlan(), false)}
    <button class="btn btn-gold btn-block mt12" data-act="applyScenario">${L('Dùng cú sốc này cho kế hoạch trả nợ', 'Use this shock in my repayment plan')}</button>`;
}
