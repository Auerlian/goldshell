import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
const app = loadApp();
// a signed-out group: me (Test), James, An, Mai
app.run(`S.lang = 'en'; G = { id: 'g1', kind: 'group', members: [{ id: 'me', name: 'Test', role: 'admin' }, { id: 'm_j', name: 'James' }, { id: 'm_a', name: 'An' }, { id: 'm_m', name: 'Mai' }], messages: [], settlements: [], settleDay: 31 };`);
const plain = v => JSON.parse(JSON.stringify(v));
const parse = text => plain(app.run(`(() => { const R = GroupShelly.roster(G); return GroupShelly.resolve(GroupShelly.rules(GroupShelly.strip(${JSON.stringify(text)}), G, R, null), G, R); })()`));

test('mention detection', () => {
  assert.equal(app.run(`GroupShelly.has('@shelly hi')`), true);
  assert.equal(app.run(`GroupShelly.has('email me@shelly.com')`), false);
});
test('user scenario: "James owe me 100k, said he would pay me tomorrow" → personal debt with due date', () => {
  const c = parse('@shelly James owes me 100k, said he would pay me tomorrow');
  assert.equal(c.kind, 'debt'); assert.equal(c.from, 'm_j'); assert.equal(c.to, 'me'); assert.equal(c.amount, 100000);
  assert.equal(c.target, 'direct', 'between two people → private chat, not group balances');
  assert.equal(c.due, app.run(`addDays(todayISO(), 1)`));
});
test('Vietnamese: "Mai nợ mình 200k" and "mình nợ An 50k"', () => {
  const a = parse('@shelly Mai nợ mình 200k'); assert.equal(a.kind, 'debt'); assert.equal(a.from, 'm_m'); assert.equal(a.to, 'me');
  const b = parse('@shelly mình nợ An 50k'); assert.equal(b.from, 'me'); assert.equal(b.to, 'm_a'); assert.equal(b.amount, 50000);
});
test('non-member is caught and offered options', () => {
  const c = parse('@shelly Hung owes me 300k');
  assert.equal(c.kind, 'nonmember'); assert.deepEqual(c.names, ['Hung']);
});
test('split with everyone, someone takes 2 shares', () => {
  const c = parse('@shelly hotpot 600k I paid, split with everyone, Mai 2 shares');
  assert.equal(c.kind, 'expense'); assert.equal(c.payer, 'me'); assert.equal(c.total, 600000);
  assert.deepEqual(c.shares, { m_m: 240000, me: 120000, m_j: 120000, m_a: 120000 });
});
test('split with exact amounts for some people', () => {
  const c = parse('@shelly dinner 500k, I paid, split with An 100k and Mai');
  assert.equal(c.kind, 'expense'); assert.equal(c.shares.m_a, 100000); assert.equal(c.shares.m_m + c.shares.me, 400000);
});
test('missing payer → follow-up question with member chips', () => {
  const c = parse('@shelly chia 300k với An và Mai');
  assert.equal(c.kind, 'ask'); assert.equal(c.need, 'payer'); assert.ok(c.chips.includes('James'));
  // answering the follow-up completes it
  const r = plain(app.run(`(() => { const R = GroupShelly.roster(G); return GroupShelly.resolve(GroupShelly.rules('An', G, R, { need: 'payer', draft: ${JSON.stringify(c.draft)} }), G, R); })()`));
  assert.equal(r.kind, 'expense'); assert.equal(r.payer, 'm_a'); assert.equal(Object.values(r.shares).reduce((a, b) => a + b, 0), 300000);
});
test('parts that do not add up → asks instead of guessing', () => {
  const c = parse('@shelly dinner 500k, I paid, split with An 300k and Mai 300k');
  assert.equal(c.kind, 'ask'); assert.equal(c.need, 'fix');
});
test('questions are answered from the group maths', () => {
  app.run(`G.messages.push({ id: 'e1', type: 'expense', from: 'me', expense: { desc: 'x', total: 300000, payer: 'me', shares: { me: 100000, m_j: 200000 }, confirmations: { m_j: 'confirmed' } } })`);
  const c = parse('@shelly how much does James owe me?');
  assert.equal(c.kind, 'answer'); assert.match(c.text, /James owes you ₫200,000/);
  assert.match(parse('@shelly who hasn\'t paid?').text, /James → You: ₫200,000/);
});
test('names are masked as M1, M2… before going to the AI', () => {
  const m = app.run(`GroupShelly.mask('James owes Mai 100k, email james@x.com', GroupShelly.roster(G))`);
  assert.doesNotMatch(m, /James|Mai|james@x/); assert.match(m, /M2 owes M4/);
});
test('multi-payer expenses count in balances; deleted ones do not', () => {
  const b = plain(app.run(`groupBalances({ members: [{ id: 'me' }, { id: 'a' }], settlements: [], messages: [
    { type: 'expense', expense: { total: 200000, payer: 'me', payers: { me: 150000, a: 50000 }, shares: { me: 100000, a: 100000 }, confirmations: { a: 'confirmed' } } },
    { type: 'expense', deletedAt: 1, expense: { total: 999000, payer: 'me', shares: { a: 999000 }, confirmations: { a: 'confirmed' } } } ] }).bal`));
  assert.deepEqual(b, { me: 50000, a: -50000 });
});
test('signed in: Shelly\'s reply survives a sync refresh that replaces the group while the AI is thinking', async () => {
  const live = loadApp();
  live.run(`S.lang = 'en'; navigator.onLine = true; var rendered = 0, render = () => { rendered++; }, scrollGroup = () => {}, afterChange = () => {}, toast = () => {};
    S.groups = [{ id: 'g9', kind: 'group', members: [{ id: 'me', name: 'Test', role: 'admin' }, { id: 'm_l', name: 'Linh' }, { id: 'm_r', name: 'Ruben' }], messages: [], settlements: [], settleDay: 31 }];
    var Cloud = { live: true, flush: async () => {}, setShellyCard: async () => {},
      // the realtime refresh lands while Gemini is still answering: S.groups gets fresh objects
      aiGroup: async () => { S.groups = JSON.parse(JSON.stringify(S.groups)); return { action: 'expense', expense: { desc: 'Coffee', total: 90000, payers: [{ ref: 'M1', amount: null }], parts: [{ ref: 'M1', mode: 'equal' }, { ref: 'M2', mode: 'equal' }, { ref: 'M3', mode: 'equal' }] } }; } };`);
  await live.run(`GroupShelly.handle(S.groups[0], '@shelly coffee 90k I paid, split with everyone')`);
  const msgs = plain(live.run(`findGroup('g9').messages`));
  assert.equal(msgs.length, 1, 'the reply is on the group that is actually shown and synced');
  assert.equal(msgs[0].type, 'shelly'); assert.equal(msgs[0].card.kind, 'expense'); assert.equal(msgs[0].card.total, 90000);
  assert.equal(live.run(`!!UI.shellyBusy.g9`), false, 'the thinking indicator is cleared');
  assert.ok(live.run('rendered') >= 1, 'the thinking indicator was shown');
});
