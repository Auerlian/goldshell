'use strict';
/* =========================================================
   Goldshell – Groups: social debts, bill splitting, confirmation,
   monthly netting & settlement
   ========================================================= */

function groupsTab() {
  let owe = 0, get = 0, pendingMine = 0;
  for (const g of S.groups) {
    for (const t of groupTransfers(g)) { if (t.from === 'me') owe += t.amount; if (t.to === 'me') get += t.amount; }
    pendingMine += g.messages.filter(m => m.type === 'expense' && m.expense.confirmations.me === 'pending').length;
  }
  return `<div class="scr">
    <header class="top"><h1 class="title">${L('Nhóm', 'Groups')}</h1><button class="icon-btn gold" data-act="newGroup" aria-label="${L('Tạo nhóm', 'New group')}">${I.plus}</button></header>
    <section class="card dark split-hero">
      <div><span class="muted-l">${L('Bạn cần trả', 'You owe')}</span><b class="coral-l">${vnd(owe)}</b></div>
      <div><span class="muted-l">${L('Bạn được nhận', 'You get back')}</span><b class="green-l">${vnd(get)}</b></div>
    </section>
    ${pendingMine ? `<div class="banner-note mt12">${I.bell} ${L(`Bạn có ${pendingMine} khoản chờ xác nhận`, `${pendingMine} expense${pendingMine > 1 ? 's' : ''} waiting for your confirmation`)}</div>` : ''}
    <div class="group-list mt12">${S.groups.map(g => {
      const b = groupBalances(g), my = Math.round(b.bal.me || 0);
      const lastMsg = g.messages[g.messages.length - 1];
      const prev = lastMsg ? (lastMsg.type === 'expense' ? `${memberName(g, lastMsg.from)}: ${tx(lastMsg.expense.desc)} · ${vshort(lastMsg.expense.total)}` : lastMsg.type === 'settle' ? L('Đã quyết toán', 'Settled up') : `${memberName(g, lastMsg.from)}: ${tx(lastMsg.text)}`) : '';
      return `<button class="group-card" data-act="push" data-screen="group" data-id="${g.id}">
        <span class="g-emoji" style="background:${g.color || '#FFF5D6'}">${g.emoji}</span>
        <span class="row-main"><span class="row-title">${esc(g.name)}</span><span class="row-meta">${esc(prev)}</span></span>
        <span class="row-end">${Math.abs(my) < 500 ? `<span class="muted tiny">${L('Đã cân bằng', 'All square')}</span>` : `<b class="amt ${my > 0 ? 'in' : 'out-c'}">${my > 0 ? '+' : '−'}${vshort(Math.abs(my))}</b>`}${b.pending ? `<span class="pill gold">${b.pending} ${L('chờ', 'pending')}</span>` : ''}</span>
      </button>`;
    }).join('')}</div>
    <div class="sec-head mt16"><h2>${L('Tạo nhanh', 'Quick start')}</h2></div>
    <div class="chips wrap">${[['☕', P('Hội cà phê văn phòng', 'Office coffee club')], ['🏠', P('Bạn cùng phòng', 'Roommates')], ['👨‍👩‍👧', P('Gia đình', 'Family')], ['🧳', P('Du lịch', 'Trip')]].map(([e, n]) => `<button class="chip" data-act="newGroup" data-emoji="${e}" data-name="${esc(tx(n))}">${e} ${esc(tx(n))}</button>`).join('')}</div>
    <section class="card cream mt16 invite">
      ${shelly(54, 'wink')}<div class="row-main"><b>${L('Mời bạn bè – không cần cài app', 'Invite friends – no app needed')}</b><span class="row-meta">${L('Bạn bè xác nhận khoản nợ qua đường link web.', 'Friends confirm debts through a simple web link.')}</span></div>
      <button class="btn btn-sm btn-dark" data-act="inviteLink">${I.link}</button>
    </section>
    ${isLive() ? '' : `<div class="ad-slot mt16"><span class="tag-ad">${L('Quảng cáo · mô phỏng', 'Ad · simulated')}</span>${L('Vị trí quảng cáo nhẹ (VD: AdMob). Không hiển thị trong màn hình tư vấn tài chính.', 'Light ad slot (e.g. AdMob). Never shown on financial guidance screens.')}</div>`}
  </div>`;
}

