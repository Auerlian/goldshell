'use strict';
/* =========================================================
   Goldshell – data model, sample data and shared selectors
   Three separate record types (never mixed, never double-counted):
     S.informal  – everyday debts with people  (dir: 'in' = they owe you, 'out' = you owe)
     S.loans     – formal loans (banks, cards, consumer finance)
     S.groups    – shared expenses; balances are DERIVED from confirmed expenses + settlements
   S.payments is the single repayment history log.
   ========================================================= */

function seedState(lang = 'vi', name = '') {
  const t = todayISO(), tm = ymKey(t), tday = +t.slice(8);
  const D = n => addDays(t, n);
  const dayOf = n => +addDays(t, n).slice(8);              // keeps sample due dates relative to today

  /* ---- formal loans, history generated backwards so balances are consistent ---- */
  const loanDefs = [
    { id: 'ln_card', provider: 'TPBank', kind: 'card', label: P('Thẻ tín dụng', 'Credit card'), balance: 12600000, rate: 30, method: 'reducing', monthly: 1900000, payDay: dayOf(15), endDate: null, prepayFee: 0, startMonths: 10 },
    { id: 'ln_fe', provider: 'FE Credit', kind: 'consumer', label: P('Vay tiêu dùng', 'Consumer loan'), principal: 30000000, balance: 18331000, rate: 21, method: 'flat', monthly: 2192000, payDay: dayOf(-5), prepayFee: 5, startMonths: 7, termMonths: 18 },
    { id: 'ln_car', provider: 'Vietcombank', kind: 'bank', label: P('Vay mua xe', 'Car loan'), principal: 320000000, balance: 241500000, rate: 9.5, method: 'reducing', monthly: 6900000, payDay: dayOf(4), prepayFee: 2, startMonths: 18, termMonths: 60 }
  ];
  const loans = [], payments = [];
  for (const d of loanDefs) {
    const l = { id: d.id, provider: d.provider, kind: d.kind, label: d.label, balance: d.balance, rate: d.rate, method: d.method, monthly: d.monthly, payDay: d.payDay, prepayFee: d.prepayFee, principal: d.principal || 0, startDate: dateIn(shiftYM(tm, -d.startMonths), d.payDay), endDate: d.termMonths ? dateIn(shiftYM(tm, -d.startMonths + d.termMonths), d.payDay) : null, paidCycles: [], source: 'seed', notes: '' };
    // cycles already paid: previous months + this month if pay day passed
    const cycles = [];
    for (let k = 6; k >= 1; k--) cycles.push(shiftYM(tm, -k));
    if (d.payDay < tday) cycles.push(tm);
    // walk backwards from current balance to rebuild balances before each payment
    let bal = l.balance; const hist = [];
    for (let k = cycles.length - 1; k >= 0; k--) {
      let prev;
      if (l.method === 'flat') prev = bal + l.monthly - l.principal * l.rate / 1200;
      else prev = (bal + l.monthly) / (1 + l.rate / 1200);
      const interest = Engine.interestOn(l, prev);
      hist.unshift({ cycle: cycles[k], amount: l.monthly, interest, principalPart: l.monthly - interest, balAfter: bal });
      bal = prev;
    }
    if (!l.principal) l.principal = Math.round(bal / 1e5) * 1e5 + 2e6; // card: original statement balance
    l.paidCycles = cycles.slice();
    for (const h of hist) payments.push({ id: uid('pay'), kind: 'loan', refId: l.id, name: l.provider, amount: h.amount, interest: Math.round(h.interest), principalPart: Math.round(h.principalPart), date: dateIn(h.cycle, Math.max(1, l.payDay - 1)), onTime: true, method: 'manual' });
    loans.push(l);
  }

  /* ---- informal debts ---- */
  const inf = (dir, person, amount, desc, due, status, extra = {}) => ({ id: uid('inf'), dir, person, amount, desc, due, status, created: D(-3), source: 'seed', ...extra });
  const informal = [
    inf('in', 'Minh', 180000, P('Vé xem phim', 'Movie tickets'), D(3), 'confirmed'),
    inf('in', 'Trang', 350000, P('Tiền điện tháng trước', 'Last month\'s electricity'), D(-4), 'confirmed'),
    inf('in', 'Huy', 1500000, P('Cho mượn tạm', 'Short-term loan'), D(12), 'pending'),
    inf('in', 'Bảo', 45000, P('Trà sữa', 'Milk tea'), D(6), 'pending'),
    inf('out', 'Chị Hà', 2000000, P('Mượn mua quà cưới', 'Borrowed for a wedding gift'), D(8), 'confirmed'),
    inf('out', 'Quân', 85000, P('Ăn trưa', 'Lunch'), D(1), 'confirmed'),
    // history (already received) – feeds the incoming chart
    inf('in', 'Linh', 30000, P('Bánh mì', 'Bánh mì'), D(-12), 'paid', { paidAt: D(-10) }),
    inf('in', 'Minh', 120000, P('Đi Grab', 'Grab ride'), D(-22), 'paid', { paidAt: D(-20) }),
    inf('in', 'Trang', 260000, P('Tiền điện', 'Electricity'), D(-40), 'paid', { paidAt: D(-38) }),
    inf('in', 'Huy', 800000, P('Cho mượn', 'Lent money'), D(-55), 'paid', { paidAt: D(-50) }),
    inf('in', 'Bảo', 150000, P('Cà phê', 'Coffee'), D(-70), 'paid', { paidAt: D(-66) }),
    inf('in', 'Linh', 400000, P('Quà sinh nhật chung', 'Shared birthday gift'), D(-95), 'paid', { paidAt: D(-90) })
  ];
  for (const r of informal.filter(r => r.status === 'paid')) payments.push({ id: uid('pay'), kind: 'received', refId: r.id, name: r.person, amount: r.amount, date: r.paidAt, onTime: true, method: 'manual' });

  /* ---- groups ---- */
  const ts = h => Date.now() - h * 3600e3;
  const exp = (id, by, desc, total, payer, shares, conf, h) => ({ id, type: 'expense', from: by, ts: ts(h), expense: { desc, total, payer, shares, confirmations: conf } });
  const txt = (from, text, h) => ({ id: uid('msg'), type: 'text', from, text, ts: ts(h) });
  const groups = [
    {
      id: 'g_cafe', name: 'Hội cà phê văn phòng', emoji: '☕', settleDay: 31, color: '#FFE9A8',
      members: [{ id: 'me', name: name || L('Bạn', 'You') }, { id: 'm_linh', name: 'Linh' }, { id: 'm_minh', name: 'Minh' }, { id: 'm_trang', name: 'Trang' }],
      settlements: [],
      messages: [
        txt('m_minh', 'Mai ai đi cà phê không 😆', 50),
        exp('e1', 'me', P('Cà phê sáng thứ Hai', 'Monday morning coffee'), 240000, 'me', { me: 60000, m_linh: 60000, m_minh: 60000, m_trang: 60000 }, { m_linh: 'confirmed', m_minh: 'confirmed', m_trang: 'confirmed' }, 48),
        exp('e2', 'm_trang', P('Trà sữa chiều thứ Ba', 'Tuesday milk tea'), 200000, 'm_trang', { m_trang: 65000, me: 70000, m_minh: 65000 }, { me: 'confirmed', m_minh: 'confirmed' }, 30),
        txt('m_linh', 'Hôm nay mình mua bánh cho cả hội nha 🍰', 6),
        exp('e3', 'm_linh', P('Bánh ngọt chiều thứ Tư', 'Wednesday pastries'), 160000, 'm_linh', { me: 40000, m_linh: 40000, m_minh: 40000, m_trang: 40000 }, { me: 'pending', m_minh: 'confirmed', m_trang: 'confirmed' }, 5)
      ]
    },
    {
      id: 'g_dalat', name: 'Du lịch Đà Lạt', emoji: '🌲', settleDay: dayOf(5), color: '#E3F5EA',
      members: [{ id: 'me', name: name || L('Bạn', 'You') }, { id: 'm_huy', name: 'Huy' }, { id: 'm_an', name: 'An' }, { id: 'm_mai', name: 'Mai' }],
      settlements: [],
      messages: [
        txt('m_huy', 'Homestay mình trả trước rồi nha mọi người 🏡', 120),
        exp('e4', 'm_huy', P('Homestay 2 đêm', 'Homestay, 2 nights'), 2400000, 'm_huy', { me: 600000, m_huy: 600000, m_an: 600000, m_mai: 600000 }, { me: 'confirmed', m_an: 'confirmed', m_mai: 'confirmed' }, 118),
        exp('e5', 'm_mai', P('Vé xe khách', 'Bus tickets'), 1200000, 'm_mai', { me: 300000, m_huy: 300000, m_an: 300000, m_mai: 300000 }, { me: 'confirmed', m_huy: 'confirmed', m_an: 'confirmed' }, 110),
        exp('e6', 'm_an', P('Lẩu gà lá é', 'Chicken hotpot dinner'), 800000, 'm_an', { me: 200000, m_huy: 200000, m_an: 200000, m_mai: 200000 }, { me: 'confirmed', m_huy: 'confirmed', m_mai: 'confirmed' }, 100),
        txt('m_an', 'Chuyến đi vui quá, cuối tháng quyết toán nhé!', 96)
      ]
    }
  ];

  const now = Date.now();
  return {
    v: 1, lang, onboarded: false,
    user: { name, age: '', photo: '' },
    tone: 'friendly',
    prefs: { reminderDays: 5, offers: true, groups: true, milestones: true, quiet: true, shareAchievements: false },
    loans, informal, payments, groups,
    finance: null,
    chat: [],
    events: [
      { id: 'ev1', type: 'paid', ts: now - 5 * 864e5, title: P('Đã thanh toán FE Credit', 'FE Credit payment done'), body: P('Kỳ này đã xong. Một chiếc mai rùa nhẹ hơn 🐢', 'This month is done. One turtle shell lighter 🐢'), ref: { screen: 'loan', id: 'ln_fe' } },
      { id: 'ev2', type: 'milestone', ts: now - 9 * 864e5, title: P('6 tháng trả đúng hạn!', '6 months of on-time payments!'), body: P('Shelly tự hào về bạn. Thành tích này chỉ mình bạn thấy.', 'Shelly is proud of you. Only you can see this achievement.'), ref: { tab: 'profile' } },
      { id: 'ev3', type: 'offer', ts: now - 2 * 864e5, title: P('Ưu đãi đối tác: gộp nợ thẻ', 'Partner offer: card consolidation'), body: P('Nội dung tài trợ · Xem lãi suất, phí và rủi ro trước khi quyết định.', 'Sponsored · Check rates, fees and risks before deciding.'), ref: { screen: 'campaign', id: 'c_saomai' } }
    ],
    read: {}, snooze: {},
    applications: [],
    unlocked: ['first_record', 'on_time_6'],
    undo: null
  };
}

