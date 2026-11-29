-- S30 (runbook S30; specs/prd.md FR-30; specs/framework.md "AI marking of
-- theory answers"; CLAUDE.md rules 2, 8, 9, 14; D-68): theory answers are
-- marked once by ai-mark-theory, borderline answers wait for an admin, and
-- the paper total follows src/domain/theoryMark.ts paperTotal.
--
-- claim_theory_answers(attempt): the theory answers of a handed-in paper that
--   have no mark yet, claimed for 3 minutes so two markers (submit-exam's
--   background run and the pg_cron sweep) never mark the same answer at once.
--   Returns what the marker needs: the question, its marks, the scheme points
--   and the pupil's words. Never a name (rule 2).
-- save_theory_mark: stores one mark only if the answer still has none, so a
--   stored mark is never replaced by a machine (runbook S30 item 5). Raises a
--   borderline flag for a borderline mark and a safeguarding flag (rule 14;
--   the S27 trigger on flags makes the alert). Then the total again.
-- recompute_exam_total: score and max_score; status 'marked' only when every
--   answer has a mark and no borderline answer waits, else 'submitted' (the
--   score is provisional, or null while marking).
-- approve_exam_mark: an admin (or this project's own scripts) sets the mark
--   of a borderline answer; its borderline flag is cleared; the total again.
-- exam_marking_status: the pupil's own handed-in paper, per theory question:
--   marking, checking ("Being checked by a teacher") or marked. No marks here.
-- theory_marking_due and kick_theory_marking: pg_cron every minute calls
--   ai-mark-theory when a paper handed in over a minute ago still has an
--   unclaimed, unmarked theory answer (a background run that died).

alter table public.exam_answers add column marking_started_at timestamptz;

-- The total, as paperTotal: unanswered items count 0.
create or replace function public.recompute_exam_total(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_max numeric;
  v_total numeric;
  v_unmarked integer;
  v_waiting integer;
  v_state text;
begin
  select coalesce(sum(i.marks), 0) into v_max
  from public.exam_attempts a join public.exam_items i on i.paper_id = a.paper_id
  where a.id = p_attempt_id and a.submitted_at is not null;
  if not found or v_max = 0 then
    return null;
  end if;
  select coalesce(sum(x.marks_awarded), 0),
         count(*) filter (where x.marks_awarded is null),
         count(*) filter (where x.marks_awarded is not null and x.borderline and x.approved_at is null)
    into v_total, v_unmarked, v_waiting
  from public.exam_answers x where x.attempt_id = p_attempt_id;
  v_state := case when v_unmarked > 0 then 'marking' when v_waiting > 0 then 'provisional' else 'final' end;
  update public.exam_attempts
    set score = case when v_state = 'marking' then null else v_total end,
        max_score = v_max,
        status = case when v_state = 'final' then 'marked'::public.exam_attempt_status else 'submitted'::public.exam_attempt_status end
    where id = p_attempt_id;
  return jsonb_build_object('state', v_state, 'total', v_total, 'max', v_max, 'waiting', v_waiting, 'unmarked', v_unmarked);
end;
$$;

create or replace function public.claim_theory_answers(p_attempt_id uuid)
returns table (answer_id uuid, pupil_id uuid, item_id uuid, sort_order integer, question text, marks integer, scheme_points jsonb, answer text)
language sql volatile security definer set search_path = ''
as $$
  with claimed as (
    update public.exam_answers x set marking_started_at = now()
    from public.exam_attempts a, public.exam_items i
    where x.attempt_id = p_attempt_id and a.id = x.attempt_id and a.submitted_at is not null
      and i.id = x.item_id and i.kind = 'theory'
      and x.marks_awarded is null
      and (x.marking_started_at is null or x.marking_started_at < now() - interval '3 minutes')
    returning x.id, x.pupil_id, x.item_id, x.answer
  )
  select c.id, c.pupil_id, c.item_id, i.sort_order, i.question, i.marks, k.scheme_points, c.answer
  from claimed c join public.exam_items i on i.id = c.item_id join public.exam_item_keys k on k.item_id = c.item_id
  order by i.sort_order
$$;

create or replace function public.save_theory_mark(p_answer_id uuid, p_marks integer, p_borderline boolean, p_safeguarding boolean, p_notes jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v record;
begin
  select x.id, x.attempt_id, x.pupil_id, i.marks as item_max, i.sort_order, p.label
    into v
  from public.exam_answers x
  join public.exam_items i on i.id = x.item_id and i.kind = 'theory'
  join public.exam_papers p on p.id = i.paper_id
  where x.id = p_answer_id;
  if not found then
    raise exception 'no such theory answer' using errcode = '22023';
  end if;
  if p_marks is null or p_marks < 0 or p_marks > v.item_max then
    raise exception 'a theory mark is a whole number from 0 to %', v.item_max using errcode = '22023';
  end if;
  if p_safeguarding and not p_borderline then
    raise exception 'a safeguarding answer waits for an admin' using errcode = '22023';
  end if;
  update public.exam_answers
    set marks_awarded = p_marks, borderline = p_borderline, ai_notes = p_notes, marking_started_at = null
    where id = p_answer_id and marks_awarded is null;
  if not found then
    return jsonb_build_object('saved', false);
  end if;
  if p_borderline then
    insert into public.flags (pupil_id, kind, exam_answer_id, note)
      values (v.pupil_id, 'borderline', p_answer_id, format('Exam paper %s, theory question %s: mark waits for approval', v.label, v.sort_order + 1));
  end if;
  if p_safeguarding then
    insert into public.flags (pupil_id, kind, exam_answer_id, note)
      values (v.pupil_id, 'safeguarding', p_answer_id, format('Exam paper %s, theory question %s', v.label, v.sort_order + 1));
  end if;
  return jsonb_build_object('saved', true, 'total', public.recompute_exam_total(v.attempt_id));
end;
$$;

create or replace function public.approve_exam_mark(p_answer_id uuid, p_marks integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v record;
  v_staff uuid;
  v_role text;
begin
  -- current_user is the owner inside security definer, so the caller is read from the request.
  -- A signed-in user must be an admin (the dashboard, S35). The service role and a direct
  -- database session (scripts/approveMark.ts through the CLI login, no request) may approve.
  v_role := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role';
  if v_role is distinct from 'service_role' and v_role is not null then
    if not public.is_admin() then
      raise exception 'only an admin may approve a mark' using errcode = '42501';
    end if;
    v_staff := public.current_staff_id();
  end if;
  select x.id, x.attempt_id, x.borderline, x.marks_awarded, i.marks as item_max
    into v
  from public.exam_answers x join public.exam_items i on i.id = x.item_id and i.kind = 'theory'
  where x.id = p_answer_id;
  if not found then
    raise exception 'no such theory answer' using errcode = '22023';
  end if;
  if v.marks_awarded is null or not v.borderline then
    raise exception 'only a marked borderline answer waits for approval' using errcode = '55000';
  end if;
  if p_marks is null or p_marks < 0 or p_marks > v.item_max then
    raise exception 'a theory mark is a whole number from 0 to %', v.item_max using errcode = '22023';
  end if;
  update public.exam_answers
    set marks_awarded = p_marks, approved_at = now(), approved_by = v_staff
    where id = p_answer_id;
  update public.flags
    set cleared_at = now(), decided_at = now(), decided_by = v_staff
    where exam_answer_id = p_answer_id and kind = 'borderline' and cleared_at is null;
  return public.recompute_exam_total(v.attempt_id);
end;
$$;

create or replace function public.exam_marking_status(p_attempt_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'state', case
      when exists (select 1 from public.exam_answers x where x.attempt_id = a.id and x.marks_awarded is null) then 'marking'
      when exists (select 1 from public.exam_answers x where x.attempt_id = a.id and x.borderline and x.approved_at is null) then 'provisional'
      else 'final' end,
    'theory', coalesce((
      select jsonb_agg(jsonb_build_object(
        'number', i.sort_order + 1,
        'status', case
          when x.id is null then 'marked'
          when x.marks_awarded is null then 'marking'
          when x.borderline and x.approved_at is null then 'checking'
          else 'marked' end) order by i.sort_order)
      from public.exam_items i
      left join public.exam_answers x on x.item_id = i.id and x.attempt_id = a.id
      where i.paper_id = a.paper_id and i.kind = 'theory'), '[]'::jsonb))
  from public.exam_attempts a
  where a.id = p_attempt_id and a.pupil_id = public.current_pupil_id() and a.submitted_at is not null
$$;

create or replace function public.theory_marking_due(p_limit integer)
returns table (attempt_id uuid)
language sql stable security definer set search_path = ''
as $$
  select distinct x.attempt_id
  from public.exam_answers x
  join public.exam_attempts a on a.id = x.attempt_id and a.submitted_at is not null
  join public.exam_items i on i.id = x.item_id and i.kind = 'theory'
  where x.marks_awarded is null
    and (x.marking_started_at is null or x.marking_started_at < now() - interval '3 minutes')
  limit greatest(1, least(p_limit, 20))
$$;

-- Same Vault secret as the safeguarding alerts (S27); the address is alert-admin's with the name changed.
create or replace function public.kick_theory_marking()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (
    select 1 from public.exam_answers x
    join public.exam_attempts a on a.id = x.attempt_id and a.submitted_at < now() - interval '1 minute'
    join public.exam_items i on i.id = x.item_id and i.kind = 'theory'
    where x.marks_awarded is null
      and (x.marking_started_at is null or x.marking_started_at < now() - interval '3 minutes')
  ) then
    return;
  end if;
  select replace(decrypted_secret, '/alert-admin', '/ai-mark-theory') into v_url from vault.decrypted_secrets where name = 'atlas_alert_admin_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'atlas_alert_cron_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-atlas-cron', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function public.recompute_exam_total(uuid) from public, anon, authenticated;
revoke all on function public.claim_theory_answers(uuid) from public, anon, authenticated;
revoke all on function public.save_theory_mark(uuid, integer, boolean, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.approve_exam_mark(uuid, integer) from public, anon;
revoke all on function public.exam_marking_status(uuid) from public, anon;
revoke all on function public.theory_marking_due(integer) from public, anon, authenticated;
revoke all on function public.kick_theory_marking() from public, anon, authenticated;

grant execute on function public.recompute_exam_total(uuid) to service_role;
grant execute on function public.claim_theory_answers(uuid) to service_role;
grant execute on function public.save_theory_mark(uuid, integer, boolean, boolean, jsonb) to service_role;
grant execute on function public.approve_exam_mark(uuid, integer) to authenticated, service_role;
grant execute on function public.exam_marking_status(uuid) to authenticated;
grant execute on function public.theory_marking_due(integer) to service_role;

select cron.schedule('atlas-theory-marking', '* * * * *', 'select public.kick_theory_marking();');
