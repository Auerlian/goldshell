// Renders every tab, screen and the new sheets with a stub DOM, in demo and signed-in mode.
// Catches runtime errors in templates; it does not talk to any server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const el = () => ({ innerHTML: '', textContent: '', value: '', dataset: {}, style: {}, scrollTop: 0, offsetWidth: 0, checked: false,
  classList: { add() { }, remove() { }, toggle() { }, contains: () => false }, querySelector: () => null, querySelectorAll: () => [],
  focus() { }, appendChild() { }, remove() { }, replaceWith() { }, addEventListener() { } });
function boot(live) {
  const nodes = {}, store = new Map();
  const ctx = vm.createContext({
    console, crypto: globalThis.crypto, Intl, Date, Math, JSON, URL, URLSearchParams, TextEncoder, setTimeout: () => 0, clearTimeout() { }, requestAnimationFrame: () => 0, cancelAnimationFrame() { }, FileReader: class { }, Image: class { },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() { }, removeItem() { } },
    navigator: { onLine: true }, location: { protocol: 'http:', origin: 'http://localhost', href: 'http://localhost/' },
    document: { documentElement: {}, querySelector: s => (nodes[s] ||= el()), querySelectorAll: () => [], addEventListener() { }, createElement: el, body: el() },
    window: {}, history: { replaceState() { } }
  });
  ctx.globalThis = ctx;
  const files = ['js/config.js', 'vendor/qrcode-generator-1.5.2.js', 'js/core.js', 'js/engine.js', 'js/data.js', 'js/debts.js', 'js/demo-data.js', 'js/visual.js', 'js/nlp.js', 'js/banks.js', 'js/vietqr.js', 'js/split.js',
    live ? null : 'js/cloud.js', 'js/chat.js', 'js/ui-home.js', 'js/ui-wallet.js', 'js/ui-groups.js', 'js/group-shelly.js', 'js/ui-other.js', 'js/ui-debts.js', 'js/products.js', 'js/lenders.js', 'js/ui-products.js', 'js/ui-account.js', 'js/main.js'].filter(Boolean);
  if (live) vm.runInContext(`var Cloud = { enabled: true, live: true, boot: () => new Promise(() => { }), isNew: false, schedule() { }, demoData: () => null, pushStatus: async () => 'off', saveProfile: async () => { } };`, ctx);
  for (const f of files) vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f });
  vm.runInContext(`S = seedState('vi', 'Test'); S.onboarded = true; S.payees = {};
    if (${live}) { S.profile = { email: 'test@example.com', bank_bin: '970436', bank_account: '0011001234567', bank_name: 'TEST' };
      S.groups[0].members[1].placeholder = true; S.groups[0].members[2].bank = { bin: '970415', account: '1234567890', name: 'B' }; }`, ctx);
  return { run: c => vm.runInContext(c, ctx), sheet: () => nodes['#sheet']?.innerHTML || '' };
}