/* ---------------- selectors ---------------- */
// informal debts: overdue only when a date was agreed (see debts.js)
const isOverdue = r => Debts.isOverdue(r);
const recStatus = r => r.status === 'forgiven' ? 'forgiven' : r.status === 'paid' ? 'paid' : isOverdue(r) ? 'overdue' : r.status;
const findLoan = id => S.loans.find(l => l.id === id);
const findInf = id => S.informal.find(r => r.id === id);
const findGroup = id => S.groups.find(g => g.id === id);
const memberName = (g, id) => id === 'me' ? L('Bạn', 'You') : id === 'shelly' ? 'Shelly' : (g.members.find(m => m.id === id)?.name || '?');
/** Demo groups have no roles: you are the admin. Signed-in groups carry the server role. */
const isGroupAdmin = g => !isLive() || g.members.find(m => m.id === 'me')?.role === 'admin';
const activeMembers = g => g.members.filter(m => !m.status || m.status === 'active');
const loanName = l => `${l.provider}`;
const loanSub = l => tx(l.label);

function expenseStatus(e) {
  const vals = Object.entries(e.confirmations || {}).map(([, v]) => v);
  if (vals.includes('disputed')) return 'disputed';
  if (vals.every(v => v === 'confirmed')) return 'confirmed';
  return 'pending';
}
function groupBalances(g) {
  const bal = {}; g.members.forEach(m => bal[m.id] = 0);
  let pending = 0, disputed = 0, pairs = 0;
  for (const msg of g.messages) {
    if (msg.type !== 'expense' || msg.deletedAt) continue;
    const e = msg.expense, st = expenseStatus(e);
    if (st === 'pending') { pending++; continue; }
    if (st === 'disputed') { disputed++; continue; }
    if (e.payers) for (const [id, v] of Object.entries(e.payers)) bal[id] = (bal[id] || 0) + v;   // several people paid
    else bal[e.payer] = (bal[e.payer] || 0) + e.total;
    for (const [id, v] of Object.entries(e.shares)) { bal[id] = (bal[id] || 0) - v; if (id !== e.payer) pairs++; }
  }
  for (const s of g.settlements) { bal[s.from] = (bal[s.from] || 0) + s.amount; bal[s.to] = (bal[s.to] || 0) - s.amount; }
  return { bal, pending, disputed, pairs };
}
/** Greedy netting: largest debtor pays largest creditor until everyone is square */
function netTransfers(bal) {
  const deb = [], cre = [];
  for (const [id, v] of Object.entries(bal)) { const r = Math.round(v); if (r < -500) deb.push({ id, v: -r }); else if (r > 500) cre.push({ id, v: r }); }
  deb.sort((a, b) => b.v - a.v); cre.sort((a, b) => b.v - a.v);
  const out = []; let i = 0, j = 0;
  while (i < deb.length && j < cre.length) {
    const x = Math.min(deb[i].v, cre[j].v);
    out.push({ from: deb[i].id, to: cre[j].id, amount: x });
    deb[i].v -= x; cre[j].v -= x;
    if (deb[i].v < 1) i++; if (cre[j].v < 1) j++;
  }
  return out;
}
const groupTransfers = g => netTransfers(groupBalances(g).bal);
/** Private chats use the earliest debt due date; groups use their settlement day. */
const groupDueDate = g => (g.kind === 'direct' && g.messages.filter(m => m.type === 'expense' && !m.deletedAt && m.expense.due).map(m => m.expense.due).sort()[0]) || settleDate(g);
function settleDate(g) {
  const t = todayISO(); let d = dateIn(ymKey(t), g.settleDay);
  if (d < t) d = dateIn(shiftYM(ymKey(t), 1), g.settleDay);
  return d;
}

