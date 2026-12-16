'use strict';
/* =========================================================
   Goldshell – financial product catalogue (informational).
   The live catalogue is the Supabase table `products` (public read of active rows),
   so products can be edited, reordered or hidden without a deploy.
   PRODUCTS_FALLBACK below is the bundled snapshot used offline, before the first
   fetch, or when Supabase isn't configured. It is also the seed for the table
   (scripts/seed-products.mjs).

   Rules (see docs/PRODUCT_SPEC.md §8.3):
   - Same list, same order for every user. Never ranked by personal financial data.
   - Figures come from the bank's official pages. Unverified values are null and
     shown as "not published", never estimated.
   - No partnership with any bank: sponsored = false, affiliate_url = null.
     The link shown is affiliate_url when a real agreement exists, else official_url.
   - Card artwork is an illustrative design (no bank artwork is reused).
   ========================================================= */
const PRODUCTS_FALLBACK = [
  {
    id: 'tcb-everyday', kind: 'credit_card', sort_order: 10,
    name: 'Techcombank Everyday', bank: 'Techcombank', network: 'Visa', tier: null,
    art: { image_url: null, bg: ['#E8383D', '#8E1520'], fg: '#FFFFFF', back: '#5E0E15', pattern: 'waves' },
    annual_fee_vnd: 599000,
    annual_fee_note: P('Khách hàng thường. Miễn phí cho khách hàng Priority và Inspire Max/Inspire Truly.', 'Regular customers. Free for Priority and Inspire Max/Inspire Truly customers.'),
    fx_fee_pct: 2.95,
    benefits: [
      P('80 điểm / 1.000 ₫ chi tiêu trực tuyến quốc tế', '80 points per ₫1,000 on international online spending'),
      P('30 điểm / 1.000 ₫ chi tiêu trực tuyến trong nước', '30 points per ₫1,000 on domestic online spending'),
      P('10 điểm / 1.000 ₫ tại nhà hàng; tối đa 500.000 điểm/tháng', '10 points per ₫1,000 at restaurants; up to 500,000 points a month')
    ],
    eligibility: null,
    official_url: 'https://techcombank.com/en/personal/spend/cards/credit-card/techcombank-everyday',
    source_url: 'https://techcombank.com/content/dam/techcombank/public-site/documents/appendix-1-fee-policy-for-normal-customers-062026.pdf',
    verified_on: '2026-12-16', sponsored: false, affiliate_url: null, active: true
  },
  {
    id: 'tcb-spark', kind: 'credit_card', sort_order: 20,
    name: 'Techcombank Spark', bank: 'Techcombank', network: 'Mastercard', tier: 'Platinum',
    art: { image_url: null, bg: ['#5B2BD9', '#C13584'], fg: '#FFFFFF', back: '#3A1A8C', pattern: 'spark' },
    annual_fee_vnd: 899000,
    annual_fee_note: P('Khách hàng thường, theo biểu phí của ngân hàng.', 'Regular customers, per the bank\'s fee schedule.'),
    fx_fee_pct: 2.59,
    benefits: [
      P('80 điểm / 1.000 ₫ cho du lịch, thời trang, giải trí', '80 points per ₫1,000 on travel, fashion and entertainment'),
      P('20 điểm / 1.000 ₫ tại nhà hàng và mua sắm trực tuyến', '20 points per ₫1,000 on dining and online shopping'),
      P('Tự chọn nhóm ưu đãi trong app; tối đa 500.000 điểm/tháng', 'Pick your reward category in the app; up to 500,000 points a month')
    ],
    eligibility: null,
    official_url: 'https://techcombank.com/en/personal/spend/cards/credit-card/techcombank-spark',
    source_url: 'https://techcombank.com/content/dam/techcombank/public-site/documents/appendix-1-fee-policy-for-normal-customers-062026.pdf',
    verified_on: '2026-12-16', sponsored: false, affiliate_url: null, active: true
  },
  {
    id: 'tcb-style', kind: 'credit_card', sort_order: 30,
    name: 'Techcombank Style', bank: 'Techcombank', network: 'Visa', tier: null,
    art: { image_url: null, bg: ['#26262D', '#4A4A55'], fg: '#FFFFFF', back: '#17171C', pattern: 'lines' },
    annual_fee_vnd: 899000,
    annual_fee_note: P('Khách hàng thường. Miễn phí cho khách hàng Priority và Inspire.', 'Regular customers. Free for Priority and Inspire customers.'),
    fx_fee_pct: 2.59,
    benefits: [
      P('Tích điểm tới 8% cho chi tiêu trực tuyến (theo điều kiện)', 'Up to 8% in points on online spending (conditions apply)'),
      P('Hoàn phí thường niên (theo điều kiện)', 'Annual fee refund (conditions apply)'),
      P('Trả góp lãi suất 0%', '0% interest instalments')
    ],
    eligibility: null,
    official_url: 'https://techcombank.com/en/personal/spend/cards/credit-card/techcombank-style',
    source_url: 'https://techcombank.com/content/dam/techcombank/public-site/documents/appendix-1-fee-policy-for-normal-customers-062026.pdf',
    verified_on: '2026-12-16', sponsored: false, affiliate_url: null, active: true
  },
  {
    id: 'tcb-visa-signature', kind: 'credit_card', sort_order: 40,
    name: 'Techcombank Visa Signature', bank: 'Techcombank', network: 'Visa', tier: 'Signature',
    art: { image_url: null, bg: ['#0F1C3F', '#2B3E6E'], fg: '#FFFFFF', back: '#0A1430', pattern: 'rings' },
    annual_fee_vnd: 1499000,
    annual_fee_note: P('Khách hàng thường và Inspire. Miễn phí cho khách hàng Priority.', 'Regular and Inspire customers. Free for Priority customers.'),
    fx_fee_pct: 1.1,
    benefits: [
      P('Hoàn tiền 50 điểm / 1.000 ₫ tại nhà hàng (100 điểm tại nhà hàng chọn lọc)', '50 cashback points per ₫1,000 at restaurants (100 at selected restaurants)'),
      P('30 điểm / 1.000 ₫ cho du lịch và khách sạn', '30 points per ₫1,000 on travel and hotels'),
      P('Phí giao dịch ngoại tệ 1,1%; tối đa 3.000.000 điểm/tháng', '1.1% foreign transaction fee; up to 3,000,000 points a month')
    ],
    eligibility: null,
    official_url: 'https://techcombank.com/en/personal/spend/cards/credit-card/techcombank-visa-signature',
    source_url: 'https://techcombank.com/content/dam/techcombank/public-site/documents/appendix-1-fee-policy-for-normal-customers-062026.pdf',
    verified_on: '2026-12-16', sponsored: false, affiliate_url: null, active: true
  },
  {
    id: 'acb-visa-platinum', kind: 'credit_card', sort_order: 50,
    name: 'ACB Visa Platinum', bank: 'ACB', network: 'Visa', tier: 'Platinum',
    art: { image_url: null, bg: ['#D9DDE3', '#8D96A5'], fg: '#1C1B18', back: '#3B4250', pattern: 'mesh' },
    annual_fee_vnd: 1299000, annual_fee_note: null,
    fx_fee_pct: null,
    benefits: [
      P('Hoàn tiền tới 10% tại siêu thị, cửa hàng tiện lợi (6% nếu không nhận lương qua ACB)', 'Up to 10% cashback at supermarkets and convenience stores (6% without an ACB salary account)'),
      P('Hoàn 0,5% cho chi tiêu khác; tối đa 3,6 triệu ₫/năm', '0.5% cashback on other spending; up to ₫3.6 million a year'),
      P('Miễn lãi tới 55 ngày; trả góp 0%', 'Up to 55 days interest-free; 0% instalments')
    ],
    eligibility: P('Từ 18 đến 67 tuổi, sống tại Việt Nam, đáp ứng điều kiện của ACB.', 'Aged 18–67, living in Vietnam, and meeting ACB\'s conditions.'),
    official_url: 'https://acb.com.vn/en/personal-cards/acb-visa-platinum',
    source_url: 'https://acb.com.vn/en/personal-cards/acb-visa-platinum',
    verified_on: '2026-12-16', sponsored: false, affiliate_url: null, active: true
  },
  {
    id: 'acb-visa-gold', kind: 'credit_card', sort_order: 60,
    name: 'ACB Visa Gold', bank: 'ACB', network: 'Visa', tier: 'Gold',
    art: { image_url: null, bg: ['#F0CF7A', '#B98A2E'], fg: '#1C1B18', back: '#5C4214', pattern: 'mesh' },
    annual_fee_vnd: 400000, annual_fee_note: null,
    fx_fee_pct: null,
    benefits: [
      P('Trả góp 0% lãi, 0 phí qua 150 đối tác', '0% interest, zero-fee instalments through 150 partners'),
      P('Miễn lãi tới 45 ngày', 'Up to 45 days interest-free'),
      P('Trả góp khoản rút tiền mặt: phí chuyển đổi 1%, phí quản lý 0,75%/tháng', 'Cash advance instalments: 1% conversion fee, 0.75% monthly management fee')
    ],
    eligibility: P('Từ 18 đến 67 tuổi, sống tại Việt Nam, đáp ứng điều kiện của ACB.', 'Aged 18–67, living in Vietnam, and meeting ACB\'s conditions.'),
    official_url: 'https://acb.com.vn/en/personal-cards/acb-visa-gold',
    source_url: 'https://acb.com.vn/en/personal-cards/acb-visa-gold',
    verified_on: '2026-12-16', sponsored: false, affiliate_url: null, active: true
  }
];

