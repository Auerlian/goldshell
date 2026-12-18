'use strict';
/* =========================================================
   Goldshell – core utilities: state, i18n, dates, money, UI shell
   ========================================================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// ids are shared with the server (group messages are global), so they must be globally unique
const uid = (p = 'id') => p + '_' + (globalThis.crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = a => a.reduce((x, y) => x + (+y || 0), 0);
const round1k = n => Math.round(n / 1000) * 1000;

/* ---------- global state ---------- */
let S = null;                       // persisted state
const UI = { tab: 'home', stack: [], flow: null, scenario: null, priority: null, chatBusy: false, aggTab: 'in', inFilter: 'all', showWhy: false, projMode: 'plan' };

/* ---------- i18n ---------- */
const preLang = () => { try { return localStorage.getItem('gs.lang') || 'vi'; } catch (e) { return 'vi'; } };
const L = (vi, en) => (S ? S.lang : preLang()) === 'en' ? en : vi;      // inline bilingual string
const P = (vi, en) => ({ vi, en });                           // stored bilingual pair
const tx = p => p == null ? '' : typeof p === 'string' ? p : ((S && S.lang === 'en') ? (p.en ?? p.vi) : (p.vi ?? p.en));

/* ---------- dates (ISO yyyy-mm-dd, local time) ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayD = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const todayISO = () => iso(todayD());
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (s, n) => { const d = parseISO(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
const monthsBetween = (a, b) => { const x = parseISO(a), y = parseISO(b); return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth()); };
const endOfMonth = s => { const d = parseISO(s); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
const ymKey = s => s.slice(0, 7);
const dateIn = (ym, day) => { const [y, m] = ym.split('-').map(Number); const last = new Date(y, m, 0).getDate(); return `${y}-${pad(m)}-${pad(Math.min(day, last))}`; };
const shiftYM = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDate(s, withYear) {
  if (!s) return L('Chưa hẹn', 'No date');
  const d = parseISO(s);
  return S.lang === 'en'
    ? `${d.getDate()} ${MONTHS_EN[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`
    : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}${withYear ? '/' + d.getFullYear() : ''}`;
}
function relDate(s) {
  if (!s) return L('Chưa hẹn ngày', 'No date set');
  const n = daysBetween(todayISO(), s);
  if (n === 0) return L('Hôm nay', 'Today');
  if (n === 1) return L('Ngày mai', 'Tomorrow');
  if (n < 0) return L(`Quá hạn ${-n} ngày`, `${-n} day${-n > 1 ? 's' : ''} overdue`);
  if (n <= 7) return L(`${n} ngày nữa`, `In ${n} days`);
  return fmtDate(s);
}
const fmtMonth = ym => { const m = +ym.split('-')[1]; return S.lang === 'en' ? MONTHS_EN[m - 1] : 'T' + m; };
const fmtMonthYear = s => { const d = parseISO(s); return S.lang === 'en' ? `${MONTHS_EN[d.getMonth()]} ${d.getFullYear()}` : `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`; };
function timeAgo(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return L('Vừa xong', 'Just now');
  if (m < 60) return L(`${m} phút trước`, `${m}m ago`);
  const h = Math.round(m / 60);
  if (h < 24) return L(`${h} giờ trước`, `${h}h ago`);
  const d = Math.round(h / 24);
  return L(`${d} ngày trước`, `${d}d ago`);
}

/* ---------- money ---------- */
function vnd(n) {
  n = Math.round(n || 0);
  return S.lang === 'en' ? (n < 0 ? '-₫' : '₫') + Math.abs(n).toLocaleString('en-US') : n.toLocaleString('vi-VN') + ' ₫';
}
function vshort(n) {
  n = Math.round(n || 0);
  const a = Math.abs(n), sg = n < 0 ? '-' : '';
  const f = (x, d) => { const s = (+x.toFixed(d)).toString(); return S.lang === 'en' ? s : s.replace('.', ','); };
  if (a >= 1e9) return sg + f(a / 1e9, a >= 1e10 ? 0 : 1) + L(' tỷ', 'B');
  if (a >= 1e6) return sg + f(a / 1e6, a >= 1e8 ? 0 : (a >= 1e7 ? 1 : 2)) + L(' tr', 'M');
  if (a >= 1e3) return sg + Math.round(a / 1e3) + 'k';
  return sg + a + (S.lang === 'en' ? '' : 'đ');
}
const pct = (n, d = 1) => (S.lang === 'en' ? (+n.toFixed(d)).toString() : (+n.toFixed(d)).toString().replace('.', ',')) + '%';
const num1 = (n, d = 1) => S.lang === 'en' ? (+n.toFixed(d)).toString() : (+n.toFixed(d)).toString().replace('.', ',');

