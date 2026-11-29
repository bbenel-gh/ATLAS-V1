-- S26 (runbook S26, CLAUDE.md rules 9 and 13, D-64): the daily AI cap is
-- counted and enforced in the database, safely when two calls arrive at once.
--
-- reserve_ai_call, before every AI try (supabase/functions/_shared/callAi.ts):
--   1. takes one transaction-level advisory lock, so reservations run one at a
--      time (only this short count and insert waits, never the AI call itself;
--      one key, because the global cap counts every pupil);
--   2. counts today's calls (the UTC day, which is the Africa/Accra day) for the
--      pupil and for everyone. Rows with job cap_reached are refusals, not calls;
--   3. allowed: inserts the call's own row at once (ok false, output
--      {"pending": true}) and returns its id, so the next caller counts it;
--   4. refused: inserts a cap_reached row (no pupil text) and returns the reason
--      daily_cap (this pupil's cap) or global_cap (the admin's cap).
-- finish_ai_call writes the try's model, output, ok and latency into its row,
-- once: a row that is not pending any more cannot be changed.
--
-- The count comes from ai_calls itself (not a counter table), so fake log rows
-- set it in scripts/capTest.ts exactly as the runbook asks. A row left pending
-- by a crash stays counted, as a failure: the cap errs on the safe side.
--
-- ai_usage_daily, for the admin: day, job, calls, failures, average latency and
-- pupils at the cap. No input or output column. security_invoker, so the
-- ai_calls policies apply: only an admin sees any row (rule 8).

create or replace function public.reserve_ai_call(
  p_pupil_id uuid,
  p_job public.ai_job,
  p_model text,
  p_input jsonb,
  p_pupil_cap integer
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_since timestamptz := date_trunc('day', now(), 'UTC');
  v_mine integer;
  v_all integer;
  v_global_cap integer;
  v_id bigint;
begin
  if p_job = 'cap_reached' then
    raise exception 'cap_reached is a refusal, not a job' using errcode = '22023';
  end if;
  if p_pupil_cap is null or p_pupil_cap < 1 then
    raise exception 'pupil cap must be at least 1' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('atlas.ai_calls.daily_cap', 0));

  select count(*) into v_mine from public.ai_calls
    where pupil_id = p_pupil_id and created_at >= v_since and job <> 'cap_reached';
  select count(*) into v_all from public.ai_calls
    where created_at >= v_since and job <> 'cap_reached';
  select s.global_daily_ai_cap into v_global_cap from public.app_settings s where s.id;

  if v_mine >= p_pupil_cap then
    insert into public.ai_calls (job, model, pupil_id, input, output, ok, latency_ms)
      values ('cap_reached', 'none', p_pupil_id,
              jsonb_build_object('job', p_job, 'calls_today', v_mine),
              jsonb_build_object('cap', 'pupil'), false, 0);
    return jsonb_build_object('allowed', false, 'reason', 'daily_cap');
  end if;
  if v_all >= coalesce(v_global_cap, 0) then
    insert into public.ai_calls (job, model, pupil_id, input, output, ok, latency_ms)
      values ('cap_reached', 'none', p_pupil_id,
              jsonb_build_object('job', p_job, 'calls_today_all', v_all),
              jsonb_build_object('cap', 'global'), false, 0);
    return jsonb_build_object('allowed', false, 'reason', 'global_cap');
  end if;

  insert into public.ai_calls (job, model, pupil_id, input, output, ok, latency_ms)
    values (p_job, p_model, p_pupil_id, p_input, jsonb_build_object('pending', true), false, null)
    returning id into v_id;
  return jsonb_build_object('allowed', true, 'call_id', v_id);
end;
$$;

create or replace function public.finish_ai_call(
  p_call_id bigint,
  p_model text,
  p_output jsonb,
  p_ok boolean,
  p_latency_ms integer
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_found boolean;
begin
  update public.ai_calls
    set model = p_model, output = p_output, ok = p_ok, latency_ms = p_latency_ms
    where id = p_call_id and job <> 'cap_reached' and output = '{"pending": true}'::jsonb;
  get diagnostics v_found = row_count;
  return v_found;
end;
$$;

revoke execute on function public.reserve_ai_call(uuid, public.ai_job, text, jsonb, integer) from public, anon, authenticated;
revoke execute on function public.finish_ai_call(bigint, text, jsonb, boolean, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_call(uuid, public.ai_job, text, jsonb, integer) to service_role;
grant execute on function public.finish_ai_call(bigint, text, jsonb, boolean, integer) to service_role;

-- calls: rows of that job (for cap_reached, the refused requests).
-- failures: rows with ok false (a try still running counts until it finishes).
-- pupils_at_cap: pupils refused by their own daily cap that day (same on each row of the day).
create or replace view public.ai_usage_daily with (security_invoker = true) as
with days as (
  select (c.created_at at time zone 'UTC')::date as day, c.job, c.ok, c.latency_ms, c.pupil_id,
         c.job = 'cap_reached' and c.output ->> 'cap' = 'pupil' as pupil_capped
  from public.ai_calls c
),
capped as (
  select d.day, count(distinct d.pupil_id)::integer as pupils
  from days d where d.pupil_capped group by d.day
)
select d.day,
       d.job::text as job,
       count(*)::integer as calls,
       (count(*) filter (where not d.ok))::integer as failures,
       round(avg(d.latency_ms))::integer as avg_latency_ms,
       coalesce(max(cp.pupils), 0)::integer as pupils_at_cap
from days d
left join capped cp on cp.day = d.day
group by d.day, d.job;

revoke all on public.ai_usage_daily from anon, authenticated;
grant select on public.ai_usage_daily to authenticated;
