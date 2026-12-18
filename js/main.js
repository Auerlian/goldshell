'use strict';
/* =========================================================
   Goldshell – app controller: rendering, navigation, actions
   ========================================================= */

const TABS = { home: homeTab, wallet: walletTab, groups: groupsTab, profile: profileTab };
const SCREENS = { notifs: notifsScreen, library: libraryScreen, chat: chatScreen, agg: aggScreen, loan: loanScreen, planner: plannerScreen, stress: stressScreen, group: groupScreen, campaign: campaignScreen };

/** Bell in the top-right corner of every tab; opens the notifications screen. */
function bellBtn() {
  const unread = notifList().filter(n => !S.read[n.key]).length;
  return `<button class="icon-btn" data-act="push" data-screen="notifs" aria-label="${L('Thông báo', 'Notifications')}${unread ? ` (${unread})` : ''}">${I.bell}${unread ? `<i class="dot-badge">${unread > 9 ? '9+' : unread}</i>` : ''}</button>`;
}
function navHTML() {
  const unread = notifList().filter(n => !S.read[n.key]).length;
  const items = [['home', I.home, L('Trang chủ', 'Home')], ['wallet', I.wallet, L('Ví vay', 'Loans')], ['groups', I.users, L('Nhóm', 'Groups')], ['profile', I.user, L('Cá nhân', 'Profile')]];
  const inv = (isLive() && S.invites?.length) || 0;
  return items.map(([k, ic, lb]) => `<button class="nav-btn ${UI.tab === k ? 'on' : ''}" data-act="go" data-tab="${k}" aria-label="${lb}" ${UI.tab === k ? 'aria-current="page"' : ''}><span class="nav-ic">${ic}${k === 'groups' && inv ? `<i class="dot-badge sm">${inv}</i>` : ''}</span><span>${lb}</span></button>`).join('');
}

function render() {
  if (!S) return renderSignIn();
  document.documentElement.lang = S.lang;
  if (!S.onboarded) return renderOnboarding();
  const onb = $('#onb'); if (onb.classList.contains('open')) { onb.classList.remove('open'); onb.innerHTML = ''; }
  const main = $('#main'), st = main.scrollTop, same = main.dataset.tab === UI.tab;
  main.innerHTML = TABS[UI.tab]();
  main.dataset.tab = UI.tab;
  if (same) main.scrollTop = st;
  $('#nav').innerHTML = navHTML();
  renderLayer();
}
function renderLayer() {
  const layer = $('#layer'), top = UI.stack[UI.stack.length - 1];
  if (!top) { layer.classList.remove('open', 'enter'); layer.innerHTML = ''; layer.dataset.key = ''; return; }
  const key = top.screen + ':' + (top.params.id || '');
  const same = layer.dataset.key === key;
  if (top.screen === 'chat' && same) { refreshChat(); return; }
  const scroller = () => layer.querySelector('.layer-body') || layer.querySelector('.g-msgs');
  const prev = same && scroller() ? scroller().scrollTop : null;
  // group chat: follow new messages only if the reader was already at the bottom
  const gm = top.screen === 'group' && same ? layer.querySelector('.g-msgs') : null;
  const atBottom = gm ? gm.scrollHeight - gm.scrollTop - gm.clientHeight < 80 : false;
  // keep what the user is typing (and the keyboard) when a sync re-renders the chat
  const gi = gm ? layer.querySelector('#groupInput') : null;
  const draft = gi ? { v: gi.value, focus: document.activeElement === gi, sel: [gi.selectionStart, gi.selectionEnd] } : null;
  layer.innerHTML = SCREENS[top.screen](top.params);
  layer.dataset.key = key;
  layer.classList.add('open');
  if (top.fresh) { layer.classList.remove('enter'); void layer.offsetWidth; layer.classList.add('enter'); top.fresh = false; }
  if (prev != null && scroller()) scroller().scrollTop = prev;
  if (atBottom) { const b = layer.querySelector('.g-msgs'); if (b) b.scrollTop = b.scrollHeight; }
  if (draft) { const ni = layer.querySelector('#groupInput'); if (ni) { ni.value = draft.v; if (draft.focus) { ni.focus({ preventScroll: true }); try { ni.setSelectionRange(...draft.sel); } catch (e) { } } } }
  if (top.screen === 'chat') refreshChat();
  if (top.screen === 'group' && !same) scrollGroup();
}

function afterChange() {
  Debts.migrate(S);   // new records get the formal/informal fields
  save();
  const fresh = checkAchievements();
  if (fresh.length) { save(); setTimeout(() => { toast(`🏅 ${L('Thành tích mới', 'New achievement')}: ${tx(fresh[0].name)}`); }, 900); }
  render();
}

