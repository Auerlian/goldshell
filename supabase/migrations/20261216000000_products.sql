-- Informational financial product catalogue (credit cards first; `kind` allows more types later).
-- Public read of active rows only. Writes only through the service role / dashboard.
create table public.products (
  id              text primary key check (id ~ '^[a-z0-9-]{3,60}$'),
  kind            text not null default 'credit_card' check (kind in ('credit_card')),
  sort_order      int  not null default 100,
  name            text not null,
  bank            text not null,
  network         text,
  tier            text,
  art             jsonb not null default '{}'::jsonb,   -- {image_url|null, bg:[from,to], fg, back, pattern}
  annual_fee_vnd  bigint check (annual_fee_vnd is null or annual_fee_vnd >= 0),   -- null = not published
  annual_fee_note jsonb,                                -- {vi, en}
  fx_fee_pct      numeric(5,2) check (fx_fee_pct is null or fx_fee_pct between 0 and 20),
  benefits        jsonb not null default '[]'::jsonb,  -- [{vi, en}]
  eligibility     jsonb,                                -- {vi, en} or null when not verified
  official_url    text not null check (official_url ~ '^https://'),
  affiliate_url   text check (affiliate_url is null or affiliate_url ~ '^https://'),  -- only with a real agreement
  source_url      text check (source_url is null or source_url ~ '^https://'),
  verified_on     date,
  sponsored       boolean not null default false,       -- true only for a genuine commercial arrangement
  active          boolean not null default true,
  updated_at      timestamptz not null default now(),
  -- a sponsored label and an affiliate link both require a real arrangement; keep them consistent
  constraint affiliate_requires_sponsored check (affiliate_url is null or sponsored)
);
create index products_active_order on public.products (kind, sort_order) where active;
alter table public.products enable row level security;
create policy "products: public read active" on public.products for select to anon, authenticated using (active);
revoke insert, update, delete on public.products from anon, authenticated;
