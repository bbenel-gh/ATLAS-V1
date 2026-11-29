-- S27 (runbook S27 items 1 and 4; CLAUDE.md rules 8 and 14; D-65).
--
-- 1. Safeguarding alerts. Every safeguarding flag, from any job, gets one row
--    in safeguarding_alerts (a trigger on flags). The alert-admin Edge Function
--    sends the email and records each try; failures are retried at 2, 5 and 10
--    minutes after the flag (src/domain/alert.ts), then marked failed, never
--    dropped. No pupil text is stored here: only the flag, times, tries and
--    the last error.
--    alert-admin is called at once by the function that made the flag, and
--    every minute by pg_cron through pg_net, which picks up retries and any
--    missed call. The cron call carries a random secret kept in Vault; the URL
--    of alert-admin is set once per project by `npm run alert:setup` (it is
--    not known to a migration). Without the URL the cron job does nothing.
-- 2. check_items.tap_only: a question answered by taps only, with no AI call.

-- Tap-only ------------------------------------------------------------------------

alter table public.check_items add column tap_only boolean not null default false;
grant select (tap_only) on public.check_items to service_role;

-- Alerts --------------------------------------------------------------------------

create table public.safeguarding_alerts (
  id uuid primary key default gen_random_uuid(),
  flag_id uuid not null unique references public.flags (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  tries integer not null default 0 check (tries >= 0),
  next_try_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text check (char_length(last_error) <= 300),
  -- One entry per failed try: {at, error}. Error codes only, never pupil text.
  failures jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.safeguarding_alerts enable row level security;
create index safeguarding_alerts_due_idx on public.safeguarding_alerts (next_try_at) where status in ('pending', 'sending');

revoke all on public.safeguarding_alerts from anon, authenticated;
grant select on public.safeguarding_alerts to authenticated;
create policy safeguarding_alerts_admin_select on public.safeguarding_alerts for select to authenticated
  using ((select public.is_admin()));

create or replace function public.flag_alert_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind = 'safeguarding' then
    insert into public.safeguarding_alerts (flag_id, created_at, next_try_at)
      values (new.id, new.created_at, now())
      on conflict (flag_id) do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.flag_alert_insert() from public, anon, authenticated;

create trigger flags_safeguarding_alert after insert on public.flags
  for each row execute function public.flag_alert_insert();

-- Due alerts for alert-admin, claimed so two runs never send the same one.
-- A claim older than 2 minutes (a run that died) is taken again.
create or replace function public.claim_safeguarding_alerts(p_limit integer)
returns table (alert_id uuid, tries integer, flagged_at timestamptz, class_name text)
language plpgsql security definer set search_path = ''
as $$
begin
  return query
  with due as (
    select a.id from public.safeguarding_alerts a
    where (a.status = 'pending' and a.next_try_at <= now())
       or (a.status = 'sending' and a.claimed_at < now() - interval '2 minutes')
    order by a.next_try_at
    limit greatest(1, least(p_limit, 50))
    for update skip locked
  ),
  claimed as (
    update public.safeguarding_alerts a set status = 'sending', claimed_at = now()
    from due where a.id = due.id
    returning a.id, a.tries, a.flag_id
  )
  select c.id, c.tries, f.created_at, cl.name
  from claimed c
  join public.flags f on f.id = c.flag_id
  left join public.pupils p on p.id = f.pupil_id
  left join public.classes cl on cl.id = p.class_id;
end;
$$;

-- One try's result. p_status: sent, pending (with p_next_try_at) or failed.
create or replace function public.record_safeguarding_alert(
  p_alert_id uuid,
  p_status text,
  p_next_try_at timestamptz,
  p_error text
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_found boolean;
begin
  if p_status not in ('sent', 'pending', 'failed') then
    raise exception 'status must be sent, pending or failed' using errcode = '22023';
  end if;
  update public.safeguarding_alerts a set
    status = p_status,
    tries = a.tries + 1,
    claimed_at = null,
    sent_at = case when p_status = 'sent' then now() else a.sent_at end,
    next_try_at = coalesce(p_next_try_at, a.next_try_at),
    last_error = case when p_status = 'sent' then null else left(p_error, 300) end,
    failures = case when p_status = 'sent' then a.failures
                    else a.failures || jsonb_build_array(jsonb_build_object('at', now(), 'error', left(p_error, 300))) end
  where a.id = p_alert_id and a.status = 'sending';
  get diagnostics v_found = row_count;
  return v_found;
end;
$$;

-- The cron call's secret, checked by alert-admin.
create or replace function public.alert_cron_secret_ok(p_secret text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(p_secret, '') <> '' and exists (
    select 1 from vault.decrypted_secrets s where s.name = 'atlas_alert_cron_secret' and s.decrypted_secret = p_secret
  );
$$;

revoke execute on function public.claim_safeguarding_alerts(integer) from public, anon, authenticated;
revoke execute on function public.record_safeguarding_alert(uuid, text, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.alert_cron_secret_ok(text) from public, anon, authenticated;
grant execute on function public.claim_safeguarding_alerts(integer) to service_role;
grant execute on function public.record_safeguarding_alert(uuid, text, timestamptz, text) to service_role;
grant execute on function public.alert_cron_secret_ok(text) to service_role;

-- Every minute ---------------------------------------------------------------------

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'atlas_alert_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'atlas_alert_cron_secret',
      'S27: sent by pg_cron to alert-admin');
  end if;
end;
$$;

-- Calls alert-admin only when an alert is due and the URL is set.
create or replace function public.kick_safeguarding_alerts()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (
    select 1 from public.safeguarding_alerts a
    where (a.status = 'pending' and a.next_try_at <= now())
       or (a.status = 'sending' and a.claimed_at < now() - interval '2 minutes')
  ) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'atlas_alert_admin_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'atlas_alert_cron_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-atlas-cron', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;
revoke execute on function public.kick_safeguarding_alerts() from public, anon, authenticated;

select cron.schedule('atlas-safeguarding-alerts', '* * * * *', 'select public.kick_safeguarding_alerts();');
