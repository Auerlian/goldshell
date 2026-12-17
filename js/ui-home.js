'use strict';
/* =========================================================
   Goldshell – Home (Shelly hub) and full chat screen
   ========================================================= */

function greetingWord() {
  const h = new Date().getHours();
  return h < 11 ? L('Chào buổi sáng', 'Good morning') : h < 14 ? L('Chào buổi trưa', 'Good afternoon') : h < 18 ? L('Chào buổi chiều', 'Good afternoon') : L('Chào buổi tối', 'Good evening');
}

function itemRow(it, dir) {
  const st = it.status === 'overdue' ? `<span class="pill coral">${relDate(it.due)}</span>` : `<span class="row-sub">${relDate(it.due)}</span>`;
  const act = it.kind === 'loan' ? `data-act="push" data-screen="loan" data-id="${it.id}"` : it.kind === 'group' ? `data-act="push" data-screen="group" data-id="${it.gid}"` : `data-act="recordSheet" data-id="${it.id}"`;
  const icon = it.kind === 'loan' ? `<span class="av av-ico" style="background:#F5F5F5">${I.wallet}</span>` : it.kind === 'group' ? avatar(it.sub, 40, findGroup(it.gid)?.emoji) : avatar(it.name);
  return `<button class="row" ${act}>
    ${icon}
    <span class="row-main"><span class="row-title">${esc(it.name)}</span><span class="row-meta">${esc(it.sub)}</span></span>
    <span class="row-end"><b class="amt ${dir}">${dir === 'in' ? '+' : ''}${vnd(it.amount)}</b>${st}</span>
  </button>`;
}

function homeTab() {
  const inc = incomingItems(), out = outgoingItems();
  const in30 = out.filter(i => !i.due || daysBetween(todayISO(), i.due) <= 30);
  const unread = notifList().filter(n => !S.read[n.key]).length;
  const q = dailyQuote();
  return `<div class="scr home">
    <header class="top">
      <div class="brand">${logoMark(30)}<span>Goldshell</span></div>
      ${bellBtn()}
    </header>
    <div class="greet">
      <div><div class="muted">${greetingWord()},</div><h1>${esc(S.user.name || L('bạn', 'friend'))} 👋</h1></div>
      <div class="greet-shelly" data-act="openChat">${shelly(70, 'happy', 'bob')}</div>
    </div>

    ${campaignCarousel()}

    <section class="card cream chat-card">
      <div class="cc-head">${shelly(40, 'wink')}<div class="bubble-sm">${esc(tx(q))}</div></div>
      <button class="fake-input" data-act="openChat"><span>${L('Nhắn cho Shelly… “Mua cà phê cho Linh 60k”', 'Message Shelly… “Bought Linh a coffee, 60k”')}</span></button>
      <div class="cc-tools">
        <button class="tool" data-act="pickFile" aria-label="${L('Tải ảnh', 'Upload')}">${I.clip}</button>
        <button class="tool" data-act="pickCamera" aria-label="${L('Chụp ảnh', 'Camera')}">${I.camera}</button>
        <button class="tool" data-act="voiceHome" aria-label="${L('Giọng nói', 'Voice')}">${I.mic}</button>
        <span class="flex1"></span>
        <button class="send-btn" data-act="openChat" aria-label="${L('Mở chat', 'Open chat')}">${I.send}</button>
      </div>
      <div class="chips wrap">
        <button class="chip" data-act="starterOpen" data-s="record">✍️ ${L('Ghi khoản mới', 'New record')}</button>
        <button class="chip" data-act="starterOpen" data-s="split">👥 ${L('Chia tiền nhóm', 'Split a bill')}</button>
        <button class="chip" data-act="starterOpen" data-s="loan">🏦 ${L('Thêm khoản vay', 'Add a loan')}</button>
        <button class="chip" data-act="starterOpen" data-s="plan">🧭 ${L('Tư vấn trả nợ', 'Repayment advice')}</button>
      </div>
    </section>

    <section class="sec">
      <div class="sec-head"><h2>${L('Tiền sắp nhận', 'Money coming in')}</h2><button class="link" data-act="openAgg" data-tab="in">${L('Xem tất cả', 'View all')} ${I.right}</button></div>
      <div class="card">
        <div class="total"><span class="muted">${L('Người khác nợ bạn', 'Others owe you')}</span><b class="big in">${vnd(sum(inc.map(i => i.amount)))}</b></div>
        <div class="rows">${inc.slice(0, 3).map(i => itemRow(i, 'in')).join('') || `<div class="empty">${L('Chưa có ai nợ bạn 🎉', 'Nobody owes you anything 🎉')}</div>`}</div>
      </div>
    </section>

    <section class="sec">
      <div class="sec-head"><h2>${L('Tiền sắp trả', 'Upcoming payments')}</h2><button class="link" data-act="openAgg" data-tab="out">${L('Xem tất cả', 'View all')} ${I.right}</button></div>
      <div class="card">
        <div class="total"><span class="muted">${L('Cần trả trong 30 ngày tới', 'Due in the next 30 days')}</span><b class="big">${vnd(sum(in30.map(i => i.amount)))}</b></div>
        <div class="rows">${out.slice(0, 3).map(i => itemRow(i, 'out')).join('') || `<div class="empty">${L('Không có khoản nào sắp đến hạn', 'Nothing due soon')}</div>`}</div>
      </div>
    </section>
  </div>`;
}

