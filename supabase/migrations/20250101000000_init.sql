-- Goldshell: initial schema.
-- Personal data (debts, loans, payments, settings) is private to its owner.
-- Group data is shared between group members only.
-- Every table has row-level security; the service role (Edge Functions) bypasses it.

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user, created by the on_auth_user_created trigger below)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url   text,
  email        text,                       -- from Google (verified by Google), copied by the trigger
  bank_bin     text,                       -- receiving account, for VietQR
  bank_account text,
  bank_name    text,                       -- account holder name
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles: read own" on public.profiles for select using (id = auth.uid());
create policy "profiles: update own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- Rows are created only by the trigger; users may edit these columns of their own row.
revoke insert, update on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, bank_bin, bank_account, bank_name, updated_at) on public.profiles to authenticated;

-- Google sign-in (Supabase Auth) creates the auth.users row; copy name and picture into a profile.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 60),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- App state blob: language, prefs, finance profile, chat, events, achievements
-- ---------------------------------------------------------------------------
create table public.user_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_state enable row level security;
create policy "user_state: own" on public.user_state for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Personal records: informal debts, loans, payments.
-- `data` holds the client record as-is; `id` is the client-generated id.
-- ---------------------------------------------------------------------------
create table public.user_records (
  owner_id   uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('informal', 'loan', 'payment')),
  id         text not null check (length(id) between 3 and 80),
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner_id, kind, id)
);
create index user_records_owner_kind on public.user_records (owner_id, kind);
alter table public.user_records enable row level security;
create policy "user_records: own" on public.user_records for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Confirmation links for informal debts (friend confirms without an account).
-- Only the SHA-256 hash of the token is stored.
-- ---------------------------------------------------------------------------
create table public.confirm_links (
  token_hash text primary key check (length(token_hash) = 64),
  owner_id   uuid not null references auth.users (id) on delete cascade,
  record_id  text not null,
  expires_at timestamptz not null default now() + interval '30 days',
  responded_at timestamptz,
  response   text check (response in ('confirmed', 'disputed')),
  created_at timestamptz not null default now()
);
create index confirm_links_owner on public.confirm_links (owner_id);
alter table public.confirm_links enable row level security;
create policy "confirm_links: owner insert" on public.confirm_links for insert with check (owner_id = auth.uid());
create policy "confirm_links: owner read" on public.confirm_links for select using (owner_id = auth.uid());
create policy "confirm_links: owner delete" on public.confirm_links for delete using (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------
create table public.groups (
  id          text primary key check (length(id) between 3 and 80),
  name        text not null check (length(name) between 1 and 80),
  emoji       text not null default '👥',
  color       text,
  settle_day  int not null default 31 check (settle_day between 1 and 31),
  invite_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.group_members (
  id           text primary key check (length(id) between 3 and 80),
  group_id     text not null references public.groups (id) on delete cascade,
  user_id      uuid references auth.users (id) on delete set null,   -- null = placeholder (not joined yet)
  display_name text not null check (length(display_name) between 1 and 60),
  email        text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),   -- lets the person be matched when they sign in
  bank_bin     text,
  bank_account text,
  bank_name    text,
  invited      boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (group_id, user_id)
);
create index group_members_user on public.group_members (user_id);
create index group_members_email on public.group_members (lower(email)) where user_id is null;

create table public.group_messages (
  id         text primary key check (length(id) between 3 and 80),
  group_id   text not null references public.groups (id) on delete cascade,
  author_id  text not null references public.group_members (id),
  type       text not null check (type in ('text', 'sys', 'expense', 'settle')),
  body       jsonb not null,        -- text: {text}; expense: {desc,total,payer,shares}; settle: {from,to,amount}
  created_at timestamptz not null default now()
);
create index group_messages_group on public.group_messages (group_id, created_at);

create table public.expense_confirmations (
  message_id text not null references public.group_messages (id) on delete cascade,
  member_id  text not null references public.group_members (id) on delete cascade,
  status     text not null check (status in ('pending', 'confirmed', 'disputed')),
  updated_at timestamptz not null default now(),
  primary key (message_id, member_id)
);

-- Helpers (security definer avoids recursive RLS on group_members)
create or replace function public.is_group_member(gid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;
create or replace function public.my_member_id(gid text) returns text
language sql stable security definer set search_path = public as $$
  select id from group_members where group_id = gid and user_id = auth.uid() limit 1;
$$;

alter table public.groups enable row level security;
create policy "groups: members read" on public.groups for select using (public.is_group_member(id) or created_by = auth.uid());
create policy "groups: create" on public.groups for insert with check (created_by = auth.uid());
create policy "groups: members update" on public.groups for update using (public.is_group_member(id)) with check (public.is_group_member(id));
revoke update on public.groups from anon, authenticated;
grant update (name, emoji, color, settle_day) on public.groups to authenticated;

alter table public.group_members enable row level security;
create policy "members: members read" on public.group_members for select using (public.is_group_member(group_id));
-- Creator adds themself first; afterwards any member may add placeholder members (user_id null).
create policy "members: add self as creator" on public.group_members for insert with check (
  user_id = auth.uid() and exists (select 1 from groups g where g.id = group_id and g.created_by = auth.uid())
);
create policy "members: add placeholder" on public.group_members for insert with check (
  user_id is null and public.is_group_member(group_id)
);
-- A member may edit their own row (name, bank account); members may edit placeholders.
create policy "members: update own or placeholder" on public.group_members for update using (
  public.is_group_member(group_id) and (user_id = auth.uid() or user_id is null)
) with check (
  public.is_group_member(group_id) and (user_id = auth.uid() or user_id is null)
);
revoke update on public.group_members from anon, authenticated;
grant update (display_name, email, bank_bin, bank_account, bank_name, invited) on public.group_members to authenticated;

alter table public.group_messages enable row level security;
create policy "messages: members read" on public.group_messages for select using (public.is_group_member(group_id));
create policy "messages: members post as self" on public.group_messages for insert with check (
  public.is_group_member(group_id) and author_id = public.my_member_id(group_id)
);

alter table public.expense_confirmations enable row level security;
create policy "confirmations: members read" on public.expense_confirmations for select using (
  exists (select 1 from group_messages m where m.id = message_id and public.is_group_member(m.group_id))
);
-- The expense author creates the confirmation rows for everyone involved.
create policy "confirmations: author creates" on public.expense_confirmations for insert with check (
  exists (select 1 from group_messages m where m.id = message_id and m.author_id = public.my_member_id(m.group_id))
);
-- Each member changes only their own confirmation; the author may also resolve placeholder members.
revoke update on public.expense_confirmations from anon, authenticated;
grant update (status, updated_at) on public.expense_confirmations to authenticated;
create policy "confirmations: own or placeholder" on public.expense_confirmations for update using (
  exists (
    select 1 from group_messages m join group_members gm on gm.id = member_id
    where m.id = message_id and public.is_group_member(m.group_id)
      and (gm.user_id = auth.uid() or (gm.user_id is null and m.author_id = public.my_member_id(m.group_id)))
  )
);

-- Join a group with an invite code, optionally claiming a placeholder member.
create or replace function public.join_group(code text, claim_member_id text default null, new_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare g groups; mid text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into g from groups where invite_code = code;
  if not found then raise exception 'invalid invite code'; end if;
  select id into mid from group_members where group_id = g.id and user_id = auth.uid();
  if mid is not null then return g.id; end if;
  if claim_member_id is not null then
    update group_members set user_id = auth.uid(), invited = false
      where id = claim_member_id and group_id = g.id and user_id is null
      returning id into mid;
    if mid is null then raise exception 'member already claimed'; end if;
  else
    insert into group_members (id, group_id, user_id, display_name)
      values ('m_' || gen_random_uuid(), g.id, auth.uid(),
              coalesce(nullif(trim(new_name), ''), (select nullif(display_name, '') from profiles where id = auth.uid()), 'Member'))
      returning id into mid;
  end if;
  insert into group_messages (id, group_id, author_id, type, body)
    values ('msg_' || gen_random_uuid(), g.id, mid, 'sys',
            jsonb_build_object('text', jsonb_build_object('vi', 'Một thành viên đã tham gia nhóm', 'en', 'A member joined the group')));
  return g.id;
end $$;

-- Called by the app after sign-in: placeholder members added with this user's (Google-verified) email
-- become this user, so people added by email join automatically without an invite link.
create or replace function public.claim_email_invites()
returns int language plpgsql security definer set search_path = public as $$
declare me_email text := lower(auth.jwt() ->> 'email'); n int := 0; r record;
begin
  if auth.uid() is null or me_email is null or coalesce((auth.jwt() -> 'user_metadata' ->> 'email_verified')::boolean, true) is false then return 0; end if;
  for r in
    select m.id, m.group_id from group_members m
    where m.user_id is null and lower(m.email) = me_email
      and not exists (select 1 from group_members x where x.group_id = m.group_id and x.user_id = auth.uid())
  loop
    update group_members set user_id = auth.uid(), invited = false where id = r.id and user_id is null;
    insert into group_messages (id, group_id, author_id, type, body)
      values ('msg_' || gen_random_uuid(), r.group_id, r.id, 'sys',
              jsonb_build_object('text', jsonb_build_object('vi', 'Một thành viên đã tham gia nhóm', 'en', 'A member joined the group')));
    n := n + 1;
  end loop;
  return n;
end $$;

-- Preview a group before joining (name + unclaimed placeholder members only).
create or replace function public.preview_group(code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', g.id, 'name', g.name, 'emoji', g.emoji,
    'placeholders', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name))
                              from group_members m where m.group_id = g.id and m.user_id is null), '[]'::jsonb))
  from groups g where g.invite_code = code and auth.uid() is not null;
