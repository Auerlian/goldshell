'use strict';
/* =========================================================
   Goldshell – Shelly conversation engine
   Linear flow: intention → understand → ask only what's missing
   → confirm card → save → dashboards update.
   ========================================================= */

UI.ctx = null;           // {mode:'informal'|'loan'|'plan', draft, ask}

function pushMsg(m) {
  m.id = m.id || uid('m'); m.ts = m.ts || Date.now();
  S.chat.push(m);
  if (S.chat.length > 120) S.chat = S.chat.slice(-120);
  save();
  refreshChat();
  return m;
}
function bot(text, extra = {}) { return pushMsg(Object.assign({ from: 'bot', kind: 'text', text }, extra)); }
const chip = (vi, en, o = {}) => Object.assign({ t: P(vi, en) }, o);
const sayChip = (vi, en, say) => chip(vi, en, { say: say || (S.lang === 'en' ? en : vi) });

let typingTimer = null;
function think(fn, ms = 520) {
  UI.typing = true; refreshChat();
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => { UI.typing = false; fn(); refreshChat(); }, ms);
}

/* ---------- entry points ---------- */
function openChat(starter) {
  if (!UI.stack.length || UI.stack[UI.stack.length - 1].screen !== 'chat') push('chat');
  if (!S.chat.length) greet();
  if (starter) STARTERS[starter]?.();
}
function greet() {
  const nm = S.user.name ? ' ' + S.user.name : '';
  bot(P(`Chào${nm}! Mình là Shelly 🐢 Cứ kể mình nghe như nhắn tin cho bạn: ai, bao nhiêu, khi nào trả. Mình sẽ ghi lại và nhắc giúp bạn.`, `Hi${nm}! I'm Shelly 🐢 Just tell me like you'd text a friend: who, how much, and when. I'll record it and remind you.`), {
    chips: [sayChip('Mua cà phê cho Linh 60k, cuối tháng Linh trả', 'Bought coffee for Linh 60k, she pays at end of month'), chip('Thêm khoản vay', 'Add a loan', { act: 'starter', s: 'loan' }), chip('Tư vấn trả nợ', 'Repayment advice', { act: 'starter', s: 'plan' })]
  });
}
const STARTERS = {
  record() {
    UI.ctx = null;
    bot(P('Bạn muốn ghi khoản gì? Ví dụ: “Mua cà phê cho Linh 60k, cuối tháng Linh trả” hoặc “Mượn Nam 500k, tuần sau trả”.', 'What would you like to record? e.g. “Bought coffee for Linh 60k, she pays at end of month” or “Borrowed 500k from Nam, pay back next week”.'), {
      chips: [sayChip('Mua cà phê cho Linh 60k, cuối tháng Linh trả', 'Bought coffee for Linh 60k, she pays at end of month'), sayChip('Mượn Nam 500k, tuần sau trả', 'Borrowed 500k from Nam, pay back next week')]
    });
  },
  loan() {
    UI.ctx = null;
    bot(P('Kể mình nghe về khoản vay, hoặc tải ảnh hợp đồng/sao kê lên. Ví dụ: “Vay Home Credit 20 triệu, mỗi tháng trả 2 triệu vào ngày 15”.', 'Tell me about the loan, or upload a contract/statement photo. e.g. “Home Credit loan 20 million, paying 2 million on the 15th every month”.'), {
      chips: [sayChip('T vay Home Credit 20 triệu, mỗi tháng trả 2 triệu vào ngày 15', 'I borrowed 20 million from Home Credit, paying 2 million monthly on the 15th'), chip('Tải hợp đồng lên', 'Upload a contract', { act: 'pickFile' })]
    });
  },
  split() {
    UI.ctx = null;
    bot(P('Chia tiền trong nhóm nào?', 'Which group are you splitting with?'), {
      chips: [...S.groups.map(g => ({ t: P(`${g.emoji} ${g.name}`, `${g.emoji} ${g.name}`), act: 'groupAdd', gid: g.id })), chip('+ Nhóm mới', '+ New group', { act: 'newGroup' })]
    });
  },
  plan() { startPlan(); }
};

/* ---------- main router ---------- */
function handleUser(text) {
  text = (text || '').trim(); if (!text) return;
  UI.lastText = text;
  pushMsg({ from: 'me', kind: 'text', text });
  const n = NLP.norm(text);
  if (UI.ctx && /^(huy|cancel|thoi|stop|bo qua)\b/.test(n)) { UI.ctx = null; return think(() => bot(P('Đã huỷ. Bạn cần gì khác không?', 'Cancelled. Anything else?'))); }
  if (UI.ctx && UI.ctx.ask) return think(() => answer(text));
  think(() => route(text));
}