for (const live of [false, true]) {
  test(`renders everything (${live ? 'signed-in' : 'demo'})`, async () => {
    const a = boot(live);
    for (const lang of ['vi', 'en']) {
      a.run(`S.lang = '${lang}'`);
      for (const t of ['home', 'wallet', 'groups', 'profile']) assert.ok(a.run(`TABS.${t}()`).length > 100, t);
      assert.ok(a.run(`SCREENS.notifs()`).includes('data-act="back"'), 'notifications screen');
      a.run(`SCREENS.chat(); SCREENS.agg({ tab: 'in' }); SCREENS.agg({ tab: 'out' }); SCREENS.loan({ id: S.loans[0].id }); SCREENS.planner({}); SCREENS.stress({}); SCREENS.campaign({ id: 'c_saomai' })`);
      a.run(`S.groups.forEach(g => SCREENS.group({ id: g.id }))`);
      // every Shelly card kind, in both the asker's and another member's view
      a.run(`(() => { const g = S.groups[0], o = g.members[1].id;
        const cards = [{ kind: 'answer', status: 'done', text: 'x' }, { kind: 'ask', status: 'open', need: 'payer', chips: ['An'] },
          { kind: 'nonmember', status: 'open', names: ['Hung'] }, { kind: 'debt', status: 'open', from: o, to: 'me', amount: 100000, desc: 'd', due: '2030-01-01', target: 'direct' },
          { kind: 'expense', status: 'open', desc: 'e', total: 300000, payer: 'me', payers: { me: 200000, [o]: 100000 }, shares: { me: 150000, [o]: 150000 } },
          { kind: 'expense', status: 'saved', savedGid: 'g_x', savedMid: 'm_x', desc: 'e', total: 1, payer: 'me', shares: { me: 1 } }];
        for (const from of ['me', o]) for (const card of cards) g.messages.push({ id: uid('msg'), type: 'shelly', from, for: from, text: 't', card });
        g.messages.push({ id: uid('msg'), type: 'expense', from: 'me', deletedAt: 1, expense: { desc: 'gone', total: 1, payer: 'me', shares: { me: 1 }, confirmations: {} } });
        const html = SCREENS.group({ id: g.id });
        if (!/gc-run in shelly/.test(html) || !/gc-rec/.test(html)) throw new Error('shelly not rendered');
        groupInfo(g.id); g.kind = 'direct'; SCREENS.group({ id: g.id }); groupInfo(g.id); g.kind = 'group'; })()`);
      if (live) { a.run(`S.invites = [{ id: 'i1', group_name: 'Trip', emoji: '🌲', invited_by: 'An' }]`); assert.match(a.run(`TABS.groups()`), /inviteAccept/); }
      assert.equal((a.run(`SCREENS.library({})`).match(/class="gsc-card"/g) || []).length, 6, 'library shows 6 cards');
      assert.match(a.run(`TABS.home()`), /top-carousel[^]*gsc-card/, 'credit cards are in the top carousel');
      assert.doesNotMatch(a.run(`TABS.home()`), /lib-strip/, 'no separate library section on home');
      assert.doesNotMatch(a.run(`campaignCarousel()`), /SaoMai|Lotus|Bamboo/, 'carousel only has Goldshell campaigns');
      a.run(`UI.cmp = ['tcb-everyday', 'acb-visa-gold']; compareSheet(); UI.cmp = []`);
      a.run(`render(); profileSheet(); aboutSheet(); privacySheet(); notifPrefsSheet(); recordSheet(S.informal[0].id); remindSheet(S.informal[0].id); openSettle(S.groups[0].id); groupInfo(S.groups[0].id); addLoanSheet()`);
      a.run(`S.onboarded = false; UI.onb = 2; renderOnboarding(); S.onboarded = true; renderSignIn()`);
    }
    // quick pay for every target kind
    const l = a.run('S.loans[0].id'), r = a.run("S.informal.find(x => x.dir === 'out').id"), g = a.run('S.groups[0].id');
    for (const ds of [{ kind: 'loan', id: l }, { kind: 'extra', id: l, amount: 1e6 }, { kind: 'informal', id: r }, { kind: 'group', gid: g, to: a.run("S.groups[0].members[2].id"), amount: 50000 }]) {
      a.run(`UI.flow = null; startQuickPay(${JSON.stringify(ds)})`);
    }
    if (live) {
      a.run(`startQuickPay({ kind: 'group', gid: '${g}', to: S.groups[0].members[2].id, amount: 50000 })`);
      assert.match(a.sheet(), /<svg[^>]+VietQR/, 'group member with a bank account gets a real QR');
      a.run(`bankSheet(); importSheet(); groupInfo(S.groups[0].id); aiConsentSheet(() => {})`);
      assert.match(a.run(`groupMsg(S.groups[0], S.groups[0].messages.find(m => m.type === 'expense'))`), /exp-card/);
    }
  });
}
