-- S37 (D-75): the admin's AI usage page sets the global daily AI cap
-- (CLAUDE.md rule 13). The page reads the existing ai_usage_daily view (S26,
-- admin only through security_invoker) and updates app_settings, which only an
-- admin may already do (app_settings_admin_update). This migration adds:
--
-- 1. A ceiling on the global cap, the same number the page checks
--    (GLOBAL_CAP_MAX in src/domain/aiUsage.ts).
-- 2. updated_by stamped on the server with the admin's staff id, so the page
--    never sends it and nobody can name someone else.
-- 3. An audit line for every admin change to app_settings. The S34 trigger
--    function cannot be reused: it reads the row's id as a uuid, and
--    app_settings has a single boolean id. Column names only, never values,
--    as in S34.

alter table public.app_settings
  add constraint app_settings_global_cap_ceiling check (global_daily_ai_cap <= 20000);

create function public.app_settings_stamp_staff()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_by = public.current_staff_id();
  return new;
end;
$$;
revoke all on function public.app_settings_stamp_staff() from public, anon, authenticated;

create trigger app_settings_stamp_staff
  before update on public.app_settings
  for each row execute function public.app_settings_stamp_staff();

create function public.audit_settings_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_old jsonb := to_jsonb(old) - 'updated_at' - 'updated_by';
  v_new jsonb := to_jsonb(new) - 'updated_at' - 'updated_by';
  v_changed text[];
begin
  -- Only changes an admin makes through the API (as audit_admin_change).
  if not public.is_admin() then
    return null;
  end if;
  select coalesce(array_agg(k order by k), '{}') into v_changed
  from (select jsonb_object_keys(v_new) as k) keys
  where (v_old -> k) is distinct from (v_new -> k);
  if cardinality(v_changed) = 0 then
    return null;
  end if;
  insert into public.admin_audit (staff_id, action, target_id, changed)
  values (public.current_staff_id(), 'app_settings.update', null, v_changed);
  return null;
end;
$$;
revoke all on function public.audit_settings_change() from public, anon, authenticated;

create trigger app_settings_audit
  after update on public.app_settings
  for each row execute function public.audit_settings_change();
