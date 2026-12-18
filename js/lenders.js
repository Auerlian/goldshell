'use strict';
/* =========================================================
   Goldshell – lender asset registry (one place for bank and provider logos).
   - Logos are the institutions' own artwork, stored locally in assets/lenders/ so they
     load offline and never depend on a third-party CDN. Sources: assets/lenders/SOURCES.md.
   - Lookup is by name, tolerant of case, accents, spacing and common abbreviations
     ("TCB", "Vietcom", "Ngân hàng Á Châu"…). Nothing is tied to individual records.
   - Credit cards show the matching catalogue card (Products) when the specific card is
     known, otherwise the bank logo. Card products are never guessed.
   ========================================================= */
const Lenders = (() => {
  const DIR = 'assets/lenders/';
  // id, display name, file, aliases (normalised: lowercase, no accents)
  const LIST = [
    ['techcombank', 'Techcombank', 'techcombank.png', ['techcombank', 'techcom', 'tcb', 'ngan hang ky thuong', 'ky thuong viet nam']],
    ['vietcombank', 'Vietcombank', 'vietcombank.png', ['vietcombank', 'vietcom', 'vcb', 'ngoai thuong']],
    ['acb', 'ACB', 'acb.png', ['acb', 'a chau', 'asia commercial']],
    ['bidv', 'BIDV', 'bidv.png', ['bidv', 'dau tu va phat trien']],
    ['fe-credit', 'FE Credit', 'fe-credit.png', ['fe credit', 'fecredit', 'fe', 'fec']],
    ['momo', 'MoMo', 'momo.png', ['momo', 'vi momo', 'momo pay later', 'vi tra sau']],
    ['tpbank', 'TPBank', 'tpbank.png', ['tpbank', 'tp bank', 'tpb', 'tien phong']],
    ['vpbank', 'VPBank', 'vpbank.png', ['vpbank', 'vp bank', 'vpb', 'viet nam thinh vuong']],
    ['vietinbank', 'VietinBank', 'vietinbank.png', ['vietinbank', 'vietin', 'viettinbank', 'icb', 'cong thuong']],
    ['mbbank', 'MB', 'mbbank.png', ['mbbank', 'mb bank', 'mb', 'quan doi']],
    ['agribank', 'Agribank', 'agribank.png', ['agribank', 'agri', 'nong nghiep']],
    ['sacombank', 'Sacombank', 'sacombank.png', ['sacombank', 'sacom', 'stb', 'sai gon thuong tin']],
    ['vib', 'VIB', 'vib.png', ['vib', 'quoc te']],
    ['hdbank', 'HDBank', 'hdbank.png', ['hdbank', 'hd bank', 'hdb']]
  ].map(([id, name, file, aliases]) => ({ id, name, src: DIR + file, aliases }));
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
  // longest alias first, so "fe credit" wins over "fe" and "vietcombank" over "vietcom"
  const ALIASES = LIST.flatMap(e => e.aliases.map(a => [a, e])).sort((a, b) => b[0].length - a[0].length);
  /** Registry entry for a lender name, or null when unknown. */
  function find(name) {
    const n = ' ' + norm(name) + ' '; if (n.trim() === '') return null;
    // also try without the generic "ngan hang"/"bank" words: "Ngân hàng ACB", "ACB Bank"
    const bare = ' ' + norm(name).replace(/\b(ngan hang|nh|bank|tmcp|jsc)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    for (const [a, e] of ALIASES) if (n.includes(' ' + a + ' ') || bare.includes(' ' + a + ' ')) return e;
    return null;
  }
  /** The catalogue card a credit-card debt refers to, only when it is identifiable. */
  function cardProduct(l) {
    if (!l || l.kind !== 'card' || typeof Products === 'undefined') return null;
    const cards = Products.byKind('credit_card');
    if (l.productId) return cards.find(p => p.id === l.productId) || null;
    const bank = find(l.provider); if (!bank) return null;
    const text = ' ' + norm([l.provider, tx(l.label), l.notes, l.productName].filter(Boolean).join(' ')) + ' ';
    const mine = cards.filter(p => find(p.bank) === bank);
    // the product's own words after the bank name ("Spark", "Visa Gold"); the longest match wins
    const hit = mine.map(p => ({ p, key: norm(p.name).replace(norm(p.bank), '').trim() }))
      .filter(x => x.key && text.includes(' ' + x.key + ' ')).sort((a, b) => b.key.length - a.key.length)[0];
    return hit ? hit.p : null;
  }
  /** What to show for a debt: card art, lender logo, contact initials or a neutral icon. */
  function visual(rec) {
    if (!rec) return { type: 'unknown' };
    if (rec.person != null && rec.provider == null) return { type: 'avatar', name: rec.person };
    const product = cardProduct(rec);
    if (product) return { type: 'card', product };
    const entry = find(rec.provider || rec.name);
    return entry ? { type: 'logo', entry } : { type: 'unknown' };
  }
  const fallback = () => `<span class="ld-fb" aria-hidden="true">${I.bank}</span>`;
  /** Markup for the left-hand image of a debt row or card. */
  function html(rec, opts = {}) {
    const v = visual(rec), label = esc(rec?.provider || rec?.name || rec?.person || '');
    if (v.type === 'avatar') return `<span class="ld ld-av">${avatar(v.name, 40)}</span>`;
    if (v.type === 'card') return `<span class="ld ld-card" role="img" aria-label="${esc(v.product.name)}">${cardMini(v.product)}</span>`;
    if (v.type === 'logo') return `<span class="ld ld-logo"><img class="ld-img" src="${v.entry.src}" alt="${esc(v.entry.name)}" width="40" height="40" loading="lazy" decoding="async">${fallback()}</span>`;
    return `<span class="ld ld-none" role="img" aria-label="${label}">${I.bank}</span>`;
  }
  /** Miniature of a catalogue card (same artwork as the library, card aspect ratio kept). */
  function cardMini(p) {
    const a = p.art || {}, fg = a.fg || '#fff';
    if (a.image_url) return `<img class="ld-img" src="${esc(a.image_url)}" alt="" loading="lazy">${fallback()}`;
    const bg = Array.isArray(a.bg) ? `linear-gradient(135deg, ${a.bg[0]}, ${a.bg[1] || a.bg[0]})` : (a.bg || '#1C1B18');
    return `<span class="ld-cardart" style="background:${bg};color:${fg}"><span class="ld-cb">${esc(p.bank)}</span><span class="ld-chip"></span></span>`;
  }
  return { LIST, norm, find, cardProduct, visual, html };
})();
// A logo that fails to load shows the neutral icon instead (CSP forbids inline onerror handlers).
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('error', e => {
  const t = e.target; if (t && t.classList && t.classList.contains('ld-img')) t.parentElement.classList.add('ld-fail');
}, true);
if (typeof module !== 'undefined') module.exports = { Lenders };