/** Money coming to you: informal 'in' + net group amounts owed to you */
function incomingItems() {
  const items = Debts.owed().map(r => ({ kind: 'informal', id: r.id, name: r.person, sub: tx(r.desc), amount: Debts.outstanding(r), required: Debts.isFixed(r), due: Debts.isFixed(r) ? r.due : null, status: recStatus(r) }));
  for (const g of S.groups) for (const t of groupTransfers(g)) if (t.to === 'me') items.push({ kind: 'group', gid: g.id, from: t.from, to: 'me', name: memberName(g, t.from), sub: g.kind === 'direct' ? L('Chat riêng', 'Private chat') : g.name, amount: t.amount, due: groupDueDate(g), status: 'confirmed' });
  return items.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
}
/** Money you need to pay: next loan instalment + informal 'out' + net group amounts you owe */
function outgoingItems() {
  const items = [];
  for (const l of Engine.active(S.loans)) { const n = nextDue(l); items.push({ kind: 'loan', id: l.id, name: l.provider, sub: tx(l.label), amount: Math.round(Engine.dueAmount(l)), due: n.date, status: n.overdue ? 'overdue' : 'confirmed' }); }
  for (const r of Debts.owe()) items.push({ kind: 'informal', id: r.id, name: r.person, sub: tx(r.desc), amount: Debts.outstanding(r), required: Debts.isFixed(r), due: Debts.isFixed(r) ? r.due : null, status: recStatus(r) });
  for (const g of S.groups) for (const t of groupTransfers(g)) if (t.from === 'me') items.push({ kind: 'group', gid: g.id, from: 'me', to: t.to, name: memberName(g, t.to), sub: g.kind === 'direct' ? L('Chat riêng', 'Private chat') : g.name, amount: t.amount, due: groupDueDate(g), status: 'confirmed' });
  return items.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
}
const totalLoanBalance = () => sum(Engine.active(S.loans).map(l => l.balance));
function totalOwed() {
  return totalLoanBalance()
    + Debts.informalOwed()
    + sum(outgoingItems().filter(i => i.kind === 'group').map(i => i.amount));
}
const totalPaidPrincipal = () => sum(S.payments.filter(p => p.kind === 'loan').map(p => p.principalPart || 0));