/* ---------- group detail ---------- */
function groupScreen({ id }) {
  const g = findGroup(id); if (!g) return '';
  const b = groupBalances(g), tr = netTransfers(b.bal);
  const mine = tr.filter(t => t.from === 'me' || t.to === 'me');
  const banner = mine.length
    ? mine.map(t => t.from === 'me' ? L(`Bạn cần trả <b>${esc(memberName(g, t.to))}</b> ${vnd(t.amount)}`, `You owe <b>${esc(memberName(g, t.to))}</b> ${vnd(t.amount)}`) : L(`<b>${esc(memberName(g, t.from))}</b> cần trả bạn ${vnd(t.amount)}`, `<b>${esc(memberName(g, t.from))}</b> owes you ${vnd(t.amount)}`)).join('<br>')
    : L('Bạn đang cân bằng trong nhóm này 👌', 'You\'re all square in this group 👌');
  return `<div class="layer-head"><button class="icon-btn" data-act="back">${I.back}</button>
      <button class="g-title" data-act="groupInfo" data-id="${g.id}"><span class="g-emoji sm" style="background:${g.color || '#FFF5D6'}">${g.emoji}</span><span><b>${esc(g.name)}</b><span class="tiny muted">${g.members.length} ${L('thành viên', 'members')} · ${L('quyết toán', 'settles')} ${fmtDate(settleDate(g))}</span></span></button>
      <button class="icon-btn" data-act="groupInfo" data-id="${g.id}" aria-label="${L('Cài đặt nhóm', 'Group settings')}">${I.users}</button></div>
    <div class="g-balance"><div class="gb-text">${banner}${b.pending ? `<div class="tiny muted">${L(`${b.pending} khoản chờ xác nhận chưa được tính`, `${b.pending} pending expense${b.pending > 1 ? 's' : ''} not counted yet`)}${b.disputed ? ` · ${b.disputed} ${L('đang tranh chấp', 'disputed')}` : ''}</div>` : ''}</div>
      <button class="btn btn-sm btn-gold" data-act="settle" data-id="${g.id}">${L('Quyết toán', 'Settle up')}</button></div>
    <div class="msgs g-msgs" id="gmsgs">${g.messages.map(m => groupMsg(g, m)).join('')}</div>
    <div class="chat-bar">
      <button class="tool gold-bg" data-act="groupAdd" data-gid="${g.id}" aria-label="${L('Thêm chi tiêu', 'Add expense')}">${I.plus}</button>
      <form id="groupForm" class="chat-form" data-gid="${g.id}" autocomplete="off"><input id="groupInput" placeholder="${L('Nhắn tin cho nhóm…', 'Message the group…')}"></form>
      <button class="send-btn" data-act="groupSend" data-gid="${g.id}" aria-label="${L('Gửi', 'Send')}">${I.send}</button>
    </div>`;
}