function campaignCarousel() {
  // Only Goldshell's own campaigns (Tết) live here. Bank products are an informational
  // library shown separately below (productStrip), never mixed with campaigns.
  const list = CAMPAIGNS.filter(c => c.own);
  // one swipeable row: Goldshell's own campaign first, then the (informational) credit card library
  const cards = visibleProducts('credit_card');
  return `<div class="carousel top-carousel" aria-label="${L('Chương trình và thẻ tín dụng', 'Programmes and credit cards')}">${list.map(c => `
    <button class="camp" style="background:${c.bg}" data-act="${c.own ? 'tetPlan' : 'push'}" data-screen="campaign" data-id="${c.id}">
      <span class="camp-top"><span class="camp-partner">${c.own ? '' : `<i style="background:${c.accent}"></i>${esc(c.partner)}`}</span>${c.own ? `<span class="tag-own">Goldshell</span>` : `<span class="tag-sp">${L('Tài trợ', 'Sponsored')}</span>`}</span>
      <span class="camp-name">${esc(tx(c.name))}</span>
      <span class="camp-head">${esc(tx(c.head))}</span>
      <span class="camp-bottom"><span class="camp-offer">${esc(tx(c.offer))}</span><span class="camp-cta" style="background:${c.own ? '#1C1B18' : c.accent}">${esc(tx(c.cta))}</span></span>
      <span class="camp-emoji">${c.emoji}</span>
    </button>`).join('')}${cards.map(productCard).join('')}${cards.length ? `<button class="lib-more" data-act="push" data-screen="library"><span>${I.right}</span>${L('Xem tất cả thẻ', 'All cards')}</button>` : ''}</div>
    ${cards.length ? `<p class="tiny muted lib-note-home">${L('Thẻ tín dụng: thông tin tham khảo từ trang chính thức của ngân hàng, không phải quảng cáo; Goldshell không hợp tác với các ngân hàng này.', 'Credit cards: reference information from the banks\' official pages, not advertising; Goldshell has no partnership with these banks.')}</p>` : ''}`;
}

