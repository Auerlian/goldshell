#!/usr/bin/env node
// Upserts the bundled catalogue (js/products.js → PRODUCTS_FALLBACK) into the Supabase `products` table.
// After the first seed, edit products in the Supabase dashboard (Table editor → products); no deploy needed.
// Needs SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF in .env. Safe to re-run (it overwrites the seeded rows).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const root = new URL('..', import.meta.url).pathname;
const env = Object.fromEntries(readFileSync(root + '.env', 'utf8').split('\n').map(l => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim()]));
const ctx = vm.createContext({ module: { exports: {} }, localStorage: { getItem: () => null }, console });
vm.runInContext("const P = (vi, en) => ({ vi, en });", ctx);
vm.runInContext(readFileSync(root + 'js/products.js', 'utf8'), ctx);
const rows = ctx.module.exports.PRODUCTS_FALLBACK;
const lit = v => v == null ? 'null' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const js = v => v == null ? 'null' : `${lit(JSON.stringify(v))}::jsonb`;
const values = rows.map(p => `(${[lit(p.id), lit(p.kind), p.sort_order, lit(p.name), lit(p.bank), lit(p.network), lit(p.tier), js(p.art), lit(p.annual_fee_vnd), js(p.annual_fee_note), lit(p.fx_fee_pct), js(p.benefits), js(p.eligibility), lit(p.official_url), lit(p.affiliate_url), lit(p.source_url), lit(p.verified_on), p.sponsored, p.active].join(', ')})`).join(',\n');
const cols = 'id, kind, sort_order, name, bank, network, tier, art, annual_fee_vnd, annual_fee_note, fx_fee_pct, benefits, eligibility, official_url, affiliate_url, source_url, verified_on, sponsored, active';
const query = `insert into public.products (${cols}) values\n${values}\non conflict (id) do update set ${cols.split(', ').slice(1).map(c => `${c} = excluded.${c}`).join(', ')}, updated_at = now();`;
const r = await fetch(`https://api.supabase.com/v1/projects/${env.SUPABASE_PROJECT_REF}/database/query`, {
  method: 'POST', headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query })
});
if (!r.ok) { console.error('seed failed', r.status, (await r.text()).slice(0, 400)); process.exit(1); }
console.log(`Seeded ${rows.length} products.`);
