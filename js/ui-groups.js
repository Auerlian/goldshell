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
    <header class="top"><h1 class="title">${L('Nhóm', 'Groups')}</h1><div class="row-flex">${bellBtn()}<button class="icon-btn gold" data-act="newGroup" aria-label="${L('Tạo nhóm', 'New group')}">${I.plus}</button></div></header>
    <section class="card dark split-hero">
      <div><span class="muted-l">${L('Bạn cần trả', 'You owe')}</span><b class="coral-l">${vnd(owe)}</b></div>
      <div><span class="muted-l">${L('Bạn được nhận', 'You get back')}</span><b class="green-l">${vnd(get)}</b></div>
    </section>
    ${invitesHTML()}
    ${pendingMine ? `<div class="banner-note mt12">${I.bell} ${L(`Bạn có ${pendingMine} khoản chờ xác nhận`, `${pendingMine} expense${pendingMine > 1 ? 's' : ''} waiting for your confirmation`)}</div>` : ''}
    <div class="group-list mt12">${S.groups.map(g => {
      const b = groupBalances(g), my = Math.round(b.bal.me || 0);
      const lastMsg = g.messages[g.messages.length - 1];
      const prev = lastMsg ? (lastMsg.type === 'expense' ? `${memberName(g, lastMsg.from)}: ${tx(lastMsg.expense.desc)} · ${vshort(lastMsg.expense.total)}` : lastMsg.type === 'settle' ? L('Đã quyết toán', 'Settled up') : lastMsg.type === 'shelly' ? `Shelly: ${tx(lastMsg.text)}` : `${memberName(g, lastMsg.from)}: ${tx(lastMsg.text)}`) : '';
      return `<button class="group-card" data-act="push" data-screen="group" data-id="${g.id}">
        <span class="g-emoji" style="background:${g.color || '#FFF5D6'}">${g.emoji}</span>
        <span class="row-main"><span class="row-title">${esc(groupTitle(g))}${g.kind === 'direct' ? ` <span class="pill grey">${L('riêng', 'private')}</span>` : ''}${g.myStatus && g.myStatus !== 'active' ? ` <span class="pill grey">${L('đã rời', 'left')}</span>` : ''}</span><span class="row-meta">${esc(prev)}</span></span>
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
  const direct = g.kind === 'direct', left = g.myStatus && g.myStatus !== 'active';
  const sub = direct ? L('Chat riêng · nợ cá nhân', 'Private chat · personal debts')
    : `${activeMembers(g).length} ${L('thành viên', activeMembers(g).length === 1 ? 'member' : 'members')} · ${L('Quyết toán', 'Settles')} ${fmtDate(settleDate(g))}`;
  return `<div class="gc-head">
      <button class="gc-hbtn" data-act="back" aria-label="${L('Quay lại', 'Back')}">${I.back}</button>
      <button class="gc-title" data-act="groupInfo" data-id="${g.id}"><span class="gc-ico">${direct ? I.user : I.users}</span><span class="gc-tt"><b>${esc(groupTitle(g))}</b><span>${sub}</span></span></button>
      <button class="gc-hbtn" data-act="groupInfo" data-id="${g.id}" aria-label="${L('Tuỳ chọn nhóm', 'Group options')}">${I.more}</button>
    </div>
    ${groupSummary(g)}
    <div class="gc-msgs g-msgs" id="gmsgs" aria-live="polite">${groupThread(g)}</div>
    ${left ? `<div class="gc-bar"><p class="tiny muted center flex1">${L('Bạn đã rời nhóm này. Lịch sử vẫn được giữ lại.', 'You left this group. Its history is kept.')}</p></div>` : `<div class="gc-bar">
      <button class="gc-plus" data-act="groupMore" data-gid="${g.id}" aria-label="${L('Thêm', 'More actions')}">${I.plus}</button>
      <form id="groupForm" class="gc-field" data-gid="${g.id}" autocomplete="off"><input id="groupInput" enterkeyhint="send" aria-label="${L('Tin nhắn', 'Message')}" placeholder="${L('Nhắn tin hoặc @Shelly…', 'Message or @Shelly…')}"><button type="button" class="gc-at" data-act="mentionShelly" aria-label="${L('Gắn @Shelly', 'Mention @Shelly')}">@</button></form>
      <button class="gc-send" data-act="groupSend" data-gid="${g.id}" aria-label="${L('Gửi', 'Send')}">${I.up}</button>
    </div>`}`;
}
/** Compact balance panel under the header: settled, or what I owe / am owed, with the settle action. */
function groupSummary(g) {
  const b = groupBalances(g), mine = netTransfers(b.bal).filter(t => t.from === 'me' || t.to === 'me');
  // short, because the panel stays one or two lines; the settle sheet explains what isn't counted
  const pendingTxt = b.pending ? L(`${b.pending} chờ xác nhận`, `${b.pending} pending`) + (b.disputed ? ` · ${b.disputed} ${L('tranh chấp', 'disputed')}` : '') : '';
  if (!mine.length) return `<button class="gc-sum" data-act="settle" data-id="${g.id}">
      <span class="gc-ok">${I.check}</span><span class="gc-st"><b>${L('Bạn đã cân bằng', 'You\'re all settled up')}</b><span>${pendingTxt || L('Không còn khoản nào cần trả', 'No outstanding payments')}</span></span>${I.right}</button>`;
  const owe = mine.filter(t => t.from === 'me'), get = mine.filter(t => t.to === 'me');
  const names = (list, key) => { const n = list.map(t => memberName(g, t[key])); return n.length > 1 ? L(`${n[0]} và ${n.length - 1} người khác`, `${n[0]} and ${n.length - 1} other${n.length > 2 ? 's' : ''}`) : n[0]; };
  const [title, who] = owe.length
    ? [L(`Bạn cần trả ${vnd(sum(owe.map(t => t.amount)))}`, `You owe ${vnd(sum(owe.map(t => t.amount)))}`), L(`cho ${names(owe, 'to')}`, `to ${names(owe, 'to')}`)]
    : [L(`Bạn được nhận ${vnd(sum(get.map(t => t.amount)))}`, `You're owed ${vnd(sum(get.map(t => t.amount)))}`), L(`từ ${names(get, 'from')}`, `from ${names(get, 'from')}`)];
  return `<div class="gc-sum ${owe.length ? 'owe' : 'get'}" data-act="settle" data-id="${g.id}"><span class="gc-ok">${owe.length ? I.outArrow : I.inArrow}</span>
      <span class="gc-st"><b>${esc(title)}</b><span>${esc(who)}${pendingTxt ? ' · ' + pendingTxt : ''}</span></span>
      <button class="gc-settle" data-act="settle" data-id="${g.id}">${L('Quyết toán', 'Settle up')}</button></div>`;
}
/* ---------- the thread: runs of consecutive messages from one sender, time separators ---------- */
const GAP_MS = 15 * 60 * 1000;
function chatTime(ts) {
  const d = new Date(ts), hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`, iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const n = daysBetween(iso, todayISO());
  if (n === 0) return L(`Hôm nay, ${hm}`, `Today, ${hm}`);
  if (n === 1) return L(`Hôm qua, ${hm}`, `Yesterday, ${hm}`);
  return `${fmtDate(iso, d.getFullYear() !== new Date().getFullYear())}, ${hm}`;
}
/** Who a message belongs to in the thread: a member id, 'shelly', or null for system lines. */
function senderOf(m) {
  if (m.type === 'shelly') return 'shelly';
  if (m.type === 'text' || (m.type === 'expense' && !m.deletedAt)) return m.from;
  return null;
}
function groupThread(g) {
  const out = []; let run = null, lastTs = null;
  const close = () => { if (run) out.push(runHTML(g, run)); run = null; };
  for (const m of g.messages) {
    if (m.ts && (lastTs == null || m.ts - lastTs >= GAP_MS)) { close(); out.push(`<div class="gc-time">${chatTime(m.ts)}</div>`); }
    if (m.ts) lastTs = m.ts;
    const who = senderOf(m);
    if (!who) { close(); out.push(groupMsg(g, m)); continue; }
    if (!run || run.who !== who) { close(); run = { who, items: [] }; }
    run.items.push(m);
  }
  close();
  if (UI.shellyBusy?.[g.id]) out.push(`<div class="gc-run in shelly"><span class="gc-av">${shelly(30, 'think')}</span><div class="gc-col"><span class="gc-name">Shelly</span><div class="gc-bub gc-typing" aria-label="${L('Shelly đang trả lời', 'Shelly is replying')}"><i></i><i></i><i></i></div></div></div>`);
  return out.join('');
}
function runHTML(g, run) {
  const mine = run.who === 'me', isShelly = run.who === 'shelly';
  const name = isShelly ? 'Shelly' : memberName(g, run.who);
  const av = mine ? '' : `<span class="gc-av">${isShelly ? shelly(30, 'happy') : avatar(name, 30)}</span>`;
  return `<div class="gc-run ${mine ? 'out' : 'in'}${isShelly ? ' shelly' : ''}">${av}<div class="gc-col">${mine ? '' : `<span class="gc-name">${esc(name)}</span>`}${run.items.map(m => groupMsg(g, m)).join('')}</div></div>`;
}
/** Message text, escaped, with @Shelly highlighted. */
const msgText = t => esc(tx(t)).replace(/(^|\s)@shelly\b/gi, '$1<span class="gc-mention">@Shelly</span>').replace(/\n/g, '<br>');
function groupMsg(g, m) {
  if (m.type === 'shelly') return shellyMsg(g, m);
  if (m.type === 'expense' && m.deletedAt) return `<div class="gc-sys">${L(`Đã xoá “${esc(tx(m.expense.desc))}”`, `“${esc(tx(m.expense.desc))}” was deleted`)}</div>`;
  const who = memberName(g, m.from), me = m.from === 'me';
  if (m.type === 'text') return `<div class="gc-bub">${msgText(m.text)}</div>`;
  if (m.type === 'settle') return `<div class="gc-sys">${L(`${esc(memberName(g, m.s.from))} đã trả ${esc(memberName(g, m.s.to))} ${vnd(m.s.amount)}`, `${esc(memberName(g, m.s.from))} paid ${esc(memberName(g, m.s.to))} ${vnd(m.s.amount)}`)}${m.s.sim ? ' · ' + L('mô phỏng', 'simulated') : ''}</div>`;
  if (m.type === 'sys') return `<div class="gc-sys">${esc(tx(m.text))}</div>`;
  const e = m.expense, st = expenseStatus(e), myShare = e.shares.me || 0;
  const confs = Object.entries(e.confirmations);
  const waiting = confs.filter(([, v]) => v === 'pending').map(([id]) => id);
  const needMe = e.confirmations.me === 'pending';
  const sharesList = Object.entries(e.shares).map(([id, v]) => `<span class="sh-p ${e.confirmations[id] || (id === e.payer ? 'payer' : '')}">${esc(memberName(g, id))} ${vshort(v)}${id === e.payer ? ' · ' + L('đã trả', 'paid') : e.confirmations[id] === 'confirmed' ? ' ✓' : e.confirmations[id] === 'disputed' ? ' ⚠' : ' …'}</span>`).join('');
  return `<div class="exp-card ${st}">
    <div class="ex-top"><span class="tiny muted">${e.payers ? Object.keys(e.payers).map(id => esc(memberName(g, id))).join(', ') : esc(memberName(g, e.payer))} ${L('đã trả', 'paid')}${m.from !== e.payer ? ` · ${L('ghi bởi', 'added by')} ${esc(who)}` : ''}${e.via === 'shelly' ? ' · Shelly' : ''}${m.editedAt ? ` · ${L('đã sửa', 'edited')}` : ''}</span><span class="pill ${st === 'confirmed' ? 'green' : st === 'disputed' ? 'coral' : 'gold'}">${st === 'confirmed' ? L('Đã xác nhận', 'Confirmed') : st === 'disputed' ? L('Đang tranh chấp', 'Disputed') : L('Chờ xác nhận', 'Pending')}</span></div>
    <div class="ex-desc">${I.receipt}<b>${esc(tx(e.desc))}</b></div>
    <div class="ex-amt">${vnd(e.total)}</div>
    ${myShare && e.payer !== 'me' ? `<div class="ex-mine">${L('Phần của bạn', 'Your share')}: <b>${vnd(myShare)}</b></div>` : ''}
    <div class="ex-shares">${sharesList}</div>
    ${e.due ? `<div class="tiny muted mt8">${I.cal} ${L('Hạn trả', 'Due')} ${fmtDate(e.due, true)}</div>` : ''}
    ${canChangeExpense(g, m) ? `<div class="ex-edit"><button class="link tiny" data-act="expEdit" data-gid="${g.id}" data-mid="${m.id}">${I.edit} ${L('Sửa', 'Edit')}</button><button class="link tiny" data-act="expDelete" data-gid="${g.id}" data-mid="${m.id}">${I.trash} ${L('Xoá', 'Delete')}</button></div>` : ''}
    ${needMe ? `<div class="cc-btns"><button class="btn btn-sm btn-gold" data-act="expConfirm" data-gid="${g.id}" data-mid="${m.id}">${I.check} ${L('Xác nhận', 'Confirm')}</button><button class="btn btn-sm btn-ghost" data-act="expDispute" data-gid="${g.id}" data-mid="${m.id}">${L('Không đúng', 'Not right')}</button></div>` : ''}
    ${isLive() ? liveWaiting(g, m, waiting) : ''}
    ${!isLive() && !needMe && waiting.length ? `<button class="sim-btn" data-act="simConfirm" data-gid="${g.id}" data-mid="${m.id}">${I.users} ${L(`Mô phỏng: ${waiting.map(id => memberName(g, id)).join(', ')} xác nhận`, `Simulate: ${waiting.map(id => memberName(g, id)).join(', ')} confirm${waiting.length === 1 ? 's' : ''}`)}</button>` : ''}
  </div>`;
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
async function saveExpense() {
  const f = UI.flow, g = findGroup(f.gid), d = f.d;
  const shares = expenseShares(d);
  const conf = {};
  Object.keys(shares).forEach(id => { if (id !== d.payer) conf[id] = id === 'me' ? 'confirmed' : 'pending'; });
  if (d.payer !== 'me' && conf.me) conf.me = 'confirmed';     // you recorded it, so you agree
  const e = { desc: d.desc, total: d.total, payer: d.payer, shares, confirmations: conf };
  if (d.due) e.due = d.due;
  if (f.editMid) {                                             // editing an existing (possibly confirmed) debt
    const m = g.messages.find(x => x.id === f.editMid);
    closeSheet();
    if (isLive()) {
      try { await Cloud.editExpense(g, m.id, e); render(); toast(L('Đã sửa. Mọi người xác nhận lại nhé', 'Edited. Others will confirm again')); }
      catch (err) { toast(L('Chưa sửa được: tổng các phần phải bằng số tiền', 'Couldn\'t edit: the shares must add up to the total')); }
      return;
    }
    m.expense = Object.assign({}, m.expense, e); m.editedAt = Date.now(); afterChange(); toast(L('Đã sửa', 'Edited'));
    return;
  }
  const em = { id: uid('msg'), type: 'expense', from: 'me', ts: Date.now(), expense: e };
  g.messages.push(em);
  if (f.fromCard) {                                            // the user corrected Shelly's card in the form
    const sm = g.messages.find(x => x.id === f.fromCard);
    if (sm?.card) { Object.assign(sm.card, { status: 'saved', savedGid: g.id, savedMid: em.id }); if (isLive()) Cloud.flush().then(() => Cloud.setShellyCard(g, sm.id, { status: 'saved', savedGid: g.id, savedMid: em.id })).catch(() => { }); }
  }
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
    <div class="field mt16"><label>${L('Ngày quyết toán hàng tháng', 'Monthly settlement day')}</label><select class="inp" data-act-change="settleDay" data-gid="${g.id}" ${isGroupAdmin(g) ? '' : 'disabled title="Admins only"'}>${[1, 5, 10, 15, 20, 25, 31].map(d => `<option value="${d}" ${g.settleDay === d ? 'selected' : ''}>${d === 31 ? L('Cuối tháng', 'End of month') : L('Ngày ', 'Day ') + d}</option>`).join('')}</select></div>`);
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
  const admin = isGroupAdmin(g), live = isLive(), direct = g.kind === 'direct';
  const memberRow = m => {
    const badge = (m.role === 'admin' || (m.id === 'me' && admin)) ? `<span class="pill gold">${L('Quản trị', 'Admin')}</span>` : m.placeholder ? `<span class="pill grey">${m.email ? L('đã mời', 'invited') : L('chưa dùng app', 'not on app')}</span>` : '';
    const acts = [];
    if (admin && m.id !== 'me' && !direct) {
      if (live && !m.placeholder) acts.push(`<button class="link tiny" data-act="memRole" data-gid="${g.id}" data-id="${m.id}" data-role="${m.role === 'admin' ? 'member' : 'admin'}">${m.role === 'admin' ? L('Bỏ quản trị', 'Remove admin') : L('Đặt làm quản trị', 'Make admin')}</button>`);
      acts.push(`<button class="link tiny danger" data-act="memRemove" data-gid="${g.id}" data-id="${m.id}">${L('Xoá', 'Remove')}</button>`);
    }
    return `<div class="pick mem-row">${avatar(memberName(g, m.id), 34)}<span class="row-main"><b>${esc(memberName(g, m.id))}</b> ${badge}<span class="tiny muted">${m.email ? esc(m.email) : ''}</span></span><span class="mem-acts">${acts.join('')}</span></div>`;
  };
  openSheet(`<h2 class="sheet-title">${g.emoji} ${esc(groupTitle(g))}</h2>
    <div class="pick-list">${activeMembers(g).map(memberRow).join('')}</div>
    <div id="gInvites"></div>
    ${!direct ? `<label class="tgl-row mt12"><span><b>${L('Cho Shelly đọc tin nhắn gần đây', 'Let Shelly read recent messages')}</b><span class="tiny muted">${L('Giúp Shelly hiểu ngữ cảnh khi được gắn @shelly. Mặc định tắt.', 'Helps Shelly understand context when tagged. Off by default.')}</span></span><input type="checkbox" class="tgl" data-shctx="${g.id}" ${g.shellyContext ? 'checked' : ''} ${admin ? '' : 'disabled'}></label>` : ''}
    ${admin && !direct ? `<div class="field mt16"><label>${L('Mời bằng email', 'Invite by email')}</label>
      <div class="inline"><input class="inp" id="memName" placeholder="${L('Tên', 'Name')}"><input class="inp" id="memEmail" type="email" inputmode="email" placeholder="ten@gmail.com"></div>
      <span class="tiny muted">${L('Bạn ấy nhận lời mời qua email và trong app, rồi bấm Chấp nhận. Để trống email nếu người này không dùng Goldshell.', 'They get the invite by email and in the app, then tap Accept. Leave the email empty for someone not on Goldshell.')}</span></div>
    <button class="btn btn-dark btn-block mt8" data-act="addMember" data-gid="${g.id}">${I.plus} ${L('Thêm thành viên', 'Add member')}</button>`
      : direct ? '' : `<p class="tiny muted mt12">${L('Chỉ quản trị viên mới thêm hoặc xoá thành viên.', 'Only admins can add or remove members.')}</p>`}
    ${admin && !direct ? `<button class="btn btn-ghost btn-block mt8" data-act="inviteLink" data-gid="${g.id}">${I.link} ${L('Chia sẻ link mời', 'Share invite link')}</button>` : ''}
    ${!direct || live ? `<button class="btn btn-ghost btn-block mt8 danger" data-act="groupLeave" data-gid="${g.id}">${L('Rời nhóm', 'Leave group')}</button>` : ''}`);
  if (live && admin && !direct) Cloud.listInvites(g.id).then(list => {
    const el = $('#gInvites'); if (!el || !list.length) return;
    el.innerHTML = `<div class="card-title mt12">${L('Lời mời đang chờ', 'Pending invites')}</div>` + list.map(i => `<div class="pick"><span class="set-ico">${I.mail}</span><span class="row-main">${esc(i.email)}<span class="tiny muted">${L('Chờ chấp nhận', 'Waiting to accept')}</span></span><button class="link tiny danger" data-act="inviteRevoke" data-id="${i.id}" data-gid="${g.id}">${L('Huỷ', 'Revoke')}</button></div>`).join('');
  }).catch(() => { });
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
/* =========================================================
   Groups v2: invites, private chats, @shelly cards, edit/delete
   ========================================================= */
/** A private chat shows the other person's name. */
function groupTitle(g) {
  if (g.kind !== 'direct') return g.name;
  const o = g.members.find(m => m.id !== 'me');
  return o ? o.name : g.name;
}
/** Author, payer or admin may change a debt; in a private chat either person. Mirrors can_change_expense(). */
function canChangeExpense(g, m) {
  if (m.type !== 'expense' || m.deletedAt || (g.myStatus && g.myStatus !== 'active')) return false;
  const e = m.expense;
  return g.kind === 'direct' || m.from === 'me' || isGroupAdmin(g) || e.payer === 'me' || !!(e.payers && e.payers.me != null);
}
/** Earliest due date of unsettled debts in a group (private chats), else the settlement day. */
function groupDue(g) {
  const dues = g.messages.filter(m => m.type === 'expense' && !m.deletedAt && m.expense.due).map(m => m.expense.due).sort();
  return dues[0] || settleDate(g);
}
function invitesHTML() {
  const list = (isLive() && S.invites) || [];
  if (!list.length) return '';
  return `<section class="sec mt12"><div class="sec-head"><h2>${L('Lời mời', 'Invites')} <span class="count">${list.length}</span></h2></div>
    ${list.map(i => `<div class="card invite-card"><span class="g-emoji sm">${esc(i.emoji || '👥')}</span><div class="row-main"><b>${esc(i.group_name)}</b><span class="row-meta">${L(`${esc(i.invited_by)} mời bạn tham gia`, `${esc(i.invited_by)} invited you`)}</span></div>
      <div class="row-btns"><button class="btn btn-sm btn-ghost" data-act="inviteDecline" data-id="${esc(i.id)}">${L('Từ chối', 'Decline')}</button><button class="btn btn-sm btn-gold" data-act="inviteAccept" data-id="${esc(i.id)}">${L('Chấp nhận', 'Accept')}</button></div></div>`).join('')}
  </section>`;
}
/* ---------- Shelly's message + card ---------- */
function shellyMsg(g, m) {
  const c = m.card || {}, mine = m.from === 'me', asker = memberName(g, m.from), open = c.status === 'open';
  if (c.kind === 'expense' || c.kind === 'debt') return shellyRecordCard(g, m, c, mine, asker, open);
  let foot = '';
  if (c.kind === 'ask' && open && mine) {
    foot = (c.chips || []).length ? `<div class="gc-chips">${c.chips.map(t => `<button class="chip" data-act="shReply" data-gid="${g.id}" data-text="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : `<div class="gc-note">${L('Trả lời bằng @Shelly …', 'Reply with @Shelly …')}</div>`;
  } else if (c.kind === 'ask' && open) {
    foot = `<div class="gc-note">${L(`Đang chờ ${esc(asker)} trả lời`, `Waiting for ${esc(asker)} to answer`)}</div>`;
  } else if (c.kind === 'nonmember' && open && mine) {
    const name = c.names[0];
    foot = `<div class="gc-card gc-opts">
      ${g.kind !== 'direct' ? `<button class="gc-opt" data-act="shAddMember" data-gid="${g.id}" data-mid="${m.id}">${I.plus}<span><b>${L(`Mời ${esc(name)} vào nhóm`, `Invite ${esc(name)} to the group`)}</b>${isGroupAdmin(g) ? '' : `<span class="tiny muted">${L('Cần quản trị viên', 'Needs an admin')}</span>`}</span></button>` : ''}
      <button class="gc-opt" data-act="shDirectNew" data-gid="${g.id}" data-mid="${m.id}">${I.chat}<span><b>${L(`Mở chat riêng với ${esc(name)}`, `Start a private chat with ${esc(name)}`)}</b></span></button>
      <button class="gc-opt" data-act="shJustMe" data-gid="${g.id}" data-mid="${m.id}">${I.user}<span><b>${L('Chỉ ghi cho riêng tôi', 'Just record it for me')}</b></span></button></div>`;
  }
  return `<div class="gc-bub">${msgText(m.text)}</div>${foot}`;
}
/** Compact confirmation card for a debt or split Shelly proposed. Nothing changes until the asker confirms. */
function shellyRecordCard(g, m, c, mine, asker, open) {
  const nm = id => esc(memberName(g, id));
  const isExp = c.kind === 'expense', amount = isExp ? c.total : c.amount;
  const type = isExp ? L('Khoản chi mới', 'New expense') : c.target === 'direct' ? L('Khoản nợ cá nhân', 'Personal debt') : L('Khoản nợ mới', 'New debt');
  const rows = [];
  if (isExp) {
    const payerIds = c.payers ? Object.keys(c.payers) : [c.payer];
    rows.push([L('Người trả', 'Paid by'), c.payers ? Object.entries(c.payers).map(([id, v]) => `${nm(id)} ${vshort(v)}`).join(', ') : nm(c.payer)]);
    const owed = Object.entries(c.shares || {}).filter(([id]) => !payerIds.includes(id));
    const label = L('Người nợ', 'Owed by');
    if (owed.length && owed.every(([, v]) => v === owed[0][1])) {
      // equal shares: one line, "Linh, Minh, Trang · ₫75,000 each" (or just the name when one person owes it all)
      const each = owed.length > 1 || owed[0][1] !== amount ? `<br><span class="gc-muted tnum">${vnd(owed[0][1])}${owed.length > 1 ? ' ' + L('mỗi người', 'each') : ''}</span>` : '';
      rows.push([label, owed.map(([id]) => nm(id)).join(', ') + each]);
    } else owed.forEach(([id, v], i) => rows.push([i === 0 ? label : '', `${nm(id)} · <span class="tnum">${vnd(v)}</span>`]));
  } else {
    rows.push([L('Người trả', 'Paid by'), nm(c.to)], [L('Người nợ', 'Owed by'), nm(c.from)]);
  }
  if (c.due) rows.push([L('Hạn trả', 'Due'), fmtDate(c.due, true)]);
  let foot = '';
  if (open && mine) foot = `<div class="gc-btns"><button class="gc-btn gold" data-act="shConfirm" data-gid="${g.id}" data-mid="${m.id}">${L('Xác nhận', 'Confirm')}</button><button class="gc-btn" data-act="shEdit" data-gid="${g.id}" data-mid="${m.id}">${L('Sửa', 'Edit')}</button></div>
      <label class="gc-auto"><input type="checkbox" data-shauto="1" ${S.prefs.shellyAutoSave ? 'checked' : ''}> ${L('Lần sau lưu luôn, không cần hỏi', 'Next time, save without asking')}</label>`;
  else if (open) foot = `<div class="gc-note">${L(`Chờ ${esc(asker)} xác nhận`, `Waiting for ${esc(asker)} to confirm`)}</div>`;
  else if (c.status === 'saved') foot = `<div class="gc-saved">${I.check} ${c.auto ? L('Đã tự lưu', 'Saved automatically') : L('Đã lưu', 'Saved')}${c.savedGid && c.savedGid !== g.id ? ` · <button class="link" data-act="push" data-screen="group" data-id="${esc(c.savedGid)}">${L('Mở chat riêng', 'Open private chat')}</button>` : ''}${mine && c.savedMid ? ` · <button class="link" data-act="shUndo" data-gid="${g.id}" data-mid="${m.id}">${L('Hoàn tác', 'Undo')}</button>` : ''}</div>`;
  else if (c.status === 'cancelled') foot = `<div class="gc-note">${L('Đã huỷ', 'Cancelled')}</div>`;
  return `<div class="gc-card gc-rec ${open ? 'open' : esc(c.status || '')}">
    <div class="gc-rtop">${I.receipt}<span>${type}</span>${open && mine ? `<button class="gc-x" data-act="shCancel" data-gid="${g.id}" data-mid="${m.id}" aria-label="${L('Huỷ', 'Cancel')}">${I.x}</button>` : ''}</div>
    <div class="gc-amt tnum">${vnd(amount)}</div>
    ${c.desc ? `<div class="gc-desc">${esc(c.desc)}</div>` : ''}
    <div class="gc-kv">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    ${c.target === 'direct' ? `<div class="gc-note">${L('Lưu trong chat riêng của hai người, không tính vào số dư nhóm.', 'Saved in your private chat, not in group balances.')}</div>` : ''}
    ${foot}</div>`;
}
/* ---------- the "+" menu: existing group actions in one place ---------- */
function groupMoreSheet(gid) {
  const g = findGroup(gid); if (!g) return;
  const item = (act, icon, t, sub, extra = '') => `<button class="pick" data-act="${act}" ${extra}><span class="set-ico">${icon}</span><span class="row-main"><b>${t}</b>${sub ? `<span class="tiny muted">${sub}</span>` : ''}</span></button>`;
  openSheet(`<h2 class="sheet-title">${L('Thêm vào cuộc trò chuyện', 'Add to the chat')}</h2><div class="pick-list">
    ${item('groupAdd', I.receipt, L('Thêm khoản chi', 'Add an expense'), L('Chia hoá đơn từng bước', 'Split a bill step by step'), `data-gid="${g.id}"`)}
    ${item('groupReceipt', I.camera, L('Quét hoá đơn', 'Scan a receipt'), '', `data-gid="${g.id}"`)}
    ${item('groupAskShelly', shelly(26, 'happy'), L('Hỏi Shelly', 'Ask Shelly'), L('VD: “lẩu 640k mình trả, chia đều”', 'e.g. “hotpot 640k I paid, split evenly”'))}
    ${item('settle', I.check, L('Quyết toán', 'Settle up'), '', `data-id="${g.id}"`)}
    ${item('groupInfo', I.users, g.kind === 'direct' ? L('Thông tin chat', 'Chat details') : L('Thành viên & cài đặt', 'Members & settings'), '', `data-id="${g.id}"`)}
  </div>`);
}
/* ---------- actions ---------- */
const findMsg = (gid, mid) => findGroup(gid)?.messages.find(x => x.id === mid);
async function setCard(g, m, patch) {
  Object.assign(m.card, patch); afterChange();
  if (isLive()) { try { await Cloud.flush(); await Cloud.setShellyCard(g, m.id, patch); } catch (e) { } }
}
function sendGroupText(g, text) {
  g.messages.push({ id: uid('msg'), type: 'text', from: 'me', text, ts: Date.now() });
  save(); render(); scrollGroup();
  if (GroupShelly.has(text)) GroupShelly.handle(g, text);
}
const GROUP_ACTIONS = {
  mentionShelly: () => { const i = $('#groupInput'); if (!i) return; if (!/@shelly/i.test(i.value)) i.value = '@Shelly ' + i.value.replace(/^\s+/, ''); i.focus(); },
  groupMore: d => groupMoreSheet(d.gid),
  groupReceipt: d => { A.groupAdd({ gid: d.gid }); setTimeout(() => A.expReceipt(), 60); },
  groupAskShelly: () => { closeSheet(); GROUP_ACTIONS.mentionShelly(); },
  shReply: d => sendGroupText(findGroup(d.gid), '@shelly ' + d.text),
  shConfirm: d => { const g = findGroup(d.gid), m = findMsg(d.gid, d.mid); if (m?.card?.status === 'open') GroupShelly.confirm(g, m, false); },
  shCancel: d => { const g = findGroup(d.gid), m = findMsg(d.gid, d.mid); if (m) setCard(g, m, { status: 'cancelled' }); },
  shEdit: d => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid), c = m?.card; if (!c) return;
    if (c.kind === 'expense' && !c.payers) {
      UI.flow = { type: 'expense', gid: g.id, step: 'review', fromCard: m.id, d: { desc: c.desc, total: c.total, payer: c.payer, who: Object.keys(c.shares), mode: 'custom', custom: Object.assign({}, c.shares), due: c.due } };
      return renderExpense(true);
    }
    if (c.kind === 'debt') {
      UI.flow = { type: 'shDebt', gid: g.id, mid: m.id };
      return openSheet(`<h2 class="sheet-title">${L('Sửa khoản nợ', 'Edit debt')}</h2>
        <div class="field"><label>${L('Số tiền (₫)', 'Amount (₫)')}</label><input class="inp" id="sdAmount" inputmode="numeric" value="${c.amount}"></div>
        <div class="field"><label>${L('Nội dung', 'For')}</label><input class="inp" id="sdDesc" value="${esc(c.desc || '')}"></div>
        <div class="field"><label>${L('Hạn trả', 'Due date')}</label><input class="inp" type="date" id="sdDue" value="${c.due || ''}"></div>
        <button class="btn btn-ghost btn-block" data-act="shSwap" data-gid="${g.id}" data-mid="${m.id}">⇄ ${L('Đổi chiều: ai nợ ai', 'Swap who owes whom')}</button>
        <button class="btn btn-gold btn-block mt12" data-act="shSaveDebt" data-gid="${g.id}" data-mid="${m.id}">${L('Cập nhật thẻ', 'Update card')}</button>`);
    }
    toast(L('Nhắn @shelly để sửa cách chia nhiều người trả', 'Message @shelly to change a split with several payers'));
  },
  shSwap: d => { const m = findMsg(d.gid, d.mid); if (!m) return; const c = m.card; [c.from, c.to] = [c.to, c.from]; toast(L('Đã đổi chiều', 'Swapped')); },
  shSaveDebt: d => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid); if (!m) return;
    const a = NLP.amount($('#sdAmount').value) || +$('#sdAmount').value.replace(/\D/g, '');
    if (!(a > 0)) return toast(L('Nhập số tiền', 'Enter an amount'));
    closeSheet();
    setCard(g, m, { amount: a, desc: $('#sdDesc').value.trim() || m.card.desc, due: $('#sdDue').value || null, from: m.card.from, to: m.card.to });
    m.text = GroupShelly.cardSummary(m.card, g); afterChange();
  },
  shUndo: async d => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid), c = m?.card; if (!c?.savedMid) return;
    try {
      if (isLive()) await Cloud.deleteExpense(c.savedMid);
      else { const tg = findGroup(c.savedGid); const em = tg?.messages.find(x => x.id === c.savedMid); if (em) em.deletedAt = Date.now(); }
      await setCard(g, m, { status: 'cancelled' }); toast(L('Đã hoàn tác', 'Undone'));
    } catch (e) { toast(L('Chưa hoàn tác được', 'Couldn\'t undo')); }
  },
  shAddMember: d => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid);
    if (!isGroupAdmin(g)) return toast(L('Chỉ quản trị viên mới mời được. Nhờ quản trị viên thêm người này nhé.', 'Only admins can invite. Ask an admin to add them.'));
    groupInfo(g.id); setTimeout(() => { const n = $('#memName'); if (n) { n.value = m.card.names[0]; $('#memEmail')?.focus(); } }, 320);
  },
  shDirectNew: d => {
    const m = findMsg(d.gid, d.mid);
    UI.flow = { type: 'shDirect', gid: d.gid, mid: d.mid };
    openSheet(`<h2 class="sheet-title">${L(`Chat riêng với ${esc(m.card.names[0])}`, `Private chat with ${esc(m.card.names[0])}`)}</h2>
      <p class="muted">${L('Nhập email để gửi lời mời. Để trống nếu người này không dùng Goldshell; bạn vẫn theo dõi được khoản nợ.', 'Enter their email to send an invite. Leave it empty if they\'re not on Goldshell; you can still track the debt.')}</p>
      <div class="field"><input class="inp" id="sdEmail" type="email" inputmode="email" placeholder="ten@gmail.com"></div>
      <button class="btn btn-gold btn-block mt12" data-act="shDirectCreate" data-gid="${d.gid}" data-mid="${d.mid}">${L('Tạo chat riêng', 'Create private chat')}</button>`);
  },
  shDirectCreate: async d => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid), c = m.card, name = c.names[0];
    const email = normEmail($('#sdEmail')?.value);
    if (email && !validEmail(email)) return toast(L('Email chưa đúng', 'That email doesn\'t look right'));
    closeSheet();
    const other = { id: uid('m'), name, email, invited: true, placeholder: true, role: 'member' };
    const dg = { id: uid('g'), kind: 'direct', name: `${S.user.name || L('Bạn', 'You')} & ${name}`, emoji: '🤝', settleDay: 31, color: '#EDE7FF', settlements: [],
      members: [{ id: 'me', name: S.user.name || L('Bạn', 'You'), role: 'admin' }, other],
      messages: [{ id: uid('msg'), type: 'sys', from: 'me', ts: Date.now(), text: P('Chat riêng cho các khoản nợ giữa hai bạn.', 'Private chat for debts between the two of you.') }] };
    S.groups.unshift(dg);
    // build the debt in the new chat from the draft
    const draft = c.draft || {}, dd = draft.debt, ee = draft.expense;
    let amount = dd?.amount, theyOwe = true, desc = dd?.desc || ee?.desc || L('Khoản nợ', 'Debt'), due = dd?.due || ee?.due || null;
    if (dd) theyOwe = !!dd.from_name;
    else if (ee) { const part = (ee.parts || []).find(p => p.name === name); amount = part?.mode === 'exact' ? part.value : Math.round((ee.total || 0) / Math.max(1, (ee.parts || []).length) / 1000) * 1000; }
    if (amount > 0) {
      const e = theyOwe ? { desc, total: amount, payer: 'me', shares: { [other.id]: amount }, confirmations: { [other.id]: 'pending' }, via: 'shelly' }
        : { desc, total: amount, payer: other.id, shares: { me: amount }, confirmations: { me: 'confirmed' }, via: 'shelly' };
      if (due) e.due = due;
      dg.messages.push({ id: uid('msg'), type: 'expense', from: 'me', ts: Date.now(), expense: e });
    }
    await setCard(g, m, { status: 'saved', savedGid: dg.id });
    if (isLive() && email) { try { await Cloud.flush(); const r = await Cloud.invite(dg.id, other.id, email); toast(r.emailed ? L(`Đã gửi lời mời tới ${email} ✓`, `Invite sent to ${email} ✓`) : L('Đã tạo lời mời trong app (email chưa gửi được)', 'Invite created in the app (email couldn\'t be sent)')); } catch (e) { toast(L('Đã tạo chat, chưa gửi được lời mời', 'Chat created, invite not sent')); } }
    else toast(L('Đã tạo chat riêng ✓', 'Private chat created ✓'));
  },
  shJustMe: d => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid);
    if (!GroupShelly.keepPersonal(m.card)) return toast(L('Thiếu số tiền', 'The amount is missing'));
    setCard(g, m, { status: 'saved' }); toast(L('Đã ghi vào khoản nợ riêng của bạn ✓', 'Saved to your personal records ✓'));
  },
  expEdit: d => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid); if (!m) return;
    if (m.expense.payers) return toast(L('Khoản nhiều người trả: nhắn @shelly để sửa, hoặc xoá và tạo lại', 'Several payers: message @shelly to change it, or delete and re-add'));
    const e = m.expense;
    UI.flow = { type: 'expense', gid: g.id, step: 'what', editMid: m.id, d: { desc: tx(e.desc), total: e.total, payer: e.payer, who: Object.keys(e.shares), mode: 'custom', custom: Object.assign({}, e.shares), due: e.due } };
    renderExpense(true);
  },
  expDelete: d => confirmSheet(L('Xoá khoản này?', 'Delete this?'), L('Khoản này sẽ không còn tính vào số dư. Mọi người trong nhóm sẽ thấy là đã xoá.', 'It will no longer count in balances. Everyone in the group will see it was deleted.'), async () => {
    const g = findGroup(d.gid), m = findMsg(d.gid, d.mid);
    try { if (isLive()) await Cloud.deleteExpense(m.id); else { m.deletedAt = Date.now(); afterChange(); } render(); toast(L('Đã xoá', 'Deleted')); }
    catch (e) { toast(L('Bạn không có quyền xoá khoản này', 'You can\'t delete this one')); }
  }, true),
  inviteAccept: async d => { try { const gid = await Cloud.respondInvite(d.id, true); render(); if (gid) push('group', { id: gid }); toast(L('Đã tham gia nhóm 🎉', 'You joined the group 🎉')); } catch (e) { toast(L('Lời mời không còn hiệu lực', 'This invite is no longer valid')); } },
  inviteDecline: async d => { try { await Cloud.respondInvite(d.id, false); render(); toast(L('Đã từ chối', 'Declined')); } catch (e) { toast(L('Chưa xử lý được', 'Couldn\'t update the invite')); } },
  inviteRevoke: async d => { try { await Cloud.revokeInvite(d.id); groupInfo(d.gid); toast(L('Đã huỷ lời mời', 'Invite revoked')); } catch (e) { toast(L('Chưa huỷ được', 'Couldn\'t revoke')); } },
  memRole: async d => {
    const g = findGroup(d.gid);
    try { await Cloud.setRole(g, d.id, d.role); groupInfo(g.id); toast(L('Đã cập nhật quyền', 'Role updated')); }
    catch (e) { toast(String(e.message).includes('last admin') ? L('Nhóm cần ít nhất một quản trị viên', 'The group needs at least one admin') : L('Chưa cập nhật được', 'Couldn\'t update')); }
  },
  memRemove: d => {
    const g = findGroup(d.gid), mem = g.members.find(m => m.id === d.id);
    confirmSheet(L(`Xoá ${mem.name} khỏi nhóm?`, `Remove ${mem.name}?`), L('Các khoản cũ vẫn được giữ để số dư đúng.', 'Past expenses stay so balances remain correct.'), async () => {
      if (!isLive()) { mem.status = 'removed'; afterChange(); return groupInfo(g.id); }
      try { await Cloud.removeMember(g, d.id); groupInfo(g.id); } catch (e) { toast(L('Chưa xoá được', 'Couldn\'t remove')); }
    }, true);
  },
  groupLeave: d => {
    const g = findGroup(d.gid);
    confirmSheet(L('Rời nhóm này?', 'Leave this group?'), L('Bạn sẽ không gửi tin hay thêm khoản mới được nữa. Số dư cũ vẫn giữ nguyên.', 'You won\'t be able to post or add expenses. Existing balances stay.'), async () => {
      if (!isLive()) { S.groups = S.groups.filter(x => x.id !== g.id); UI.stack = []; afterChange(); return go('groups'); }
      try { await Cloud.removeMember(g, 'me'); UI.stack = []; go('groups'); toast(L('Đã rời nhóm', 'You left the group')); }
      catch (e) { toast(String(e.message).includes('last admin') ? L('Hãy đặt người khác làm quản trị viên trước khi rời', 'Make someone else an admin before leaving') : L('Chưa rời được', 'Couldn\'t leave')); }
    }, true);
  }
};