/* ---------------- catalogue store ---------------- */
const Products = (() => {
  const CACHE = 'gs.products.v1';
  let list = null, loading = null;
  const C = typeof GS_CONFIG !== 'undefined' ? GS_CONFIG : {};
  const fromRow = r => Object.assign({}, r, { annual_fee_vnd: r.annual_fee_vnd == null ? null : +r.annual_fee_vnd, fx_fee_pct: r.fx_fee_pct == null ? null : +r.fx_fee_pct, benefits: r.benefits || [], art: r.art || {} });
  function all() {
    if (list) return list;
    try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (Array.isArray(c) && c.length) list = c; } catch (e) { }
    return list || PRODUCTS_FALLBACK;
  }
  /** Fetch active products from Supabase (public read). Works signed in or not. */
  function refresh() {
    if (loading || !C.SUPABASE_URL || !C.SUPABASE_ANON_KEY || typeof fetch === 'undefined') return loading;
    loading = fetch(`${C.SUPABASE_URL}/rest/v1/products?select=*&active=eq.true&order=sort_order.asc`, { headers: { apikey: C.SUPABASE_ANON_KEY, Authorization: `Bearer ${C.SUPABASE_ANON_KEY}` } })
      .then(r => r.ok ? r.json() : Promise.reject(new Error('products ' + r.status)))
      .then(rows => {
        if (!Array.isArray(rows) || !rows.length) return false;
        const next = rows.map(fromRow), changed = JSON.stringify(next) !== JSON.stringify(all());
        list = next; try { localStorage.setItem(CACHE, JSON.stringify(next)); } catch (e) { }
        return changed;
      })
      .catch(e => { console.warn('[products]', e.message); return false; })
      .finally(() => { loading = null; });
    return loading;
  }
  const byKind = kind => all().filter(p => p.active !== false && p.kind === kind).sort((a, b) => a.sort_order - b.sort_order);
  const find = id => all().find(p => p.id === id);
  /** Destination link: a real affiliate link only when one exists, otherwise the official page. */
  const link = p => p.affiliate_url || p.official_url;
  return { all, refresh, byKind, find, link };
})();
if (typeof module !== 'undefined') module.exports = { PRODUCTS_FALLBACK };
