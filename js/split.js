'use strict';
/* =========================================================
   Goldshell – split engine (deterministic; AI never computes amounts).
   A split spec describes who pays and how a total is shared:
     { total, payers: [{ id, amount? }], parts: [{ id, mode, value? }] }
   modes: 'exact' (₫ amount), 'percent' (% of total), 'shares' (weight), 'equal' (weight 1).
   One person may appear more than once (e.g. 2 shares, or exact + shares): amounts are summed.
   Order of allocation: exact → percent → the rest by weight, rounded to 1,000 ₫ where the
   total allows, leftovers handed out 1,000 ₫ at a time in listed order so it always adds up.
   ========================================================= */
const Split = (() => {
  const unitFor = total => total % 1000 === 0 ? 1000 : 1;

  /** Returns { ok, shares:{id:₫}, payers:{id:₫}, payer, problems:[{code, ...}] } */
  function compute(spec) {
    const problems = [];
    const total = Math.round(+spec.total || 0);
    if (!(total > 0)) return { ok: false, problems: [{ code: 'no_total' }] };
    const unit = unitFor(total);
    const shares = {}, add = (id, v) => { shares[id] = (shares[id] || 0) + v; };
    const parts = (spec.parts || []).filter(p => p && p.id);
    if (!parts.length) problems.push({ code: 'no_people' });

    let fixed = 0;
    for (const p of parts) {
      if (p.mode === 'exact') { const v = Math.round(+p.value || 0); if (v <= 0) problems.push({ code: 'bad_amount', id: p.id }); add(p.id, v); fixed += v; }
      else if (p.mode === 'percent') { const v = Math.round(total * (+p.value || 0) / 100); if (v <= 0) problems.push({ code: 'bad_percent', id: p.id }); add(p.id, v); fixed += v; }
    }
    const weighted = parts.filter(p => p.mode === 'shares' || p.mode === 'equal' || !p.mode)
      .map(p => ({ id: p.id, w: p.mode === 'shares' ? Math.max(0, +p.value || 0) : 1 })).filter(p => p.w > 0);
    let rest = total - fixed;
    if (rest < 0) problems.push({ code: 'over', by: -rest });
    else if (weighted.length) {
      const W = weighted.reduce((s, p) => s + p.w, 0);
      let given = 0;
      const alloc = weighted.map(p => { const v = Math.floor(rest * p.w / W / unit) * unit; given += v; return v; });
      let left = rest - given, i = 0;
      while (left > 0) { const step = Math.min(unit, left); alloc[i % alloc.length] += step; left -= step; i++; }
      weighted.forEach((p, k) => add(p.id, alloc[k]));
      rest = 0;
    } else if (rest > 0 && parts.length) problems.push({ code: 'under', by: rest });

    // payers
    const payersIn = (spec.payers || []).filter(p => p && p.id);
    const payers = {};
    if (!payersIn.length) problems.push({ code: 'no_payer' });
    else {
      const named = payersIn.filter(p => p.amount != null), open = payersIn.filter(p => p.amount == null);
      let paid = 0;
      for (const p of named) { const v = Math.round(+p.amount || 0); payers[p.id] = (payers[p.id] || 0) + v; paid += v; }
      const left = total - paid;
      if (open.length) {
        if (left <= 0) problems.push({ code: 'payers_over', by: -left });
        else { const each = Math.floor(left / open.length / unit) * unit; let r = left - each * open.length; open.forEach((p, k) => { payers[p.id] = (payers[p.id] || 0) + each + (k === 0 ? r : 0); }); }
      } else if (paid !== total) problems.push({ code: paid > total ? 'payers_over' : 'payers_under', by: Math.abs(total - paid) });
    }
    const payer = Object.entries(payers).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const sum = Object.values(shares).reduce((s, v) => s + v, 0);
    if (!problems.length && sum !== total) problems.push({ code: 'mismatch', by: total - sum });
    return { ok: !problems.length, total, shares, payers, payer, problems };
  }

  /** Expense body for a computed split (single-payer form keeps the old shape). */
  function toExpense(r, desc, due) {
    const e = { desc, total: r.total, payer: r.payer, shares: r.shares };
    if (Object.keys(r.payers).length > 1) e.payers = r.payers;
    if (due) e.due = due;
    return e;
  }
  return { compute, toExpense, unitFor };
})();
if (typeof module !== 'undefined') module.exports = { Split };