function route(text) {
  const it = NLP.intent(text);
  switch (it) {
    case 'undo': return doUndo(true);
    case 'forgive': return proposeForgive(text);
    case 'repay': { if (proposeRepay(text)) return; return startInformal(NLP.parseInformal(text)); }
    case 'explain': {
      const e = NLP.explain(text);
      return bot(e || P('Mình chưa có giải thích cho từ này. Bạn thử hỏi: lãi phẳng, dư nợ giảm dần, phí trả trước, nợ xấu, tiền dự phòng…', 'I don\'t have that term yet. Try: flat rate, reducing balance, early repayment fee, bad debt, emergency savings…'), { chips: [sayChip('Lãi phẳng là gì?', 'What is a flat rate?'), sayChip('Phí trả trước là gì?', 'What is an early repayment fee?')] });
    }
    case 'why': return explainWhy();
    case 'stress': return chatStress(text);
    case 'plan': {
      const f = NLP.finance(text);
      return startPlan(f);
    }
    case 'split': return STARTERS.split();
    case 'summary': return summary();
    case 'greet': return bot(P('Chào bạn! Hôm nay mình giúp gì được nè? 🐢', 'Hey there! How can I help today? 🐢'), { chips: quickChips() });
    case 'thanks': return bot(P('Không có chi! Có gì cứ nhắn Shelly nha.', 'Anytime! Just message Shelly whenever.'));
    case 'loan': return startLoan(NLP.parseLoan(text), 'chat');
    case 'informal': return startInformal(NLP.parseInformal(text));
    default:
      if (isLive() && navigator.onLine) return aiRoute(text);
      return bot(P('Mình chưa hiểu lắm 😅 Bạn có thể ghi nợ (“Mua trà sữa cho Bảo 45k”), thêm khoản vay, hỏi “mình còn nợ bao nhiêu?” hoặc nhờ tư vấn trả nợ.', 'I didn\'t quite get that 😅 You can record a debt (“Bought milk tea for Bao 45k”), add a loan, ask “how much do I owe?” or ask for repayment advice.'), { chips: quickChips() });
  }
}
/* ---------- AI fallback (signed-in): only for messages the rules can't parse ---------- */
const notUnderstood = () => bot(P('Mình chưa hiểu lắm 😅 Bạn có thể ghi nợ (“Mua trà sữa cho Bảo 45k”), thêm khoản vay, hỏi “mình còn nợ bao nhiêu?” hoặc nhờ tư vấn trả nợ.', 'I didn\'t quite get that 😅 You can record a debt (“Bought milk tea for Bao 45k”), add a loan, ask “how much do I owe?” or ask for repayment advice.'), { chips: quickChips() });
const dropNulls = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v != null));
async function aiRoute(text) {
  UI.typing = true; refreshChat();
  let r = null;
  try { r = await Cloud.aiParse(text); } catch (e) { if (e.code === 'daily_limit') { UI.typing = false; refreshChat(); return bot(P('Hôm nay Shelly đã dùng hết lượt AI. Bạn thử viết rõ hơn: ai, bao nhiêu, khi nào trả nhé.', 'Shelly has used up today\'s AI allowance. Try spelling it out: who, how much, and when.')); } }
  UI.typing = false; refreshChat();
  if (r?.intent === 'informal' && r.informal?.amount) {
    const d = dropNulls(r.informal);
    if (d.desc) d.desc = P(d.desc, d.desc);
    return startInformal(Object.assign(d, { source: 'ai' }));
  }
  if (r?.intent === 'loan' && r.loan && (r.loan.balance || r.loan.principal)) {
    const l = dropNulls(r.loan);
    return startLoan(Object.assign(l, { balance: l.balance || l.principal, providerOk: !!l.provider }), 'chat');
  }
  return notUnderstood();
}
const quickChips = () => [chip('Ghi khoản mới', 'New record', { act: 'starter', s: 'record' }), chip('Thêm khoản vay', 'Add a loan', { act: 'starter', s: 'loan' }), chip('Tư vấn trả nợ', 'Repayment advice', { act: 'starter', s: 'plan' }), sayChip('Mình còn nợ bao nhiêu?', 'How much do I owe?')];