/* ---------------- actions ---------------- */
const A = {
  go: d => { closeSheet(); go(d.tab); },
  push: d => { closeSheet(); push(d.screen, { id: d.id, why: d.why }); },
  back: () => { if (UI.stack[UI.stack.length - 1]?.screen === 'stress') UI.stressDraft = null; back(); },
  closeSheet: () => closeSheet(),
  toastUndo: () => { const u = UI.toastUndo; $('#toast').classList.remove('show'); if (u) u(); },

  /* chat */
  openChat: () => openChat(),
  starterOpen: d => { closeSheet(); openChat(); STARTERS[d.s]?.(); },
  starter: d => STARTERS[d.s]?.(),
  say: d => handleUser(d.text),
  homeSend: () => { const i = $('#homeInput'); const v = (i?.value || '').trim(); if (!v) return i?.focus(); i.value = ''; openChat(); handleUser(v); },
  attachMenu: () => openSheet(`<h2 class="sheet-title">${L('Gửi cho Shelly', 'Send to Shelly')}</h2>
    <div class="pick-list">
      <button class="pick" data-act="attachPick" data-k="cam"><span class="set-ico">${I.camera}</span><span class="row-main"><b>${L('Chụp ảnh', 'Take a photo')}</b><span class="tiny muted">${L('Hoá đơn, hợp đồng, ảnh chuyển khoản', 'Receipt, contract, transfer screenshot')}</span></span>${I.right}</button>
      <button class="pick" data-act="attachPick" data-k="file"><span class="set-ico">${I.doc}</span><span class="row-main"><b>${L('Tải ảnh hoặc tệp', 'Upload a photo or file')}</b><span class="tiny muted">${L('Ảnh hoặc PDF', 'Image or PDF')}</span></span>${I.right}</button>
    </div>`),
  attachPick: d => { closeSheet(); $(d.k === 'cam' ? '#camInput' : '#fileInput').click(); },
  sendChat: () => { const i = $('#chatInput'); if (!i) return; const v = i.value; i.value = ''; handleUser(v); i.focus(); },
  pickFile: () => $('#fileInput').click(),
  pickCamera: () => $('#camInput').click(),
  pickFileChat: () => { closeSheet(); openChat(); $('#fileInput').click(); },
  voice: () => startVoice(t => { handleUser(t); }),
  voiceHome: () => { openChat(); startVoice(t => handleUser(t)); },
  docType: d => docType(d.d),
  receiptOne: d => { pushMsg({ from: 'me', kind: 'text', text: L('Một người nợ tôi', 'One person owes me') }); const desc = d.desc || L('Lẩu (hoá đơn)', 'Hotpot (receipt)'); think(() => startInformal({ dir: 'in', amount: +d.amount || 480000, desc: P(desc, desc), source: 'upload' })); },
  confirmDraft: d => confirmDraft(d.id),
  proposeForgive: d => { pushMsg({ from: 'me', kind: 'text', text: findInf(d.id)?.person || '' }); proposeForgive('', d.id); },
  cancelDraft: d => cancelDraft(d.id),
  editDraft: d => {
    const m = S.chat.find(x => x.id === d.id); if (!m) return;
    UI.flow = { type: 'draft', mid: m.id };
    openSheet(m.data.type === 'informal' ? recordForm(m.data.draft, 'saveDraft', L('Sửa thông tin', 'Edit details')) : loanForm(m.data.draft, 'saveDraft', L('Sửa khoản vay', 'Edit loan')));
  },
  saveDraft: () => {
    const m = S.chat.find(x => x.id === UI.flow?.mid); if (!m) return;
    if (m.data.type === 'informal') { const r = readRecordForm(); if (!r) return; Object.assign(m.data.draft, r); }
    else { const l = readLoanForm(); if (!l) return; Object.assign(m.data.draft, l, { monthlyDerived: false, endEstimated: !l.endDate && m.data.draft.endEstimated }); if (!l.endDate) m.data.draft.endDate = m.data.draft.endDate; }
    save(); closeSheet(); refreshChat(); toast(L('Đã cập nhật – bấm Xác nhận để lưu', 'Updated – tap Confirm to save'));
  },
  undo: () => doUndo(true),
  chatMenu: () => openSheet(`<h2 class="sheet-title">Shelly</h2><p class="muted">${isLive() ? L('Shelly hiểu tin nhắn bằng bộ luật tiếng Việt. Khi luật không hiểu, tin nhắn (đã ẩn tên bạn bè và số điện thoại) được gửi tới Google Gemini để đọc. Mọi con số tài chính được tính bằng công cụ toán học minh bạch, không do AI đoán.', 'Shelly understands messages with Vietnamese language rules. When the rules can\'t parse one, the message (with friends\' names and phone numbers hidden) is sent to Google Gemini. All financial numbers come from a transparent maths engine, never guessed by AI.') : L('Shelly trong bản mẫu dùng luật xử lý ngôn ngữ (mô phỏng AI). Mọi con số tài chính được tính bằng công cụ toán học minh bạch, không do AI đoán.', 'In this prototype Shelly uses rule-based language processing (simulated AI). All financial numbers come from a transparent maths engine, never guessed by AI.')}</p>
    <button class="btn btn-ghost btn-block mt12" data-act="clearChat">${I.trash} ${L('Xoá lịch sử trò chuyện', 'Clear chat history')}</button>`),
  clearChat: () => { S.chat = []; UI.ctx = null; save(); closeSheet(); greet(); },

  /* aggregation & records */
  openAgg: d => { closeSheet(); UI.aggTab = d.tab || 'in'; const top = UI.stack[UI.stack.length - 1]; if (top && top.screen === 'agg') { top.params.tab = UI.aggTab; render(); } else push('agg', { tab: UI.aggTab }); },
  aggTab: d => { UI.aggTab = d.tab; UI.stack[UI.stack.length - 1].params.tab = d.tab; render(); $('#layer .layer-body').scrollTop = 0; },
  inFilter: d => { UI.inFilter = d.f; render(); },
  recordSheet: d => recordSheet(d.id),
  newRecord: d => { UI.flow = { type: 'record', id: null }; openSheet(recordForm({ dir: d.dir }, 'saveRecordForm', L('Thêm bản ghi', 'New record'))); },
  editRecord: d => { const r = findInf(d.id); UI.flow = { type: 'record', id: r.id }; setSheet(recordForm(r, 'saveRecordForm', L('Sửa bản ghi', 'Edit record'))); },
  rfDir: (d, el) => { $$('#rfDir button').forEach(b => b.classList.toggle('on', b === el)); },
  saveRecordForm: () => {
    const v = readRecordForm(); if (!v) return;
    if (UI.flow?.id) Object.assign(findInf(UI.flow.id), v);
    else { const r = Object.assign({ id: uid('inf'), status: 'pending', created: todayISO(), source: 'manual', repayments: [] }, v); S.informal.push(r); S.undo = { type: 'informal', id: r.id }; }
    closeSheet(); afterChange(); toast(L('Đã lưu', 'Saved'));
  },
  deleteRecord: d => confirmSheet(L('Xoá bản ghi này?', 'Delete this record?'), L('Bạn có thể ghi lại sau nếu cần.', 'You can record it again later.'), () => { S.informal = S.informal.filter(r => r.id !== d.id); afterChange(); toast(L('Đã xoá', 'Deleted')); }),
  markReceived: d => {
    const r = findInf(d.id); if (!r || r.status === 'paid') return;
    r.status = 'paid'; r.paidAt = todayISO();
    S.payments.push({ id: uid('pay'), kind: 'received', refId: r.id, name: r.person, amount: r.amount, date: todayISO(), onTime: true, method: 'manual' });
    closeSheet(); afterChange(); toast(L(`Đã nhận ${vshort(r.amount)} từ ${r.person} 🎉`, `Received ${vshort(r.amount)} from ${r.person} 🎉`));
  },
  remind: d => remindSheet(d.id),
  copyRemind: () => { copyText($('#remindText')?.textContent || ''); },
  shareConfirm: d => isLive() ? confirmLinkSheet(d.id) : inviteSheet(null, d.id),
  simFriendConfirm: d => { const r = findInf(d.id); if (r && r.status === 'pending') r.status = 'confirmed'; closeSheet(); afterChange(); toast(L(`${r.person} đã xác nhận (mô phỏng) ✓`, `${r.person} confirmed (simulated) ✓`)); },
  copyLink: d => copyText(d.url),

  /* groups */
  groupAdd: d => { closeSheet(); const top = UI.stack[UI.stack.length - 1]; if (!top || top.screen !== 'group' || top.params.id !== d.gid) push('group', { id: d.gid }); startExpense(d.gid, d.amount ? { amount: +d.amount, desc: d.desc } : {}); },
  newGroup: d => newGroupSheet(d.name || '', d.emoji || '👥'),
  createGroup: () => {
    const name = $('#ngName').value.trim(); if (!name) return toast(L('Nhập tên nhóm', 'Enter a group name'));
    const names = $('#ngMembers').value.split(',').map(s => s.trim()).filter(Boolean);
    const g = { id: uid('g'), name, emoji: $('#ngEmoji').value.trim() || '👥', settleDay: 31, color: AV_COLORS[S.groups.length % AV_COLORS.length], settlements: [], members: [{ id: 'me', name: S.user.name || 'Me', role: 'admin' }, ...names.map(n => ({ id: uid('m'), name: n, invited: true, placeholder: true, role: 'member' }))], messages: [{ id: uid('msg'), type: 'sys', from: 'me', ts: Date.now(), text: P('Nhóm đã được tạo. Mời bạn bè bằng link – không cần cài app.', 'Group created. Invite friends by link – no app needed.') }] };
    S.groups.unshift(g); closeSheet(); afterChange(); push('group', { id: g.id });
  },
  groupInfo: d => groupInfo(d.id),
  addMember: d => {
    const g = findGroup(d.gid), n = $('#memName').value.trim(), em = normEmail($('#memEmail').value);
    if (!isGroupAdmin(g)) return toast(L('Chỉ quản trị viên mới thêm được thành viên', 'Only admins can add members'));
    if (!n) return toast(L('Nhập tên', 'Enter a name'));
    if (em && !validEmail(em)) return toast(L('Email chưa đúng', 'That email doesn\'t look right'));
    if (em && g.members.some(m => m.email === em)) return toast(L('Email này đã có trong nhóm', 'That email is already in the group'));
    const m = { id: uid('m'), name: n, email: em, invited: true, placeholder: true, role: 'member' };
    g.members.push(m);
    // emails stay out of the shared group feed
    g.messages.push({ id: uid('msg'), type: 'sys', from: 'me', ts: Date.now(), text: P(`Đã thêm ${n}`, `Added ${n}`) });
    afterChange(); groupInfo(g.id);
    if (!isLive()) return toast(em ? L(`Đã gửi email mời ${n} (mô phỏng)`, `Invite emailed to ${n} (simulated)`) : L(`Đã thêm ${n}`, `Added ${n}`));
    if (!em) return toast(L(`Đã thêm ${n}. Gửi link mời để bạn ấy vào nhóm.`, `Added ${n}. Send the invite link so they can join.`));
    Cloud.invite(g.id, m.id, em).then(r => toast(r.emailed ? L(`Đã gửi lời mời tới ${n} ✓`, `Invite sent to ${n} ✓`) : L(`Đã tạo lời mời cho ${n}. Email chưa gửi được; bạn ấy vẫn thấy lời mời khi đăng nhập.`, `Invite created for ${n}. The email couldn't be sent; they'll still see it when they sign in.`)), e => toast(e.message === 'not_synced' ? L('Nhóm chưa lưu xong, thử lại sau vài giây', 'The group is still saving, try again in a few seconds') : L('Chưa tạo được lời mời', 'Couldn\'t create the invite')));
  },
  inviteLink: d => { if (!isLive()) return inviteSheet(d.gid || null, null); if (d.gid) return groupInviteSheet(d.gid); shareOrCopy(GS_CONFIG.SITE_URL || location.origin, L('Mình dùng Goldshell để ghi nợ và chia tiền nhóm, thử nhé:', 'I use Goldshell to track debts and split costs, try it:')); },
  settle: d => openSettle(d.id),
  markSettled: d => { recordSettlement(d.gid, d.from, d.to, +d.amount, !!d.sim); afterChange(); openSettle(d.gid); },
  expConfirm: d => { const m = findGroup(d.gid).messages.find(x => x.id === d.mid); m.expense.confirmations.me = 'confirmed'; afterChange(); toast(L('Đã xác nhận ✓', 'Confirmed ✓')); },
  expDispute: d => { const g = findGroup(d.gid), m = g.messages.find(x => x.id === d.mid); m.expense.confirmations.me = 'disputed'; g.messages.push({ id: uid('msg'), type: 'sys', from: 'me', ts: Date.now(), text: P(`Bạn báo “${tx(m.expense.desc)}” chưa đúng – khoản này được tách khỏi số dư nhóm cho tới khi thống nhất.`, `You flagged “${tx(m.expense.desc)}” – it's kept out of group balances until agreed.`) }); afterChange(); toast(L('Đã báo chưa đúng', 'Flagged as not right')); },
  simConfirm: d => {
    const g = findGroup(d.gid), m = g.messages.find(x => x.id === d.mid);
    const ph = id => g.members.find(x => x.id === id)?.placeholder;
    Object.keys(m.expense.confirmations).forEach(k => { if (m.expense.confirmations[k] === 'pending' && (!isLive() || ph(k))) m.expense.confirmations[k] = 'confirmed'; });
    afterChange(); toast(isLive() ? L('Đã xác nhận thay cho người chưa dùng Goldshell ✓', 'Confirmed on behalf of people not on Goldshell ✓') : L('Mô phỏng: các thành viên đã xác nhận ✓', 'Simulated: members confirmed ✓'));
  },
  expNext: d => {
    const f = UI.flow; if (!f) return;
    if (f.step === 'what' && d.to === 'payer') {
      const txt = $('#expText').value.trim(), a = NLP.amount(txt);
      if (!a) return toast(L('Thêm số tiền, VD: Lẩu 640k', 'Add an amount, e.g. Hotpot 640k'));
      f.d.total = a; f.d.desc = txt.replace(/\d+(?:[.,]\d+)*\s*(k|tr|triệu|trieu|m|đ|d|vnd|nghìn|ngàn)?\b/gi, '').trim() || tx(NLP.describe(txt));
      f.d.custom = {};
    }
    if (f.step === 'who' && d.to === 'review') {
      if (!f.d.who.length) return toast(L('Chọn ít nhất một người', 'Pick at least one person'));
      if (f.d.mode === 'custom' && Math.abs(sum(Object.values(expenseShares(f.d))) - f.d.total) > 1) return toast(L('Tổng các phần chưa bằng số tiền', 'Shares don\'t add up to the total'));
    }
    f.step = d.to; renderExpense();
  },
  expPayer: d => { UI.flow.d.payer = d.id; renderExpense(); },
  expMode: d => { UI.flow.d.mode = d.m; renderExpense(); },
  expWho: d => { const w = UI.flow.d.who; const i = w.indexOf(d.id); i >= 0 ? w.splice(i, 1) : w.push(d.id); renderExpense(); },
  expSave: () => saveExpense(),
  expReceipt: () => { if (isLive()) { UI.receiptTarget = 'expense'; return $('#fileInput').click(); } UI.flow.d.desc = L('Lẩu (hoá đơn)', 'Hotpot (receipt)'); UI.flow.d.total = 480000; UI.flow.step = 'payer'; renderExpense(); toast(L('Mô phỏng: đã đọc hoá đơn 480.000 ₫', 'Simulated: receipt read, ₫480,000')); },
  groupSend: d => { const i = $('#groupInput'); const v = i?.value.trim(); if (!v) return; i.value = ''; sendGroupText(findGroup(d.gid), v); setTimeout(() => $('#groupInput')?.focus(), 40); },

  /* payments */
  quickPay: d => startQuickPay(d),
  recordLoanPay: d => recordLoanPaySheet(d.id),
  payStep: d => { UI.flow.step = d.s; renderPay(); },
  payBank: d => { UI.flow.bank = d.b; UI.flow.step = 'auth'; renderPay(); },
  payApply: () => applyPayment(),

  /* notifications */
  snooze: d => { S.snooze[d.key] = addDays(todayISO(), 1); save(); render(); toast(L('Shelly sẽ nhắc lại vào ngày mai', 'Shelly will remind you tomorrow')); },
  readAll: () => { notifList().forEach(n => S.read[n.key] = true); save(); render(); },
  notifPrefs: () => notifPrefsSheet(),
  setReminder: d => { S.prefs.reminderDays = +d.d; save(); render(); notifPrefsSheet(); },
  toneSheet: () => toneSheet(),
  setTone: d => { S.tone = d.t; save(); render(); toneSheet(); },

  /* wallet & planner */
  projMode: d => { UI.projMode = d.m; render(); },
  addLoan: () => addLoanSheet(),
  manualLoan: () => { UI.flow = { type: 'loanForm', id: null }; setSheet(loanForm({}, 'saveLoanForm', L('Nhập khoản vay', 'Enter a loan'))); },
  editLoan: d => { const l = findLoan(d.id); UI.flow = { type: 'loanForm', id: l.id }; openSheet(loanForm(l, 'saveLoanForm', L('Sửa khoản vay', 'Edit loan'), l.id)); },
  saveLoanForm: () => {
    const v = readLoanForm(); if (!v) return;
    const convert = UI.flow?.convertFrom;
    if (UI.flow?.id) { const l = findLoan(UI.flow.id); Object.assign(l, v, { label: v.label || kindLabel(v.kind), prepayFee: v.prepayFee ?? 0, prepayUnknown: v.prepayFee == null, methodUnknown: false, rateDerived: false }); if (!l.principal || l.principal < l.balance) l.principal = l.balance; }
    else { const l = Object.assign({ id: uid('ln'), label: v.label || kindLabel(v.kind), principal: v.balance, startDate: todayISO(), paidCycles: [], source: 'manual' }, v, { prepayFee: v.prepayFee ?? 0, prepayUnknown: v.prepayFee == null }); if (!l.endDate) { const m = Engine.estMonths(l); if (isFinite(m)) { l.endDate = dateIn(ymKey(addMonths(todayISO(), m)), l.payDay); l.endEstimated = true; } } S.loans.push(l); S.undo = { type: 'loan', id: l.id }; }
    if (convert) S.informal = S.informal.filter(r => r.id !== convert);   // the user confirmed it's a formal loan
    closeSheet(); afterChange(); toast(L('Đã lưu khoản vay', 'Loan saved'));
  },
  deleteLoan: d => confirmSheet(L('Xoá khoản vay này?', 'Delete this loan?'), L('Lịch sử thanh toán của khoản này cũng sẽ bị xoá.', 'Its payment history will be removed too.'), () => { S.loans = S.loans.filter(l => l.id !== d.id); S.payments = S.payments.filter(p => p.refId !== d.id); UI.stack.pop(); afterChange(); toast(L('Đã xoá', 'Deleted')); }),
  priority: d => { UI.priority = d.p; if (S.finance) S.finance.priority = d.p; save(); render(); },
  toggleWhy: () => { UI.showWhy = !UI.showWhy; render(); },
  askShelly: () => { openChat(); think(() => showPlanCard()); },
  editFinance: () => financeSheet(),
  segPick: (d, el) => { el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); },
  saveFinance: () => {
    const g = k => { const x = $('#ff_' + k).value.trim(); if (x === '') return null; return /[a-z]/i.test(x) ? NLP.amount(x) : +x.replace(/\D/g, ''); };
    const f = { income: g('income'), expenses: g('expenses'), savings: g('savings') ?? 0, reserveMonths: +($('#ffMonths .on')?.dataset.v || 3), priority: S.finance?.priority || 'interest' };
    if (!f.income || f.expenses == null) return toast(L('Cần thu nhập và chi tiêu', 'Income and expenses are required'));
    S.finance = f; closeSheet(); afterChange(); toast(L('Đã tính lại kế hoạch', 'Plan recalculated'));
  },
  sampleFinance: () => { S.finance = { income: 28e6, expenses: 12e6, savings: 40e6, reserveMonths: 3, priority: 'interest' }; closeSheet(); afterChange(); },
  clearScenario: () => { UI.scenario = null; render(); },
  openStress: d => { UI.stressDraft = { incomeDrop: +d.incomedrop || +d.incomeDrop || 0, rateUp: +d.rateup || +d.rateUp || 0, oneOff: 0, extraMonthly: 0 }; push('stress'); },
  preset: d => { UI.stressDraft = { job: { incomeDrop: 100, rateUp: 0, oneOff: 0, extraMonthly: 0 }, cut: { incomeDrop: 30, rateUp: 0, oneOff: 0, extraMonthly: 0 }, rate: { incomeDrop: 0, rateUp: 3, oneOff: 0, extraMonthly: 0 }, health: { incomeDrop: 0, rateUp: 0, oneOff: 20e6, extraMonthly: 0 } }[d.p]; const b = $('#stressBody'); if (b) b.innerHTML = stressBody(UI.stressDraft); },
  applyScenario: () => {
    UI.scenario = Object.assign({}, UI.stressDraft); UI.stressDraft = null;
    UI.stack.pop();
    if (UI.stack[UI.stack.length - 1]?.screen !== 'planner') UI.stack.push({ screen: 'planner', params: {}, fresh: true });
    render(); toast(L('Kế hoạch đã tính lại với cú sốc này', 'Plan recalculated for this shock'));
  },

  /* campaigns */
  tetPlan: () => { if (S.finance) push('planner'); else openChat('plan'); },
  eoiStart: d => { UI.flow = { type: 'eoi', cid: d.id, step: 1, d: { name: S.user.name || '', phone: '', income: null } }; renderEOI(true); },
  eoiNext: () => { const f = UI.flow; f.d.name = $('#eoiName').value.trim(); f.d.phone = $('#eoiPhone').value.trim(); if (!f.d.name || f.d.phone.replace(/\D/g, '').length < 9) return toast(L('Nhập họ tên và số điện thoại hợp lệ', 'Enter your name and a valid phone number')); f.step = 2; renderEOI(); },
  eoiIncome: d => { UI.flow.d.income = +d.i; UI.flow.step = 3; renderEOI(); },
  eoiSubmit: () => { if (!$('#eoiConsent').checked) return toast(L('Cần bạn đồng ý để gửi', 'Your consent is needed to send')); const f = UI.flow; S.applications.push({ campaignId: f.cid, date: todayISO(), income: f.d.income }); f.step = 4; save(); renderEOI(); render(); },

  /* profile */
  editProfile: () => profileSheet(),
  saveProfile: () => { S.user.name = $('#pfName').value.trim(); S.user.age = $('#pfAge').value.replace(/\D/g, '').slice(0, 3); syncMeName(); closeSheet(); afterChange(); if (isLive()) Cloud.saveProfile({ display_name: S.user.name }).catch(() => { }); },
  setLang: d => { S.lang = d.l; try { localStorage.setItem('gs.lang', d.l); } catch (e) { } save(); closeSheet(); render(); },
  linkedAccounts: () => openSheet(`<h2 class="sheet-title">${L('Tài khoản liên kết', 'Connected accounts')}</h2>${shelly(80, 'think')}<p class="muted">${L('Trong bản chính thức, bạn có thể liên kết ngân hàng (qua Open API được cấp phép) để Goldshell tự cập nhật khoản vay và giao dịch. Bản mẫu chưa kết nối ngân hàng thật.', 'In the full product you could connect banks (via licensed Open APIs) so Goldshell updates loans and transactions automatically. This prototype has no real bank connections.')}</p>${simTag(L('Tích hợp tương lai', 'Future integration'))}`),
  privacySheet: () => privacySheet(),
  aboutSheet: () => aboutSheet(),
  exportData: () => { const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'goldshell-data.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast(L('Đã xuất dữ liệu', 'Data exported')); },
  clearDemo: () => confirmSheet(L('Xoá dữ liệu mẫu?', 'Clear demo data?'), L('Chỉ xoá 15 bản ghi hư cấu (và hồ sơ thu nhập mẫu). Bản ghi bạn tự tạo vẫn giữ nguyên. Dữ liệu mẫu sẽ không tự quay lại.', 'Removes only the 15 fictional records (and the sample income profile). Records you created stay. Demo data won\'t come back on its own.'), () => { DemoData.clear(); UI.scenario = null; afterChange(); toast(L('Đã xoá dữ liệu mẫu', 'Demo data cleared')); }, true),
  restoreDemoData: () => { DemoData.restore(); afterChange(); toast(L('Đã thêm lại dữ liệu mẫu', 'Demo data restored')); },
  resetDemo: () => confirmSheet(L('Khôi phục dữ liệu mẫu?', 'Restore sample data?'), L('Dữ liệu hiện tại sẽ được thay bằng dữ liệu ví dụ.', 'Your current data will be replaced with sample data.'), () => { const lang = S.lang, name = S.user.name; S = seedState(lang, name); S.onboarded = true; UI.stack = []; UI.scenario = null; UI.priority = null; UI.ctx = null; save(); go('home'); toast(L('Đã khôi phục', 'Restored')); }),
  deleteData: () => confirmSheet(L('Xoá toàn bộ dữ liệu?', 'Delete all your data?'), isLive()
    ? L('Mọi bản ghi, khoản vay và lịch sử sẽ bị xoá vĩnh viễn khỏi tài khoản. Nhóm chung vẫn được giữ cho các thành viên khác. Không thể hoàn tác.', 'All records, loans and history will be permanently removed from your account. Shared groups stay for the other members. This can\'t be undone.')
    : L('Mọi bản ghi, khoản vay, nhóm và lịch sử sẽ bị xoá vĩnh viễn khỏi máy này. Không thể hoàn tác.', 'All records, loans, groups and history will be permanently removed from this device. This can\'t be undone.'), () => { const lang = S.lang, keep = isLive() ? { profile: S.profile, groups: S.groups, user: S.user } : {}; S = seedState(lang, ''); Object.assign(S, { loans: [], informal: [], payments: [], groups: [], events: [], chat: [], unlocked: [], finance: null, onboarded: true, payees: {} }, keep); UI.stack = []; UI.scenario = null; save(); go('home'); toast(L('Đã xoá dữ liệu', 'Data deleted')); }, true),

  /* onboarding */
  onbLang: d => { S.lang = d.l; UI.onb = 2; save(); render(); setTimeout(() => $('#onbName')?.focus(), 200); },
  onbDone: () => {
    S.user.name = ($('#onbName')?.value || '').trim(); syncMeName(); S.onboarded = true; save(); render();
    toast(L('Chào mừng tới Goldshell 🐢', 'Welcome to Goldshell 🐢'));
    if (isLive()) { Cloud.saveProfile({ display_name: S.user.name }).catch(() => { }); afterBoot(); }
  },
  onbSkip: () => { S.onboarded = true; save(); render(); if (isLive()) afterBoot(); }
};