function groupMsg(g, m) {
  const who = memberName(g, m.from), me = m.from === 'me';
  if (m.type === 'text') return `<div class="msg ${me ? 'me' : 'bot'}">${me ? '' : `<span class="bot-av">${avatar(who, 28)}</span>`}<div class="msg-col">${me ? '' : `<span class="tiny muted">${esc(who)}</span>`}<div class="bubble">${esc(tx(m.text))}</div></div></div>`;
  if (m.type === 'settle') return `<div class="sys-msg">${I.check} ${L(`${esc(memberName(g, m.s.from))} đã trả ${esc(memberName(g, m.s.to))} ${vnd(m.s.amount)}`, `${esc(memberName(g, m.s.from))} paid ${esc(memberName(g, m.s.to))} ${vnd(m.s.amount)}`)}${m.s.sim ? ' · ' + L('mô phỏng', 'simulated') : ''}</div>`;
  if (m.type === 'sys') return `<div class="sys-msg">${esc(tx(m.text))}</div>`;
  const e = m.expense, st = expenseStatus(e), myShare = e.shares.me || 0;
  const confs = Object.entries(e.confirmations);
  const waiting = confs.filter(([, v]) => v === 'pending').map(([id]) => id);
  const needMe = e.confirmations.me === 'pending';
  const sharesList = Object.entries(e.shares).map(([id, v]) => `<span class="sh-p ${e.confirmations[id] || (id === e.payer ? 'payer' : '')}">${esc(memberName(g, id))} ${vshort(v)}${id === e.payer ? ' 💳' : e.confirmations[id] === 'confirmed' ? ' ✓' : e.confirmations[id] === 'disputed' ? ' ⚠' : ' …'}</span>`).join('');
  return `<div class="msg ${me ? 'me' : 'bot'} exp">${me ? '' : `<span class="bot-av">${avatar(who, 28)}</span>`}<div class="exp-card ${st}">
    <div class="ex-top"><span class="tiny muted">${esc(memberName(g, e.payer))} ${L('đã trả', 'paid')}${m.from !== e.payer ? ` · ${L('ghi bởi', 'added by')} ${esc(who)}` : ''}</span><span class="pill ${st === 'confirmed' ? 'green' : st === 'disputed' ? 'coral' : 'gold'}">${st === 'confirmed' ? L('Đã xác nhận', 'Confirmed') : st === 'disputed' ? L('Đang tranh chấp', 'Disputed') : L('Chờ xác nhận', 'Pending')}</span></div>
    <div class="ex-desc">${I.receipt}<b>${esc(tx(e.desc))}</b></div>
    <div class="ex-amt">${vnd(e.total)}</div>
    ${myShare && e.payer !== 'me' ? `<div class="ex-mine">${L('Phần của bạn', 'Your share')}: <b>${vnd(myShare)}</b></div>` : ''}
    <div class="ex-shares">${sharesList}</div>
    ${needMe ? `<div class="cc-btns"><button class="btn btn-sm btn-gold" data-act="expConfirm" data-gid="${g.id}" data-mid="${m.id}">${I.check} ${L('Xác nhận', 'Confirm')}</button><button class="btn btn-sm btn-ghost" data-act="expDispute" data-gid="${g.id}" data-mid="${m.id}">${L('Không đúng', 'Not right')}</button></div>` : ''}
    ${isLive() ? liveWaiting(g, m, waiting) : ''}
    ${!isLive() && !needMe && waiting.length ? `<button class="sim-btn" data-act="simConfirm" data-gid="${g.id}" data-mid="${m.id}">${I.users} ${L(`Mô phỏng: ${waiting.map(id => memberName(g, id)).join(', ')} xác nhận`, `Simulate: ${waiting.map(id => memberName(g, id)).join(', ')} confirm${waiting.length === 1 ? 's' : ''}`)}</button>` : ''}
  </div></div>`;
}