/* ---------- full chat ---------- */
function chatScreen() {
  return `<div class="layer-head chat-head">
      <button class="icon-btn" data-act="back" aria-label="${L('Quay lại', 'Back')}">${I.back}</button>
      <div class="chat-id">${shelly(38, 'happy')}<div><b>Shelly</b><span class="tiny muted">${isLive() ? L('Trợ lý tài chính · có AI hỗ trợ', 'Money companion · AI-assisted') : L('Trợ lý tài chính · AI mô phỏng', 'Money companion · simulated AI')}</span></div></div>
      <button class="icon-btn" data-act="chatMenu" aria-label="${L('Tuỳ chọn', 'Options')}">${I.gear}</button>
    </div>
    <div class="msgs" id="msgs"></div>
    <div class="chat-bar">
      <button class="tool" data-act="pickFile" aria-label="${L('Tải ảnh/tài liệu', 'Upload')}">${I.clip}</button>
      <button class="tool" data-act="pickCamera" aria-label="${L('Chụp ảnh', 'Camera')}">${I.camera}</button>
      <form id="chatForm" class="chat-form" autocomplete="off">
        <input id="chatInput" placeholder="${L('Nhắn cho Shelly…', 'Message Shelly…')}" aria-label="${L('Tin nhắn', 'Message')}">
        <button type="button" class="tool" data-act="voice" aria-label="${L('Giọng nói', 'Voice')}">${I.mic}</button>
      </form>
      <button class="send-btn" data-act="sendChat" aria-label="${L('Gửi', 'Send')}">${I.send}</button>
    </div>`;
}

function refreshChat() {
  const box = $('#msgs'); if (!box) return;
  const last = S.chat.length - 1;
  box.innerHTML = S.chat.map((m, i) => msgHTML(m, i === last)).join('') + (UI.typing ? `<div class="msg bot"><span class="bot-av">${shelly(28, 'think')}</span><div class="bubble typing"><i></i><i></i><i></i></div></div>` : '');
  box.scrollTop = box.scrollHeight;
}

function chipsHTML(chips) {
  return `<div class="chips msg-chips">${chips.map(c => {
    const attrs = Object.entries(c).filter(([k]) => !['t', 'say', 'act'].includes(k)).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
    return c.say != null ? `<button class="chip" data-act="say" data-text="${esc(c.say)}">${esc(tx(c.t))}</button>` : `<button class="chip" data-act="${c.act}" ${attrs}>${esc(tx(c.t))}</button>`;
  }).join('')}</div>`;
}

function msgHTML(m, isLast) {
  if (m.from === 'me') {
    if (m.kind === 'image') return `<div class="msg me"><div class="bubble img">${m.src ? `<img src="${m.src}" alt="">` : `<span class="file">${I.doc} ${esc(m.name || 'file')}</span>`}</div></div>`;
    return `<div class="msg me"><div class="bubble">${esc(tx(m.text))}</div></div>`;
  }
  let body = '';
  if (m.kind === 'confirm') body = confirmCard(m);
  else if (m.kind === 'plan') body = planBubble();
  const chips = (m.chips && isLast) ? chipsHTML(m.chips) : '';
  return `<div class="msg bot"><span class="bot-av">${shelly(28, m.mood || 'happy')}</span><div class="msg-col">
    <div class="bubble ${m.sim ? 'sim-note' : ''}">${esc(tx(m.text))}</div>${body}${chips}</div></div>`;
}

