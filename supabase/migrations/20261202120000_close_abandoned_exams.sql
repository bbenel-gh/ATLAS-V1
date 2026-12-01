-- BL-17 (D-80): a paper whose phone never came back.
--
-- A pupil who signs in again is never stuck: start_exam gives back the open
-- paper and the phone hands it in at once (S29). For the pupil who never
-- returns, the Edge Function close-abandoned-exams hands the paper in on the
-- server 7 days after its time ran out (src/domain/examAbandoned.ts keeps the
-- same 7 days), so it gets a total and a mastery decision and stops showing
-- as open. 7 days, because answers sent late are accepted only while a paper
-- is open: a phone offline for less than a week never loses its answers.
--
-- It also gets the papers already handed in whose objective answers are still
-- unmarked (a hand-in that failed half way), so those are put right too.
-- pg_cron kicks the function every 15 minutes through pg_net with the alert
-- secret from S27, as the theory marking sweep does (S30).

create or replace function public.abandoned_exam_papers(p_limit integer)
returns table (id uuid, paper_id uuid, started_at timestamptz, duration_seconds integer, submitted_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.paper_id, a.started_at, a.duration_seconds, a.submitted_at
  from public.exam_attempts a
  where (
      a.submitted_at is null
      and a.duration_seconds > 0
      and a.started_at + make_interval(secs => a.duration_seconds) + interval '7 days' <= now()
    ) or (
      a.submitted_at is not null
      and a.submitted_at < now() - interval '5 minutes'
      and exists (
        select 1 from public.exam_answers x
        join public.exam_items i on i.id = x.item_id and i.kind = 'objective'
        where x.attempt_id = a.id and x.marks_awarded is null
      )
    )
  order by a.started_at
  limit greatest(1, least(p_limit, 20))
$$;

create or replace function public.kick_abandoned_exams()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.abandoned_exam_papers(1)) then
    return;
  end if;
  select replace(decrypted_secret, '/alert-admin', '/close-abandoned-exams') into v_url from vault.decrypted_secrets where name = 'atlas_alert_admin_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'atlas_alert_cron_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-atlas-cron', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;

revoke all on function public.abandoned_exam_papers(integer) from public, anon, authenticated;
revoke all on function public.kick_abandoned_exams() from public, anon, authenticated;
grant execute on function public.abandoned_exam_papers(integer) to service_role;

select cron.schedule('atlas-abandoned-exams', '*/15 * * * *', 'select public.kick_abandoned_exams();');