/** Month-end total loan balance for the last n months, derived from payment history */
function balanceHistory(n = 6) {
  const t = todayISO(), cur = totalLoanBalance(), out = [];
  for (let k = n; k >= 1; k--) {
    const endPrev = endOfMonth(addMonths(t, -k));
    const after = sum(S.payments.filter(p => p.kind === 'loan' && p.date > endPrev).map(p => p.principalPart || 0));
    out.push({ ym: ymKey(endPrev), v: cur + after });
  }
  out.push({ ym: ymKey(t), v: cur, now: true });
  return out;
}

/* ---------------- financial plan cache ---------------- */
/** What every repayment simulation includes (shown on the plan and stress screens). */
function planObligations() {
  const fixed = Debts.requiredInformal().map(r => ({ id: r.id, person: r.person, due: r.due < todayISO() ? todayISO() : r.due, amount: Debts.outstanding(r) }));
  const flexList = Debts.flexibleInformal(), total = sum(flexList.map(Debts.outstanding));
  const monthly = S.finance?.flexMonthly || Math.min(total, Math.max(100000, round1k(total / 12)));
  return { fixed, flex: { total, monthly, list: flexList }, includeFlex: !!S.finance?.includeFlex };
}
function currentPlan() {
  if (!S.finance) return null;
  const ob = planObligations();
  const sc = UI.scenario ? Object.assign({}, UI.scenario, { informalDue: sum(ob.fixed.filter(o => daysBetween(todayISO(), o.due) <= 183).map(o => o.amount)) }) : null;
  return Engine.plan(S.loans, S.finance, UI.priority || S.finance.priority || 'interest', sc, ob);
}