function confirmCard(m) {
  const d = m.data.draft, st = m.data.status;
  const done = st === 'saved' ? `<div class="cc-done">${I.check} ${L('Đã lưu', 'Saved')}</div>` : st === 'cancelled' ? `<div class="cc-done grey">${L('Đã huỷ', 'Cancelled')}</div>` : st === 'undone' ? `<div class="cc-done grey">${L('Đã hoàn tác', 'Undone')}</div>` : '';
  const btns = st === 'open' ? `<div class="cc-btns"><button class="btn btn-gold" data-act="confirmDraft" data-id="${m.id}">${I.check} ${L('Xác nhận', 'Confirm')}</button><button class="btn btn-ghost" data-act="editDraft" data-id="${m.id}">${I.edit} ${L('Sửa', 'Edit')}</button><button class="icon-btn sm" data-act="cancelDraft" data-id="${m.id}" aria-label="${L('Huỷ', 'Cancel')}">${I.x}</button></div>` : done;
  if (m.data.type === 'informal') {
    return `<div class="ccard ${st}">
      <div class="ccard-top"><span class="pill ${d.dir === 'in' ? 'green' : 'coral'}">${d.dir === 'in' ? L('Người khác nợ bạn', 'Owes you') : L('Bạn nợ', 'You owe')}</span>${d.source === 'upload' ? simTag(L('Đọc từ ảnh · mô phỏng', 'From image · simulated')) : ''}</div>
      <div class="ccard-amt">${vnd(d.amount)}</div>
      <div class="kv">
        <div><span>${L('Người', 'Person')}</span><b>${esc(d.person)}</b></div>
        <div><span>${L('Nội dung', 'For')}</span><b>${esc(tx(d.desc))}</b></div>
        <div><span>${d.dir === 'in' ? L('Ngày nhận', 'Expected on') : L('Ngày cần trả', 'Due date')}</span><b>${d.due ? fmtDate(d.due, true) : L('Không hẹn ngày', 'No due date')}</b></div>
      </div>${btns}</div>`;
  }
  const flag = t => `<span class="flag">${t}</span>`;
  return `<div class="ccard ${st}">
    <div class="ccard-top"><span class="pill gold">${esc(tx(kindLabel(d.kind)))}</span>${d.source === 'upload' ? simTag(L('Đọc từ hợp đồng · mô phỏng', 'From contract · simulated')) : ''}</div>
    <div class="ccard-title">${esc(d.provider)}</div>
    <div class="kv">
      <div><span>${L('Bạn còn phải trả', 'You still need to pay')}</span><b>${vnd(d.balance)}</b></div>
      <div><span>${L('Mỗi tháng trả', 'Monthly payment')}</span><b>${vnd(d.monthly)}${d.monthlyDerived ? flag(L('tính từ lãi & kỳ hạn', 'calculated')) : ''}</b></div>
      <div><span>${L('Ngày trả hàng tháng', 'Due every month on')}</span><b>${L('Ngày', 'Day')} ${d.payDay}</b></div>
      <div><span>${L('Lãi suất', 'Interest rate')}</span><b>${pct(d.rate)}/${L('năm', 'yr')}${d.rateDerived ? flag(L('ước tính từ số tiền trả', 'estimated from payments')) : ''}</b></div>
      <div><span>${L('Cách tính lãi', 'Interest method')}</span><b>${d.method ? (d.method === 'flat' ? L('Lãi phẳng', 'Flat rate') : L('Dư nợ giảm dần', 'Reducing balance')) : flag(L('Chưa rõ – tạm tính dư nợ giảm dần', 'Unknown – treated as reducing'))}</b></div>
      <div><span>${L('Phí trả trước hạn', 'Early repayment fee')}</span><b>${d.prepayFee != null ? pct(d.prepayFee, 1) : flag(L('Chưa có thông tin', 'Not provided'))}</b></div>
      <div><span>${L('Dự kiến trả xong', 'Expected payoff')}</span><b>${d.endDate ? fmtMonthYear(d.endDate) : '—'}${d.endEstimated ? flag(L('ước tính', 'estimate')) : ''}</b></div>
    </div>${btns}</div>`;
}

function planBubble() {
  const p = currentPlan();
  if (!p || !p.rec) return '';
  const r = p.rec;
  return `<div class="ccard plan-card">
    <div class="pc-say">${esc(recSentence(p))}</div>
    <div class="pc-grid">
      <div><span>${L('Trả trước', 'Pay first')}</span><b>${r.firstLoan ? esc(r.firstLoan.provider) : '—'}</b></div>
      <div><span>${L('Trả thêm', 'Extra amount')}</span><b>${vshort(r.extraTotal)}</b></div>
      <div><span>${L('Khi nào', 'When')}</span><b>${r.when ? L('Trước ', 'By ') + fmtDate(r.when) : '—'}</b></div>
      <div><span>${L('Giữ dự phòng', 'Keep for emergencies')}</span><b>${vshort(r.keep)}</b></div>
    </div>
    ${r.interestSaved > 0 ? `<div class="pc-save">💰 ${L('Tiết kiệm khoảng', 'Saves about')} <b>${vnd(r.interestSaved)}</b> ${L('tiền lãi', 'in interest')}${r.debtFree ? ` · ${L('Hết nợ', 'Debt-free')} ${fmtMonthYear(r.debtFree)}` : ''}</div>` : ''}
  </div>`;
}
