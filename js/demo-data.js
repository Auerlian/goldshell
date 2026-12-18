'use strict';
/* =========================================================
   Goldshell – demonstration dataset (fictional).
   15 records in 5 categories, built with the app's own finance engine so every
   balance, instalment and payment history is consistent.
   Dates are relative to the day the data is provisioned and then stored as-is.
   Every record has demo: true, source: 'demo' and an id starting with 'demo_'.
   Used by scripts/provision-demo.mjs (one-off, existing accounts only) and by
   Profile → "Restore demo data".
   ========================================================= */
const DemoData = (() => {
  const CATS = {
    bank: P('Vay ngân hàng', 'Bank loan'), consumer: P('Tín dụng tiêu dùng', 'Consumer credit'),
    family: P('Mượn gia đình', 'Family borrowing'), personal: P('Mượn bạn bè, người quen', 'Personal borrowing'),
    owed: P('Người khác nợ bạn', 'Owed to you')
  };
  const isDemo = r => !!(r && (r.demo || (typeof r.id === 'string' && r.id.startsWith('demo_'))));

  /* Formal debts: amount is the CURRENT outstanding balance; history is rebuilt backwards. */
  const LOANS = [
    { key: 'vcb_bike', cat: 'bank', provider: 'Vietcombank', kind: 'bank', label: P('Vay mua xe máy', 'Motorbike loan'), balance: 24e6, rate: 10.5, method: 'reducing', remaining: 18, paid: 6, dueIn: 4, prepayFee: 2 },
    { key: 'bidv_tuition', cat: 'bank', provider: 'BIDV', kind: 'bank', label: P('Vay học phí', 'Tuition loan'), balance: 15e6, rate: 7.2, method: 'reducing', remaining: 24, paid: 4, dueIn: 12, prepayFee: 0 },
    { key: 'tcb_personal', cat: 'bank', provider: 'Techcombank', kind: 'bank', label: P('Vay cá nhân', 'Personal loan'), balance: 8e6, rate: 16, method: 'reducing', remaining: 10, paid: 8, dueIn: 20, prepayFee: 3 },
    { key: 'fe_laptop', cat: 'consumer', provider: 'FE Credit', kind: 'consumer', label: P('Trả góp laptop', 'Laptop financing'), balance: 6e6, rate: 28, method: 'flat', principal: 9e6, term: 12, paid: 4, dueIn: 7, prepayFee: 5 },
    { key: 'acb_card', cat: 'consumer', provider: 'ACB', kind: 'card', label: P('Thẻ tín dụng', 'Credit card'), balance: 3.5e6, rate: 30, method: 'reducing', monthly: 700000, paid: 3, dueIn: 2, prepayFee: 0, revolving: true },
    { key: 'momo_later', cat: 'consumer', provider: 'MoMo', kind: 'bnpl', label: P('Ví Trả Sau', 'Pay later'), balance: 850000, rate: 0, method: 'reducing', monthly: 850000, paid: 2, dueIn: 9, prepayFee: 0, revolving: true }
  ];
  /* Informal debts. dueIn null = no fixed date (flexible). */
  const INFORMAL = [
    { key: 'mum', cat: 'family', dir: 'out', person: 'Mẹ', amount: 2e6, desc: P('Mượn tiền tiêu tháng này', 'Borrowed for this month\'s expenses'), dueIn: null, arr: 'affordable', terms: P('Trả khi nào có tiền, không tính lãi', 'Pay back whenever you can, no interest'), status: 'confirmed' },
    { key: 'dad', cat: 'family', dir: 'out', person: 'Bố', amount: 5e6, desc: P('Mượn đặt cọc phòng trọ', 'Borrowed for the room deposit'), dueIn: 60, terms: P('Linh hoạt: khoảng 1 triệu mỗi tháng', 'Flexible: about ₫1M a month'), status: 'confirmed' },
    { key: 'sister', cat: 'family', dir: 'out', person: 'Chị gái', amount: 500000, desc: P('Mượn mua quà sinh nhật', 'Borrowed for a birthday gift'), dueIn: 10, terms: null, status: 'confirmed' },
    { key: 'prof_minh', cat: 'personal', dir: 'out', person: 'Thầy Minh', amount: 1e6, desc: P('Mượn mua sách chuyên ngành', 'Borrowed for course books'), dueIn: 14, terms: null, status: 'confirmed' },
    { key: 'quang_minh', cat: 'personal', dir: 'out', person: 'Quang Minh', amount: 250000, desc: P('Ăn trưa và đi Grab', 'Lunch and a Grab ride'), dueIn: 3, terms: null, status: 'confirmed' },
    { key: 'ngoc', cat: 'personal', dir: 'out', person: 'Ngọc', amount: 150000, desc: P('Vé xem phim', 'Movie tickets'), dueIn: 7, terms: null, status: 'pending' },
    { key: 'linh_coffee', cat: 'owed', dir: 'in', person: 'Linh', amount: 50000, desc: P('Cà phê', 'Coffee'), dueIn: 2, terms: null, status: 'pending' },
    { key: 'huy_dinner', cat: 'owed', dir: 'in', person: 'Huy', amount: 180000, desc: P('Ăn tối', 'Dinner'), dueIn: 5, terms: null, status: 'confirmed' },
    { key: 'trang_power', cat: 'owed', dir: 'in', person: 'Trang', amount: 350000, desc: P('Tiền điện tháng trước', 'Last month\'s electricity bill'), dueIn: -6, terms: null, status: 'confirmed' }   // the overdue receivable
  ];
  const FINANCE = { income: 14e6, expenses: 6.5e6, savings: 12e6, reserveMonths: 3, priority: 'interest', demo: true };

  function build(today = todayISO()) {
    const tm = ymKey(today), tday = +today.slice(8);
    const created = addDays(today, -3);
    const loans = [], payments = [];
    for (const d of LOANS) {
      const payDay = +addDays(today, d.dueIn).slice(8);
      const monthly = d.monthly || (d.method === 'flat'
        ? Math.round((d.principal / d.term + d.principal * d.rate / 1200) / 1000) * 1000
        : Math.round(Engine.annuity(d.balance, d.rate, d.remaining) / 1000) * 1000);
      // cycles already paid: the previous months, plus this month if its pay day has passed
      const cycles = [];
      for (let k = d.paid; k >= 1; k--) cycles.push(shiftYM(tm, -k));
      if (payDay < tday) cycles.push(tm);
      const l = { id: 'demo_ln_' + d.key, demo: true, source: 'demo', type: 'formal', frequency: 'monthly', fees: { annual: null, latePct: null, lateMin: null }, category: d.cat, provider: d.provider, kind: d.kind, label: d.label,
        balance: d.balance, rate: d.rate, method: d.method, monthly, payment: monthly, payDay, prepayFee: d.prepayFee, principal: d.principal || 0,
        startDate: dateIn(shiftYM(tm, -cycles.length), payDay), endDate: null, endEstimated: false, paidCycles: cycles.slice(), notes: '' };
      // walk backwards from today's balance to rebuild the balance before each payment
      let bal = l.balance; const hist = [];
      for (let k = cycles.length - 1; k >= 0; k--) {
        const prev = l.method === 'flat' ? bal + monthly - l.principal * l.rate / 1200 : (bal + monthly) / (1 + l.rate / 1200);
        const interest = Engine.interestOn(l, prev);
        hist.unshift({ cycle: cycles[k], interest, principalPart: monthly - interest });
        bal = prev;
      }
      if (!l.principal) l.principal = Math.round(bal / 1e5) * 1e5;
      if (d.method === 'flat') l.endDate = dateIn(shiftYM(l.startDate.slice(0, 7), d.term), payDay);
      else if (!d.revolving) { const n = Engine.estMonths(l); if (isFinite(n)) l.endDate = dateIn(ymKey(addMonths(today, n)), payDay); }
      for (const h of hist) payments.push({ id: `demo_pay_${d.key}_${h.cycle}`, demo: true, kind: 'loan', refId: l.id, name: l.provider, amount: monthly,
        interest: Math.round(h.interest), principalPart: Math.round(h.principalPart), date: dateIn(h.cycle, Math.max(1, payDay - 1)), onTime: true, method: 'manual' });
      loans.push(l);
    }
    const informal = INFORMAL.map(d => ({ id: 'demo_inf_' + d.key, demo: true, source: 'demo', type: 'informal', category: d.cat, dir: d.dir, person: d.person,
      amount: d.amount, desc: d.desc, terms: d.terms, arrangement: d.arr || (d.dueIn == null ? 'none' : 'fixed'), repayments: [], due: d.dueIn == null ? null : addDays(today, d.dueIn), noDue: d.dueIn == null,
      status: d.status, created }));
    return { loans, informal, payments, finance: Object.assign({}, FINANCE), builtOn: today };
  }

  const hasDemo = () => !!S && (S.loans.some(isDemo) || S.informal.some(isDemo));
  /** Remove only demo records (and the demo finance profile). Real records are untouched. */
  function clear() {
    S.loans = S.loans.filter(l => !isDemo(l));
    S.informal = S.informal.filter(r => !isDemo(r));
    S.payments = S.payments.filter(p => !isDemo(p));
    if (S.finance?.demo) S.finance = null;
    S.demo = Object.assign({}, S.demo, { cleared: true, clearedAt: todayISO() });
  }
  /** Add the demo set back without touching or duplicating anything. */
  function restore() {
    const d = build(), has = (list, id) => list.some(x => x.id === id);
    d.loans.forEach(l => { if (!has(S.loans, l.id)) S.loans.push(l); });
    d.informal.forEach(r => { if (!has(S.informal, r.id)) S.informal.push(r); });
    d.payments.forEach(p => { if (!has(S.payments, p.id)) S.payments.push(p); });
    if (!S.finance) S.finance = d.finance;
    S.demo = Object.assign({}, S.demo, { cleared: false, restoredAt: todayISO() });
  }
  return { CATS, isDemo, build, hasDemo, clear, restore };
})();
if (typeof module !== 'undefined') module.exports = { DemoData };
