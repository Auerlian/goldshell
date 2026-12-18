'use strict';
/* =========================================================
   Goldshell – debt classification and informal-debt maths (deterministic).

   Every obligation has two independent fields:
     type       'formal'   – S.loans: banks, cards, instalment financing, BNPL
                'informal' – S.informal: friends, family, colleagues, other people
     direction  informal: dir 'out' = you owe, 'in' = owed to you; formal: always 'out'

   Informal records (S.informal):
     person, amount (original), dir                        – the only required fields
     arrangement 'fixed' (due required) | 'none' | 'affordable' | 'optional'
     repayments  [{ id, amount, date, note }]               – partial repayments
     interestRate  optional agreed simple interest, % a year
     notes, reminder (ISO date), terms (free text)
     status  pending | confirmed | disputed | paid (= settled) | forgiven
   Formal records (S.loans) add: frequency ('monthly' default), payment (per period),
     fees { annual, latePct, lateMin } where null = unknown, rate null = unknown.
   ========================================================= */
const Debts = (() => {
  const ARR = ['fixed', 'none', 'affordable', 'optional'];
  const CLOSED = ['paid', 'forgiven'];   // 'paid' means settled
  const FREQ = { monthly: 1, fortnightly: 26 / 12, weekly: 52 / 12, quarterly: 1 / 3 };
  const FAMILY = /\b(me|ma|mum|mom|mother|mommy|bo|ba|cha|dad|daddy|father|papa|chi gai|chi|anh trai|em gai|em trai|sister|brother|ong|ba noi|ba ngoai|grandma|grandpa|co|chu|di|bac|aunt|uncle|cau|mo)\b/;
  // people names that mean the same relative (used to find "Dad" when the record says "Bố")
  // compared WITH accents: English "me" must not match Vietnamese "mẹ", and "ba" (three) isn't expanded
  const ALIASES = [['mẹ', 'má', 'mum', 'mom', 'mother', 'mommy', 'mama'], ['bố', 'cha', 'dad', 'daddy', 'father', 'papa'], ['chị gái', 'em gái', 'sister'], ['anh trai', 'em trai', 'brother']];

  const isClosed = r => CLOSED.includes(r.status);
  const arrangement = r => ARR.includes(r.arrangement) ? r.arrangement : (r.due ? 'fixed' : 'none');
  const isFixed = r => arrangement(r) === 'fixed' && !!r.due;
  /** Overdue only when a date was agreed. No date is never overdue. */
  const isOverdue = r => !isClosed(r) && isFixed(r) && r.due < todayISO();
  const repaid = r => sum((r.repayments || []).map(p => p.amount));

  /** Agreed simple interest on the principal still outstanding, day by day between repayments. */
  function accruedInterest(r, asOf = todayISO()) {
    const rate = +r.interestRate || 0;
    if (!(rate > 0) || !r.created) return 0;
    let principal = r.amount, from = r.created, interest = 0;
    const reps = (r.repayments || []).filter(p => p.date <= asOf).slice().sort((a, b) => a.date.localeCompare(b.date));
    for (const p of reps) {
      interest += principal * rate / 100 * Math.max(0, daysBetween(from, p.date)) / 365;
      principal = Math.max(0, principal - p.amount); from = p.date;
    }
    interest += principal * rate / 100 * Math.max(0, daysBetween(from, asOf)) / 365;
    return Math.round(interest);
  }
  /** What is still owed on an informal debt today (0 once settled or forgiven). */
  function outstanding(r) {
    if (isClosed(r)) return 0;
    return Math.max(0, Math.round(r.amount + accruedInterest(r) - repaid(r)));
  }
  const open = list => list.filter(r => !isClosed(r) && outstanding(r) > 0);
  const owe = () => open(S.informal.filter(r => r.dir === 'out'));
  const owed = () => open(S.informal.filter(r => r.dir === 'in'));
  const informalOwed = () => sum(owe().map(outstanding));
  const requiredInformal = () => owe().filter(isFixed);
  const flexibleInformal = () => owe().filter(r => !isFixed(r));
  const formalOwed = () => sum(Engine.active(S.loans).map(l => l.balance));

  /** Monthly equivalent of a formal repayment (the engine plans month by month). */
  const monthlyEquivalent = (payment, frequency = 'monthly') => Math.round((+payment || 0) * (FREQ[frequency] || 1));

  /* ---------- labels ---------- */
  function statusLabel(r) {
    if (r.status === 'forgiven') return { t: L('Đã xoá nợ', 'Forgiven'), c: 'grey' };
    if (isClosed(r)) return { t: r.dir === 'in' ? L('Đã nhận đủ', 'Settled') : L('Đã trả xong', 'Settled'), c: 'green' };
    if (isOverdue(r)) return { t: L(`Quá hạn ${daysBetween(r.due, todayISO())} ngày`, `${daysBetween(r.due, todayISO())}d overdue`), c: 'coral' };
    if (r.status === 'disputed') return { t: L('Bị báo chưa đúng', 'Disputed'), c: 'coral' };
    const part = repaid(r) > 0 ? L(' · đã trả một phần', ' · partly repaid') : '';
    const a = arrangement(r);
    if (a === 'fixed') return { t: L('Hạn ', 'Due ') + fmtDate(r.due) + part, c: 'gold' };
    if (a === 'affordable') return { t: L('Khi có điều kiện', 'When affordable') + part, c: 'grey' };
    if (a === 'optional') return { t: L('Không bắt buộc trả', 'Optional') + part, c: 'grey' };
    return { t: L('Không hẹn ngày', 'No deadline') + part, c: 'grey' };
  }
  const arrangementName = a => ({ fixed: L('Có ngày hẹn', 'Fixed date'), none: L('Không hẹn ngày', 'No fixed deadline'), affordable: L('Khi có điều kiện', 'When affordable'), optional: L('Không bắt buộc trả', 'Repayment optional') }[a]);
  const isFamily = name => FAMILY.test(NLP.norm(name || ''));
  const category = r => r.dir === 'in' ? 'owed' : isFamily(r.person) ? 'family' : 'personal';

  /** Open debts with a person, matching relatives across languages ("Dad" finds "Bố"). */
  function findWith(name, dir) {
    const n = String(name || '').toLowerCase().trim(); if (!n) return [];
    const group = ALIASES.find(g => g.includes(n)) || [n];
    return open(S.informal).filter(r => (!dir || r.dir === dir) && group.includes(String(r.person).toLowerCase().trim()));
  }

  /* ---------- one-time migration (idempotent) ---------- */
  /** Adds the new fields to existing records. Returns true if anything changed. */
  function migrate(state) {
    let changed = false;
    const set = (o, k, v) => { if (o[k] === undefined) { o[k] = v; changed = true; } };
    for (const r of state.informal || []) {
      set(r, 'type', 'informal');
      // reliable: a date means a fixed date, no date means no deadline (and the demo "Mum" record is "when affordable")
      set(r, 'arrangement', r.id === 'demo_inf_mum' ? 'affordable' : r.due ? 'fixed' : 'none');
      set(r, 'repayments', []);
      // a "person" that is really a company, or a very large amount, may be a formal loan: ask the user
      if (r.needsReview === undefined && !isClosed(r) && ((typeof NLP !== 'undefined' && NLP.lender(r.person) && !NLP.lender(r.person).generic) || r.amount >= 50e6)) { r.needsReview = 'type'; changed = true; }
      if (!r.category) { r.category = category(r); changed = true; }
    }
    for (const l of state.loans || []) {
      set(l, 'type', 'formal');
      set(l, 'frequency', 'monthly');
      set(l, 'payment', l.monthly);
      set(l, 'fees', { annual: null, latePct: null, lateMin: null });
    }
    return changed;
  }
  return { ARR, isClosed, arrangement, isFixed, isOverdue, repaid, accruedInterest, outstanding, open, owe, owed, informalOwed, requiredInformal, flexibleInformal, formalOwed, monthlyEquivalent, statusLabel, arrangementName, isFamily, category, findWith, migrate };
})();
if (typeof module !== 'undefined') module.exports = { Debts };
