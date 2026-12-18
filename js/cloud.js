'use strict';
/* =========================================================
   Goldshell – cloud layer (Supabase).
   - Sign in with Google (Supabase Auth OAuth with PKCE; Supabase creates the account)
   - Loads the signed-in user's data into the global state `S`
   - Syncs local changes back: every save() schedules a diff-based push
       personal:  user_state (settings blob) + user_records (informal, loan, payment)
       groups:    groups / group_members / group_messages / expense_confirmations
   - Realtime updates for groups and for debts confirmed via public links
   - Confirmation links, group invites, web push, AI calls, account deletion
   The UI keeps working on the in-memory `S`; this module translates to and from the server.
   In groups the client calls the current user 'me'; on the server each member has a real id (g.meId).
   ========================================================= */
const Cloud = (() => {
  const C = (typeof GS_CONFIG !== 'undefined') ? GS_CONFIG : {};
  const enabled = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase);
  const DEMO_STORE = 'goldshell.v1';
  const SEED_GROUPS = ['g_cafe', 'g_dalat'];
  const STATE_KEYS = ['lang', 'onboarded', 'user', 'tone', 'prefs', 'finance', 'chat', 'events', 'read', 'snooze', 'applications', 'unlocked', 'payees', 'demo'];
  const KINDS = { informal: 'informal', loans: 'loan', payments: 'payment' };
  let sb = null, user = null, live = false, isNew = false;
  let synced = { state: '', rec: { informal: {}, loan: {}, payment: {} }, groups: {} };
  let timer = null, chain = Promise.resolve(), dirty = false, channel = null;
  const sitePath = () => (C.SITE_URL || location.origin).replace(/\/$/, '');

  /* ---------------- small helpers ---------------- */
  const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
  const sha256 = async s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const clone = o => JSON.parse(JSON.stringify(o));
  const cacheKey = () => `goldshell.u.${user.id}`;
  const pendingKey = () => cacheKey() + '.pending';
  const enqueue = fn => (chain = chain.then(fn).catch(e => { console.warn('[cloud]', e); }));
  function check({ data, error }) { if (error) throw error; return data; }
  async function fnCall(name, body) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      let detail = null;
      try { detail = await error.context?.json(); } catch (e) { }
      const err = new Error(detail?.error || error.message); err.code = detail?.error; throw err;
    }
    return data;
  }

  /* ---------------- auth: Sign in with Google (Supabase OAuth, PKCE) ---------------- */
  async function startGoogleLogin() {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: sitePath() + '/', queryParams: { prompt: 'select_account' } }
    });
    if (error) throw error;
  }

  /** Runs once at startup. Returns 'live' (S loaded), 'signedOut', or 'error'. */
  async function boot() {
    if (!enabled) return 'signedOut';
    sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' } });
    const url = new URL(location.href);
    const join = url.searchParams.get('join'); if (join) sessionStorage.setItem('gs.join', join);
    const tab = url.searchParams.get('tab'); if (tab) sessionStorage.setItem('gs.tab', tab);
    let loginError = null;
    // Back from Google: Supabase redirects with ?code=… (or ?error=…); exchange it using the stored PKCE verifier
    if (url.searchParams.get('code')) {
      try { check(await sb.auth.exchangeCodeForSession(url.searchParams.get('code'))); } catch (e) { loginError = e; console.warn('[cloud] login failed', e); }
    } else if (url.searchParams.get('error')) {
      loginError = new Error(url.searchParams.get('error_description') || url.searchParams.get('error'));
    }
    if (url.search) history.replaceState(null, '', url.pathname + url.hash);
    if (loginError) { sessionStorage.setItem('gs.loginError', loginError.code || loginError.message || 'login_failed'); }
    const { data } = await sb.auth.getSession();
    if (!data.session) return 'signedOut';
    user = data.session.user;
    sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && live) location.reload(); });
    // Unsent changes from the last visit (e.g. the user refreshed right after adding something):
    // send them first, otherwise loading the server copy would throw them away.
    if (localStorage.getItem(pendingKey()) && loadCache()) {
      live = true; dirty = true;
      try { await push(); } catch (e) { }
      live = false;
      if (dirty) {                                    // still offline or failing: keep working from the device copy
        console.warn('[cloud] could not send pending changes yet; using the device copy');
        live = true; subscribe(); clearTimeout(timer); timer = setTimeout(() => enqueue(push), 3000);
        window.addEventListener('online', () => schedule(0));
        return 'live';
      }
    }
    try { await load(); } catch (e) {
      console.warn('[cloud] load failed, using cache', e);
      if (!loadCache()) return 'error';
    }
    live = true;
    subscribe();
    window.addEventListener('online', () => schedule(0));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); else refreshAll(); });
    window.addEventListener('pagehide', () => flush());
    return 'live';
  }
  async function signOut(everywhere = false) {
    await flush().catch(() => { });
    live = false;
    localStorage.removeItem(cacheKey()); localStorage.removeItem(cacheKey() + '.synced'); localStorage.removeItem(pendingKey());
    await sb.auth.signOut({ scope: everywhere ? 'global' : 'local' });
    location.reload();
  }
  async function deleteAccount() {
    await fnCall('delete-account', {});
    live = false;
    localStorage.removeItem(cacheKey()); localStorage.removeItem(cacheKey() + '.synced');
    await sb.auth.signOut({ scope: 'local' }).catch(() => { });
    location.reload();
  }

  /* ---------------- load ---------------- */
  function emptyState(lang) {
    const s = seedState(lang, '');
    Object.assign(s, { loans: [], informal: [], payments: [], groups: [], events: [], chat: [], unlocked: [], applications: [], finance: null, onboarded: false, payees: {} });
    return s;
  }
  async function load() {
    const uid = user.id;
    const [stateRow, records, profile, myMembers] = await Promise.all([
      sb.from('user_state').select('data').eq('user_id', uid).maybeSingle().then(check),
      sb.from('user_records').select('kind,id,data').eq('owner_id', uid).then(check),
      sb.from('profiles').select('*').eq('id', uid).maybeSingle().then(check),
      sb.from('group_members').select('group_id').eq('user_id', uid).then(check)
    ]);
    isNew = !stateRow;
    const lang = stateRow?.data?.lang || localStorage.getItem('gs.lang') || 'vi';
    const s = emptyState(lang);
    if (stateRow) for (const k of STATE_KEYS) if (stateRow.data[k] !== undefined) s[k] = stateRow.data[k];
    s.payees = s.payees || {};
    for (const [col, kind] of Object.entries(KINDS)) s[col] = records.filter(r => r.kind === kind).map(r => r.data);
    s.profile = profileFrom(profile);
    if (!s.user.name && profile?.display_name) s.user.name = profile.display_name;
    if (!s.user.photo && profile?.avatar_url) s.user.photo = profile.avatar_url;
    s.groups = await fetchGroups(myMembers.map(m => m.group_id));
    s.invites = await sb.rpc('my_pending_invites').then(check).catch(() => []);
    S = s;
    markAllSynced(stateRow ? JSON.stringify(stateBlob()) : '');
    saveCache();
  }
  const profileFrom = p => ({ email: p?.email || user?.email || '', bank_bin: p?.bank_bin || '', bank_account: p?.bank_account || '', bank_name: p?.bank_name || '' });

  async function fetchGroups(ids) {
    if (!ids.length) return [];
    const [groups, members, messages] = await Promise.all([
      sb.from('groups').select('*').in('id', ids).then(check),
      sb.from('group_members').select('*').in('group_id', ids).then(check),
      sb.from('group_messages').select('*').in('group_id', ids).order('created_at').then(check)
    ]);
    const expIds = messages.filter(m => m.type === 'expense').map(m => m.id);
    const confs = expIds.length ? check(await sb.from('expense_confirmations').select('*').in('message_id', expIds)) : [];
    return groups.sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(g => groupFromServer(g, members.filter(m => m.group_id === g.id), messages.filter(m => m.group_id === g.id), confs));
  }
  function groupFromServer(g, members, messages, confs) {
    const mine = members.find(m => m.user_id === user.id), meId = mine?.id;
    const map = id => id === meId ? 'me' : id;
    const mapKeys = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [map(k), v]));
    const msgs = messages.map(m => {
      const base = { id: m.id, from: map(m.author_id), ts: Date.parse(m.created_at) };
      if (m.deleted_at) base.deletedAt = Date.parse(m.deleted_at);
      if (m.edited_at) base.editedAt = Date.parse(m.edited_at);
      const b = m.body || {};
      if (m.type === 'expense') {
        const c = {}; confs.filter(x => x.message_id === m.id).forEach(x => { c[map(x.member_id)] = x.status; });
        const e = { desc: b.desc, total: +b.total, payer: map(b.payer), shares: mapKeys(b.shares), confirmations: c };
        if (b.payers) e.payers = mapKeys(b.payers);
        if (b.due) e.due = b.due;
        if (b.via) e.via = b.via;
        return { ...base, type: 'expense', expense: e };
      }
      if (m.type === 'shelly') return { ...base, type: 'shelly', text: b.text, for: map(b.for), card: mapCard(b.card, map) };
      if (m.type === 'settle') return { ...base, type: 'settle', s: { from: map(b.from), to: map(b.to), amount: +b.amount, ts: base.ts } };
      return { ...base, type: m.type, text: b.text };
    });
    return {
      id: g.id, name: g.name, emoji: g.emoji, color: g.color, settleDay: g.settle_day, meId, kind: g.kind || 'group',
      shellyContext: !!g.shelly_context, myStatus: mine?.status || 'active',
      members: members.sort((a, b) => (a.user_id === user.id ? -1 : b.user_id === user.id ? 1 : a.created_at.localeCompare(b.created_at)))
        .map(m => ({ id: map(m.id), name: m.display_name, email: m.email || '', invited: !m.user_id, placeholder: !m.user_id, role: m.role || 'member', status: m.status || 'active', bank: m.bank_bin && m.bank_account ? { bin: m.bank_bin, account: m.bank_account, name: m.bank_name || '' } : null })),
      messages: msgs,
      settlements: msgs.filter(m => m.type === 'settle').map(m => m.s)
    };
  }

  /* ---------------- local cache (fast start, offline) ---------------- */
  function saveCache() {
    if (!user) return;
    try { localStorage.setItem(cacheKey(), JSON.stringify(S)); localStorage.setItem(cacheKey() + '.synced', JSON.stringify(synced)); } catch (e) { }
  }
  function loadCache() {
    try {
      const s = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); if (!s) return false;
      S = s; synced = JSON.parse(localStorage.getItem(cacheKey() + '.synced') || 'null') || synced; return true;
    } catch (e) { return false; }
  }

  /* ---------------- push (local → server) ---------------- */
  function stateBlob() {
    const o = {}; for (const k of STATE_KEYS) o[k] = S[k];
    o.user = Object.assign({}, S.user);
    if (o.user.photo && o.user.photo.length > 60000) o.user.photo = '';           // keep the blob small
    o.chat = (S.chat || []).map(m => m.src ? Object.assign({}, m, { src: null }) : m); // never upload chat images
    return o;
  }
  function markAllSynced(stateStr) {
    synced = { state: stateStr, rec: { informal: {}, loan: {}, payment: {} }, groups: {} };
    for (const [col, kind] of Object.entries(KINDS)) for (const r of S[col]) synced.rec[kind][r.id] = JSON.stringify(r);
    for (const g of S.groups) synced.groups[g.id] = clone(g);
  }
  function schedule(ms = 400) {
    if (!live) return;
    dirty = true; saveCache();
    try { localStorage.setItem(pendingKey(), '1'); } catch (e) { }
    clearTimeout(timer); timer = setTimeout(() => enqueue(push), ms);
  }
  function flush() { clearTimeout(timer); return enqueue(push); }

  async function push() {
    if (!live || !dirty) return;
    dirty = false;
    try {
      await pushState(); await pushRecords();
      // one group failing must not block the others (or the personal data above)
      let failed = null;
      for (const g of S.groups) { try { await pushGroup(g); } catch (e) { failed = failed || { g, e }; } }
      saveCache();
      if (!failed && !dirty) try { localStorage.removeItem(pendingKey()); } catch (e) { }
      if (failed) throw Object.assign(new Error('group sync: ' + (failed.e.message || failed.e)), { group: failed.g });
    } catch (e) {
      dirty = true;
      console.warn('[cloud] push failed, will retry', e);
      if (e.group && !e.group._warned) { e.group._warned = true; toast(L(`Nhóm “${e.group.name}” chưa đồng bộ được, đang thử lại…`, `“${e.group.name}” hasn't synced yet, retrying…`)); }
      clearTimeout(timer); timer = setTimeout(() => enqueue(push), 15000);
    }
  }
  async function pushState() {
    const blob = stateBlob(), str = JSON.stringify(blob);
    if (str === synced.state) return;
    check(await sb.from('user_state').upsert({ user_id: user.id, data: blob, updated_at: new Date().toISOString() }));
    synced.state = str;
  }
  async function pushRecords() {
    for (const [col, kind] of Object.entries(KINDS)) {
      const prev = synced.rec[kind], cur = {}, up = [];
      for (const r of S[col]) { const s = JSON.stringify(r); cur[r.id] = s; if (prev[r.id] !== s) up.push({ owner_id: user.id, kind, id: r.id, data: r, updated_at: new Date().toISOString() }); }
      const gone = Object.keys(prev).filter(id => !(id in cur));
      for (let i = 0; i < up.length; i += 200) check(await sb.from('user_records').upsert(up.slice(i, i + 200)));
      if (gone.length) check(await sb.from('user_records').delete().eq('owner_id', user.id).eq('kind', kind).in('id', gone));
      synced.rec[kind] = cur;
    }
  }
  async function pushGroup(g) {
    const prev = synced.groups[g.id];
    if (!g.meId) g.meId = uid('m');
    const sid = id => id === 'me' ? g.meId : id;
    const sKeys = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [sid(k), v]));
    const ins = (table, rows) => rows.length ? sb.from(table).upsert(rows, { onConflict: table === 'expense_confirmations' ? 'message_id,member_id' : 'id', ignoreDuplicates: true }).then(check) : null;
    if (!prev) {
      await ins('groups', [{ id: g.id, name: g.name, emoji: g.emoji, color: g.color || null, settle_day: g.settleDay || 31, created_by: user.id, kind: g.kind || 'group' }]);
      const me = g.members.find(m => m.id === 'me');
      if (me) me.role = 'admin';
      await ins('group_members', [{ id: g.meId, group_id: g.id, user_id: user.id, display_name: (me?.name || S.user.name || 'Me').slice(0, 60), email: S.profile?.email || null, role: 'admin', ...bankCols(S.profile) }]);
    } else if (isGroupAdmin(g) && (prev.name !== g.name || prev.emoji !== g.emoji || prev.settleDay !== g.settleDay || prev.color !== g.color || !!prev.shellyContext !== !!g.shellyContext)) {
      // only admins may change settings; a non-admin's local change is dropped on the next refresh
      check(await sb.from('groups').update({ name: g.name, emoji: g.emoji, color: g.color || null, settle_day: g.settleDay, shelly_context: !!g.shellyContext }).eq('id', g.id));
    }
    // members: new placeholders; my own name changes
    const prevMembers = new Map((prev?.members || []).map(m => [m.id, m]));
    await ins('group_members', g.members.filter(m => m.id !== 'me' && !prevMembers.has(m.id))
      .map(m => ({ id: m.id, group_id: g.id, user_id: null, display_name: (m.name || '?').slice(0, 60), email: m.email || null, invited: true, role: 'member' })));
    const me = g.members.find(m => m.id === 'me');
    if (prev && me && prevMembers.get('me')?.name !== me.name) check(await sb.from('group_members').update({ display_name: me.name.slice(0, 60) }).eq('id', g.meId));
    // messages: append-only; only my own messages are created locally
    const prevMsgs = new Map((prev?.messages || []).map(m => [m.id, m]));
    const fresh = g.messages.filter(m => !prevMsgs.has(m.id) && m.from === 'me');
    await ins('group_messages', fresh.map(m => ({
      id: m.id, group_id: g.id, author_id: g.meId, type: m.type, created_at: new Date(m.ts || Date.now()).toISOString(),
      body: m.type === 'expense' ? expenseBody(m.expense, sid)
        : m.type === 'settle' ? { from: sid(m.s.from), to: sid(m.s.to), amount: m.s.amount }
        : m.type === 'shelly' ? { text: m.text, for: sid(m.for || 'me'), card: mapCard(m.card, sid) } : { text: m.text }
    })));
    await ins('expense_confirmations', fresh.filter(m => m.type === 'expense').flatMap(m =>
      Object.entries(m.expense.confirmations).map(([k, v]) => ({ message_id: m.id, member_id: sid(k), status: v }))));
    // confirmation changes on existing expenses (mine, or placeholders on expenses I wrote)
    for (const m of g.messages) {
      const p = prevMsgs.get(m.id); if (!p || m.type !== 'expense') continue;
      for (const [k, v] of Object.entries(m.expense.confirmations)) {
        if (p.expense.confirmations[k] === v) continue;
        check(await sb.from('expense_confirmations').update({ status: v, updated_at: new Date().toISOString() }).eq('message_id', m.id).eq('member_id', sid(k)));
      }
    }
    synced.groups[g.id] = clone(g);
  }
  function expenseBody(e, sid) {
    const sKeys = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [sid(k), v]));
    const b = { desc: e.desc, total: e.total, payer: sid(e.payer), shares: sKeys(e.shares) };
    if (e.payers) b.payers = sKeys(e.payers);
    if (e.due) b.due = e.due;
    if (e.via) b.via = e.via;
    return b;
  }
  /** Shelly cards mention members by id; translate 'me' <-> my server member id. */
  function mapCard(c, f) {
    if (!c) return c;
    const o = clone(c), keys = x => Object.fromEntries(Object.entries(x || {}).map(([k, v]) => [f(k), v]));
    for (const k of ['shares', 'payers']) if (o[k]) o[k] = keys(o[k]);
    for (const k of ['from', 'to', 'payer', 'about']) if (o[k]) o[k] = f(o[k]);
    if (o.draft) o.draft = mapCard(o.draft, f);
    return o;
  }
  const bankCols = p => ({ bank_bin: p?.bank_bin || null, bank_account: p?.bank_account || null, bank_name: p?.bank_name || null });

  /* ---------------- pull (server → local) ---------------- */
  let refreshTimer = null;
  function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => enqueue(refreshGroupsNow), 400); }
  async function refreshGroupsNow() {
    if (dirty) await push();
    const ids = check(await sb.from('group_members').select('group_id').eq('user_id', user.id)).map(m => m.group_id);
    const groups = await fetchGroups(ids);
    S.invites = await sb.rpc('my_pending_invites').then(check).catch(() => S.invites || []);
    // keep local groups that have not reached the server yet
    const pending = S.groups.filter(g => !synced.groups[g.id] && !ids.includes(g.id));
    S.groups = [...pending, ...groups];
    for (const g of groups) synced.groups[g.id] = clone(g);
    saveCache(); rerender();
  }
  async function refreshAll() {
    if (!live) return;
    enqueue(async () => {
      if (dirty) await push();
      const records = check(await sb.from('user_records').select('kind,id,data').eq('owner_id', user.id));
      for (const [col, kind] of Object.entries(KINDS)) {
        const server = records.filter(r => r.kind === kind);
        S[col] = server.map(r => r.data);
        synced.rec[kind] = Object.fromEntries(server.map(r => [r.id, JSON.stringify(r.data)]));
      }
    });
    enqueue(refreshGroupsNow);
  }
  function applyRecord(row) {
    const col = Object.keys(KINDS).find(c => KINDS[c] === row.kind); if (!col) return;
    const list = S[col], i = list.findIndex(r => r.id === row.id), s = JSON.stringify(row.data);
    if (synced.rec[row.kind][row.id] === s) return;
    const localUnchanged = i < 0 || JSON.stringify(list[i]) === synced.rec[row.kind][row.id];
    if (!localUnchanged) return;                               // local edit wins; it will be pushed
    if (i < 0) list.push(row.data); else list[i] = row.data;
    synced.rec[row.kind][row.id] = s;
    if (row.kind === 'informal' && row.data.status === 'confirmed' && row.data.respondedAt) toast(L(`${row.data.person} đã xác nhận khoản ${vshort(row.data.amount)} ✓`, `${row.data.person} confirmed ${vshort(row.data.amount)} ✓`));
    if (row.kind === 'informal' && row.data.status === 'disputed') toast(L(`${row.data.person} báo khoản này chưa đúng`, `${row.data.person} says this isn't right`));
    saveCache(); rerender();
  }
  function subscribe() {
    channel = sb.channel('gs-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_records', filter: `owner_id=eq.${user.id}` }, p => { if (p.new && p.new.data) enqueue(async () => applyRecord(p.new)); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_messages' }, refreshSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_confirmations' }, refreshSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, refreshSoon)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups' }, refreshSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_invites' }, refreshSoon)
      .subscribe();
  }
  function rerender() {
    if (typeof render !== 'function') return;
    if ($('#sheet')?.classList.contains('open')) return;  // don't yank an open form; next render picks it up
    render();
  }

  /* ---------------- profile ---------------- */
  async function saveProfile(fields) {
    const allowed = ['display_name', 'bank_bin', 'bank_account', 'bank_name'];
    const row = Object.fromEntries(Object.entries(fields).filter(([k]) => allowed.includes(k)));
    row.updated_at = new Date().toISOString();
    check(await sb.from('profiles').update(row).eq('id', user.id));
    if ('bank_bin' in fields || 'bank_account' in fields || 'bank_name' in fields) {
      check(await sb.from('group_members').update(bankCols(fields)).eq('user_id', user.id));
    }
    Object.assign(S.profile, Object.fromEntries(Object.entries(row).filter(([k]) => k in S.profile)));
    saveCache();
  }

  /* ---------------- import from the prototype / demo on this device ---------------- */
  function demoData() {
    try {
      const d = JSON.parse(localStorage.getItem(DEMO_STORE) || 'null');
      if (!d || d.v !== 1) return null;
      const notSeed = r => r.source !== 'seed';
      const informal = (d.informal || []).filter(notSeed), loans = (d.loans || []).filter(notSeed);
      const keep = new Set([...informal, ...loans].map(r => r.id));
      const payments = (d.payments || []).filter(p => keep.has(p.refId));
      const groups = (d.groups || []).filter(g => !SEED_GROUPS.includes(g.id));
      const count = informal.length + loans.length + groups.length;
      return count ? { informal, loans, payments, groups, finance: d.finance, count } : null;
    } catch (e) { return null; }
  }
  function importDemo() {
    const d = demoData(); if (!d) return 0;
    const have = col => new Set(S[col].map(r => r.id));
    for (const col of ['informal', 'loans', 'payments']) { const h = have(col); S[col].push(...d[col].filter(r => !h.has(r.id))); }
    const hg = have('groups');
    for (const g of d.groups) if (!hg.has(g.id)) {
      g.members.forEach(m => { if (m.id !== 'me') { m.invited = true; m.placeholder = true; } });
      g.messages = g.messages.filter(m => m.from === 'me' || m.type !== 'text');  // others' chat lines can't be re-authored
      g.messages.forEach(m => { m.from = 'me'; });                                 // the importer becomes the author
      S.groups.push(g);
    }
    if (!S.finance && d.finance) S.finance = d.finance;
    save();
    return d.count;
  }

  /* ---------------- confirmation links & group invites ---------------- */
  async function confirmLink(recordId) {
    await flush();
    const token = randomToken(24);   // 32 url-safe chars
    check(await sb.from('confirm_links').insert({ token_hash: hex(await sha256(token)), owner_id: user.id, record_id: recordId }));
    return `${sitePath()}/confirm#t=${token}`;
  }
  async function inviteLink(gid) {
    await flush();
    if (!synced.groups[gid]) throw new Error('not_synced');
    const code = check(await sb.rpc('group_invite_code', { gid }));
    if (!code) throw new Error('not_admin');
    return `${sitePath()}/?join=${code}`;
  }
  /** Admin: create a real invite for a placeholder member, then try to email it (in-app invite works without email). */
  async function invite(gid, memberId, email) {
    await flush();
    if (!synced.groups[gid]) throw new Error('not_synced');
    // the database creates the invite itself when the member is saved; this is only a fallback
    const { error } = await sb.from('group_invites').insert({ group_id: gid, member_id: memberId, email, invited_by: user.id });
    if (error && error.code !== '23505') throw error;
    try { await fnCall('send-email', { type: 'invite', group_id: gid, member_id: memberId }); return { emailed: true }; }
    catch (e) { return { emailed: false, error: e }; }
  }
  const memberSid = (g, id) => id === 'me' ? g.meId : id;
  const rpcThenRefresh = async (fn, args) => { await flush(); const r = check(await sb.rpc(fn, args)); await enqueue(refreshGroupsNow); return r; };
  const respondInvite = (id, accept) => rpcThenRefresh('respond_invite', { invite_id: id, accept });
  const revokeInvite = id => rpcThenRefresh('revoke_invite', { invite_id: id });
  const listInvites = async gid => check(await sb.from('group_invites').select('id, member_id, email, status, created_at').eq('group_id', gid).eq('status', 'pending'));
  const setRole = (g, mid, role) => rpcThenRefresh('set_member_role', { mid: memberSid(g, mid), new_role: role });
  const removeMember = (g, mid) => rpcThenRefresh('remove_member', { mid: memberSid(g, mid) });
  const openDirect = (g, mid) => rpcThenRefresh('open_direct', { gid: g.id, other_member: memberSid(g, mid) });
  const editExpense = (g, mid, e) => rpcThenRefresh('edit_expense', { mid, new_body: expenseBody(e, id => memberSid(g, id)) });
  const deleteExpense = mid => rpcThenRefresh('delete_expense', { mid });
  async function setShellyCard(g, mid, patch) { await flush(); check(await sb.rpc('set_shelly_card', { mid, patch: mapCard(patch, id => memberSid(g, id)) })); }
  /** Group @shelly: names were already replaced by refs on the client. */
  const aiGroup = payload => fnCall('shelly-ai', Object.assign({ mode: 'group', today: todayISO() }, payload));
  /** Email a debt confirmation link that this user created. */
  const emailConfirm = (recordId, link, to) => fnCall('send-email', { type: 'confirm', record_id: recordId, link, to });
  const previewJoin = code => sb.rpc('preview_group', { code }).then(check);
  async function joinGroup(code, claimId, name) {
    const gid = check(await sb.rpc('join_group', { code, claim_member_id: claimId || null, new_name: name || null }));
    await enqueue(refreshGroupsNow);
    return gid;
  }

  /* ---------------- web push ---------------- */
  const pushSupported = () => !!(C.VAPID_PUBLIC_KEY && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
  function vapidKey() {
    const p = '='.repeat((4 - C.VAPID_PUBLIC_KEY.length % 4) % 4), b = atob((C.VAPID_PUBLIC_KEY + p).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(b, c => c.charCodeAt(0));
  }
  async function pushStatus() {
    if (!pushSupported()) return 'unsupported';
    const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
    return sub ? 'on' : Notification.permission === 'denied' ? 'denied' : 'off';
  }
  async function enablePush() {
    if (!pushSupported()) throw new Error('unsupported');
    if (await Notification.requestPermission() !== 'granted') throw new Error('denied');
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKey() });
    const j = sub.toJSON();
    check(await sb.from('push_subscriptions').upsert({ endpoint: j.endpoint, user_id: user.id, p256dh: j.keys.p256dh, auth: j.keys.auth }));
  }
  async function disablePush() {
    const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }

  /* ---------------- AI (Gemini via the shelly-ai Edge Function) ---------------- */
  /** Replace known contact names, emails and phone numbers before text leaves the device. */
  function mask(text) {
    const names = [...new Set([...S.informal.map(r => r.person), ...S.groups.flatMap(g => g.members.filter(m => m.id !== 'me').map(m => m.name))])]
      .filter(n => n && n.length >= 2).sort((a, b) => b.length - a.length);
    const map = {}; let out = text.replace(/[^@\s]+@[^@\s]+\.[^@\s]+/g, '[email]').replace(/(\+?84|0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}/g, '[SĐT]');
    names.forEach((n, i) => {
      const re = new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[^\\p{L}]|$)`, 'giu');
      if (re.test(out)) { const tag = `Người${i + 1}`; map[tag] = n; out = out.replace(re, `$1${tag}`); }
    });
    return { text: out, unmask: s => (s && map[s]) || s };
  }
  async function aiParse(text) {
    const m = mask(text);
    const r = await fnCall('shelly-ai', { mode: 'parse', text: m.text, today: todayISO() });
    if (r.informal) r.informal.person = m.unmask(r.informal.person);
    return r;
  }
  async function aiExtract(docType, dataUrl) {
    const small = await downscale(dataUrl, 1600);
    return fnCall('shelly-ai', { mode: 'extract', docType, mime: 'image/jpeg', image: small.split(',')[1] });
  }
  function downscale(dataUrl, max) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = rej; img.src = dataUrl;
    });
  }

  return {
    enabled, boot, startGoogleLogin, signOut, deleteAccount, schedule, flush, refreshAll,
    saveProfile, demoData, importDemo, confirmLink, inviteLink, previewJoin, joinGroup, invite, emailConfirm,
    respondInvite, revokeInvite, listInvites, setRole, removeMember, openDirect, editExpense, deleteExpense, setShellyCard, aiGroup, refreshGroups: () => enqueue(refreshGroupsNow),
    pushSupported, pushStatus, enablePush, disablePush, aiParse, aiExtract,
    get live() { return live; }, get isNew() { return isNew; }, get userId() { return user?.id; }, DEMO_STORE
  };
})();