/** Signed-in: who still has to confirm; the author can confirm for people not on Goldshell yet. */
function liveWaiting(g, m, waiting) {
  if (!waiting.length) return '';
  const ph = waiting.filter(id => g.members.find(x => x.id === id)?.placeholder);
  const names = waiting.map(id => memberName(g, id)).join(', ');
  return `<div class="tiny muted mt8">${L(`Chờ ${esc(names)} xác nhận`, `Waiting for ${esc(names)}`)}</div>`
    + (m.from === 'me' && ph.length ? `<button class="sim-btn" data-act="simConfirm" data-gid="${g.id}" data-mid="${m.id}">${I.check} ${L(`Xác nhận thay ${ph.map(id => esc(memberName(g, id))).join(', ')} (chưa dùng Goldshell)`, `Confirm for ${ph.map(id => esc(memberName(g, id))).join(', ')} (not on Goldshell)`)}</button>` : '');
}
/* ---------- add expense flow (bottom sheet, one step at a time) ---------- */
function startExpense(gid, preset = {}) {
  const g = findGroup(gid);
  UI.flow = { type: 'expense', gid, step: preset.amount ? 'payer' : 'what', d: { desc: preset.desc || '', total: preset.amount || 0, payer: 'me', who: g.members.map(m => m.id), mode: 'equal', custom: {} } };
  renderExpense(true);
}
function renderExpense(open) {
  const f = UI.flow, g = findGroup(f.gid), d = f.d;
  let h = '';
  const stepNo = { what: 1, payer: 2, who: 3, review: 4 }[f.step];
  const head = (t) => `<div class="sheet-steps"><span>${L('Bước', 'Step')} ${stepNo}/4</span><div class="dots">${[1, 2, 3, 4].map(i => `<i class="${i <= stepNo ? 'on' : ''}"></i>`).join('')}</div></div><h2 class="sheet-title">${t}</h2>`;
  if (f.step === 'what') {
    h = head(L('Chi cho gì, bao nhiêu?', 'What was it, and how much?')) + `
      <input class="inp big-inp" id="expText" placeholder="${L('VD: Lẩu nướng 640k', 'e.g. Hotpot 640k')}" value="${esc(d.desc ? d.desc + (d.total ? ' ' + vshort(d.total) : '') : '')}">
      <button class="btn btn-ghost btn-block mt8" data-act="expReceipt">${I.camera} ${L('Quét hoá đơn', 'Scan receipt')} ${simTag()}</button>
      <button class="btn btn-gold btn-block mt16" data-act="expNext" data-to="payer">${L('Tiếp tục', 'Continue')}</button>`;
  } else if (f.step === 'payer') {
    h = head(L('Ai đã trả tiền?', 'Who paid?')) + `<div class="pick-list">${g.members.map(m => `<button class="pick ${d.payer === m.id ? 'on' : ''}" data-act="expPayer" data-id="${m.id}">${avatar(memberName(g, m.id), 34)}<span>${esc(memberName(g, m.id))}</span>${d.payer === m.id ? I.check : ''}</button>`).join('')}</div>
      <button class="btn btn-gold btn-block mt16" data-act="expNext" data-to="who">${L('Tiếp tục', 'Continue')}</button>`;
  } else if (f.step === 'who') {
    const shares = expenseShares(d);
    const sumC = sum(Object.values(shares)), ok = Math.abs(sumC - d.total) < 1;
    h = head(L('Chia cho ai?', 'Split between?')) + `
      <div class="seg"><button class="${d.mode === 'equal' ? 'on' : ''}" data-act="expMode" data-m="equal">${L('Chia đều', 'Equally')}</button><button class="${d.mode === 'custom' ? 'on' : ''}" data-act="expMode" data-m="custom">${L('Số tiền khác nhau', 'Different amounts')}</button></div>
      <div class="pick-list mt12">${g.members.map(m => { const on = d.who.includes(m.id); return `<div class="pick ${on ? 'on' : ''}"><button class="pick-main" data-act="expWho" data-id="${m.id}">${avatar(memberName(g, m.id), 34)}<span>${esc(memberName(g, m.id))}</span></button>${d.mode === 'custom' && on ? `<input class="inp sm-inp" inputmode="numeric" data-custom="${m.id}" value="${d.custom[m.id] ? Math.round(d.custom[m.id] / 1000) : ''}" placeholder="k">` : `<b class="tiny">${on ? vshort(shares[m.id] || 0) : ''}</b>`}<button class="chk ${on ? 'on' : ''}" data-act="expWho" data-id="${m.id}">${on ? I.check : ''}</button></div>`; }).join('')}</div>
      <div class="tiny ${ok ? 'muted' : 'coral-t'} mt8" id="expSum">${L('Tổng đã chia', 'Allocated')}: ${vnd(sumC)} / ${vnd(d.total)}</div>
      <button class="btn btn-gold btn-block mt16" data-act="expNext" data-to="review">${L('Xem lại', 'Review')}</button>`;
  } else if (f.step === 'review') {
    const shares = expenseShares(d);
    h = head(L('Kiểm tra lại', 'Review')) + `<div class="ccard"><div class="ex-desc">${I.receipt}<b>${esc(d.desc)}</b></div><div class="ccard-amt">${vnd(d.total)}</div>
      <div class="kv"><div><span>${L('Người trả', 'Paid by')}</span><b>${esc(memberName(g, d.payer))}</b></div>${Object.entries(shares).map(([id, v]) => `<div><span>${esc(memberName(g, id))}</span><b>${vnd(v)}</b></div>`).join('')}</div></div>
      <p class="tiny muted mt8">${L('Các thành viên liên quan sẽ nhận yêu cầu xác nhận. Khoản chưa xác nhận sẽ không tính vào số dư nhóm.', 'Members involved will get a confirmation request. Unconfirmed expenses are kept out of group balances.')}</p>
      <button class="btn btn-gold btn-block mt16" data-act="expSave">${I.check} ${L('Lưu & gửi xác nhận', 'Save & request confirmation')}</button>`;
  }
  if (f.step !== 'what') h = `<button class="sheet-back" data-act="expNext" data-to="${{ payer: 'what', who: 'payer', review: 'who' }[f.step]}">${I.back}</button>` + h;
  open ? openSheet(h) : setSheet(h);
  if (f.step === 'what') setTimeout(() => $('#expText')?.focus(), 280);
}
function expenseShares(d) {
  if (d.mode === 'custom') { const o = {}; d.who.forEach(id => o[id] = d.custom[id] || 0); return o; }
  const n = d.who.length || 1, base = Math.floor(d.total / n / 1000) * 1000, o = {};
  d.who.forEach((id, i) => o[id] = base);
  const rem = d.total - base * n; if (d.who.length) o[d.who[0]] += rem;   // rounding remainder to first person
  return o;
}
function saveExpense() {
  const f = UI.flow, g = findGroup(f.gid), d = f.d;
  const shares = expenseShares(d);
  const conf = {};
  Object.keys(shares).forEach(id => { if (id !== d.payer) conf[id] = id === 'me' ? 'confirmed' : 'pending'; });
  if (d.payer !== 'me' && conf.me) conf.me = 'confirmed';     // you recorded it, so you agree
  g.messages.push({ id: uid('msg'), type: 'expense', from: 'me', ts: Date.now(), expense: { desc: d.desc, total: d.total, payer: d.payer, shares, confirmations: conf } });
  closeSheet();
  afterChange();
  toast(L('Đã gửi yêu cầu xác nhận tới các thành viên', 'Confirmation requests sent to members'));
  scrollGroup();
}
function scrollGroup() { setTimeout(() => { const b = $('#gmsgs'); if (b) b.scrollTop = b.scrollHeight; }, 30); }