/* ---------------- achievements (private by default) ---------------- */
const ACHIEVEMENTS = [
  { id: 'first_record', icon: '✍️', name: P('Ghi chép đầu tiên', 'First record'), test: () => S.informal.length > 0 },
  { id: 'on_time_6', icon: '⏰', name: P('6 kỳ đúng hạn', '6 on-time payments'), test: () => S.payments.filter(p => p.kind === 'loan' && p.onTime).length >= 6 },
  { id: 'planner', icon: '🧭', name: P('Có kế hoạch trả nợ', 'Has a repayment plan'), test: () => !!S.finance },
  { id: 'reserve', icon: '☂️', name: P('Đủ tiền dự phòng', 'Emergency fund ready'), test: () => !!S.finance && S.finance.savings >= S.finance.reserveMonths * S.finance.expenses },
  { id: 'group_settled', icon: '🤝', name: P('Quyết toán nhóm', 'Group settled'), test: () => S.groups.some(g => g.settlements.length > 0) },
  { id: 'loan_done', icon: '🎉', name: P('Hết một khoản vay', 'A loan paid off'), test: () => S.loans.some(l => l.balance <= 0.5) },
  { id: 'quick_pay', icon: '⚡', name: P('Trả nhanh lần đầu', 'First Quick Pay'), test: () => S.payments.some(p => p.method === 'quickpay') }
];
function checkAchievements() {
  const fresh = [];
  for (const a of ACHIEVEMENTS) if (!S.unlocked.includes(a.id) && a.test()) { S.unlocked.push(a.id); fresh.push(a); }
  if (fresh.length && S.prefs.milestones) {
    for (const a of fresh) S.events.unshift({ id: uid('ev'), type: 'milestone', ts: Date.now(), title: P(`Thành tích mới: ${a.name.vi}`, `New achievement: ${a.name.en}`), body: P('Chỉ mình bạn thấy thành tích này.', 'Only you can see this achievement.'), ref: { tab: 'profile' } });
  }
  return fresh;
}

/* ---------------- daily quotes ---------------- */
const QUOTES = [
  P('Người trưởng thành là người biết trả nợ trước Tết.', 'A true grown-up pays their debts before Tết.'),
  P('Đủ nắng hoa sẽ nở, đủ rồi trả nợ đi.', 'Enough sunshine and flowers bloom. Enough waiting, time to pay.'),
  P('Tình bạn là mãi mãi. Khoản nợ thì không nên.', 'Friendship is forever. Debts shouldn\'t be.'),
  P('Tiền không mua được hạnh phúc, nhưng trả hết nợ cũng gần gần.', 'Money can\'t buy happiness, but being debt-free comes close.'),
  P('Mỗi khoản nợ được trả, một chiếc mai rùa nhẹ hơn.', 'Every debt repaid makes a turtle shell lighter.'),
  P('Chậm mà chắc – rùa vàng chưa bao giờ trễ hẹn.', 'Slow and steady – a golden turtle is never late.')
];
const dailyQuote = () => { const d = todayD(); const n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); return QUOTES[n % QUOTES.length]; };

