#!/usr/bin/env node
// One-off: give accounts that existed before this feature the 15-record demo dataset.
//   node scripts/provision-demo.mjs            → dry run (lists eligible accounts)
//   node scripts/provision-demo.mjs --apply    → writes the records
// Eligibility: auth.users.created_at < CUTOFF (fixed). New accounts are never touched.
// Idempotent: accounts already in demo_provisioning are skipped, and every insert is
// ON CONFLICT DO NOTHING on (owner, kind, id) with fixed 'demo_' ids, so nothing is duplicated
// and no existing record is overwritten. Real records are never read or changed.
import { readFileSync } from 'node:fs';
import { loadApp } from '../tests/load.mjs';
const CUTOFF = '2026-12-18T08:00:00Z';
const root = new URL('..', import.meta.url).pathname;
process.chdir(root);
const env = Object.fromEntries(readFileSync('.env', 'utf8').split('\n').map(l => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim()]));
async function sql(query) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${env.SUPABASE_PROJECT_REF}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
  const t = await r.text(); if (!r.ok) throw new Error(t.slice(0, 400)); return JSON.parse(t);
}
const lit = v => `'${String(v).replace(/'/g, "''")}'`;
const apply = process.argv.includes('--apply');
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7) || null;
const app = loadApp();
const d = app.run('DemoData.build()');
await sql(`create table if not exists public.demo_provisioning (user_id uuid primary key references auth.users (id) on delete cascade, provisioned_at timestamptz not null default now(), built_on date not null);
  alter table public.demo_provisioning enable row level security;
  do $$ begin create policy "demo: read own" on public.demo_provisioning for select using (user_id = auth.uid()); exception when duplicate_object then null; end $$;`);
// test accounts (@test.dev) can be provisioned explicitly with --only=…; they never pass the normal filter
const testOnly = only && only.endsWith('@test.dev');
const users = await sql(`select u.id, u.email from auth.users u where ${testOnly ? 'true' : `u.created_at < ${lit(CUTOFF)} and u.email not like '%@test.dev'`}
  and not exists (select 1 from public.demo_provisioning p where p.user_id = u.id) ${only ? `and u.email = ${lit(only)}` : ''} order by u.created_at`);
console.log(`cutoff ${CUTOFF} · ${users.length} eligible account(s) not yet provisioned:`, users.map(u => u.email.replace(/^(.{3}).*@/, '$1…@')).join(', ') || '-');
if (!apply) { console.log('dry run; pass --apply to write'); process.exit(0); }
const rows = [...d.loans.map(x => ['loan', x]), ...d.informal.map(x => ['informal', x]), ...d.payments.map(x => ['payment', x])];
for (const u of users) {
  const values = rows.map(([k, x]) => `(${lit(u.id)}, ${lit(k)}, ${lit(x.id)}, ${lit(JSON.stringify(x))}::jsonb)`).join(',\n');
  const demoFlag = JSON.stringify({ eligible: true, provisionedAt: new Date().toISOString(), builtOn: d.builtOn, cleared: false });
  const res = await sql(`begin;
    insert into public.user_records (owner_id, kind, id, data) values ${values} on conflict (owner_id, kind, id) do nothing;
    insert into public.user_state (user_id, data) values (${lit(u.id)}, jsonb_build_object('demo', ${lit(demoFlag)}::jsonb, 'finance', ${lit(JSON.stringify(d.finance))}::jsonb))
      on conflict (user_id) do update set
        data = public.user_state.data || jsonb_build_object('demo', ${lit(demoFlag)}::jsonb)
             || case when coalesce(public.user_state.data -> 'finance', 'null'::jsonb) = 'null'::jsonb then jsonb_build_object('finance', ${lit(JSON.stringify(d.finance))}::jsonb) else '{}'::jsonb end,
        updated_at = now();
    insert into public.demo_provisioning (user_id, built_on) values (${lit(u.id)}, ${lit(d.builtOn)}) on conflict do nothing;
    commit;
    select count(*) filter (where id like 'demo_%') demo, count(*) filter (where id not like 'demo_%') real from public.user_records where owner_id = ${lit(u.id)};`);
  console.log(`  ${u.email.replace(/^(.{3}).*@/, '$1…@')}: demo ${res[0].demo}, real ${res[0].real}`);
}
