'use strict';
/* =========================================================
   Goldshell – rule-based language understanding (simulated AI)
   Vietnamese + English. Extracts only what the user actually said;
   anything missing is asked for, never invented.
   ========================================================= */
const NLP = (() => {
  const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

  /* ---------- amounts ---------- */
  const UNIT = { k: 1e3, nghin: 1e3, ngan: 1e3, ng: 1e3, tr: 1e6, trieu: 1e6, cu: 1e6, m: 1e6, mil: 1e6, million: 1e6, millions: 1e6, ty: 1e9, ti: 1e9, b: 1e9, bn: 1e9, billion: 1e9, d: 1, vnd: 1, dong: 1 };
  function toNumber(raw) {
    // "1.500.000" / "1,500,000" thousand separators vs "1.5" / "1,5" decimals
    if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) return +raw.replace(/[.,]/g, '');
    return +raw.replace(',', '.');
  }
  function amounts(text) {
    const n = norm(text), out = [];
    const re = /(\d+(?:[.,]\d+)*)\s*(trieu|million|millions|billion|nghin|ngan|dong|vnd|mil|tr|cu|ty|ti|bn|ng|k|m|b|d)?(?![a-z])/g;
    let m;
    while ((m = re.exec(n))) {
      const raw = m[1], unit = m[2], start = m.index, end = re.lastIndex;
      const before = n.slice(Math.max(0, start - 9), start), after = n.slice(end, end + 10);
      if (/^\s*%/.test(after)) continue;                                           // rates
      if (!unit && /(ngay|day|on the|vao|thu|mung)\s*$/.test(before)) continue;     // dates
      if (!unit && /^\s*(thang|months?|nam|years?|ky|ngay|days?|tuan|weeks?|st|nd|rd|th|\/|h\b|gio)/.test(after)) continue;
      if (/\/\s*$/.test(before)) continue;
      let v = toNumber(raw);
      if (unit) v *= UNIT[unit];
      else if (v < 1000) v *= 1000;                                                 // "trả 500" ≈ 500k in everyday speech
      if (v < 1000) continue;
      // "1tr5" → 1.5M
      const tail = unit && /tr|trieu|cu|m/.test(unit) ? n.slice(end).match(/^(\d)(?!\d)/) : null;
      if (tail) { v += +tail[1] * 1e5; re.lastIndex = end + 1; }
      out.push({ v: Math.round(v), start, end: re.lastIndex, unit });
    }
    return out;
  }
  const amount = text => amounts(text)[0]?.v || null;

  /* ---------- dates ---------- */
  const WD_VI = { 'chu nhat': 0, cn: 0, 'thu 2': 1, 'thu hai': 1, 'thu 3': 2, 'thu ba': 2, 'thu 4': 3, 'thu tu': 3, 'thu 5': 4, 'thu nam': 4, 'thu 6': 5, 'thu sau': 5, 'thu 7': 6, 'thu bay': 6 };
  const WD_EN = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  function nextWeekday(wd) { const t = todayD(); let k = (wd - t.getDay() + 7) % 7; if (k === 0) k = 7; t.setDate(t.getDate() + k); return iso(t); }
  function due(text, original = text) {
    const n = norm(text), t = todayISO();
    if (/cuoi thang|end of (the )?month|month end/.test(n)) { const e = endOfMonth(t); return e === t ? endOfMonth(addMonths(t, 1)) : e; }
    if (/dau thang( sau)?|early next month|start of next month|beginning of next month/.test(n)) return dateIn(shiftYM(ymKey(t), 1), 5);
    if (/thang sau|thang toi|next month/.test(n)) return addMonths(t, 1);
    if (/tuan sau|tuan toi|next week/.test(n)) return addDays(t, 7);
    if (/cuoi tuan|weekend/.test(n)) return nextWeekday(6);
    if (/ngay mai|tomorrow|\bmai\b/.test(n) && !/\bMai\b/.test(original)) return addDays(t, 1);
    if (/hom nay|today/.test(n)) return t;
    if (/(?:sau|trong|in)\s*(\d+)\s*(ngay|days?)/.test(n)) return addDays(t, +RegExp.$1);
    let m = n.match(/(\d+)\s*(ngay|days?)\s*(nua|toi|later)/); if (m) return addDays(t, +m[1]);
    m = n.match(/\b(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?:\s*[\/\-]\s*(\d{2,4}))?/);
    if (m) { const d = +m[1], mo = +m[2]; let y = m[3] ? +m[3] : todayD().getFullYear(); if (y < 100) y += 2000; let r = `${y}-${pad(mo)}-${pad(d)}`; if (!m[3] && r < t) r = `${y + 1}-${pad(mo)}-${pad(d)}`; if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return r; }
    for (const [k, v] of Object.entries(WD_VI)) if (new RegExp('\\b' + k + '\\b').test(n)) return nextWeekday(v);
    for (const [k, v] of Object.entries(WD_EN)) if (n.includes(k)) return nextWeekday(v);
    m = n.match(/(?:ngay|mung|on the|by the)\s*(\d{1,2})\b/) || n.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/);
    if (m) { const d = +m[1]; if (d >= 1 && d <= 31) { let r = dateIn(ymKey(t), d); if (r < t) r = dateIn(shiftYM(ymKey(t), 1), d); return r; } }
    return null;
  }
  const noDate = text => /khong (co )?(han|hen)|chua (hen|biet)|no (due )?date|whenever|no deadline|bao gio cung duoc|tuy/.test(norm(text));

  /* ---------- loans ---------- */
  const LENDERS = [
    ['home credit', 'Home Credit', 'consumer'], ['fe credit', 'FE Credit', 'consumer'], ['fecredit', 'FE Credit', 'consumer'], ['hd saison', 'HD Saison', 'consumer'], ['mcredit', 'Mcredit', 'consumer'],
    ['shinhan finance', 'Shinhan Finance', 'consumer'], ['lotte finance', 'Lotte Finance', 'consumer'], ['mirae asset', 'Mirae Asset', 'consumer'], ['kredivo', 'Kredivo', 'bnpl'], ['fundiin', 'Fundiin', 'bnpl'], ['home paylater', 'Home PayLater', 'bnpl'],
    ['vpbank', 'VPBank', 'bank'], ['techcombank', 'Techcombank', 'bank'], ['vietcombank', 'Vietcombank', 'bank'], ['vietinbank', 'VietinBank', 'bank'], ['bidv', 'BIDV', 'bank'], ['agribank', 'Agribank', 'bank'],
    ['mb bank', 'MB Bank', 'bank'], ['mbbank', 'MB Bank', 'bank'], ['tpbank', 'TPBank', 'bank'], ['acb', 'ACB', 'bank'], ['sacombank', 'Sacombank', 'bank'], ['vib', 'VIB', 'bank'], ['hdbank', 'HDBank', 'bank'],
    ['ocb', 'OCB', 'bank'], ['shb', 'SHB', 'bank'], ['msb', 'MSB', 'bank'], ['seabank', 'SeABank', 'bank'], ['cake', 'Cake', 'bank'], ['timo', 'Timo', 'bank'], ['saomai', 'SaoMai Bank', 'bank']
  ];
  function lender(text) {
    const n = norm(text);
    for (const [k, name, kind] of LENDERS) if (new RegExp('\\b' + k + '\\b').test(n)) return { name, kind };
    if (/the tin dung|credit card/.test(n)) return { name: L('Thẻ tín dụng', 'Credit card'), kind: 'card', generic: true };
    if (/ngan hang|\bbank\b/.test(n)) return { name: L('Ngân hàng', 'Bank'), kind: 'bank', generic: true };
    return null;
  }
  function rate(text) {
    const n = norm(text);
    const m = n.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:\/|mot|moi|per|a)?\s*(thang|month|mo\b|nam|year|yr|p\.?a)?/);
    if (!m) return null;
    let r = +m[1].replace(',', '.');
    if (m[2] && /thang|month|mo/.test(m[2])) r *= 12;
    return r;
  }
  function method(text) {
    const n = norm(text);
    if (/lai phang|flat/.test(n)) return 'flat';
    if (/du no giam dan|giam dan|reducing|declining|amortiz/.test(n)) return 'reducing';
    return null;
  }
  function term(text) {
    const n = norm(text);
    let m = n.match(/(\d+)\s*(thang|months?|ky)\b/); if (m && !/moi\s*$/.test(n.slice(0, m.index))) return +m[1];
    m = n.match(/(\d+)\s*(nam|years?)\b/); if (m) return +m[1] * 12;
    return null;
  }
  function payDay(text) {
    const n = norm(text);
    const m = n.match(/(?:vao ngay|ngay|on the|day|mung)\s*(\d{1,2})\b/) || n.match(/\b(\d{1,2})(?:st|nd|rd|th)\b/);
    if (m && +m[1] >= 1 && +m[1] <= 31) return +m[1];
    return null;
  }
  function fee(text) {
    const n = norm(text);
    const m = n.match(/(?:phi tra truoc|tra truoc han|early repayment|prepay\w*)[^\d]{0,20}(\d+(?:[.,]\d+)?)\s*%/);
    return m ? +m[1].replace(',', '.') : null;
  }
  const MONTHLY_RE = /(moi thang|hang thang|1 thang|mot thang|\/\s*thang|per month|a month|each month|monthly|\/\s*month|moi ky|gop|installment)/;
  function parseLoan(text) {
    const n = norm(text), am = amounts(text), out = {};
    const len = lender(text); if (len) { out.provider = len.name; out.kind = len.kind; out.genericProvider = !!len.generic; }
    // monthly = amount right after "mỗi tháng (trả)" or right before "/tháng"
    let monthlyIdx = am.findIndex(a => /(moi thang|hang thang|mot thang|1 thang|each month|every month|monthly|per month|a month|moi ky|gop)\s*(phai |can )?(tra|gop|dong|pay|of|la|khoang)?\s*$/.test(n.slice(Math.max(0, a.start - 26), a.start)));
    if (monthlyIdx < 0) monthlyIdx = am.findIndex(a => /^\s*(\/\s*thang|\/\s*month|\/\s*th\b|mot thang|moi thang|hang thang|a month|per month|each month|monthly)/.test(n.slice(a.end, a.end + 14)));
    if (monthlyIdx >= 0) out.monthly = am[monthlyIdx].v;
    const rest = am.filter((_, i) => i !== monthlyIdx);
    if (rest.length) {
      const remainIdx = rest.findIndex(a => /(con|con lai|remaining|left|still owe|du no)\s*$/.test(n.slice(Math.max(0, a.start - 14), a.start)));
      if (remainIdx >= 0) { out.balance = rest[remainIdx].v; const o = rest.filter((_, i) => i !== remainIdx); if (o.length) out.principal = Math.max(...o.map(a => a.v)); }
      else { out.principal = Math.max(...rest.map(a => a.v)); out.balance = out.principal; }
    }
    const r = rate(text); if (r != null) out.rate = r;
    const me = method(text); if (me) out.method = me;
    const tm = term(text); if (tm) out.term = tm;
    const pd = payDay(text); if (pd) out.payDay = pd;
    const f = fee(text); if (f != null) out.prepayFee = f;
    // an explicit "credit card" beats the lender's default type (TPBank is a bank, but this debt is a card)
    if (/the tin dung|credit card/.test(n)) out.kind = 'card';
    if (!out.kind && /tra gop|installment|paylater/.test(n)) out.kind = 'bnpl';
    return out;
  }

  /* ---------- informal debts ---------- */
  const PRON_O = new Set(['t', 'tôi', 'tui', 'mình', 'tao', 'tớ', 'ta', 'em', 'anh', 'chị', 'me', 'i', 'myself']);
  const KIN = new Set(['anh', 'chi', 'em', 'co', 'chu', 'bac', 'di', 'ong', 'ba', 'thay', 'cau', 'mo']);
  const STOP_O = new Set(['hôm', 'nay', 'qua', 'cuối', 'đầu', 'tháng', 'tuần', 'sau', 'cà', 'phê', 'cafe', 'coffee', 'tiền', 'ăn', 'trưa', 'tối', 'sáng', 'cơm', 'trà', 'sữa', 'mượn', 'vay', 'nợ', 'mua', 'cho', 'từ', 'vé', 'xem', 'phim', 'grab', 'taxi', 'bánh', 'quà', 'bia', 'và', 'rồi', 'đã', 'là', 'thì', 'sẽ', 'nhé', 'nha', 'ơi', 'ngày', 'trả', 'hộ', 'giúp', 'dùm', 'tạm', 'bạn', 'với', 'cùng', 'điện', 'nước', 'lẩu', 'k', 'tr', 'triệu', 'nghìn', 'ngàn', 'today', 'tomorrow', 'yesterday', 'the', 'for', 'from', 'my', 'lunch', 'dinner', 'breakfast', 'movie', 'tickets', 'ticket', 'gift', 'rent', 'with', 'and', 'paid', 'pay', 'bought', 'lent', 'lend', 'borrowed', 'owes', 'owe', 'to', 'by', 'end', 'next', 'week', 'month', 'of', 'a', 'some', 'back', 'milk', 'tea', 'snacks', 'it', 'him', 'her', 'them', 'on', 'at', 'bill', 'ride', 'beer', 'drinks', 'cake']);
  function tokens(text) {
    const res = [], re = /[\p{L}\p{M}]+/gu; let m;
    while ((m = re.exec(text))) res.push({ o: m[0], n: norm(m[0]), i: m.index });
    return res;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const isCap = t => !!t && /^\p{Lu}/u.test(t.o);
  const isPron = t => !!t && PRON_O.has(t.o.toLowerCase());
  const isStop = t => STOP_O.has(t.o.toLowerCase()) || STOP_O.has(t.n);
  function nameAt(tk, i) {
    const t = tk[i]; if (!t) return null;
    if (KIN.has(t.n) && isCap(tk[i + 1]) && !isStop(tk[i + 1])) return cap(t.o) + ' ' + tk[i + 1].o;
    if (isPron(t)) return null;
    if (isCap(t) && i > 0 && !STOP_O.has(t.o.toLowerCase())) return t.o;       // "An", "Mai" mid-sentence are names
    if (isStop(t)) return null;
    if (t.o.length >= 2) return cap(t.o);
    return null;
  }
  function parseInformal(text) {
    const n = norm(text), tk = tokens(text), out = {};
    const a = amount(text); if (a) out.amount = a;
    const idx = w => tk.findIndex(t => t.n === w);
    const after = (w, from = 0) => { for (let i = from; i < tk.length; i++) if (tk[i].n === w) return i; return -1; };
    let dir = null, person = null;

    // English patterns
    if (/\b(?:owes me|owe me)\b/i.test(text)) { dir = 'in'; const i = tk.findIndex(t => t.n === 'owes' || t.n === 'owe'); person = nameAt(tk, i - 1); }
    else if (/\bi owe\b/i.test(text)) { dir = 'out'; person = nameAt(tk, idx('owe') + 1); }
    else if (/\b(borrowed|borrow)\b.*\bfrom\b/i.test(text)) { dir = 'out'; person = nameAt(tk, after('from') + 1); }
    else if (/\b(lent me|paid for me|covered me|treated me|bought me|paid my)\b/i.test(text)) { dir = 'out'; person = nameAt(tk, 0) || nameAt(tk, 1); }
    else if (/\b(lent|lend|loaned)\b/i.test(text)) { dir = 'in'; const i = tk.findIndex(t => ['lent', 'lend', 'loaned'].includes(t.n)); person = nameAt(tk, i + 1) || nameAt(tk, after('to', i) + 1); }
    else if (/\b(bought|paid|covered|got|treated)\b.*\bfor\b/i.test(text)) {
      const fi = after('for');
      if (isPron(tk[fi + 1])) { dir = 'out'; person = nameAt(tk, 0); } else { dir = 'in'; person = nameAt(tk, fi + 1); }
    }

    // Vietnamese patterns
    if (!dir) {
      const ci = after('cho');
      const vi = tk.findIndex(t => ['no', 'muon', 'vay'].includes(t.n));
      if (ci >= 0) {
        const nx = tk[ci + 1];
        if (isPron(nx) && !(KIN.has(nx.n) && isCap(tk[ci + 2]))) {
          // "Linh mua cho t ly cà phê" → you owe Linh
          dir = 'out'; person = nameAt(tk, 0) || nameAt(tk, 1);
        } else {
          // "mua cà phê cho Linh", "cho Linh mượn 200k" → Linh owes you
          dir = 'in'; person = nameAt(tk, ci + 1);
        }
      } else if (vi >= 0) {
        const nx = tk[vi + 1];
        if (isPron(nx) && !(KIN.has(nx.n) && isCap(tk[vi + 2]))) { dir = 'in'; person = nameAt(tk, vi - 1) || nameAt(tk, vi - 2); }   // "Linh nợ t 50k"
        else {
          dir = 'out'; person = nameAt(tk, vi + 1);                                                                                    // "t mượn Nam 500k"
          if (!person && vi > 0 && !isPron(tk[vi - 1])) { const s = nameAt(tk, vi - 1); if (s) { dir = 'in'; person = s; } }           // "Nam mượn 500k"
        }
      } else if (/(tra ho|tra giup|tra dum|tra gium|bao|khao)\s+(t|toi|tui|minh|em)\b/.test(n)) {
        dir = 'out'; person = nameAt(tk, 0);
      }
    }
    // fallback: any capitalised word that isn't the first token or a stopword
    if (!person) for (let i = 1; i < tk.length; i++) if (isCap(tk[i]) && !STOP_O.has(tk[i].o.toLowerCase()) && !isPron(tk[i])) { person = tk[i].o; break; }
    if (dir) out.dir = dir;
    if (person) out.person = person;
    out.desc = describe(text);
    const d = due(text); if (d) out.due = d; else if (noDate(text)) out.due = null, out.noDue = true;
    return out;
  }

  const DESC = [
    [/ca phe|cafe|coffee|cf\b/, P('Cà phê', 'Coffee')], [/tra sua|milk tea|boba/, P('Trà sữa', 'Milk tea')], [/an trua|lunch|com trua/, P('Ăn trưa', 'Lunch')],
    [/an toi|dinner|com toi/, P('Ăn tối', 'Dinner')], [/an sang|breakfast|banh mi|pho\b/, P('Ăn sáng', 'Breakfast')], [/\bve\b|phim|movie|cinema|concert/, P('Vé xem phim', 'Tickets')],
    [/grab|taxi|xe om|\bbe\b|uber/, P('Đi lại', 'Ride')], [/dien|nuoc|electric|water bill|internet|wifi/, P('Hoá đơn điện nước', 'Utilities')], [/tien nha|thue nha|\brent\b/, P('Tiền nhà', 'Rent')],
    [/\bqua\b|gift|sinh nhat|birthday/, P('Quà', 'Gift')], [/banh|cake|snack/, P('Bánh', 'Snacks')], [/bia|beer|nhau|drinks/, P('Đi nhậu', 'Drinks')],
    [/hoc phi|tuition|sach|book/, P('Học tập', 'Study')], [/lau|bbq|nuong|hotpot/, P('Lẩu nướng', 'Hotpot & BBQ')], [/sieu thi|di cho|groceries|grocery/, P('Đi chợ', 'Groceries')],
    [/muon|vay|lend|lent|borrow/, P('Tiền mượn', 'Borrowed money')]
  ];
  function describe(text) { const n = norm(text); for (const [re, p] of DESC) if (re.test(n)) return p; return P('Khoản chi chung', 'Shared spending'); }

  /* ---------- planner answers ---------- */
  function finance(text) {
    const n = norm(text), am = amounts(text), out = {};
    for (const a of am) {
      const ctx = n.slice(Math.max(0, a.start - 26), a.start);
      if (/(thu nhap|luong|income|salary|earn|kiem)[^\d]*$/.test(ctx)) out.income = a.v;
      else if (/(chi tieu|chi phi|sinh hoat|expenses?|spend|living)[^\d]*$/.test(ctx)) out.expenses = a.v;
      else if (/(tiet kiem|savings?|du phong|saved|co san|de danh)[^\d]*$/.test(ctx)) out.savings = a.v;
    }
    const m = n.match(/(\d+)\s*(thang|months?)/); if (m) out.reserveMonths = +m[1];
    if (/khong co|chua co|none|nothing|zero|\b0\b/.test(n) && !am.length) out.zero = true;
    return out;
  }

  /* ---------- intent ---------- */
  /* ---------- informal repayment arrangements ---------- */
  const FORGIVE_RE = /(khong can tra|khoi tra|khong phai tra|cho luon|xoa no|tha no|khong lay lai|forgive|forgave|forgiven|(don'?t|do not|doesn'?t|does not|won'?t) (need|have) to pay (\w+ )?back|no need to pay (\w+ )?back|(need|have) to pay (\w+ )?back any ?more|let (\w+ )?off|write (it|that) off|call it even|consider it a gift)/;
  const REPAY_RE = /(paid (me |you |him |her |them )?back|repaid|gave (me )?back|tra lai|tra bot|tra truoc|da tra (cho )?(toi|minh|tui|em)|tra (cho )?(toi|minh|tui|em) (roi|bot|truoc|mot phan))/;
  /** 'affordable' | 'optional' | 'none' | null (a date is handled by due()) */
  function arrangement(text) {
    const n = norm(text);
    if (/khi nao co tien|khi co tien|khi co dieu kien|khi nao (tien )?du|when (i|we|they|he|she) can( afford)?|when affordable|whenever (i|they) can|when (i|they) have (the )?money|co thi tra/.test(n)) return 'affordable';
    if (/khong bat buoc|khong can tra cung duoc|tra hay khong|tuy (ban|minh|em|toi)|optional|no need to pay|don'?t have to pay|if (i|they) want/.test(n)) return 'optional';
    if (/khong (co )?(han|hen)|chua (hen|biet)|no (fixed )?(due )?(date|deadline)|no deadline|bao gio cung duoc|whenever/.test(n)) return 'none';
    return null;
  }
  function intent(text) {
    const n = norm(text);
    if (FORGIVE_RE.test(n)) return 'forgive';
    if (REPAY_RE.test(n) && amount(text)) return 'repay';
    if (/^(undo|hoan tac|huy (ban ghi|khoan) (vua|cuoi))/.test(n) || /\b(undo|hoan tac)\b/.test(n)) return 'undo';
    if (/\b(la gi|what is|what's|whats|giai thich|explain|nghia la|meaning|nghia)\b/.test(n)) return 'explain';
    if (/vi sao|tai sao|\bwhy\b/.test(n)) return 'why';
    if (/that nghiep|mat viec|giam thu nhap|thu nhap giam|lose my job|lost my job|income (drops?|falls?|cut)|stress test|what if|neu .*(giam|mat|tang)|lai (suat )?tang|rates? (rise|go up)/.test(n)) return 'stress';
    if (/thu nhap|income|salary|tu van|nen tra|tra .*truoc|ke hoach|\badvice\b|\badvise\b|which (loan|debt)|pay (off )?first|repayment plan|\bplan\b|toi uu|optimi|so sanh|compare/.test(n)) return 'plan';
    if (/\b(chia|split|nhom|group)\b/.test(n) && !/cho .* (muon|vay)/.test(n)) return 'split';
    if (/(bao nhieu|tong|how much|summary|tom tat|overview|tinh hinh)/.test(n) && !amount(text)) return 'summary';
    if (/^(hi|hello|hey|chao|xin chao|alo|yo)\b/.test(n) && !amount(text)) return 'greet';
    if (/^(cam on|thanks|thank you|thank)/.test(n)) return 'thanks';
    const len = lender(text);
    if (len && !len.generic) return 'loan';
    if (/\b(vay|loan|tra gop|installment|the tin dung|credit card|ngan hang|bank)\b/.test(n) && amount(text) && (len || amount(text) >= 10e6 || MONTHLY_RE.test(n))) return 'loan';
    if (amount(text)) return 'informal';
    return 'unknown';
  }

  const GLOSSARY = [
    [/lai phang|flat/, P('Lãi phẳng: tiền lãi mỗi tháng tính trên số tiền vay BAN ĐẦU, kể cả khi bạn đã trả bớt. Vì vậy lãi phẳng 20%/năm thực tế đắt gần gấp đôi lãi “dư nợ giảm dần” 20%.', 'Flat rate: monthly interest is charged on the ORIGINAL amount borrowed, even after you have repaid part of it. So a 20% flat rate costs almost twice as much as a 20% reducing-balance rate.')],
    [/du no giam dan|reducing|declining/, P('Dư nợ giảm dần: lãi chỉ tính trên số tiền bạn còn phải trả. Trả càng nhiều, lãi càng giảm.', 'Reducing balance: interest is charged only on what you still owe. The more you repay, the less interest you pay.')],
    [/tra truoc|prepay|early repayment/, P('Phí trả trước hạn: khoản phí khi bạn trả sớm hơn lịch, thường 1–5% số tiền trả sớm. Shelly luôn trừ phí này khi so sánh kế hoạch.', 'Early repayment fee: a charge for paying ahead of schedule, usually 1–5% of the amount paid early. Shelly always deducts it when comparing plans.')],
    [/apr|hieu dung|effective|lai thuc/, P('Lãi suất thực tế: chi phí thật của khoản vay mỗi năm, đã tính cách tính lãi. Dùng con số này để so sánh các khoản vay với nhau.', 'Effective rate: the true yearly cost of a loan, after accounting for how interest is calculated. Use it to compare loans fairly.')],
    [/no xau|cic|bad debt|credit score/, P('Nợ xấu: khoản trả trễ trên 90 ngày bị ghi vào hệ thống tín dụng (CIC), làm khó vay sau này. Nếu khó khăn, hãy liên hệ bên cho vay sớm để xin giãn nợ.', 'Bad debt: payments more than 90 days late are reported to the credit bureau (CIC) and make future borrowing harder. If you are struggling, contact your lender early to ask for a payment plan.')],
    [/du phong|emergency|thanh khoan|liquidity/, P('Tiền dự phòng: số tiền để dành cho việc bất ngờ (mất việc, ốm đau). Shelly khuyên giữ đủ sống ít nhất 3 tháng trước khi trả thêm nợ.', 'Emergency savings: money set aside for surprises (job loss, illness). Shelly suggests keeping at least 3 months before paying extra on debt.')],
    [/avalanche|snowball|cash flow|cfi/, P('Avalanche: trả thêm vào khoản lãi cao nhất trước – tốn ít lãi nhất. Snowball: trả hết khoản nhỏ nhất trước – nhanh có cảm giác “xong việc”. Cash Flow Index: ưu tiên khoản giúp giải phóng tiền hàng tháng nhanh nhất.', 'Avalanche: extra money goes to the most expensive loan first – usually the least interest. Snowball: clear the smallest balance first – quick wins. Cash Flow Index: prioritise loans that free up monthly cash fastest.')]
  ];
  const explain = text => { const n = norm(text); for (const [re, p] of GLOSSARY) if (re.test(n)) return p; return null; };

  return { arrangement, FORGIVE_RE, norm, amounts, amount, due, noDate, lender, rate, method, term, payDay, parseLoan, parseInformal, describe, finance, intent, explain };
})();
