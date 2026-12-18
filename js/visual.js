'use strict';
/* =========================================================
   Goldshell – Shelly mascot, icons and interactive SVG charts
   ========================================================= */

/* ---------- Shelly the golden turtle ---------- */
function shelly(size = 64, mood = 'happy', cls = '') {
  const K = '#1C1B18';
  const eyes = {
    happy: `<g class="sh-eyes"><ellipse cx="104" cy="46" rx="2.8" ry="3.6" fill="${K}"/><ellipse cx="116" cy="46" rx="2.8" ry="3.6" fill="${K}"/><circle cx="105" cy="44.6" r="1" fill="#fff"/><circle cx="117" cy="44.6" r="1" fill="#fff"/></g>`,
    wink: `<ellipse class="sh-eyes" cx="104" cy="46" rx="2.8" ry="3.6" fill="${K}"/><path d="M112.5 46.5 Q116 43 119.5 46.5" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    think: `<g class="sh-eyes"><ellipse cx="105" cy="44" rx="2.6" ry="3.4" fill="${K}"/><ellipse cx="117" cy="44" rx="2.6" ry="3.4" fill="${K}"/></g>`,
    worried: `<g class="sh-eyes"><ellipse cx="104" cy="47" rx="2.6" ry="3.2" fill="${K}"/><ellipse cx="116" cy="47" rx="2.6" ry="3.2" fill="${K}"/></g><path d="M100 40 L107 41.5 M120 40 L113 41.5" stroke="${K}" stroke-width="2" stroke-linecap="round"/>`,
    celebrate: `<path d="M100.5 47 Q104 43 107.5 47 M112.5 47 Q116 43 119.5 47" stroke="${K}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
  }[mood] || '';
  const mouth = {
    happy: `<path d="M106 54.5 Q110 59 114 54.5" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    wink: `<path d="M106 54.5 Q110 59 114 54.5" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    think: `<circle cx="111" cy="56" r="2.2" fill="${K}"/>`,
    worried: `<path d="M106.5 57.5 Q110 54.5 113.5 57.5" stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    celebrate: `<path d="M105 53.5 Q110 62 115 53.5 Z" fill="${K}"/><path d="M107.5 57.5 Q110 59.5 112.5 57.5" fill="#F59C86"/>`
  }[mood] || '';
  const extra = mood === 'celebrate'
    ? `<g fill="#FFC400" stroke="${K}" stroke-width="1.5"><path d="M18 18 l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6-4.5-4 6-1z"/><circle cx="122" cy="16" r="3.4"/><circle cx="40" cy="6" r="2.4"/></g>`
    : mood === 'think' ? `<g fill="#fff" stroke="${K}" stroke-width="1.6"><circle cx="124" cy="24" r="2.5"/><circle cx="128" cy="14" r="4"/></g>` : '';
  return `<svg class="shelly ${cls}" width="${size}" height="${Math.round(size * .78)}" viewBox="0 0 132 102" role="img" aria-label="Shelly">
    ${extra}
    <g class="sh-body">
      <path d="M14 68 L3 73 L15 76Z" fill="#F2B400" stroke="${K}" stroke-width="3" stroke-linejoin="round"/>
      <ellipse cx="32" cy="84" rx="9.5" ry="8" fill="#F2B400" stroke="${K}" stroke-width="3"/>
      <ellipse cx="80" cy="84" rx="9.5" ry="8" fill="#F2B400" stroke="${K}" stroke-width="3"/>
      <path d="M13 72 C13 34 33 14 57 14 C81 14 101 34 101 72 Z" fill="#FFC400" stroke="${K}" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M57 26 L69 33 L69 47 L57 54 L45 47 L45 33Z" fill="#FFDA4D" stroke="${K}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M45 33 L33 27 M69 33 L81 27 M45 47 L32 55 M69 47 L82 55 M57 54 L57 68 M57 26 L57 15" stroke="${K}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M22 46 Q26 36 33 28" stroke="#FFE899" stroke-width="3" fill="none" stroke-linecap="round"/>
      <rect x="9" y="66" width="96" height="12" rx="6" fill="#FFE38A" stroke="${K}" stroke-width="3.5"/>
      <g class="sh-head">
        <circle cx="110" cy="50" r="17.5" fill="#FFD84D" stroke="${K}" stroke-width="3.5"/>
        ${eyes}
        <circle cx="99.5" cy="54" r="3.2" fill="#F59C86" opacity=".55"/><circle cx="121" cy="54" r="3.2" fill="#F59C86" opacity=".55"/>
        ${mouth}
      </g>
    </g>
  </svg>`;
}
const logoMark = (s = 28) => `<span class="logo-mark" style="width:${s}px;height:${s}px">${shelly(s * 1.05, 'happy')}</span>`;

/* ---------- icons (24px line icons) ---------- */
const ic = d => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  home: ic('<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>'),
  bell: ic('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  wallet: ic('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3"/><rect x="4" y="8" width="16" height="11" rx="2.5"/><circle cx="16" cy="13.5" r="1.3" fill="currentColor"/>'),
  users: ic('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9.5" r="2.4"/><path d="M16 14.2c2.3 0 4 1.5 4.5 4.3"/>'),
  user: ic('<circle cx="12" cy="8.5" r="3.7"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  camera: ic('<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5V17a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17z"/><circle cx="12" cy="12.5" r="3.3"/>'),
  mic: ic('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>'),
  send: ic('<path d="M5 12h12M12 6l6 6-6 6"/>'),
  bank: ic('<path d="M3.5 9.5 12 4.5l8.5 5M5 9.5h14M6.5 9.5v7.5M10 9.5v7.5M14 9.5v7.5M17.5 9.5v7.5M4.5 19.5h15"/>'),
  up: ic('<path d="M12 19V5.5M6 11l6-6 6 6"/>'),
  more: ic('<circle cx="5.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.5" fill="currentColor" stroke="none"/>'),
  clip: ic('<path d="M20 11.5 12.3 19.2a4.8 4.8 0 0 1-6.8-6.8l7.8-7.8a3.2 3.2 0 0 1 4.5 4.5l-7.6 7.6a1.6 1.6 0 0 1-2.3-2.3l7-7"/>'),
  back: ic('<path d="M15 5l-7 7 7 7"/>'),
  right: ic('<path d="M9 5l7 7-7 7"/>'),
  down: ic('<path d="M6 9l6 6 6-6"/>'),
  inArrow: ic('<path d="M17 7 7 17M7 9v8h8"/>'),
  outArrow: ic('<path d="M7 17 17 7M9 7h8v8"/>'),
  check: ic('<path d="M5 12.5 10 17l9-10"/>'),
  x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
  info: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.3 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>'),
  spark: ic('<path d="M12 3.5 13.8 9l5.7 1.5-5.7 1.7L12 18l-1.8-5.8L4.5 10.5 10.2 9z"/>'),
  shield: ic('<path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  chart: ic('<path d="M4 19h16M7 16v-4M11 16V8M15 16v-6M19 16V5"/>'),
  cal: ic('<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  qr: ic('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>'),
  globe: ic('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/>'),
  lock: ic('<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  download: ic('<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>'),
  trash: ic('<path d="M5 7h14M10 7V4.8h4V7M7 7l.8 12.2h8.4L17 7"/>'),
  edit: ic('<path d="M5 19l1-4 10-10 3 3-10 10z"/>'),
  link: ic('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  receipt: ic('<path d="M6 3.5h12V21l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3L6 21z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>'),
  bolt: ic('<path d="M13 3 5 13.5h6L10.5 21 19 10.5h-6z"/>'),
  umbrella: ic('<path d="M3.5 12a8.5 8.5 0 0 1 17 0z"/><path d="M12 12v6a2 2 0 0 1-4 0M12 3.5V2.5"/>'),
  flag: ic('<path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11"/>'),
  chat: ic('<path d="M5 17.5 4 21l4-2a9 9 0 1 0-3-1.5z"/>'),
  mail: ic('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>'),
  phone: ic('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>'),
  doc: ic('<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z"/><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5"/>'),
  image: ic('<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M5 17l4.5-4 3.5 3 2.5-2 3.5 3"/>'),
  heart: ic('<path d="M12 19.5S4.5 15 4.5 9.5A4 4 0 0 1 12 7.6a4 4 0 0 1 7.5 1.9C19.5 15 12 19.5 12 19.5z"/>'),
  moon: ic('<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>'),
  smile: ic('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>'),
  tag: ic('<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.3"/>'),
  refresh: ic('<path d="M19.5 8A8 8 0 0 0 5 7.5M4.5 16A8 8 0 0 0 19 16.5M19.5 3.5V8H15M4.5 20.5V16H9"/>')
};

/* ---------- charts (pure SVG, tap/hover a mark to read it) ---------- */
const Charts = {
  /** series: [{name, points:[{label, v, tip}], color, dashed, area}] */
  line({ series, height = 170, money = true, yMin = 0, xLabels, nowIndex = null }) {
    const W = 340, H = height, padL = 6, padR = 6, padT = 14, padB = 24;
    const all = series.flatMap(s => s.points.map(p => p.v)).filter(v => v != null);
    const max = Math.max(1, ...all) * 1.08, min = yMin;
    const n = Math.max(...series.map(s => Math.max(s.points.length, ...s.points.map(p => (p.i ?? 0) + 1))));
    const x = i => padL + (W - padL - padR) * (n <= 1 ? 0.5 : i / (n - 1));
    const y = v => padT + (H - padT - padB) * (1 - (v - min) / (max - min));
    let g = '';
    for (let k = 0; k <= 3; k++) { const yy = padT + (H - padT - padB) * k / 3; g += `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" class="grid"/>`; }
    if (nowIndex != null) g += `<line x1="${x(nowIndex)}" x2="${x(nowIndex)}" y1="${padT - 6}" y2="${H - padB}" class="now-line"/><text x="${x(nowIndex)}" y="${padT - 4}" class="now-lbl" text-anchor="middle">${L('Hôm nay', 'Today')}</text>`;
    let paths = '', dots = '';
    series.forEach((s, si) => {
      const pts = s.points.map((p, i) => p.v == null ? null : [x(p.i ?? i), y(p.v), p]).filter(Boolean);
      if (!pts.length) return;
      const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      if (s.area) paths += `<path d="${d} L${pts[pts.length - 1][0]} ${H - padB} L${pts[0][0]} ${H - padB} Z" fill="${s.color}" opacity=".12"/>`;
      paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.6}" ${s.dashed ? 'stroke-dasharray="5 5"' : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
      pts.forEach(([px, py, p]) => {
        if (s.hideDots && !p.mark) { dots += `<circle cx="${px}" cy="${py}" r="11" fill="transparent" data-tip="${esc(p.tip || ((p.label ? p.label + ': ' : '') + (money ? vnd(p.v) : p.v)))}"/>`; return; }
        dots += `<circle cx="${px}" cy="${py}" r="${p.mark ? 5 : 3.6}" fill="${s.dashed ? '#fff' : s.color}" stroke="${s.color}" stroke-width="2" class="dot"/><circle cx="${px}" cy="${py}" r="12" fill="transparent" data-tip="${esc(p.tip || ((p.label ? p.label + ': ' : '') + (money ? vnd(p.v) : p.v)))}"/>`;
      });
    });
    let xl = '';
    if (xLabels) xLabels.forEach((lb, i) => { if (lb) xl += `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" class="axis">${esc(lb)}</text>`; });
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">${g}${paths}${dots}${xl}</svg><div class="tip"></div></div>`;
  },

  /** bars: [{label, v, v2, tip, faded}] – v2 stacks on top with lighter colour */
  bars({ bars, height = 150, color = '#FFC400', color2 = '#FFE9A8' }) {
    const W = 340, H = height, padB = 22, padT = 16;
    const max = Math.max(1, ...bars.map(b => (b.v || 0) + (b.v2 || 0))) * 1.1;
    const bw = (W / bars.length) * .56, gap = W / bars.length;
    let s = '';
    bars.forEach((b, i) => {
      const cx = gap * i + gap / 2, h1 = (H - padB - padT) * (b.v || 0) / max, h2 = (H - padB - padT) * (b.v2 || 0) / max;
      const y1 = H - padB - h1, y2 = y1 - h2;
      if (h2 > 0) s += `<rect x="${cx - bw / 2}" y="${y2}" width="${bw}" height="${h2}" rx="6" fill="${color2}" class="bar ${b.hatch ? 'hatch' : ''}"/>`;
      if (h1 > 0) s += `<rect x="${cx - bw / 2}" y="${y1}" width="${bw}" height="${h1}" rx="6" fill="${color}" class="bar"/>`;
      if (!h1 && !h2) s += `<rect x="${cx - bw / 2}" y="${H - padB - 2}" width="${bw}" height="2" rx="1" fill="#E6E2D6"/>`;
      s += `<rect x="${cx - gap / 2}" y="0" width="${gap}" height="${H - padB}" fill="transparent" data-tip="${esc(b.tip || vnd((b.v || 0) + (b.v2 || 0)))}"/>`;
      s += `<text x="${cx}" y="${H - 6}" text-anchor="middle" class="axis ${b.now ? 'axis-now' : ''}">${esc(b.label)}</text>`;
    });
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:${H}px">${s}</svg><div class="tip"></div></div>`;
  },

  /** horizontal bars list (HTML) */
  hbars(rows, { money = true } = {}) {
    const max = Math.max(1, ...rows.map(r => r.v));
    return `<div class="hbars">${rows.map(r => `
      <div class="hb ${r.hi ? 'hi' : ''}" data-tip-row="${esc(r.tip || '')}">
        <div class="hb-top"><span>${r.label}</span><b>${money ? vshort(r.v) : r.v}</b></div>
        <div class="hb-track"><i style="width:${Math.max(2, r.v / max * 100)}%;background:${r.color || (r.hi ? '#FFC400' : '#E6E2D6')}"></i></div>
        ${r.note ? `<div class="hb-note">${r.note}</div>` : ''}
      </div>`).join('')}</div>`;
  },

  ring(p, size = 86, stroke = 10, color = '#FFC400', track = '#2E2C27', label = '') {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - clamp(p, 0, 1));
    return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${track}" stroke-width="${stroke}" fill="none"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-arc"/><text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" class="ring-txt">${label}</text></svg>`;
  }
};

/* pseudo VietQR pattern (visual only – the prototype does not generate a real payment QR) */
function fakeQR(seed = 'gs', size = 150) {
  let h = 2166136261; for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const N = 25, cell = size / N; let s = '';
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  const finder = (x, y) => `<rect x="${x * cell}" y="${y * cell}" width="${7 * cell}" height="${7 * cell}" fill="#1C1B18"/><rect x="${(x + 1) * cell}" y="${(y + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/><rect x="${(x + 2) * cell}" y="${(y + 2) * cell}" width="${3 * cell}" height="${3 * cell}" fill="#1C1B18"/>`;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if ((i < 8 && j < 8) || (i > N - 9 && j < 8) || (i < 8 && j > N - 9)) continue;
    if (rnd() > .52) s += `<rect x="${i * cell}" y="${j * cell}" width="${cell + .2}" height="${cell + .2}" fill="#1C1B18"/>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="qr">${s}${finder(0, 0)}${finder(N - 7, 0)}${finder(0, N - 7)}<rect x="${size / 2 - 16}" y="${size / 2 - 16}" width="32" height="32" rx="8" fill="#FFC400" stroke="#fff" stroke-width="3"/></svg>`;
}
