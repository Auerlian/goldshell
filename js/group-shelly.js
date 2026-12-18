'use strict';
/* =========================================================
   Goldshell – @shelly inside group chats.
   - Shelly only reads messages that tag @shelly (plus recent messages when the group allows it).
   - Understanding: Gemini (signed in) with names replaced by M1, M2…; rule-based fallback otherwise.
   - Amounts always come from Split.compute (never from the AI).
   - Every result is a card visible to the whole group; only the person who asked can confirm it,
     unless they chose "save without asking next time" (prefs.shellyAutoSave).
   - A debt between the asker and ONE other member is personal: it goes to their private 1:1 chat.
   - People who aren't members: Shelly offers to add them, start a private chat, or keep it personal.
   ========================================================= */
const GroupShelly = (() => {
  const MENTION = /(^|\s)@shelly\b/i;
  const ME_WORDS = /\b(me|i|my|myself|toi|tui|minh|tao|to|em)\b/;
  const ALL_WORDS = /\b(everyone|everybody|all of us|all|ca nhom|moi nguoi|tat ca|ca bon|ca hoi)\b/;
  const SPLIT_WORDS = /\b(chia|split|share|gop|cua|each|moi nguoi|chia deu|chia nhau|bill|hoa don)\b/;
  const Q_WORDS = /(\?|bao nhieu|how much|who hasn|who has not|who still|ai chua|chua tra|con no|no ai|tong ket|summary|tinh hinh|ai no)/;
  const has = s => MENTION.test(s || '');
  const strip = s => (s || '').replace(/@shelly\b[:,]?/ig, ' ').replace(/\s+/g, ' ').trim();
  const nm = s => NLP.norm(s || '').trim();
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /* ---------- members: refs for the AI, name matching for rules ---------- */
  function roster(g) {
    const list = activeMembers(g).map((m, i) => ({ id: m.id, ref: 'M' + (i + 1), name: m.id === 'me' ? (S.user.name || '') : m.name }));
    return { list, me: list.find(r => r.id === 'me'), byRef: r => list.find(x => x.ref === r), byId: id => list.find(x => x.id === id) };
  }
  /** Positions of member names in the (normalised) text, longest names first. */
  function findNames(text, R) {
    const n = ' ' + nm(text) + ' ', hits = [];
    const names = R.list.filter(r => r.id !== 'me' && r.name && nm(r.name).length >= 2).sort((a, b) => b.name.length - a.name.length);
    const taken = [];
    for (const r of names) {
      const re = new RegExp(`(^|[^\\p{L}\\d])(${escRe(nm(r.name))})(?=[^\\p{L}\\d]|$)`, 'gu'); let m;
      while ((m = re.exec(n))) {
        const s = m.index + m[1].length - 1, e = s + m[2].length;
        if (taken.some(([a, b]) => s < b && e > a)) continue;
        taken.push([s, e]); hits.push({ id: r.id, start: s, end: e });
      }
    }
    return hits.sort((a, b) => a.start - b.start);
  }
  function mask(text, R) {
    let out = ' ' + text + ' ';
    const names = R.list.filter(r => r.id !== 'me' && r.name && r.name.length >= 2).sort((a, b) => b.name.length - a.name.length);
    for (const r of names) out = out.replace(new RegExp(`(^|[^\\p{L}\\d])${escRe(r.name)}(?=[^\\p{L}\\d]|$)`, 'giu'), `$1${r.ref}`);
    return out.replace(/[^@\s]+@[^@\s]+\.[^@\s]+/g, '[email]').trim();
  }

  /* ---------- rules: same output shape as the AI ---------- */
  function rules(text, g, R, pending) {
    const n = nm(text), amts = NLP.amounts(text), hits = findNames(text, R);
    const meSaid = ME_WORDS.test(n), all = ALL_WORDS.test(n);
    const refOf = id => R.byId(id)?.ref;
    // follow-up answers to Shelly's question
    if (pending?.need) {
      const d = JSON.parse(JSON.stringify(pending.draft || {}));
      if (pending.need === 'payer') {
        const who = /\b(i|me|toi|minh|tui|em)\b/.test(n) && !hits.length ? R.me.ref : refOf(hits[0]?.id);
        if (who && d.expense) d.expense.payers = [{ ref: who, amount: null }];
      } else if (pending.need === 'total' && amts.length && d.expense) d.expense.total = amts[0].v;
      else if (pending.need === 'amount' && amts.length && d.debt) d.debt.amount = amts[0].v;
      else if (pending.need === 'people' && d.expense) {
        d.expense.parts = (all ? R.list.map(r => r.ref) : [...new Set([...(meSaid ? [R.me.ref] : []), ...hits.map(h => refOf(h.id))])]).map(ref => ({ ref, mode: 'equal' }));
      }
      return d;
    }
    if (Q_WORDS.test(n) && !amts.length) {
      const kind = /ai chua|who hasn|who has not|who still|chua tra/.test(n) ? 'who_unpaid' : hits.length ? 'balance' : /tong|summary|tinh hinh/.test(n) ? 'summary' : 'my_debts';
      return { action: 'question', question: { kind, about_ref: refOf(hits[0]?.id) || null } };
    }
    if (!amts.length) return { action: 'unknown' };
    const isSplit = SPLIT_WORDS.test(n) || all || hits.length >= 2;
    if (!isSplit) {
      // one-to-one debt: reuse the personal-debt parser for direction and due date
      const p = NLP.parseInformal(text);
      const other = hits[0]?.id, otherRef = refOf(other);
      const nonMember = !other && p.person ? p.person : null;
      const desc = tx(p.desc);
      if (!p.dir) return { action: 'clarify', ask: L('Ai nợ ai vậy?', 'Who owes whom?'), debt: { from_ref: null, to_ref: null, amount: amts[0].v, desc, due: p.due || null } };
      const dOut = p.dir === 'out';                                   // I owe them
      return { action: 'debt', debt: {
        from_ref: dOut ? R.me.ref : otherRef, from_name: dOut ? null : nonMember,
        to_ref: dOut ? otherRef : R.me.ref, to_name: dOut ? nonMember : null,
        amount: amts[0].v, desc, due: p.due || null } };
    }
    // split: total = biggest amount; per-person amounts written right after a name
    const total = Math.max(...amts.map(a => a.v));
    const totalAt = amts.find(a => a.v === total);
    const parts = [], used = new Set();
    for (const h of hits) {
      const after = n.slice(h.end, h.end + 18);
      const a = amts.find(x => x !== totalAt && x.start >= h.end && x.start - h.end <= 4 && !used.has(x));
      const sh = after.match(/^\s*(?:x\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:shares?|phan|suat))/);
      const pc = after.match(/^\s*(\d+(?:[.,]\d+)?)\s*%/);
      if (pc) parts.push({ ref: refOf(h.id), mode: 'percent', value: +pc[1].replace(',', '.') });
      else if (sh) parts.push({ ref: refOf(h.id), mode: 'shares', value: +(sh[1] || sh[2]).replace(',', '.') });
      else if (/^\s*(gap doi|double)/.test(after)) parts.push({ ref: refOf(h.id), mode: 'shares', value: 2 });
      else if (a) { used.add(a); parts.push({ ref: refOf(h.id), mode: 'exact', value: a.v }); }
      else parts.push({ ref: refOf(h.id), mode: 'equal' });
    }
    const listed = new Set(parts.map(p => p.ref));
    if (all) for (const r of R.list) if (!listed.has(r.ref)) parts.push({ ref: r.ref, mode: 'equal' });
    if (!listed.has(R.me.ref) && !all && (meSaid || /\b(with|voi)\b/.test(n))) parts.push({ ref: R.me.ref, mode: 'equal' });
    // who paid
    let payers = [];
    const paidBy = n.match(/(?:paid by|tra boi)\s+(\S+)/) ;
    const payHit = hits.find(h => /^\s*(paid|tra|bao|khao|chi)\b/.test(n.slice(h.end, h.end + 8)));
    if (/\b(i|toi|minh|tui|em)\s+(paid|tra|bao|khao|chi|covered)\b/.test(n)) payers = [{ ref: R.me.ref, amount: null }];
    else if (payHit) payers = [{ ref: refOf(payHit.id), amount: null }];
    else if (paidBy) { const h = hits.find(x => n.slice(x.start, x.end) === nm(paidBy[1])); if (h) payers = [{ ref: refOf(h.id), amount: null }]; }
    const due = NLP.due(text, text);
    return { action: 'expense', expense: { desc: tx(NLP.describe(text)), total, due, payers, parts } };
  }

  /* ---------- turn a parse into a card (pure, testable) ---------- */
  function resolve(res, g, R) {
    const id = ref => R.byRef(ref)?.id;
    if (!res || res.action === 'unknown') return { kind: 'answer', text: helpText() };
    if (res.action === 'question') return { kind: 'answer', text: answer(g, res.question || {}, id(res.question?.about_ref)) };
    if (res.action === 'clarify') return { kind: 'ask', need: res.debt ? 'who' : 'more', question: res.ask || L('Bạn nói rõ hơn giúp mình nhé?', 'Could you tell me a bit more?'), draft: res };
    if (res.action === 'debt') {
      const d = res.debt || {};
      const from = id(d.from_ref), to = id(d.to_ref);
      const outsider = (!from && d.from_name) || (!to && d.to_name);
      if (outsider) return { kind: 'nonmember', names: [outsider], draft: res, question: L(`${outsider} chưa ở trong nhóm này. Bạn muốn làm gì?`, `${outsider} isn't in this group. What would you like to do?`) };
      if (!d.amount) return { kind: 'ask', need: 'amount', question: L('Bao nhiêu tiền vậy?', 'How much was it?'), draft: res };
      if (!from || !to || from === to) return { kind: 'ask', need: 'who', question: L('Ai nợ ai vậy?', 'Who owes whom?'), draft: res };
      const personal = from === 'me' || to === 'me';
      return { kind: 'debt', from, to, amount: d.amount, desc: d.desc || L('Khoản nợ', 'Debt'), due: d.due || null, target: personal ? 'direct' : 'group' };
    }
    // expense
    const e = res.expense || {};
    const outsiders = [...new Set([...(e.parts || []), ...(e.payers || [])].filter(p => !p.ref && p.name).map(p => p.name))];
    if (outsiders.length) return { kind: 'nonmember', names: outsiders, draft: res, question: L(`${outsiders.join(', ')} chưa ở trong nhóm này. Bạn muốn làm gì?`, `${outsiders.join(', ')} ${outsiders.length > 1 ? 'aren\'t' : 'isn\'t'} in this group. What would you like to do?`) };
    if (!e.total) return { kind: 'ask', need: 'total', question: L('Tổng hoá đơn là bao nhiêu?', 'What was the total?'), draft: res };
    if (!(e.parts || []).length) return { kind: 'ask', need: 'people', question: L('Chia cho những ai?', 'Who should it be split between?'), draft: res, chips: [L('Cả nhóm', 'Everyone')] };
    if (!(e.payers || []).length) return { kind: 'ask', need: 'payer', question: L('Ai đã trả tiền?', 'Who paid?'), draft: res, chips: activeMembers(g).map(m => memberName(g, m.id)) };
    const r = Split.compute({ total: e.total, payers: e.payers.map(p => ({ id: id(p.ref), amount: p.amount })), parts: e.parts.map(p => ({ id: id(p.ref), mode: p.mode, value: p.value })) });
    if (!r.ok) return { kind: 'ask', need: 'fix', question: problemText(r, g), draft: res };
    const desc = e.desc || L('Chi tiêu chung', 'Shared cost');
    // two people, one paid for the other → that's a personal debt
    const people = Object.keys(r.shares).filter(k => r.shares[k] > 0);
    return { kind: 'expense', desc, total: r.total, payer: r.payer, payers: Object.keys(r.payers).length > 1 ? r.payers : null, shares: r.shares, due: e.due || null, target: 'group', parts: e.parts.length, people: people.length };
  }
  function problemText(r, g) {
    const p = r.problems[0], who = id => memberName(g, id);
    if (p.code === 'over') return L(`Các phần cộng lại vượt tổng ${vnd(p.by)}. Ai nên trả ít hơn?`, `The parts add up to ${vnd(p.by)} more than the total. Who should pay less?`);
    if (p.code === 'under' || p.code === 'mismatch') return L(`Còn ${vnd(Math.abs(p.by))} chưa có người nhận. Ai trả phần này?`, `${vnd(Math.abs(p.by))} isn't assigned to anyone. Who covers it?`);
    if (p.code === 'payers_over' || p.code === 'payers_under') return L(`Số tiền những người trả không khớp tổng (lệch ${vnd(p.by)}). Mỗi người đã trả bao nhiêu?`, `What people paid doesn't match the total (off by ${vnd(p.by)}). How much did each person pay?`);
    if (p.code === 'bad_amount' || p.code === 'bad_percent') return L(`Phần của ${who(p.id)} chưa rõ. Bao nhiêu vậy?`, `${who(p.id)}'s part isn't clear. How much is it?`);
    return L('Mình chưa chia được, bạn nói rõ hơn nhé?', 'I couldn\'t work out the split. Could you say it another way?');
  }
  const helpText = () => L('Mình giúp được: “@shelly An nợ mình 100k, mai trả”, “@shelly lẩu 600k mình trả, chia đều cả nhóm, Mai 2 phần”, “@shelly ai chưa trả?”',
    'I can help with: “@shelly An owes me 100k, paying tomorrow”, “@shelly hotpot 600k, I paid, split with everyone, Mai takes 2 shares”, “@shelly who hasn\'t paid?”');

  /* ---------- questions: answered from the maths, not the AI ---------- */
  function answer(g, q, aboutId) {
    const b = groupBalances(g), tr = netTransfers(b.bal), who = id => memberName(g, id);
    const pendingNote = b.pending ? L(` (${b.pending} khoản chưa xác nhận chưa tính)`, ` (${b.pending} unconfirmed not counted)`) : '';
    if (q.kind === 'balance' && aboutId) {
      const t = tr.find(x => (x.from === 'me' && x.to === aboutId) || (x.to === 'me' && x.from === aboutId));
      if (!t) return L(`Bạn và ${who(aboutId)} đang cân bằng trong nhóm này`, `You and ${who(aboutId)} are square in this group`) + pendingNote + '.';
      return (t.from === 'me' ? L(`Bạn cần trả ${who(aboutId)} ${vnd(t.amount)}`, `You owe ${who(aboutId)} ${vnd(t.amount)}`) : L(`${who(aboutId)} cần trả bạn ${vnd(t.amount)}`, `${who(aboutId)} owes you ${vnd(t.amount)}`)) + pendingNote + '.';
    }
    const list = q.kind === 'my_debts' ? tr.filter(t => t.from === 'me' || t.to === 'me') : tr;
    if (!list.length) return L('Mọi người đang cân bằng 👌', 'Everyone is square 👌') + pendingNote;
    const lines = list.map(t => `• ${who(t.from)} → ${who(t.to)}: ${vnd(t.amount)}`).join('\n');
    const head = q.kind === 'who_unpaid' ? L('Còn cần trả:', 'Still to pay:') : q.kind === 'my_debts' ? L('Các khoản của bạn:', 'Your balances:') : L('Tóm tắt nhóm:', 'Group summary:');
    return `${head}\n${lines}${pendingNote}`;
  }

  /* ---------- main entry: called after the user's @shelly message is added ---------- */
  async function handle(g, text) {
    const R = roster(g), clean = strip(text);
    let pendingMsg = [...g.messages].reverse().find(m => m.type === 'shelly' && m.for === 'me' && m.card?.status === 'open' && m.card.kind === 'ask');
    const pending = pendingMsg ? { need: pendingMsg.card.need, draft: pendingMsg.card.draft } : null;
    let res = null;
    if (isLive() && navigator.onLine) {
      UI.shellyBusy = Object.assign(UI.shellyBusy || {}, { [g.id]: true }); render(); scrollGroup();
      try {
        const ctx = g.shellyContext ? g.messages.filter(m => m.type === 'text' && !has(m.text)).slice(-10).map(m => ({ who: R.byId(m.from)?.ref || '?', text: mask(tx(m.text), R) })) : undefined;
        res = await Cloud.aiGroup({ text: mask(clean, R), members: R.list.map(r => r.ref), me: R.me.ref, context: ctx, pending: pending?.draft, lang: S.lang });
        if (res && res.action === 'unknown') res = null;
        // the deterministic date parser fills in a due date the model missed ("tomorrow", "thứ 6"…)
        const due = NLP.due(clean, clean);
        if (res?.debt && !res.debt.due && due) res.debt.due = due;
        if (res?.expense && !res.expense.due && due) res.expense.due = due;
      } catch (e) { res = null; }   // no AI key, offline or limit reached → rules
      // While the AI was thinking, a sync refresh may have replaced S.groups with fresh copies from the server.
      // Writing the reply to the old object would lose it, so pick up the current one.
      g = findGroup(g.id) || g;
      delete UI.shellyBusy[g.id];
      if (pendingMsg) pendingMsg = g.messages.find(m => m.id === pendingMsg.id) || pendingMsg;
    }
    if (!res) res = rules(clean, g, R, pending);
    if (pendingMsg) { pendingMsg.card.status = 'answered'; if (isLive()) Cloud.setShellyCard(g, pendingMsg.id, { status: 'answered' }).catch(() => { }); }
    const card = resolve(res, g, R);
    card.status = card.kind === 'answer' ? 'done' : 'open';
    const msg = { id: uid('msg'), type: 'shelly', from: 'me', for: 'me', ts: Date.now(), text: cardSummary(card, g), card };
    g.messages.push(msg);
    if ((card.kind === 'expense' || card.kind === 'debt') && S.prefs.shellyAutoSave) await confirm(g, msg, true);
    else afterChange();
    scrollGroup();
  }
  function cardSummary(c, g) {
    if (c.kind === 'answer') return c.text;
    if (c.kind === 'ask' || c.kind === 'nonmember') return c.question;
    const obj = id => id === 'me' ? L('bạn', 'you') : memberName(g, id);
    if (c.kind === 'debt') return L(`${memberName(g, c.from)} nợ ${obj(c.to)} ${vnd(c.amount)}${c.due ? ', hạn ' + fmtDate(c.due, true) : ''}. Đúng không?`, `${memberName(g, c.from)} owes ${obj(c.to)} ${vnd(c.amount)}${c.due ? ', due ' + fmtDate(c.due, true) : ''}. Is that right?`);
    return L(`${c.desc}: ${vnd(c.total)}. Mình chia như sau, bạn kiểm tra nhé:`, `${c.desc}: ${vnd(c.total)}. Here's the split, please check:`);
  }

  /* ---------- saving a confirmed card ---------- */
  async function confirm(g, msg, auto) {
    let c = msg.card;
    try {
      let target = g, other = null;
      if (c.kind === 'debt' && c.target === 'direct') {
        other = c.from === 'me' ? c.to : c.from;
        target = await directWith(g, other);
        // opening the private chat refreshes groups from the server: use the current copies
        g = findGroup(g.id) || g; msg = g.messages.find(m => m.id === msg.id) || msg; c = msg.card;
      }
      const theirs = target === g ? null : target.members.find(m => m.id !== 'me')?.id;
      const map = id => (target === g || id === 'me') ? id : theirs;
      const e = c.kind === 'debt'
        ? { desc: c.desc, total: c.amount, payer: map(c.to), shares: { [map(c.from)]: c.amount }, due: c.due || undefined, via: 'shelly' }
        : { desc: c.desc, total: c.total, payer: c.payer, shares: c.shares, ...(c.payers ? { payers: c.payers } : {}), due: c.due || undefined, via: 'shelly' };
      if (!e.due) delete e.due;
      const payerIds = e.payers ? Object.keys(e.payers) : [e.payer];
      const confirmations = {};
      for (const k of Object.keys(e.shares)) if (!payerIds.includes(k)) confirmations[k] = k === 'me' ? 'confirmed' : 'pending';
      e.confirmations = confirmations;
      const em = { id: uid('msg'), type: 'expense', from: 'me', ts: Date.now(), expense: e };
      target.messages.push(em);
      c.status = 'saved'; c.savedGid = target.id; c.savedMid = em.id; c.auto = !!auto;
      afterChange();
      if (isLive()) { await Cloud.flush(); Cloud.setShellyCard(g, msg.id, { status: 'saved', savedGid: target.id, savedMid: em.id, auto: !!auto }).catch(() => { }); }
      toast(target === g ? L('Đã lưu ✓ Đang chờ mọi người xác nhận', 'Saved ✓ Waiting for others to confirm') : L(`Đã lưu vào chat riêng với ${memberName(g, other)} ✓`, `Saved to your private chat with ${memberName(g, other)} ✓`));
    } catch (err) {
      console.warn(err); toast(L('Chưa lưu được, thử lại nhé', 'Couldn\'t save, please try again'));
    }
  }
  /** Find or create the private 1:1 chat between me and a member of this group. */
  async function directWith(g, memberId) {
    if (isLive()) {
      const dg = await Cloud.openDirect(g, memberId);
      const found = findGroup(dg); if (!found) throw new Error('direct chat not loaded');
      return found;
    }
    const m = g.members.find(x => x.id === memberId);
    let d = S.groups.find(x => x.kind === 'direct' && x.members.some(y => y.id !== 'me' && nm(y.name) === nm(m.name)));
    if (!d) {
      d = { id: uid('g'), kind: 'direct', name: `${S.user.name || L('Bạn', 'You')} & ${m.name}`, emoji: '🤝', settleDay: 31, color: '#EDE7FF', settlements: [],
        members: [{ id: 'me', name: S.user.name || L('Bạn', 'You'), role: 'admin' }, { id: uid('m'), name: m.name, email: m.email || '', role: 'admin' }],
        messages: [{ id: uid('msg'), type: 'sys', from: 'me', ts: Date.now(), text: P('Chat riêng cho các khoản nợ giữa hai bạn.', 'Private chat for debts between the two of you.') }] };
      S.groups.unshift(d);
    }
    return d;
  }
  /** Personal record only the asker sees (for someone who isn't on Goldshell or in the group). */
  function keepPersonal(c) {
    const d = c.draft?.debt, e = c.draft?.expense;
    const name = c.names[0];
    if (d) {
      const dir = d.to_ref && !d.to_name ? 'in' : 'out';
      S.informal.push({ id: uid('inf'), dir, person: name, amount: d.amount, desc: P(d.desc || 'Khoản nợ', d.desc || 'Debt'), due: d.due || null, status: 'pending', created: todayISO(), source: 'shelly' });
      return true;
    }
    if (e && e.total) {
      const part = (e.parts || []).find(p => p.name === name);
      const amount = part?.mode === 'exact' && part.value ? part.value : Math.round(e.total / Math.max(1, (e.parts || []).length) / 1000) * 1000;
      S.informal.push({ id: uid('inf'), dir: 'in', person: name, amount, desc: P(e.desc || 'Chi tiêu chung', e.desc || 'Shared cost'), due: e.due || null, status: 'pending', created: todayISO(), source: 'shelly' });
      return true;
    }
    return false;
  }
  return { has, strip, roster, findNames, mask, rules, resolve, answer, handle, confirm, directWith, keepPersonal, cardSummary };
})();
if (typeof module !== 'undefined') module.exports = { GroupShelly };