/* ---------------- partner campaigns (fictional sample partners) ---------------- */
const CAMPAIGNS = [
  {
    id: 'c_tet', own: true, bg: '#FFF5D6', accent: '#FFC400', emoji: '🧧', partner: 'Goldshell',
    name: P('Tết không nợ', 'Debt-free Tết'), head: P('Lên kế hoạch trả nợ trước Tết', 'Plan your repayments before Tết'),
    offer: P('Miễn phí · 2 phút', 'Free · 2 minutes'), cta: P('Bắt đầu', 'Start')
  },
  {
    id: 'c_saomai', partner: 'SaoMai Bank', bg: '#E3F1FF', accent: '#2F6FED', emoji: '🏦',
    name: P('Gộp nợ thẻ tín dụng', 'Credit card consolidation'), head: P('Gộp nợ thẻ, lãi từ 11,9%/năm', 'Consolidate card debt from 11.9% p.a.'),
    offer: P('Lãi 11,9%/năm · 12–36 tháng', '11.9% p.a. · 12–36 months'), cta: P('Xem chi tiết', 'See details'),
    rate: 11.9, method: 'reducing', term: [12, 36], fee: P('Phí xử lý 1% khoản vay', 'Processing fee 1% of loan amount'), prepay: P('Phí trả trước hạn 3% trong 12 tháng đầu', '3% early repayment fee in first 12 months'),
    eligibility: P('Từ 22–60 tuổi · Thu nhập từ 8 triệu/tháng · Không có nợ xấu nhóm 3–5', 'Age 22–60 · Income from VND 8M/month · No bad-debt record (group 3–5)'),
    repay: P('Trả góp đều hàng tháng, dư nợ giảm dần', 'Equal monthly instalments on reducing balance'),
    risks: P('Lãi 11,9% chỉ áp dụng 12 tháng đầu, sau đó thả nổi (dự kiến ~15%). Nếu tiếp tục dùng thẻ sau khi gộp, tổng nợ có thể tăng.', 'The 11.9% rate applies for the first 12 months, then floats (est. ~15%). If you keep using the card after consolidating, total debt can grow.'),
    consolidate: true
  },
  {
    id: 'c_lotus', partner: 'Lotus Wallet', bg: '#E3F5EA', accent: '#1F9D63', emoji: '🪷',
    name: P('Tiết kiệm linh hoạt', 'Flexible savings'), head: P('Tiền dự phòng sinh lời 4,8%/năm', 'Grow your emergency fund at 4.8% p.a.'),
    offer: P('Rút bất cứ lúc nào', 'Withdraw any time'), cta: P('Xem chi tiết', 'See details'),
    rate: 4.8, fee: P('Không phí duy trì', 'No maintenance fee'), prepay: P('Rút trước không mất lãi đã nhận', 'Early withdrawal keeps earned interest'),
    eligibility: P('Có CCCD gắn chip · Tài khoản ví đã định danh', 'Chip-based citizen ID · Verified wallet account'),
    repay: P('Lãi cộng dồn hàng ngày, trả cuối tháng', 'Interest accrues daily, paid monthly'),
    risks: P('Lãi suất có thể thay đổi. Sản phẩm tiết kiệm của đối tác, không phải tiền gửi ngân hàng được bảo hiểm.', 'The rate can change. This is a partner savings product, not an insured bank deposit.')
  },
  {
    id: 'c_bamboo', partner: 'Bamboo Finance', bg: '#FFE8D9', accent: '#E0663F', emoji: '🎋',
    name: P('Trả góp 0% điện máy', '0% instalments for electronics'), head: P('Trả góp 0% kỳ hạn 6 tháng', '0% instalments over 6 months'),
    offer: P('0% lãi · phí chuyển đổi 2%', '0% interest · 2% conversion fee'), cta: P('Xem chi tiết', 'See details'),
    rate: 0, fee: P('Phí chuyển đổi 2% giá trị đơn hàng', 'Conversion fee: 2% of order value'), prepay: P('Không phí trả trước', 'No early repayment fee'),
    eligibility: P('Từ 20 tuổi · Đơn hàng từ 3 triệu', 'Age 20+ · Orders from VND 3M'),
    repay: P('6 kỳ bằng nhau, phạt trễ hạn 8% kỳ trả', '6 equal instalments, late fee 8% of the instalment'),
    risks: P('“0%” vẫn có phí chuyển đổi (≈ 6,8%/năm tính theo dư nợ giảm dần). Trễ hạn bị phạt và ảnh hưởng lịch sử tín dụng.', '“0%” still carries a conversion fee (≈ 6.8% p.a. on a reducing balance). Late payments are fined and affect your credit history.')
  }
];
