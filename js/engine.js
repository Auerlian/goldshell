'use strict';
/* =========================================================
   Goldshell – deterministic financial engine
   AI (Shelly) only collects & explains. Every number shown in the
   planner / stress test comes from the functions below.
   ========================================================= */
const Engine = (() => {
  const mr = l => (l.rate || 0) / 1200;                            // monthly rate (decimal)

  /** Interest charged this month. Flat-rate loans charge on the ORIGINAL principal
   *  until the loan is fully repaid (common for VN consumer finance). */
  const interestOn = (l, bal) => bal <= 0 ? 0 : (l.method === 'flat' ? (l.principal || bal) * mr(l) : bal * mr(l));
  const dueAmount = (l, bal = l.balance) => bal <= 0 ? 0 : Math.min(l.monthly, bal + interestOn(l, bal));
  /** Current cost of the money still owed, as an annual % of the remaining balance */
  const effRate = (l, bal = l.balance) => bal > 0 ? interestOn(l, bal) * 12 / bal * 100 : 0;

  function estMonths(l, bal = l.balance) {
    let n = 0;
    while (bal > 1 && n < 600) {
      const i = interestOn(l, bal), pay = Math.min(l.monthly, bal + i);
      if (pay - i <= 0) return Infinity;
      bal -= pay - i; n++;
    }
    return n;
  }
  const remMonths = l => l.endDate ? Math.max(1, monthsBetween(todayISO(), l.endDate)) : estMonths(l);
  const active = loans => loans.filter(l => l.balance > 0.5);
  const mandatory = loans => sum(active(loans).map(l => dueAmount(l)));

  /** Annuity payment for principal P, annual rate r%, n months */
  function annuity(P, r, n) { const i = r / 1200; return i === 0 ? P / n : P * i / (1 - Math.pow(1 + i, -n)); }
  /** Solve the reducing-balance annual rate implied by P, monthly payment M and n months (bisection) */
  function impliedRate(P, M, n) {
    if (!(P > 0 && M > 0 && n > 0) || M * n <= P) return 0;
    let lo = 0, hi = 300;
    for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; annuity(P, mid, n) > M ? hi = mid : lo = mid; }
    return (lo + hi) / 2;
  }
  /** Flat rate implied by P, M, n */
  const impliedFlat = (P, M, n) => (M * n - P) / P / (n / 12) * 100;

  /* ---------- strategy ordering for EXTRA payments ---------- */
  const score = a => effRate(a.l, a.bal) - (a.l.prepayFee || 0) * 12 / Math.max(1, a.rem); // net benefit of prepaying 1₫
  const ORDER = {
    avalanche: (a, b) => score(b) - score(a),
    snowball: (a, b) => a.bal - b.bal,
    cfi: (a, b) => (a.bal / Math.max(1, dueAmount(a.l, a.bal))) - (b.bal / Math.max(1, dueAmount(b.l, b.bal))),
    maturity: (a, b) => a.rem - b.rem,
    liquidity: (a, b) => score(b) - score(a),
    baseline: () => 0
  };
  const STRATS = ['baseline', 'avalanche', 'snowball', 'cfi', 'maturity', 'liquidity'];
  const NAMES = {
    baseline: P('Trả theo lịch hiện tại', 'Current plan (baseline)'),
    avalanche: P('Lãi cao trả trước (Avalanche)', 'Highest cost first (Avalanche)'),
    snowball: P('Khoản nhỏ trả trước (Snowball)', 'Smallest first (Snowball)'),
    cfi: P('Giải phóng dòng tiền (Cash Flow Index)', 'Free up cash flow (Cash Flow Index)'),
    maturity: P('Sắp đáo hạn trả trước', 'Earliest due first (Maturity)'),
    liquidity: P('Giữ tiền dự phòng trước', 'Protect savings first (Liquidity)')
  };

  /**
   * Month-by-month simulation over a fixed horizon.
   * Money available each month = income − essential expenses. Contractual payments are made first;
   * what is left goes to extra repayments (per strategy) or to savings.
   */
  function simulate(loans, cfg) {
    const H = cfg.horizon;
    const acts = active(loans).map(l => ({ l, bal: l.balance, rem: remMonths(l), done: null }));
    const avail = cfg.income - cfg.expenses;
    let sav = cfg.savings, interest = 0, fees = 0, months = null, minSav = sav;
    const balLine = [sum(acts.map(a => a.bal))], savLine = [sav];
    const lump = cfg.useLump ? Math.max(0, cfg.savings - cfg.reserveKeep) : 0;
    const first = { scheduled: {}, extra: {}, lump };
    const cmp = ORDER[cfg.key];
    for (let m = 1; m <= H; m++) {
      let cash = avail;
      for (const a of acts) {
        if (a.bal <= 0) continue;
        const i = interestOn(a.l, a.bal), pay = Math.min(a.l.monthly, a.bal + i);
        interest += i; a.bal -= (pay - i); cash -= pay; a.rem = Math.max(0, a.rem - 1);
        if (m === 1) first.scheduled[a.l.id] = pay;
        if (a.bal <= 0.5) { a.bal = 0; a.done = a.done ?? m; }
      }
      cash -= (cfg.outflows && cfg.outflows[m]) || 0;               // informal debts: agreed dates, plus flexible ones the user chose to include
      if (cash < 0) { sav += cash; cash = 0; }                       // shortfall drains savings
      let extra = 0;
      if (cfg.key === 'baseline') { /* keep the surplus */ }
      else if (cfg.key === 'liquidity') {
        const need = Math.max(0, cfg.reserveKeep - sav), toSav = Math.min(need, cash);
        sav += toSav; cash -= toSav; extra = cash; cash = 0;
      } else {
        extra = cash; cash = 0;
        if (m === 1 && lump > 0) { extra += lump; sav -= lump; }
      }
      if (extra > 0) {
        const order = acts.filter(a => a.bal > 0).sort(cmp);
        for (const a of order) {
          if (extra <= 0.5) break;
          const fee = (a.l.prepayFee || 0) / 100;
          const pp = Math.min(a.bal, extra / (1 + fee)), cost = pp * (1 + fee);
          a.bal -= pp; fees += pp * fee; extra -= cost;
          if (m === 1) first.extra[a.l.id] = (first.extra[a.l.id] || 0) + cost;
          if (a.bal <= 0.5) { a.bal = 0; a.done = a.done ?? m; }
        }
      }
      sav += extra + cash;
      minSav = Math.min(minSav, sav);
      const tb = sum(acts.map(a => a.bal));
      balLine.push(tb); savLine.push(sav);
      if (months === null && tb <= 0.5) months = m;
    }
    const remaining = balLine[balLine.length - 1];
    return {
      key: cfg.key, interest, fees, cost: interest + fees, months, balLine, savLine, minSav, first,
      startSav: cfg.savings - lump, remaining, net: sav - remaining,
      payoff: Object.fromEntries(acts.map(a => [a.l.id, a.done]))
    };
  }

  /* ---------- stress test ---------- */
  function stress(loans, f, sc) {
    sc = Object.assign({ incomeDrop: 0, rateUp: 0, oneOff: 0, extraMonthly: 0 }, sc || {});
    const mandBase = mandatory(loans);
    // rate rises only affect floating (reducing-balance) loans; flat contracts are fixed
    const mandShock = sum(active(loans).map(l => dueAmount(l) + (l.method === 'reducing' ? l.balance * sc.rateUp / 1200 : 0)));
    const income = f.income * (1 - sc.incomeDrop / 100);
    const outflow = f.expenses + sc.extraMonthly + mandShock;
    const deficit = outflow - income;
    const liquid = f.savings - sc.oneOff - (sc.informalDue || 0);   // informal debts with agreed dates in the next 6 months
    const survival = deficit > 0 ? Math.max(0, liquid) / deficit : Infinity;
    return { sc, mandBase, mandShock, income, outflow, deficit, liquid, survival, binding: deficit > 0 };
  }
  const scenarioActive = sc => !!sc && (sc.incomeDrop > 0 || sc.rateUp > 0 || sc.oneOff > 0 || sc.extraMonthly > 0);

  /* ---------- resilience-constrained plan ---------- */
  /**
   * Informal obligations for the simulation, by month (index 1 = the coming month).
   * fixed: [{ due, amount }] required on their agreed date; flex: { total, monthly } only if the user includes it.
   */
  function informalOutflows(fixed = [], flex = null, H = 120, today = todayISO()) {
    const out = new Array(H + 2).fill(0);
    for (const o of fixed) out[clamp(monthsBetween(today, o.due) + 1, 1, H)] += o.amount;
    if (flex && flex.total > 0 && flex.monthly > 0) { let left = flex.total; for (let m = 1; m <= H && left > 0; m++) { const p = Math.min(flex.monthly, left); out[m] += p; left -= p; } }
    return out;
  }
  function plan(loans, f, priority = 'interest', sc = null, ob = null) {
    const ls = active(loans);
    const mand = mandatory(ls);
    const capacity = f.income - f.expenses - mand;                // Step 1
    const reserveBase = f.reserveMonths * f.expenses;
    const st = stress(ls, f, sc);
    const shockNeed = scenarioActive(sc) ? (sc.oneOff || 0) + (st.deficit > 0 ? f.reserveMonths * st.deficit : 0) : 0;
    const reserveKeep = Math.max(reserveBase, shockNeed);
    const out = { mand, capacity, reserveBase, shockNeed, reserveKeep, stress: st, priority, scenario: sc, obligations: ob };
    if (!ls.length) return Object.assign(out, { status: 'noloans' });

    // consistent horizon = months until the baseline is debt-free (12–120)
    const outflows = ob ? informalOutflows(ob.fixed, ob.includeFlex ? ob.flex : null, 120) : null;
    const probe = simulate(ls, { key: 'baseline', income: f.income, expenses: f.expenses, savings: f.savings, reserveKeep, horizon: 120, outflows });
    const H = clamp(probe.months || 120, 12, 120);
    const runs = {};
    for (const k of STRATS) runs[k] = simulate(ls, { key: k, income: f.income, expenses: f.expenses, savings: f.savings, reserveKeep, horizon: H, outflows, useLump: !['baseline', 'liquidity'].includes(k) });
    Object.assign(out, { runs, horizon: H, base: runs.baseline });

    if (capacity < 0) {
      const base = runs.baseline;
      const drain = -capacity;
      return Object.assign(out, { status: 'shortfall', shortfall: drain, lastsMonths: f.savings > 0 ? f.savings / drain : 0, rec: null });
    }
    const below = f.savings < reserveKeep;
    const feasible = STRATS.filter(k => below ? (k === 'baseline' || k === 'liquidity') : runs[k].minSav >= Math.min(reserveKeep, f.savings) - 1);
    const mm = k => runs[k].months ?? Infinity;
    const pick = {
      interest: (a, b) => (runs[a].cost - runs[b].cost) || (runs[b].net - runs[a].net),
      fast: (a, b) => (mm(a) - mm(b)) || (runs[a].cost - runs[b].cost),
      safe: (a, b) => (runs[b].startSav - runs[a].startSav) || (runs[a].cost - runs[b].cost)
    }[priority] || ((a, b) => runs[a].cost - runs[b].cost);
    const ranked = feasible.filter(k => k !== 'baseline').sort(pick);
    const key = ranked[0] || 'baseline';
    const r = runs[key];
    // month-1 extra allocation
    const allocs = Object.entries(r.first.extra).filter(([, v]) => v > 1000).map(([id, v]) => ({ loan: ls.find(l => l.id === id), amount: round1k(v) })).sort((a, b) => b.amount - a.amount);
    const firstLoan = allocs[0]?.loan || null;
    const rec = {
      key, allocs, firstLoan, extraTotal: sum(allocs.map(a => a.amount)), lump: r.first.lump,
      keep: Math.max(0, f.savings - r.first.lump),
      when: firstLoan ? nextDue(firstLoan).date : null,
      interestSaved: round1k(Math.max(0, runs.baseline.cost - r.cost)),
      monthsSaved: (runs.baseline.months && r.months) ? runs.baseline.months - r.months : 0,
      debtFree: r.months ? addMonths(todayISO(), r.months) : null,
      survivalNow: r.startSav / Math.max(1, f.expenses + mand)
    };
    return Object.assign(out, { status: below ? 'buildReserve' : 'ok', rec, feasible });
  }

  /* ---------- schedule helpers ---------- */
  function projection(l, n = 6) {
    const rows = []; let bal = l.balance; let d = nextDue(l).date;
    for (let k = 0; k < n && bal > 0.5; k++) {
      const i = interestOn(l, bal), pay = Math.min(l.monthly, bal + i), p = pay - i;
      bal = Math.max(0, bal - p);
      rows.push({ date: d, pay, interest: i, principal: p, bal });
      d = addMonths(d, 1);
    }
    return rows;
  }

  return { informalOutflows, interestOn, dueAmount, effRate, estMonths, remMonths, mandatory, annuity, impliedRate, impliedFlat, simulate, stress, plan, projection, NAMES, STRATS, scenarioActive, active };
})();

/* ---------- loan schedule state (shared by UI) ---------- */
/** Next unpaid contractual instalment (may be overdue) */
function nextDue(l) {
  const t = todayISO(), ym = ymKey(t);
  // weekly / fortnightly / quarterly debts step from their stored next date; cycles are keyed by date
  if (l.frequency && l.frequency !== 'monthly' && l.nextDate) {
    const step = d => l.frequency === 'weekly' ? addDays(d, 7) : l.frequency === 'fortnightly' ? addDays(d, 14) : addMonths(d, 3);
    let d = l.nextDate;
    for (let k = 0; k < 400 && (l.paidCycles || []).includes(d); k++) d = step(d);
    return { cycle: d, date: d, overdue: d < t };
  }
  for (let off = -2; off <= 3; off++) {
    const cyc = shiftYM(ym, off), date = dateIn(cyc, l.payDay || 1);
    if (date < (l.startDate || '1900-01-01')) continue;
    if ((l.paidCycles || []).includes(cyc)) continue;
    return { cycle: cyc, date, overdue: date < t };
  }
  const cyc = shiftYM(ym, 4); return { cycle: cyc, date: dateIn(cyc, l.payDay || 1), overdue: false };
}