function syncMeName() { S.groups.forEach(g => { const me = g.members.find(m => m.id === 'me'); if (me) me.name = S.user.name || L('Bạn', 'You'); }); }
function copyText(t) {
  const done = () => toast(L('Đã sao chép', 'Copied'));
  try { navigator.clipboard.writeText(t).then(done, () => { fallbackCopy(t); done(); }); } catch (e) { fallbackCopy(t); done(); }
}
function fallbackCopy(t) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { } ta.remove(); }
function confirmSheet(title, body, onYes, danger) {
  UI.confirmYes = onYes;
  openSheet(`<h2 class="sheet-title">${title}</h2><p class="muted">${body}</p><div class="row-btns mt16"><button class="btn btn-ghost" data-act="closeSheet">${L('Huỷ', 'Cancel')}</button><button class="btn ${danger ? 'btn-danger' : 'btn-dark'}" data-act="confirmYes">${L('Đồng ý', 'Confirm')}</button></div>`);
}
A.confirmYes = () => { const f = UI.confirmYes; UI.confirmYes = null; closeSheet(); if (f) f(); };
Object.assign(A, ACCOUNT_ACTIONS, PRODUCT_ACTIONS, GROUP_ACTIONS, DEBT_ACTIONS);

/* ---------------- events ---------------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
  const fn = A[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  if (el.dataset.nkey) { S.read[el.dataset.nkey] = true; save(); }
  fn(el.dataset, el, e);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'chatForm') A.sendChat();
  if (e.target.id === 'groupForm') A.groupSend({ gid: e.target.dataset.gid });
  if (e.target.id === 'homeForm') A.homeSend();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'expText') { e.preventDefault(); A.expNext({ to: 'payer' }); }
  if (e.key === 'Enter' && e.target.id === 'onbName') { e.preventDefault(); A.onbDone(); }
  if (e.key === 'Escape') { if ($('#sheet').classList.contains('open')) closeSheet(); else if (UI.stack.length) A.back(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.sl) {
    UI.stressDraft[t.dataset.sl] = +t.value;
    const tmp = document.createElement('div'); tmp.innerHTML = stressBody(UI.stressDraft);
    ['stressTop', 'stressBottom'].forEach(id => { const n = tmp.querySelector('#' + id); if (n) $('#' + id).replaceWith(n); });
    const lbl = tmp.querySelector('#sv_' + t.dataset.sl); if (lbl) $('#sv_' + t.dataset.sl).textContent = lbl.textContent;
  }
  if (t.dataset.custom && UI.flow?.type === 'expense') {
    UI.flow.d.custom[t.dataset.custom] = (+t.value.replace(/[^\d.]/g, '') || 0) * 1000;
    const s = sum(Object.values(expenseShares(UI.flow.d))), ok = Math.abs(s - UI.flow.d.total) < 1;
    const el = $('#expSum'); if (el) { el.textContent = `${L('Tổng đã chia', 'Allocated')}: ${vnd(s)} / ${vnd(UI.flow.d.total)}`; el.className = `tiny mt8 ${ok ? 'muted' : 'coral-t'}`; }
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.pref) { S.prefs[t.dataset.pref] = t.checked; save(); render(); }
  if (t.dataset.shctx) { const g = findGroup(t.dataset.shctx); if (!isGroupAdmin(g)) { t.checked = !t.checked; return; } g.shellyContext = t.checked; afterChange(); toast(t.checked ? L('Shelly có thể đọc tin nhắn gần đây khi được gắn @shelly', 'Shelly can read recent messages when tagged') : L('Shelly chỉ đọc tin nhắn gắn @shelly', 'Shelly only reads messages that tag it')); }
  if (t.dataset.shauto) { S.prefs.shellyAutoSave = t.checked; save(); toast(t.checked ? L('Lần sau Shelly sẽ lưu luôn (vẫn có nút hoàn tác)', 'Next time Shelly saves right away (with Undo)') : L('Shelly sẽ hỏi trước khi lưu', 'Shelly will ask before saving')); }
  if (t.dataset.actChange === 'settleDay' && !isGroupAdmin(findGroup(t.dataset.gid))) return;
  if (t.dataset.actChange === 'settleDay') { findGroup(t.dataset.gid).settleDay = +t.value; afterChange(); toast(L('Đã đổi ngày quyết toán', 'Settlement day updated')); }
  if (t.dataset.push) {
    const on = t.checked;
    (on ? Cloud.enablePush() : Cloud.disablePush()).then(() => toast(on ? L('Đã bật thông báo đẩy', 'Push notifications on') : L('Đã tắt thông báo đẩy', 'Push notifications off')))
      .catch(() => { t.checked = !on; toast(L('Không bật được thông báo trên máy này', 'Couldn\'t enable notifications on this device')); });
  }
  if (t.id === 'fileInput' && UI.receiptTarget === 'expense') { const f = t.files[0]; t.value = ''; UI.receiptTarget = null; if (f) scanExpenseReceipt(f); return; }
  if (t.id === 'fileInput' || t.id === 'camInput') { const f = t.files[0]; t.value = ''; if (f) { if (!UI.stack.some(s => s.screen === 'chat')) openChat(); handleUpload(f); } }
  if (t.id === 'photoInput') {
    const f = t.files[0]; t.value = ''; if (!f) return;
    const img = new Image(), fr = new FileReader();
    fr.onload = () => { img.onload = () => { const c = document.createElement('canvas'), s = 160; c.width = c.height = s; const k = Math.max(s / img.width, s / img.height); c.getContext('2d').drawImage(img, (s - img.width * k) / 2, (s - img.height * k) / 2, img.width * k, img.height * k); S.user.photo = c.toDataURL('image/jpeg', .8); save(); profileSheet(); render(); }; img.src = fr.result; };
    fr.readAsDataURL(f);
  }
});
/* chart tooltips (tap or hover) */
function showTip(target) {
  const chart = target.closest('.chart'); if (!chart) return;
  const tip = chart.querySelector('.tip'); const r = target.getBoundingClientRect(), cr = chart.getBoundingClientRect();
  tip.textContent = target.dataset.tip;
  tip.style.left = clamp(r.left + r.width / 2 - cr.left, 60, cr.width - 60) + 'px';
  tip.style.top = Math.max(0, r.top - cr.top - 8) + 'px';
  tip.classList.add('show');
  chart.querySelectorAll('.hl-mark').forEach(x => x.classList.remove('hl-mark'));
  target.previousElementSibling?.classList.add('hl-mark');
}
document.addEventListener('pointerover', e => { const t = e.target.closest('[data-tip]'); if (t) showTip(t); });
document.addEventListener('pointerdown', e => { const t = e.target.closest('[data-tip]'); if (t) showTip(t); });
document.addEventListener('pointerout', e => { const t = e.target.closest('[data-tip]'); if (t && e.pointerType === 'mouse') t.closest('.chart')?.querySelector('.tip')?.classList.remove('show'); });

