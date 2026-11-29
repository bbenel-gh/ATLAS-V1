-- S34: admin web shell (runbook S34 items 4 to 6; CLAUDE.md rule 8; D-72).
--
-- 1. admin_audit: every admin action, who, what and when. It holds table,
--    action and the names of the columns that changed, never their values, so
--    no pupil text (names, answers, reasons) can reach it.
-- 2. Triggers on classes, pupils and consents write the audit for every change
--    an admin makes through the API, so no screen can forget to.
-- 3. admin_pin_states, admin_reset_pin and admin_unlock_code: the PIN columns
--    stay hidden from every signed-in role (S05), so these admin-only
--    functions read and clear them, and write their own audit line.

create table public.admin_audit (
  id bigint generated always as identity primary key,
  staff_id uuid references public.staff (id) on delete set null,
  action text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  target_id uuid,
  changed text[] not null default '{}',
  at timestamptz not null default now()
);
alter table public.admin_audit enable row level security;

create index admin_audit_staff_id_idx on public.admin_audit (staff_id);
create index admin_audit_at_idx on public.admin_audit (at desc);

revoke all on public.admin_audit from anon, authenticated;
grant select on public.admin_audit to authenticated;

-- Admins read the audit. Nobody writes it through the API: only the
-- security definer functions below insert rows.
create policy admin_audit_select on public.admin_audit for select to authenticated
  using ((select public.is_admin()));

-- The trigger ------------------------------------------------------------------

create function public.audit_admin_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  v_changed text[];
begin
  -- Only changes an admin makes through the API. Pupils, teachers, the
  -- service role (Edge Functions) and migrations are not admin actions.
  if not public.is_admin() then
    return null;
  end if;
  -- The PIN functions below write their own, clearer line.
  if coalesce(current_setting('atlas.audit_skip', true), '') = 'on' then
    return null;
  end if;
  select coalesce(array_agg(k order by k), '{}') into v_changed
  from (select jsonb_object_keys(v_old || v_new) as k) keys
  where tg_op <> 'UPDATE' or (v_old -> k) is distinct from (v_new -> k);
  if tg_op = 'UPDATE' and cardinality(v_changed) = 0 then
    return null;
  end if;
  insert into public.admin_audit (staff_id, action, target_id, changed)
  values (
    public.current_staff_id(),
    tg_table_name || '.' || lower(tg_op),
    coalesce((v_new ->> 'id'), (v_old ->> 'id'))::uuid,
    v_changed
  );
  return null;
end;
$$;
revoke all on function public.audit_admin_change() from public, anon, authenticated;

create trigger classes_audit after insert or update or delete on public.classes
  for each row execute function public.audit_admin_change();
create trigger pupils_audit after insert or update or delete on public.pupils
  for each row execute function public.audit_admin_change();
create trigger consents_audit after insert or update or delete on public.consents
  for each row execute function public.audit_admin_change();

-- PIN state, reset and unlock ----------------------------------------------------

create function public.admin_pin_states(p_class_id uuid)
returns table (pupil_id uuid, has_pin boolean, locked_until timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
    select p.id, p.pin_hash is not null, p.locked_until
    from public.pupils p
    where p.class_id = p_class_id;
end;
$$;

-- Clears the PIN so the pupil chooses a new one at their next sign-in
-- (pupil-signin treats a pupil with no PIN as a first sign-in).
create function public.admin_reset_pin(p_pupil_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_found boolean;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  perform set_config('atlas.audit_skip', 'on', true);
  update public.pupils
     set pin_hash = null, failed_pin_count = 0, locked_until = null
   where id = p_pupil_id;
  v_found := found;
  perform set_config('atlas.audit_skip', 'off', true);
  if v_found then
    insert into public.admin_audit (staff_id, action, target_id, changed)
    values (public.current_staff_id(), 'pupils.reset_pin', p_pupil_id, array['failed_pin_count', 'locked_until', 'pin_hash']);
  end if;
  return v_found;
end;
$$;

-- Ends a lock after five wrong PINs, keeping the PIN.
create function public.admin_unlock_code(p_pupil_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_found boolean;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  perform set_config('atlas.audit_skip', 'on', true);
  update public.pupils
     set failed_pin_count = 0, locked_until = null
   where id = p_pupil_id;
  v_found := found;
  perform set_config('atlas.audit_skip', 'off', true);
  if v_found then
    insert into public.admin_audit (staff_id, action, target_id, changed)
    values (public.current_staff_id(), 'pupils.unlock_code', p_pupil_id, array['failed_pin_count', 'locked_until']);
  end if;
  return v_found;
end;
$$;

revoke all on function public.admin_pin_states(uuid) from public, anon, authenticated;
revoke all on function public.admin_reset_pin(uuid) from public, anon, authenticated;
revoke all on function public.admin_unlock_code(uuid) from public, anon, authenticated;
grant execute on function public.admin_pin_states(uuid) to authenticated;
grant execute on function public.admin_reset_pin(uuid) to authenticated;
grant execute on function public.admin_unlock_code(uuid) to authenticated;