/* ---------- settlement (netting) ---------- */
function openSettle(gid) {
  const g = findGroup(gid), b = groupBalances(g), tr = netTransfers(b.bal);
  const rows = tr.map(t => {
    const mine = t.from === 'me', toMe = t.to === 'me';
    return `<div class="settle-row"><span class="sr-who">${avatar(memberName(g, t.from), 30)}${I.right}${avatar(memberName(g, t.to), 30)}</span><span class="row-main"><b>${esc(memberName(g, t.from))} → ${esc(memberName(g, t.to))}</b><span class="row-meta">${vnd(t.amount)}</span></span>
      ${mine ? `<button class="btn btn-sm btn-dark" data-act="quickPay" data-kind="group" data-gid="${g.id}" data-to="${t.to}" data-amount="${t.amount}">${L('Trả', 'Pay')}</button>` : toMe ? `<button class="btn btn-sm btn-ghost" data-act="markSettled" data-gid="${g.id}" data-from="${t.from}" data-to="${t.to}" data-amount="${t.amount}">${L('Đã nhận', 'Received')}</button>` : isLive() ? '' : `<button class="sim-btn sm" data-act="markSettled" data-gid="${g.id}" data-from="${t.from}" data-to="${t.to}" data-amount="${t.amount}" data-sim="1">${L('Mô phỏng đã trả', 'Simulate paid')}</button>`}</div>`;
  }).join('');
  openSheet(`<h2 class="sheet-title">${L('Quyết toán nhóm', 'Settle up')}</h2>
    <p class="muted">${esc(g.name)} · ${L('Ngày quyết toán', 'Settlement day')}: ${fmtDate(settleDate(g), true)}</p>
    ${tr.length ? `<div class="net-explain"><div><b>${b.pairs}</b><span>${L('khoản nợ lẻ', 'individual debts')}</span></div>${I.right}<div><b>${tr.length}</b><span>${L('lần chuyển khoản', 'transfers')}</span></div></div>
    <p class="tiny muted">${L('Shelly đã bù trừ các khoản nợ qua lại. VD: A nợ B 100k, B nợ A 80k → A chỉ cần trả B 20k.', 'Shelly nets out debts both ways. e.g. A owes B 100k, B owes A 80k → A just pays B 20k.')}</p>
    <div class="settle-list">${rows}</div>` : `<div class="center-col">${shelly(90, 'celebrate')}<p>${L('Mọi người đã cân bằng!', 'Everyone is square!')}</p></div>`}
    ${b.pending || b.disputed ? `<p class="tiny coral-t mt8">${L(`${b.pending} khoản chờ xác nhận và ${b.disputed} khoản tranh chấp chưa được tính.`, `${b.pending} pending and ${b.disputed} disputed expenses are not included.`)}</p>` : ''}
    <div class="field mt16"><label>${L('Ngày quyết toán hàng tháng', 'Monthly settlement day')}</label><select class="inp" data-act-change="settleDay" data-gid="${g.id}">${[1, 5, 10, 15, 20, 25, 31].map(d => `<option value="${d}" ${g.settleDay === d ? 'selected' : ''}>${d === 31 ? L('Cuối tháng', 'End of month') : L('Ngày ', 'Day ') + d}</option>`).join('')}</select></div>`);
}
function recordSettlement(gid, from, to, amount, sim) {
  const g = findGroup(gid);
  const s = { from, to, amount: +amount, ts: Date.now(), sim: !!sim };
  g.settlements.push(s);
  g.messages.push({ id: uid('msg'), type: 'settle', from: 'me', ts: Date.now(), s });   // authored by whoever records it
  if (from === 'me' || to === 'me') S.payments.push({ id: uid('pay'), kind: from === 'me' ? 'paid' : 'received', refId: gid, name: `${memberName(g, from === 'me' ? to : from)} · ${g.name}`, amount: +amount, date: todayISO(), onTime: true, method: from === 'me' ? 'quickpay' : 'manual' });
}