/* ---------- answers to a pending question ---------- */
function answer(text) {
  const c = UI.ctx, d = c.draft, n = NLP.norm(text);
  if (c.mode === 'informal') {
    if (c.ask === 'person') { const p = NLP.parseInformal(text).person || text.trim().split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase() + w.slice(1)).join(' '); d.person = p; }
    else if (c.ask === 'amount') { const a = NLP.amount(text); if (!a) return bot(P('Số tiền là bao nhiêu nhỉ? Ví dụ: 60k, 1,5tr.', 'How much was it? e.g. 60k, 1.5M.')); d.amount = a; }
    else if (c.ask === 'dir') { if (/(no toi|no minh|ho no|owes me|they owe|tra cho toi|nguoi khac)/.test(n)) d.dir = 'in'; else if (/(toi no|minh no|i owe|toi muon)/.test(n)) d.dir = 'out'; else return askInformal(); }
    else if (c.ask === 'due') {
      const ar = NLP.arrangement(text), dd = ar ? null : NLP.due(text, text);
      if (dd) { d.due = dd; d.arrangement = 'fixed'; } else if (ar) { d.due = null; d.arrangement = ar; }
      else return bot(P('Mình chưa rõ. Bạn chọn nhanh bên dưới nhé.', 'I didn\'t quite catch that. Pick one below.'), { chips: dueChips(d) });
    }
    return continueInformal();
  }
  if (c.mode === 'loan') {
    if (c.ask === 'provider') { const len = NLP.lender(text); d.provider = len && !len.generic ? len.name : text.trim(); if (len) d.kind = d.kind || len.kind; }
    else if (c.ask === 'balance') { const a = NLP.amount(text); if (!a) return bot(P('Bạn còn phải trả bao nhiêu? Ví dụ: 20tr.', 'How much do you still need to pay? e.g. 20M.')); d.balance = a; d.principal = d.principal || a; }
    else if (c.ask === 'monthly') { const a = NLP.amount(text); if (!a) return bot(P('Mỗi tháng bạn trả bao nhiêu? Ví dụ: 2tr.', 'How much do you pay each month? e.g. 2M.')); d.monthly = a; }
    else if (c.ask === 'payDay') { const p = NLP.payDay(text) || (/^\d{1,2}$/.test(text.trim()) ? +text.trim() : null); if (!p || p > 31) return bot(P('Ngày nào trong tháng? (1–31)', 'Which day of the month? (1–31)')); d.payDay = p; }
    else if (c.ask === 'rate') {
      if (/khong nho|khong biet|chua biet|dont know|don't know|not sure|no idea|unknown/.test(n)) { d.rateUnknown = true; }
      else { let r = NLP.rate(text); if (r == null) { const m = text.match(/(\d+(?:[.,]\d+)?)/); if (m) r = +m[1].replace(',', '.'); } if (r == null || r > 200) return bot(P('Lãi suất bao nhiêu %/năm? Nếu không nhớ, bấm “Không nhớ”.', 'What\'s the rate (% per year)? If you\'re not sure, tap “Not sure”.'), { chips: [chip('Không nhớ', 'Not sure', { say: L('Không nhớ', 'Not sure') })] }); d.rate = r; const me = NLP.method(text); if (me) d.method = me; }
    }
    else if (c.ask === 'term' && /khong nho|khong biet|chua biet|dont know|don't know|not sure|no idea|unknown/.test(n)) { d.termUnknown = true; }
    else if (c.ask === 'term') { const t = NLP.term(text) || (/^\d{1,3}$/.test(text.trim()) ? +text.trim() : null); if (!t) return bot(P('Còn bao nhiêu tháng nữa thì trả xong? Ví dụ: 10 tháng.', 'How many months are left? e.g. 10 months.')); d.term = t; }
    return continueLoan();
  }
  if (c.mode === 'plan') {
    const f = NLP.finance(text), a = NLP.amount(text);
    Object.assign(d, f);
    if (c.ask === 'income' && d.income == null) { if (a == null) return askPlan(); d.income = a; }
    if (c.ask === 'expenses' && d.expenses == null) { if (a == null) return askPlan(); d.expenses = a; }
    if (c.ask === 'savings' && d.savings == null) { if (a == null && !f.zero && !/^0$/.test(text.trim())) return askPlan(); d.savings = a || 0; }
    if (c.ask === 'reserveMonths' && d.reserveMonths == null) { const m = text.match(/\d+/); if (!m) return askPlan(); d.reserveMonths = +m[0]; }
    if (c.ask === 'priority') { d.priority = /lai|interest|tiet kiem/.test(n) ? 'interest' : /nhanh|fast|faster|quick/.test(n) ? 'fast' : /an tam|an toan|safe/.test(n) ? 'safe' : null; if (!d.priority) return askPlan(); }
    return continuePlan();
  }
}

/* ---------- informal flow ---------- */
function startInformal(p) {
  UI.ctx = { mode: 'informal', draft: Object.assign({ desc: P('Khoản chi chung', 'Shared spending') }, p), ask: null };
  if (!p.due && UI.lastText) { const ar = NLP.arrangement(UI.lastText); if (ar) UI.ctx.draft.arrangement = ar; }
  continueInformal();
}
/** Repayment-arrangement choices. Family first: "when affordable" is the usual arrangement there. */
const dueChips = (d = {}) => {
  const dates = [sayChip('Cuối tháng', 'End of month'), sayChip('Tuần sau', 'Next week')];
  const flex = [sayChip('Không hẹn ngày', 'No fixed deadline'), sayChip('Khi nào có tiền', 'When I can afford it', L('Khi nào có tiền', 'When I can afford it')), sayChip('Không bắt buộc trả', 'Repayment optional')];
  return d.dir === 'out' && Debts.isFamily(d.person) ? [flex[1], ...dates, flex[0], flex[2]] : [...dates, ...flex];
};
function askInformal() {
  const d = UI.ctx.draft;
  if (!d.person) { UI.ctx.ask = 'person'; return bot(P('Khoản này với ai vậy?', 'Who is this with?')); }
  if (!d.amount) { UI.ctx.ask = 'amount'; return bot(P(`Bao nhiêu tiền vậy?`, `How much was it?`)); }
  if (!d.dir) { UI.ctx.ask = 'dir'; return bot(P(`Ai nợ ai nhỉ?`, `Who owes whom?`), { chips: [chip(`${d.person} nợ tôi`, `${d.person} owes me`, { say: L(`${d.person} nợ tôi`, `${d.person} owes me`) }), chip(`Tôi nợ ${d.person}`, `I owe ${d.person}`, { say: L(`Tôi nợ ${d.person}`, `I owe ${d.person}`) })] }); }
  if (!d.arrangement) { UI.ctx.ask = 'due'; return bot(d.dir === 'in' ? P(`${d.person} sẽ trả bạn thế nào? Có hẹn ngày không?`, `How will ${d.person} pay you back? Is there a date?`) : Debts.isFamily(d.person) ? P(`Bạn và ${d.person} thoả thuận trả thế nào?`, `What did you agree with ${d.person} about paying it back?`) : P(`Khi nào bạn trả ${d.person}?`, `When will you pay ${d.person} back?`), { chips: dueChips(d) }); }
}
function continueInformal() {
  const d = UI.ctx.draft;
  if (d.arrangement === undefined) { if (d.due) d.arrangement = 'fixed'; else if (d.noDue) d.arrangement = NLP.arrangement(d.rawText || '') || 'none'; }
  if (!d.person || !d.amount || !d.dir || !d.arrangement) return askInformal();
  UI.ctx = null;
  bot(P('Mình hiểu như này, bạn kiểm tra giúp nhé:', 'Here\'s what I understood – please check:'), { kind: 'confirm', data: { type: 'informal', draft: { dir: d.dir, person: d.person, amount: d.amount, desc: d.desc, arrangement: d.arrangement, due: d.arrangement === 'fixed' ? d.due : null, source: d.source || 'chat' }, status: 'open' } });
}

/* ---------- loan flow ---------- */
function startLoan(p, source) {
  UI.ctx = { mode: 'loan', draft: Object.assign({ source }, p), ask: null };
  continueLoan();
}
function continueLoan() {
  const c = UI.ctx, d = c.draft;
  if (!d.provider || d.genericProvider && !d.providerOk) {
    if (!d.provider) { c.ask = 'provider'; return bot(P('Bạn vay ở đâu vậy? (ngân hàng, công ty tài chính, thẻ…)', 'Who is the lender? (bank, finance company, card…)')); }
    d.providerOk = true;
  }
  if (!d.balance) { c.ask = 'balance'; return bot(P(`Khoản vay ${d.provider} – bạn còn phải trả bao nhiêu?`, `Your ${d.provider} loan – how much do you still need to pay?`)); }
  if (!d.monthly) {
    if (d.rate != null && d.term) { d.monthly = round1k(d.method === 'flat' ? d.balance / d.term + d.balance * d.rate / 1200 : Engine.annuity(d.balance, d.rate, d.term)); d.monthlyDerived = true; }
    else { c.ask = 'monthly'; return bot(P('Mỗi tháng bạn trả bao nhiêu?', 'How much do you pay each month?')); }
  }
  if (!d.payDay) { c.ask = 'payDay'; return bot(P('Bạn trả vào ngày nào hàng tháng?', 'Which day of the month is it due?'), { chips: [5, 10, 15, 25].map(x => chip(`Ngày ${x}`, `The ${x}th`, { say: L(`Ngày ${x}`, `the ${x}th`) })) }); }
  if (d.rate == null && !d.rateUnknown) { c.ask = 'rate'; return bot(P('Lãi suất bao nhiêu %/năm? (có trong hợp đồng)', 'What\'s the interest rate, % per year? (it\'s in your contract)'), { chips: [chip('Không nhớ', 'Not sure', { say: L('Không nhớ', 'Not sure') })] }); }
  if (d.rate == null && d.rateUnknown) {
    if (!d.term && !d.termUnknown) { c.ask = 'term'; return bot(P('Không sao! Còn bao nhiêu tháng nữa thì trả xong? Mình sẽ tính lãi suất từ số tiền bạn trả hàng tháng.', 'No problem! How many months are left? I\'ll work out the rate from your monthly payments.'), { chips: [chip('Không biết', 'Don\'t know', { say: L('Không biết', 'Don\'t know') })] }); }
    if (d.term) { d.rate = +Engine.impliedRate(d.balance, d.monthly, d.term).toFixed(1); d.rateDerived = true; d.method = 'reducing'; }
    else d.rate = null;   // unknown: saved as unknown and flagged for confirmation, never guessed
  }
  UI.ctx = null;
  const months = d.term || Engine.estMonths({ balance: d.balance, monthly: d.monthly, rate: d.rate, method: d.method || 'reducing', principal: d.principal || d.balance });
  const endDate = isFinite(months) ? dateIn(ymKey(addMonths(todayISO(), months)), d.payDay) : null;
  const draft = { provider: d.provider, kind: d.kind || 'bank', principal: d.principal || d.balance, balance: d.balance, monthly: d.monthly, payDay: d.payDay, rate: d.rate, method: d.method || null, prepayFee: d.prepayFee ?? null, endDate, endEstimated: !d.term, rateDerived: !!d.rateDerived, monthlyDerived: !!d.monthlyDerived, source: d.source || 'chat' };
  if (d.monthly < Engine.interestOn({ ...draft, method: draft.method || 'reducing' }, d.balance)) {
    return bot(P('Ồ, số tiền trả hàng tháng thấp hơn tiền lãi – như vậy khoản nợ sẽ tăng lên. Bạn kiểm tra lại số liệu giúp mình nhé.', 'Hmm, the monthly payment is lower than the interest – the debt would grow. Could you double-check the numbers?'), { kind: 'confirm', data: { type: 'loan', draft, status: 'open' } });
  }
  bot(P('Mình đã đọc được thông tin khoản vay. Bạn kiểm tra lại nhé – mình chỉ lưu khi bạn xác nhận:', 'Here are the loan details I found. Please check – I only save after you confirm:'), { kind: 'confirm', data: { type: 'loan', draft, status: 'open' } });
}

/* ---------- planner flow ---------- */
function startPlan(prefill = {}) {
  if (!Engine.active(S.loans).length) return bot(P('Bạn chưa có khoản vay nào trong Ví vay. Thêm một khoản trước để mình tư vấn nhé.', 'You don\'t have any loans in your wallet yet. Add one first so I can advise you.'), { chips: [chip('Thêm khoản vay', 'Add a loan', { act: 'starter', s: 'loan' })] });
  const d = Object.assign({}, S.finance || {}, prefill);
  UI.ctx = { mode: 'plan', draft: d, ask: null, intro: !S.finance };
  if (!S.finance) {
    const mand = Engine.mandatory(S.loans);
    bot(P(`Mình sẽ hỏi nhanh vài câu, từng câu một. Mình đã biết bạn có ${Engine.active(S.loans).length} khoản vay, phải trả khoảng ${vshort(mand)}/tháng – không cần nhập lại.`, `A few quick questions, one at a time. I already know you have ${Engine.active(S.loans).length} loans with about ${vshort(mand)}/month in required payments – no need to re-enter them.`));
  }
  continuePlan();
}
function askPlan() {
  const c = UI.ctx, d = c.draft;
  const amtChips = arr => arr.map(v => chip(vshort(v), vshort(v), { say: vshort(v) }));
  if (d.income == null) { c.ask = 'income'; return bot(P('Mỗi tháng bạn thực nhận khoảng bao nhiêu (sau thuế)?', 'Roughly how much do you take home each month (after tax)?'), { chips: amtChips([15e6, 20e6, 28e6, 40e6]) }); }
  if (d.expenses == null) { c.ask = 'expenses'; return bot(P('Chi tiêu thiết yếu mỗi tháng (ăn, ở, đi lại, con cái…) khoảng bao nhiêu? Không tính tiền trả nợ.', 'Essential living costs each month (food, housing, transport, kids…)? Don\'t include debt payments.'), { chips: amtChips([8e6, 10e6, 12e6, 15e6]) }); }
  if (d.savings == null) { c.ask = 'savings'; return bot(P('Bạn đang có bao nhiêu tiền tiết kiệm có thể dùng ngay?', 'How much savings can you access right now?'), { chips: amtChips([0, 10e6, 25e6, 40e6]).map((x, i) => i === 0 ? chip('Chưa có', 'None yet', { say: '0' }) : x) }); }
  if (d.reserveMonths == null) { c.ask = 'reserveMonths'; return bot(P('Bạn muốn luôn giữ tiền dự phòng đủ sống mấy tháng?', 'How many months of living costs do you always want to keep for emergencies?'), { chips: [1, 3, 6].map(m => chip(`${m} tháng`, `${m} month${m > 1 ? 's' : ''}`, { say: L(`${m} tháng`, `${m} months`) })) }); }
  if (!d.priority) { c.ask = 'priority'; return bot(P('Điều gì quan trọng nhất với bạn lúc này?', 'What matters most to you right now?'), { chips: [chip('💰 Tiết kiệm tiền lãi', '💰 Pay less interest', { say: L('Tiết kiệm tiền lãi', 'Pay less interest') }), chip('🏁 Hết nợ nhanh hơn', '🏁 Pay off debt faster', { say: L('Hết nợ nhanh hơn', 'Pay off faster') }), chip('☂️ An tâm tài chính', '☂️ Stay financially safe', { say: L('An tâm tài chính', 'Stay safe') })] }); }
}
function continuePlan() {
  const d = UI.ctx.draft;
  if (d.income == null || d.expenses == null || d.savings == null || d.reserveMonths == null || !d.priority) return askPlan();
  UI.ctx = null;
  S.finance = { income: d.income, expenses: d.expenses, savings: d.savings, reserveMonths: d.reserveMonths, priority: d.priority, goal: d.goal || '' };
  UI.priority = d.priority;
  afterChange();
  showPlanCard();
}
function showPlanCard() {
  const p = currentPlan();
  if (p.status === 'shortfall') {
    return bot(P(`Mình thấy mỗi tháng thu nhập chưa đủ cho chi tiêu thiết yếu và tiền trả nợ bắt buộc – thiếu khoảng ${vnd(p.shortfall)}. Đừng lo, nhiều người cũng gặp tình huống này. Lúc này bạn KHÔNG nên trả thêm nợ. Hãy ưu tiên các khoản bắt buộc, cân nhắc giảm chi tiêu, và liên hệ sớm với bên cho vay để hỏi về giãn nợ. Mình sẽ đi cùng bạn từng bước. 💛`, `Your monthly income doesn't yet cover essential costs plus required repayments – you're short about ${vnd(p.shortfall)}. You're not alone in this. Right now you should NOT make extra repayments. Prioritise the required payments, look at trimming costs, and contact your lenders early about a payment plan. I'll go through it with you step by step. 💛`), { mood: 'worried', chips: [chip('Xem chi tiết', 'See details', { act: 'push', screen: 'planner' }), sayChip('Nợ xấu là gì?', 'What is bad debt?')] });
  }
  bot(P('Đây là gợi ý của mình:', 'Here\'s my suggestion:'), { kind: 'plan', chips: [chip('Xem kế hoạch', 'Open plan', { act: 'push', screen: 'planner' }), sayChip('Vì sao?', 'Why?'), sayChip('Nếu tôi mất việc thì sao?', 'What if I lose my job?')] });
}

function recSentence(p) {
  const r = p.rec; if (!r) return '';
  if (!r.firstLoan) return L(`Shelly khuyên giữ ${vnd(r.keep)} cho khẩn cấp và chỉ trả đúng lịch tháng này.`, `Shelly recommends keeping ${vnd(r.keep)} for emergencies and paying only scheduled amounts this month.`);
  return L(`Shelly khuyên giữ ${vnd(r.keep)} cho khẩn cấp và trả thêm ${vnd(r.extraTotal)} vào ${r.firstLoan.provider}${r.allocs.length > 1 ? ' (và các khoản khác)' : ''} tháng này.`,
    `Shelly recommends keeping ${vnd(r.keep)} for emergencies and paying an extra ${vnd(r.extraTotal)} towards ${r.firstLoan.provider}${r.allocs.length > 1 ? ' (and others)' : ''} this month.`);
}

function explainWhy() {
  const p = currentPlan();
  if (!p || !p.rec) return startPlan();
  const r = p.rec, base = p.runs.baseline, s = p.runs[r.key];
  const loan = r.firstLoan;
  const why = loan ? L(
    `${loan.provider} đang có chi phí khoảng ${pct(Engine.effRate(loan))}/năm trên số tiền còn nợ${loan.prepayFee ? `, phí trả trước ${pct(loan.prepayFee, 0)}` : ''}. Mình đã so sánh 6 cách trả trong ${p.horizon} tháng: cách “${tx(Engine.NAMES[r.key])}” tốn ${vnd(s.cost)} tiền lãi và phí, so với ${vnd(base.cost)} nếu chỉ trả theo lịch – tiết kiệm khoảng ${vnd(r.interestSaved)}. Tiền dự phòng vẫn giữ ít nhất ${vnd(Math.min(p.reserveKeep, S.finance.savings))}.`,
    `${loan.provider} currently costs about ${pct(Engine.effRate(loan))} a year on what you still owe${loan.prepayFee ? `, with a ${pct(loan.prepayFee, 0)} early repayment fee` : ''}. I compared 6 ways to repay over ${p.horizon} months: “${tx(Engine.NAMES[r.key])}” costs ${vnd(s.cost)} in interest and fees vs ${vnd(base.cost)} on your current schedule – saving about ${vnd(r.interestSaved)}. Your emergency savings stay at least ${vnd(Math.min(p.reserveKeep, S.finance.savings))}.`)
    : L('Tiền dự phòng của bạn đang thấp hơn mức an toàn, nên mình ưu tiên để dành trước khi trả thêm.', 'Your emergency savings are below the safe level, so I prioritise saving before paying extra.');
  bot(why + ' ' + L('Đây là phương án tốt nhất trong 6 cách mình so sánh, không phải tối ưu tuyệt đối.', 'This is the best of the 6 strategies I compared – not a guaranteed global optimum.'), { chips: [chip('So sánh các cách', 'Compare strategies', { act: 'push', screen: 'planner', why: 1 }), sayChip('Nếu thu nhập giảm 30%?', 'What if my income drops 30%?')] });
}

function chatStress(text) {
  if (!S.finance) { bot(P('Để thử tình huống, mình cần biết thu nhập và tiền tiết kiệm của bạn trước.', 'To test a scenario I first need your income and savings.')); return startPlan(); }
  const n = NLP.norm(text);
  const sc = { incomeDrop: 0, rateUp: 0, oneOff: 0, extraMonthly: 0 };
  if (/that nghiep|mat viec|lose my job|lost my job|unemploy|nghi viec/.test(n)) sc.incomeDrop = 100;
  const pm = n.match(/(\d+)\s*%/);
  if (/lai (suat )?tang|rates? (rise|go up|increase)/.test(n)) sc.rateUp = pm ? +pm[1] : 2;
  else if (pm) sc.incomeDrop = +pm[1];
  if (!sc.incomeDrop && !sc.rateUp) sc.incomeDrop = 30;
  const st = Engine.stress(S.loans, S.finance, sc);
  const label = sc.rateUp ? L(`lãi suất tăng ${sc.rateUp}%`, `rates rise ${sc.rateUp}%`) : sc.incomeDrop >= 100 ? L('bạn mất việc', 'you lose your job') : L(`thu nhập giảm ${sc.incomeDrop}%`, `your income drops ${sc.incomeDrop}%`);
  const msg = st.binding
    ? L(`Nếu ${label}, mỗi tháng bạn thiếu khoảng ${vnd(st.deficit)}. Tiền dự phòng của bạn có thể đủ dùng trong khoảng ${num1(st.survival)} tháng theo giả định hiện tại. (Mình không tính tiền bạn bè nợ bạn vì chưa chắc chắn.)`, `If ${label}, you'd be short about ${vnd(st.deficit)} a month. Your savings could last about ${num1(st.survival)} months under current assumptions. (I don't count money friends owe you, since it isn't guaranteed.)`)
    : L(`Nếu ${label}, thu nhập vẫn đủ chi tiêu và trả nợ (dư ${vnd(-st.deficit)}/tháng). Tiền dự phòng không bị ảnh hưởng.`, `If ${label}, your income still covers costs and repayments (${vnd(-st.deficit)}/month left). Your savings aren't touched.`);
  bot(msg, { mood: st.binding && st.survival < S.finance.reserveMonths ? 'worried' : 'think', chips: [chip('Mở công cụ thử cú sốc', 'Open stress test', { act: 'openStress', incomeDrop: sc.incomeDrop, rateUp: sc.rateUp })] });
}

function summary() {
  if (DemoData.hasDemo()) setTimeout(() => bot(P('Lưu ý: số liệu trên gồm cả dữ liệu mẫu hư cấu.', 'Note: these figures include fictional demo data.')), 0);
  const inc = incomingItems(), out = outgoingItems();
  const loans = totalLoanBalance(), infOut = Debts.informalOwed(), flex = sum(Debts.flexibleInformal().map(Debts.outstanding));
  const next = out[0];
  bot(L(`Người khác nợ bạn ${vnd(sum(inc.map(i => i.amount)))} (${inc.length} khoản). Bạn còn phải trả ${vnd(totalOwed())}: vay ${vnd(loans)}, bạn bè, gia đình & nhóm ${vnd(totalOwed() - loans)}${flex ? ` (trong đó ${vnd(flex)} không có hạn cố định)` : ''}.${next ? ` Khoản gần nhất: ${next.name} ${vnd(next.amount)} – ${relDate(next.due).toLowerCase()}.` : ''}`,
    `Others owe you ${vnd(sum(inc.map(i => i.amount)))} (${inc.length} items). You still need to pay ${vnd(totalOwed())}: loans ${vnd(loans)}, friends, family & groups ${vnd(totalOwed() - loans)}${flex ? ` (${vnd(flex)} of it has no fixed deadline)` : ''}.${next ? ` Next up: ${next.name} ${vnd(next.amount)} – ${relDate(next.due).toLowerCase()}.` : ''}`),
    { note: DemoData.hasDemo() ? P('Số liệu này gồm cả dữ liệu mẫu hư cấu.', 'These figures include fictional demo data.') : null, chips: [chip('Tiền sắp nhận', 'Money coming in', { act: 'openAgg', tab: 'in' }), chip('Khoản vay', 'Loans', { act: 'openAgg', tab: 'out' })] });
}

/* ---------- confirm / edit / undo ---------- */
function confirmDraft(msgId) {
  const m = S.chat.find(x => x.id === msgId); if (!m || m.data.status !== 'open') return;
  const d = m.data.draft;
  let savedId, link;
  if (m.data.type === 'forgive' || m.data.type === 'repay') {
    const r = findInf(d.id); if (!r || Debts.isClosed(r)) { m.data.status = 'cancelled'; refreshChat(); return bot(P('Khoản này đã đóng rồi.', 'That debt is already closed.')); }
    m.data.status = 'saved';
    if (m.data.type === 'forgive') { forgive(r); return bot(P(`Đã đánh dấu đã xoá nợ ✓ Khoản này không còn tính vào số dư.`, `Marked as forgiven ✓ It no longer counts in your balances.`), { chips: [chip('Mở Ví vay', 'Open Loans', { act: 'go', tab: 'wallet' })] }); }
    addRepayment(r, d.amount, todayISO(), 'Shelly'); afterChange();
    return bot(Debts.isClosed(r) ? P(`Đã trả đủ 🎉 Khoản với ${r.person} đã xong.`, `All settled 🎉 Nothing left with ${r.person}.`) : P(`Đã ghi ✓ Còn lại ${vnd(Debts.outstanding(r))}.`, `Recorded ✓ ${vnd(Debts.outstanding(r))} left.`));
  }
  if (m.data.type === 'informal') {
    const r = { id: uid('inf'), type: 'informal', dir: d.dir, person: d.person, amount: d.amount, desc: d.desc, arrangement: d.arrangement || (d.due ? 'fixed' : 'none'), due: d.due, repayments: [], status: 'pending', created: todayISO(), source: d.source || 'chat' };
    S.informal.push(r); savedId = r.id; S.undo = { type: 'informal', id: r.id };
    link = d.dir === 'in' ? 'in' : 'out';
  } else {
    const l = { id: uid('ln'), provider: d.provider, kind: d.kind, label: kindLabel(d.kind), principal: d.principal, balance: d.balance, rate: d.rate, method: d.method || 'reducing', methodUnknown: !d.method, monthly: d.monthly, payDay: d.payDay, prepayFee: d.prepayFee ?? 0, prepayUnknown: d.prepayFee == null, endDate: d.endDate, endEstimated: d.endEstimated, rateDerived: d.rateDerived, startDate: todayISO(), paidCycles: [], source: d.source, notes: '' };
    S.loans.push(l); savedId = l.id; S.undo = { type: 'loan', id: l.id };
  }
  m.data.status = 'saved'; m.data.savedId = savedId;
  afterChange();
  if (m.data.type === 'informal') {
    const tot = sum(incomingItems().map(i => i.amount));
    bot(d.dir === 'in'
      ? P(`Đã lưu ✓ ${d.person} nợ bạn ${vnd(d.amount)}. Tổng tiền sắp nhận giờ là ${vnd(tot)}. Mình sẽ nhắc nhẹ ${d.person} khi đến hạn.`, `Saved ✓ ${d.person} owes you ${vnd(d.amount)}. Money coming in is now ${vnd(tot)}. I'll gently remind ${d.person} when it's due.`)
      : P(`Đã lưu ✓ Bạn nợ ${d.person} ${vnd(d.amount)}. Mình sẽ nhắc bạn trước hạn.`, `Saved ✓ You owe ${d.person} ${vnd(d.amount)}. I'll remind you before it's due.`),
      { mood: 'wink', chips: [chip(d.dir === 'in' ? 'Xem tiền sắp nhận' : 'Xem khoản phải trả', d.dir === 'in' ? 'View money coming in' : 'View payments', { act: 'openAgg', tab: link }), chip('Gửi link xác nhận', 'Send confirm link', { act: 'shareConfirm', id: savedId }), chip('Hoàn tác', 'Undo', { act: 'undo' })] });
  } else {
    const l = findLoan(savedId);
    bot(P(`Đã thêm khoản vay ${l.provider} vào Ví vay ✓ Mình sẽ nhắc bạn trước ngày ${l.payDay} hàng tháng.`, `${l.provider} loan added to your Smart Loan Wallet ✓ I'll remind you before the ${l.payDay}th each month.`),
      { mood: 'celebrate', chips: [chip('Mở Ví vay', 'Open wallet', { act: 'go', tab: 'wallet' }), chip('Tư vấn trả nợ', 'Repayment advice', { act: 'starter', s: 'plan' }), chip('Hoàn tác', 'Undo', { act: 'undo' })] });
  }
  toast(L('Đã lưu', 'Saved'), () => doUndo(false));
}
function kindLabel(k) { return { card: P('Thẻ tín dụng', 'Credit card'), consumer: P('Vay tiêu dùng', 'Consumer loan'), bnpl: P('Trả góp', 'Instalment plan'), bank: P('Vay ngân hàng', 'Bank loan') }[k] || P('Khoản vay', 'Loan'); }
function cancelDraft(msgId) {
  const m = S.chat.find(x => x.id === msgId); if (!m) return;
  m.data.status = 'cancelled'; save(); refreshChat();
  think(() => bot(P('Đã huỷ, không lưu gì cả.', 'Cancelled – nothing saved.')), 250);
}
function doUndo(fromChat) {
  const u = S.undo;
  if (!u) return fromChat ? bot(P('Không có gì để hoàn tác.', 'Nothing to undo.')) : null;
  if (u.type === 'informal') S.informal = S.informal.filter(r => r.id !== u.id);
  if (u.type === 'loan') S.loans = S.loans.filter(l => l.id !== u.id);
  const m = S.chat.find(x => x.data && x.data.savedId === u.id); if (m) m.data.status = 'undone';
  S.undo = null;
  afterChange();
  if (fromChat || UI.stack.some(s => s.screen === 'chat')) bot(P('Đã hoàn tác ✓ Bản ghi vừa rồi đã được xoá.', 'Undone ✓ The last record was removed.'));
  else toast(L('Đã hoàn tác', 'Undone'));
}

/* ---------- uploads (simulated extraction) ---------- */
function handleUpload(file) {
  if (!file) return;
  const isImg = /^image\//.test(file.type);
  const finish = src => {
    UI.lastUpload = src;
    pushMsg({ from: 'me', kind: 'image', src, name: file.name });
    think(() => bot(P('Mình nhận được rồi! Đây là loại giấy tờ gì?', 'Got it! What kind of document is this?'), {
      chips: [chip('📄 Hợp đồng / sao kê vay', '📄 Loan contract / statement', { act: 'docType', d: 'loan' }), chip('🧾 Hoá đơn', '🧾 Receipt', { act: 'docType', d: 'receipt' }), chip('📲 Ảnh chuyển khoản', '📲 Transfer screenshot', { act: 'docType', d: 'transfer' })]
    }));
  };
  if (isImg && file.size < 6e6) { const fr = new FileReader(); fr.onload = () => finish(fr.result); fr.readAsDataURL(file); }
  else finish(null);
}
function docType(t) {
  if (isLive()) return docTypeLive(t);
  pushMsg({ from: 'me', kind: 'text', text: { loan: L('Hợp đồng vay', 'Loan contract'), receipt: L('Hoá đơn', 'Receipt'), transfer: L('Ảnh chuyển khoản', 'Transfer screenshot') }[t] });
  UI.typing = true; refreshChat();
  setTimeout(() => {
    UI.typing = false;
    const note = L('🔍 Mô phỏng: bản mẫu dùng kết quả đọc mẫu, chưa phân tích nội dung ảnh thật.', '🔍 Simulated: this prototype uses a sample extraction result and does not analyse the real image.');
    if (t === 'loan') {
      bot(note, { sim: true });
      startLoan({ provider: 'Home Credit', kind: 'consumer', principal: 20000000, balance: 20000000, monthly: 2000000, payDay: 15, rate: 20, method: 'flat', term: 12, prepayFee: 5, providerOk: true }, 'upload');
    } else if (t === 'receipt') {
      bot(note, { sim: true });
      bot(P('Hoá đơn quán lẩu – tổng 480.000 ₫ (6 món). Bạn muốn ghi thế nào?', 'Hotpot restaurant receipt – total ₫480,000 (6 items). How should I record it?'), {
        chips: [...S.groups.map(g => ({ t: P(`Chia trong ${g.name}`, `Split in ${g.name}`), act: 'groupAdd', gid: g.id, amount: 480000, desc: L('Lẩu (hoá đơn)', 'Hotpot (receipt)') })), chip('Một người nợ tôi', 'One person owes me', { act: 'receiptOne' })]
      });
    } else {
      bot(note, { sim: true });
      startInformal({ dir: 'in', amount: 500000, person: 'Huy', desc: P('Chuyển khoản cho mượn', 'Lent by bank transfer'), source: 'upload' });
    }
    refreshChat();
  }, 1100);
}

/* ---------- voice (Web Speech API where supported) ---------- */
function startVoice(onText) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast(L('Trình duyệt này chưa hỗ trợ nhập giọng nói', 'Voice input isn\'t supported in this browser'));
  try {
    const r = new SR(); r.lang = S.lang === 'en' ? 'en-US' : 'vi-VN'; r.interimResults = false;
    r.onresult = e => onText(e.results[0][0].transcript);
    r.onerror = () => toast(L('Không nghe rõ, thử lại nhé', 'Didn\'t catch that, try again'));
    r.onend = () => $$('.mic-on').forEach(x => x.classList.remove('mic-on'));
    r.start(); $$('[data-act="voice"]').forEach(x => x.classList.add('mic-on'));
    toast(L('Đang nghe… 🎙️', 'Listening… 🎙️'));
  } catch (e) { toast(L('Không bật được micro', 'Couldn\'t start the microphone')); }
}

