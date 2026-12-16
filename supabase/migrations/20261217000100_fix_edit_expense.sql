-- Fix: column alias clashed with a PL/pgSQL variable in edit_expense.
create or replace function public.edit_expense(mid text, new_body jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare m group_messages; me text; total bigint; k text; v jsonb; s bigint := 0; p bigint := 0;
begin
  if not public.can_change_expense(mid) then raise exception 'not allowed'; end if;
  select * into m from group_messages where id = mid;
  me := public.my_member_id(m.group_id);
  total := (new_body ->> 'total')::bigint;
  if total is null or total <= 0 then raise exception 'invalid total'; end if;
  for k, v in select * from jsonb_each(coalesce(new_body -> 'shares', '{}'::jsonb)) loop
    if not exists (select 1 from group_members where id = k and group_id = m.group_id) then raise exception 'unknown member'; end if;
    s := s + (v #>> '{}')::bigint;
  end loop;
  if s <> total then raise exception 'shares must add up to the total'; end if;
  if new_body ? 'payers' then
    for k, v in select * from jsonb_each(new_body -> 'payers') loop
      if not exists (select 1 from group_members where id = k and group_id = m.group_id) then raise exception 'unknown member'; end if;
      p := p + (v #>> '{}')::bigint;
    end loop;
    if p <> total then raise exception 'payers must add up to the total'; end if;
  end if;
  if not exists (select 1 from group_members where id = new_body ->> 'payer' and group_id = m.group_id) then raise exception 'unknown payer'; end if;
  update group_messages set body = new_body, edited_at = now() where id = mid;
  delete from expense_confirmations where message_id = mid and not ((new_body -> 'shares') ? member_id);
  insert into expense_confirmations (message_id, member_id, status)
    select mid, sk.key, 'pending' from jsonb_object_keys(new_body -> 'shares') as sk(key)
    where sk.key <> (new_body ->> 'payer') and not coalesce((new_body -> 'payers') ? sk.key, false)
    on conflict (message_id, member_id) do update set status = 'pending', updated_at = now();
  delete from expense_confirmations where message_id = mid and (member_id = (new_body ->> 'payer') or coalesce((new_body -> 'payers') ? member_id, false));
  update expense_confirmations set status = 'confirmed', updated_at = now() where message_id = mid and member_id = me;
  insert into group_messages (id, group_id, author_id, type, body)
    values ('msg_' || gen_random_uuid(), m.group_id, me, 'sys', jsonb_build_object('text', jsonb_build_object(
      'vi', 'Đã sửa “' || coalesce(m.body ->> 'desc', '') || '”. Mọi người xác nhận lại nhé.',
      'en', 'Edited “' || coalesce(m.body ->> 'desc', '') || '”. Please confirm again.')));
end $$;