/* ---------------- boot ---------------- */
/** Demo mode: the original prototype, all data in this browser, integrations simulated. */
function startDemoMode() {
  S = loadState();
  if (!S || S.v !== 1) { S = seedState(preLang(), ''); save(); }
  if (Debts.migrate(S)) save();
  render();
}
/** After sign-in and onboarding: pending group invite, import offer, deep-linked tab. */
function afterBoot() {
  const tab = sessionStorage.getItem('gs.tab'); sessionStorage.removeItem('gs.tab');
  if (tab === 'notifs') push('notifs');   // links from reminder emails and push notifications
  else if (tab && TABS[tab]) go(tab);
  const join = sessionStorage.getItem('gs.join');
  if (join) { sessionStorage.removeItem('gs.join'); return joinFlow(join); }
  if (Cloud.isNew && Cloud.demoData()) importSheet();
}
/* Group chat on phones: keep the composer above the on-screen keyboard (iOS and Android report it via visualViewport). */
(function keyboardFit() {
  const vv = window.visualViewport; if (!vv) return;
  const fit = () => {
    const ph = document.querySelector('.phone'); if (!ph) return;
    const typing = document.activeElement?.id === 'groupInput' && window.innerWidth < 520;
    const kb = typing && window.innerHeight - vv.height > 100;
    ph.style.height = kb ? `${Math.round(vv.height)}px` : '';
    ph.classList.toggle('kb-open', kb);
    if (kb) { window.scrollTo(0, 0); const b = document.querySelector('.g-msgs'); if (b && b.scrollHeight - b.scrollTop - b.clientHeight < 160) b.scrollTop = b.scrollHeight; }
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  document.addEventListener('focusin', () => setTimeout(fit, 50)); document.addEventListener('focusout', () => setTimeout(fit, 50));
})();
(async function init() {
  Products.refresh()?.then(changed => { if (changed && S) render(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // when a new release takes over an already-controlled page, reload once so all files are the same version
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => { });
  }
  if (!Cloud.enabled) return startDemoMode();
  const mode = await Cloud.boot();
  if (mode === 'live') { if (Debts.migrate(S)) save(); render(); if (S.onboarded) afterBoot(); return; }
  if (mode === 'error') { sessionStorage.setItem('gs.loginError', 'load_failed'); }
  if (localStorage.getItem('gs.mode') === 'demo') return startDemoMode();
  S = null; render();
})();
