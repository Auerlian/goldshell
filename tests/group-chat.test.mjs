import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
// the group chat screen needs the UI scripts on top of the core ones
const app = loadApp();
for (const f of ['js/visual.js', 'js/ui-groups.js']) vm.runInContext(readFileSync(f, 'utf8'), app.ctx, { filename: f });
const T0 = new Date(2026, 11, 18, 6, 40).getTime(), min = 60000;
app.run(`S.lang = 'en'; var shellyBusy; G = { id: 'gx', kind: 'group', name: 'Hihi baby', emoji: '👥', settleDay: 31, settlements: [],
  members: [{ id: 'me', name: 'Test', role: 'admin' }, { id: 'm_l', name: 'Khánh Linh' }],
  messages: [
    { id: 'a', type: 'text', from: 'm_l', text: 'Helloo?', ts: ${T0} },
    { id: 'b', type: 'sys', from: 'm_l', text: 'Accepted the invite and joined', ts: ${T0 + min} },
    { id: 'c', type: 'text', from: 'me', text: 'Hey baby x', ts: ${T0 + 2 * min} },
    { id: 'd', type: 'text', from: 'me', text: 'Really?', ts: ${T0 + 2 * min} },
    { id: 'e', type: 'text', from: 'm_l', text: 'Okay', ts: ${T0 + 3 * min} },
    { id: 'f', type: 'text', from: 'm_l', text: 'Got it now', ts: ${T0 + 3 * min} },
    { id: 'g', type: 'text', from: 'm_l', text: '@shelly James ordered me a coffee for 100k <b>', ts: ${T0 + 4 * min} },
    { id: 'h', type: 'shelly', from: 'm_l', for: 'm_l', text: 't', ts: ${T0 + 4 * min}, card: { kind: 'debt', status: 'open', from: 'm_l', to: 'me', amount: 100000, desc: 'Coffee' } },
    { id: 'i', type: 'text', from: 'm_l', text: 'later', ts: ${T0 + 60 * min} }
  ] }; S.groups = [G];`);
const html = () => app.run(`SCREENS = { group: groupScreen }; groupScreen({ id: 'gx' })`);
const count = (h, re) => (h.match(re) || []).length;
test('consecutive messages from one sender form one run with one name and one avatar', () => {
  const h = html();
  // runs: Linh(Helloo) · me(2) · Linh(3) · Shelly(card) · [time] Linh(later)
  assert.equal(count(h, /class="gc-run /g), 5);
  assert.equal(count(h, /class="gc-name">Khánh Linh</g), 3, 'name once per incoming run');
  assert.equal(count(h, /class="gc-av"/g), 4, 'one avatar per incoming run, none for my messages');
  assert.equal(count(h, /class="gc-bub"/g), 7);
});
test('time separators at the start and after a 15-minute gap; system lines are muted text', () => {
  const h = html();
  assert.equal(count(h, /class="gc-time"/g), 2);
  assert.match(h, /gc-time">[^<]*06:40/);
  assert.match(h, /class="gc-sys">Accepted the invite and joined/);
});
test('@Shelly is highlighted and message text is escaped', () => {
  const h = html();
  assert.match(h, /<span class="gc-mention">@Shelly<\/span> James ordered/);
  assert.doesNotMatch(h, /100k <b>/); assert.match(h, /100k &lt;b&gt;/);
});
test('Shelly card: names and amounts come from the record; only the asker can confirm', () => {
  const h = html();
  assert.match(h, /gc-run in shelly/);
  assert.match(h, /New debt/); assert.match(h, /100,000/); assert.match(h, /Coffee/);
  assert.match(h, /<span>Paid by<\/span><b>You<\/b>/); assert.match(h, /<span>Owed by<\/span><b>Khánh Linh<\/b>/);
  assert.doesNotMatch(h, /data-act="shConfirm"/, 'I did not ask, so I cannot confirm');
  assert.match(h, /Waiting for Khánh Linh to confirm/);
  app.run(`G.messages.find(m => m.id === 'h').from = 'me'`);
  const mine = html();
  assert.match(mine, /data-act="shConfirm"/); assert.match(mine, /data-act="shEdit"/);
  app.run(`G.messages.find(m => m.id === 'h').from = 'm_l'`);
});
test('summary: settled shows a check and no Settle up button; a balance shows the amount and the action', () => {
  const h = html();
  assert.match(h, /You're all settled up/); assert.match(h, /No outstanding payments/);
  assert.doesNotMatch(h, /gc-settle/);
  app.run(`G.messages.push({ id: 'x', type: 'expense', from: 'm_l', ts: ${T0 + 61 * min}, expense: { desc: 'Lunch', total: 200000, payer: 'm_l', shares: { me: 100000, m_l: 100000 }, confirmations: { me: 'confirmed' } } })`);
  const owe = html();
  assert.match(owe, /You owe ₫100,000|You owe 100,000/); assert.match(owe, /to Khánh Linh/); assert.match(owe, /class="gc-settle"/);
  app.run(`G.messages.pop()`);
});
test('composer: plus menu, @ inside the field, send button, placeholder', () => {
  const h = html();
  assert.match(h, /data-act="groupMore"/); assert.match(h, /placeholder="Message or @Shelly…"/);
  assert.match(h, /<form id="groupForm" class="gc-field"[^]*data-act="mentionShelly"[^]*<\/form>/);
  assert.match(h, /data-act="groupSend"/);
  app.run(`S.lang = 'vi'`); assert.match(html(), /Nhắn tin hoặc @Shelly…/); assert.match(html(), /Bạn đã cân bằng/); app.run(`S.lang = 'en'`);
});