$$;

-- Invite code is only visible to members.
create or replace function public.group_invite_code(gid text)
returns text language sql stable security definer set search_path = public as $$
  select invite_code from groups where id = gid and public.is_group_member(gid);
$$;

-- ---------------------------------------------------------------------------
-- Web push subscriptions
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "push: own" on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- AI usage counter (enforced by the shelly-ai Edge Function)
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  count   int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
create policy "ai_usage: read own" on public.ai_usage for select using (user_id = auth.uid());

create or replace function public.ai_usage_bump(uid uuid, max_per_day int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into ai_usage (user_id, day, count) values (uid, current_date, 1)
    on conflict (user_id, day) do update set count = ai_usage.count + 1
    returning count into n;
  return n <= max_per_day;
end $$;
revoke execute on function public.ai_usage_bump(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Email usage counter (enforced by the send-email Edge Function)
-- ---------------------------------------------------------------------------
create table public.email_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  count   int not null default 0,
  primary key (user_id, day)
);
alter table public.email_usage enable row level security;
create policy "email_usage: read own" on public.email_usage for select using (user_id = auth.uid());

create or replace function public.email_usage_bump(uid uuid, max_per_day int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into email_usage (user_id, day, count) values (uid, current_date, 1)
    on conflict (user_id, day) do update set count = email_usage.count + 1
    returning count into n;
  return n <= max_per_day;
end $$;
revoke execute on function public.email_usage_bump(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: clients subscribe to these tables (RLS applies)
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.groups, public.group_members, public.group_messages,
  public.expense_confirmations, public.user_records;