/* ---------- persistence ---------- */
const STORE = 'goldshell.v1';
function loadState() { try { const r = localStorage.getItem(STORE); if (r) return JSON.parse(r); } catch (e) { } return null; }
// Demo mode keeps everything in this browser. Signed-in mode keeps a per-user cache and syncs to the cloud.
function save() {
  if (typeof Cloud !== 'undefined' && Cloud.live) return Cloud.schedule();
  try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { }
}
const isLive = () => typeof Cloud !== 'undefined' && Cloud.live;

/* ---------- toast / sheet / celebration ---------- */
let toastTimer = null;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${msg}</span>${undo ? `<button data-act="toastUndo">${L('Hoàn tác', 'Undo')}</button>` : ''}`;
  t.classList.add('show');
  UI.toastUndo = undo || null;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); UI.toastUndo = null; }, undo ? 5200 : 2600);
}

function openSheet(html, cls = '') {
  const sh = $('#sheet');
  clearTimeout(UI.sheetClear); cancelAnimationFrame(UI.sheetRaf);
  const wasOpen = sh.classList.contains('open');
  sh.innerHTML = `<div class="sheet-backdrop" data-act="closeSheet"></div><div class="sheet-panel ${cls}" role="dialog" aria-modal="true"><div class="sheet-handle"></div><div class="sheet-body">${html}</div></div>`;
  if (wasOpen) sh.classList.add('open');
  else UI.sheetRaf = requestAnimationFrame(() => requestAnimationFrame(() => sh.classList.add('open')));
}
function setSheet(html) {
  const b = $('#sheet .sheet-body');
  if (!b) return openSheet(html);
  b.innerHTML = html;
  b.scrollTop = 0;
}
function closeSheet() {
  const sh = $('#sheet');
  cancelAnimationFrame(UI.sheetRaf); clearTimeout(UI.sheetClear);
  sh.classList.remove('open');
  UI.flow = null;
  UI.sheetClear = setTimeout(() => { if (!sh.classList.contains('open')) sh.innerHTML = ''; }, 260);
}

function celebrate() {
  const c = $('#confetti');
  const colors = ['#FFC400', '#1C1B18', '#FFE38A', '#7FD1A8', '#F59C86', '#B9A8FF'];
  let h = '';
  for (let i = 0; i < 46; i++) {
    const left = Math.random() * 100, delay = Math.random() * .4, dur = 1.4 + Math.random() * 1.1, rot = Math.random() * 360;
    h += `<i style="left:${left}%;background:${colors[i % colors.length]};animation-delay:${delay}s;animation-duration:${dur}s;transform:rotate(${rot}deg)"></i>`;
  }
  c.innerHTML = h;
  c.classList.add('go');
  setTimeout(() => { c.classList.remove('go'); c.innerHTML = ''; }, 2800);
}

/* ---------- navigation ---------- */
function go(tab) {
  UI.tab = tab; UI.stack = [];
  render();
  const m = $('#main'); if (m) m.scrollTop = 0;
}
function push(screen, params = {}) {
  UI.stack.push({ screen, params, fresh: true });
  render();
}
function back() { UI.stack.pop(); render(); }

/* ---------- small html helpers ---------- */
const initials = n => (n || '?').trim().split(/\s+/).slice(-1)[0].charAt(0).toUpperCase();
const AV_COLORS = ['#FFE9A8', '#E3F1FF', '#E3F5EA', '#FFE8D9', '#EDE7FF', '#FFE0EC'];
function avatar(name, size = 40, emoji) {
  let h = 0; for (const ch of (name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const bg = AV_COLORS[h % AV_COLORS.length];
  return `<span class="av" style="width:${size}px;height:${size}px;background:${bg};font-size:${Math.round(size * .42)}px">${emoji || esc(initials(name))}</span>`;
}
const demoTag = () => `<span class="demo-tag">${L('Mẫu', 'Demo')}</span>`;
/** Shown on summaries and simulations that include fictional demo records. */
const demoNote = () => (typeof DemoData !== 'undefined' && DemoData.hasDemo()) ? `<div class="demo-note" role="note">${L('Có dữ liệu mẫu hư cấu để bạn khám phá. Xoá trong Cá nhân → Xoá dữ liệu mẫu.', 'Includes fictional demo data so you can explore. Remove it in Profile → Clear demo data.')}</div>` : '';
const simTag = (txt) => `<span class="sim">${txt || L('Mô phỏng', 'Simulated')}</span>`;