/* ---------- real document reading (signed-in, Gemini) ---------- */
function docTypeLive(t) {
  const src = UI.lastUpload;
  pushMsg({ from: 'me', kind: 'text', text: { loan: L('Hợp đồng vay', 'Loan contract'), receipt: L('Hoá đơn', 'Receipt'), transfer: L('Ảnh chuyển khoản', 'Transfer screenshot') }[t] });
  if (!src) return bot(P('Mình chỉ đọc được ảnh (JPG, PNG) dưới 6 MB. Bạn chụp lại hoặc kể cho mình các thông tin chính nhé.', 'I can only read images (JPG, PNG) under 6 MB. Take a photo or just tell me the key details.'));
  if (!S.prefs.aiDocs) return aiConsentSheet(() => readDoc(t, src));
  readDoc(t, src);
}
async function readDoc(t, src) {
  UI.typing = true; refreshChat();
  let r = null, err = null;
  try { r = await Cloud.aiExtract(t, src); } catch (e) { err = e; }
  UI.typing = false; refreshChat();
  if (err) return bot(err.code === 'daily_limit'
    ? P('Hôm nay Shelly đã dùng hết lượt đọc ảnh. Bạn kể cho mình các thông tin chính nhé.', 'Shelly has used up today\'s image reading. Just tell me the key details.')
    : P('Mình chưa đọc được ảnh này. Bạn kể cho mình các thông tin chính nhé.', 'I couldn\'t read this image. Just tell me the key details.'));
  const note = P('🔍 Shelly đã đọc ảnh. Bạn kiểm tra kỹ các con số trước khi lưu nhé.', '🔍 Shelly read the image. Please check the numbers before saving.');
  if (t === 'loan') {
    const l = dropNulls(r.loan);
    if (!l.balance && !l.principal && !l.monthly) return bot(P('Mình không thấy thông tin khoản vay trong ảnh này.', 'I couldn\'t find loan details in this image.'));
    bot(note);
    return startLoan(Object.assign(l, { balance: l.balance || l.principal, providerOk: !!l.provider }), 'upload');
  }
  if (t === 'receipt') {
    const rc = r.receipt;
    if (!rc?.total) return bot(P('Mình không thấy tổng tiền trong hoá đơn này.', 'I couldn\'t find a total on this receipt.'));
    const desc = rc.merchant || L('Hoá đơn', 'Receipt');
    bot(note);
    return bot(P(`${desc} – tổng ${vnd(rc.total)}. Bạn muốn ghi thế nào?`, `${desc} – total ${vnd(rc.total)}. How should I record it?`), {
      chips: [...S.groups.map(g => ({ t: P(`Chia trong ${g.name}`, `Split in ${g.name}`), act: 'groupAdd', gid: g.id, amount: rc.total, desc })), chip('Một người nợ tôi', 'One person owes me', { act: 'receiptOne', amount: rc.total, desc })]
    });
  }
  const tr = r.transfer;
  if (!tr?.amount) return bot(P('Mình không thấy số tiền trong ảnh chuyển khoản này.', 'I couldn\'t find an amount in this transfer screenshot.'));
  bot(note);
  const desc = tr.note || L('Chuyển khoản', 'Bank transfer');
  startInformal(dropNulls({ dir: tr.direction === 'received' ? 'out' : 'in', amount: tr.amount, person: tr.counterpart, desc: P(desc, desc), source: 'upload' }));
}
/** Group expense: scan a receipt to fill in the description and total. */
function scanExpenseReceipt(file) {
  if (!/^image\//.test(file.type) || file.size > 6e6) return toast(L('Chọn ảnh dưới 6 MB', 'Pick an image under 6 MB'));
  const fr = new FileReader();
  fr.onload = () => {
    const run = async () => {
      toast(L('Shelly đang đọc hoá đơn…', 'Shelly is reading the receipt…'));
      try {
        const r = await Cloud.aiExtract('receipt', fr.result);
        if (!r.receipt?.total || UI.flow?.type !== 'expense') return toast(L('Không đọc được tổng tiền', 'Couldn\'t read the total'));
        UI.flow.d.desc = r.receipt.merchant || L('Hoá đơn', 'Receipt'); UI.flow.d.total = r.receipt.total; UI.flow.step = 'payer';
        renderExpense(!$('#sheet').classList.contains('open'));
        toast(L(`Đã đọc: ${vnd(r.receipt.total)} – kiểm tra lại nhé`, `Read ${vnd(r.receipt.total)} – please check`));
      } catch (e) { toast(L('Không đọc được hoá đơn', 'Couldn\'t read the receipt')); }
    };
    if (!S.prefs.aiDocs) { const flow = UI.flow; aiConsentSheet(() => { UI.flow = flow; run(); }); } else run();
  };
  fr.readAsDataURL(file);
}

/* ---------- forgiveness and repayments (always via a confirmation card) ---------- */
/** Open informal debts with someone named in the text (relatives match across languages). */
function debtsNamedIn(text) {
  const low = String(text).toLowerCase(), words = low.replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const found = new Map();
  for (let i = 0; i < words.length; i++) for (const w of [words[i], words[i] + ' ' + (words[i + 1] || '')]) for (const r of Debts.findWith(w)) found.set(r.id, r);
  // whole-word match on the person's name, accents included
  for (const r of Debts.open(S.informal)) { const p = String(r.person).toLowerCase(); if (new RegExp(`(^|[^\\p{L}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[^\\p{L}]|$)`, 'u').test(low)) found.set(r.id, r); }
  return [...found.values()];
}
function proposeForgive(text, onlyId) {
  const n = NLP.norm(text);
  const theyForgaveMe = !/(pay me|tra (cho )?(toi|minh|tui|em)|owe me|no toi|no minh|i forgive|i'?ll forgive|minh cho|toi cho)/.test(n);
  let list = onlyId ? [findInf(onlyId)].filter(Boolean) : debtsNamedIn(text);
  if (!onlyId && list.length > 1) list = list.filter(r => r.dir === (theyForgaveMe ? 'out' : 'in')).concat([]);
  if (!list.length) return bot(P('Mình chưa tìm thấy khoản nợ nào với người này. Bạn mở khoản đó trong Ví vay rồi chọn “Cho luôn” nhé.', 'I couldn\'t find an open debt with that person. Open it from Loans and choose “forgave it”.'), { chips: quickChips() });
  if (list.length > 1) return bot(P('Bạn muốn nói khoản nào?', 'Which debt do you mean?'), { chips: list.map(r => ({ t: P(`${r.person} · ${vshort(Debts.outstanding(r))}`, `${r.person} · ${vshort(Debts.outstanding(r))}`), act: 'proposeForgive', id: r.id })) });
  const r = list[0];
  bot(r.dir === 'out' ? P(`Tuyệt! Mình đánh dấu khoản ${vnd(Debts.outstanding(r))} nợ ${r.person} là đã được cho luôn nhé? Mình chỉ đổi khi bạn xác nhận.`, `That's kind of ${r.person}! Shall I mark the ${vnd(Debts.outstanding(r))} you owe as forgiven? I'll only change it once you confirm.`)
    : P(`Bạn muốn cho ${r.person} luôn khoản ${vnd(Debts.outstanding(r))}?`, `Do you want to forgive the ${vnd(Debts.outstanding(r))} ${r.person} owes you?`),
    { kind: 'confirm', data: { type: 'forgive', draft: { id: r.id, person: r.person, dir: r.dir, amount: Debts.outstanding(r), desc: r.desc }, status: 'open' } });
}
function proposeRepay(text) {
  const a = NLP.amount(text), list = debtsNamedIn(text);
  if (!a || list.length !== 1) return false;
  const r = list[0], left = Debts.outstanding(r), amt = Math.min(a, left);
  bot(P(`Ghi nhận ${r.dir === 'in' ? `${r.person} đã trả bạn` : `bạn đã trả ${r.person}`} ${vnd(amt)}?`, `Record that ${r.dir === 'in' ? `${r.person} paid you` : `you paid ${r.person}`} ${vnd(amt)}?`),
    { kind: 'confirm', data: { type: 'repay', draft: { id: r.id, person: r.person, dir: r.dir, amount: amt, before: left, after: left - amt }, status: 'open' } });
  return true;
}