/* ---------- group info / members / invites ---------- */
function groupInfo(gid) {
  const g = findGroup(gid);
  openSheet(`<h2 class="sheet-title">${g.emoji} ${esc(g.name)}</h2>
    <div class="pick-list">${g.members.map(m => `<div class="pick">${avatar(memberName(g, m.id), 34)}<span>${esc(memberName(g, m.id))}${m.invited ? ` <span class="pill grey">${L('đã mời', 'invited')}</span>` : ''}</span><span class="tiny muted">${m.email ? esc(m.email) : ''}</span></div>`).join('')}</div>
    <div class="field mt16"><label>${L('Thêm bằng email', 'Add by email')}</label><div class="inline"><input class="inp" id="memName" placeholder="${L('Tên', 'Name')}"><input class="inp" id="memEmail" type="email" inputmode="email" placeholder="ten@gmail.com"></div><span class="tiny muted">${L('Bạn ấy sẽ nhận email mời và tự vào nhóm khi đăng nhập Google bằng email này.', 'They get an email invite and join automatically when they sign in with Google using this address.')}</span></div>
    <button class="btn btn-dark btn-block mt8" data-act="addMember" data-gid="${g.id}">${I.plus} ${L('Thêm thành viên', 'Add member')}</button>
    <button class="btn btn-ghost btn-block mt8" data-act="inviteLink" data-gid="${g.id}">${I.link} ${L('Chia sẻ link mời', 'Share invite link')}</button>`);
}
function inviteSheet(gid, recId) {
  const g = gid ? findGroup(gid) : null, r = recId ? findInf(recId) : null;
  const code = (gid || recId || 'gs').slice(-6);
  const url = `https://goldshell.vn/c/${code}`;
  openSheet(`<h2 class="sheet-title">${r ? L('Gửi link xác nhận', 'Send confirmation link') : L('Link mời', 'Invite link')}</h2>
    <p class="muted">${r ? L(`${esc(r.person)} mở link để xác nhận khoản ${vnd(r.amount)} – không cần cài app.`, `${esc(r.person)} opens the link to confirm ${vnd(r.amount)} – no app install needed.`) : L('Bạn bè mở link để tham gia nhóm và xác nhận chi tiêu – không cần cài app.', 'Friends open the link to join and confirm expenses – no app needed.')}</p>
    <div class="link-box"><span>${url}</span><button class="btn btn-sm btn-dark" data-act="copyLink" data-url="${url}">${L('Sao chép', 'Copy')}</button></div>
    <p class="tiny muted">${simTag()} ${L('Đường link minh hoạ, chưa hoạt động thật.', 'Illustrative link – not live.')}</p>
    <div class="card-title mt16">${L('Bạn bè sẽ thấy trang web này:', 'Your friend will see this web page:')}</div>
    <div class="web-preview">
      <div class="wp-bar"><i></i><i></i><i></i><span>${url}</span></div>
      <div class="wp-body">${shelly(56, 'happy')}
        <b>${r ? L(`${esc(S.user.name || 'Bạn của bạn')} ghi: bạn nợ ${vnd(r.amount)}`, `${esc(S.user.name || 'Your friend')} recorded: you owe ${vnd(r.amount)}`) : L(`Bạn được mời vào nhóm “${esc(g ? g.name : 'Goldshell')}”`, `You're invited to “${esc(g ? g.name : 'Goldshell')}”`)}</b>
        ${r ? `<span class="tiny muted">${esc(tx(r.desc))} · ${r.due ? fmtDate(r.due, true) : ''}</span>` : ''}
        <div class="row-btns"><button class="btn btn-sm btn-gold" ${r ? `data-act="simFriendConfirm" data-id="${r.id}"` : 'data-act="closeSheet"'}>${r ? L('Xác nhận đúng', 'Yes, that\'s right') : L('Tham gia', 'Join')}</button><button class="btn btn-sm btn-ghost" data-act="closeSheet">${L('Không đúng', 'Not right')}</button></div>
        <span class="tiny muted">${L('Không cần cài app · Tải Goldshell để tự ghi nợ', 'No app needed · Get Goldshell to track your own')}</span>
      </div>
    </div>`);
}
function newGroupSheet(name = '', emoji = '👥') {
  UI.flow = { type: 'newGroup', emoji, members: [] };
  openSheet(`<h2 class="sheet-title">${L('Tạo nhóm mới', 'New group')}</h2>
    <div class="field"><label>${L('Tên nhóm', 'Group name')}</label><div class="inline"><input class="inp emoji-inp" id="ngEmoji" value="${emoji}" maxlength="4"><input class="inp" id="ngName" value="${esc(name)}" placeholder="${L('VD: Bạn cùng phòng', 'e.g. Roommates')}"></div></div>
    <div class="field"><label>${L('Thành viên (tên, cách nhau bởi dấu phẩy)', 'Members (names, comma separated)')}</label><input class="inp" id="ngMembers" placeholder="${L('VD: Lan, Tuấn, Vy', 'e.g. Lan, Tuan, Vy')}"></div>
    <p class="tiny muted">${L('Bạn có thể mời thêm bằng email hoặc link sau.', 'You can invite more by email or link later.')}</p>
    <button class="btn btn-gold btn-block mt16" data-act="createGroup">${L('Tạo nhóm', 'Create group')}</button>`);
}
