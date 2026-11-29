-- S32 mastery (runbook S32 item 2, specs/prd.md FR-33 and FR-34, D-70).
--
-- The rule is src/domain/mastery.ts, copied here so the server decides it:
-- a final paper at or above mastery_threshold(), no mark provisional, and no
-- segment of the topic (the overview not counted) left at moved_on.
-- `npm run try:mastery` checks both copies agree on atlas-dev.
--
-- When it is decided:
--   * recompute_exam_total, once a paper is final. That covers submit-exam,
--     the theory marking sweep (save_theory_mark) and approve_exam_mark.
--   * a segment going from moved_on to complete (a later Relearn round), on
--     the pupil's latest final paper for that topic (D-70 (3)).
-- What it writes: one mastery row per pupil and topic. No row or a revision
-- row becomes achieved with achieved_at and recheck_due_at. An achieved or
-- confirmed row is never touched here: a later, lower paper does not take
-- mastery away (D-70 (2)); only a missed re-check does (S33).

-- Bright sets the final threshold with teachers. Keep it equal to
-- MASTERY_THRESHOLD in src/domain/mastery.ts.
create or replace function public.mastery_threshold()
returns integer language sql immutable set search_path = ''
as $$ select 80 $$;

-- Start of the day 3 days after p_at in Africa/Accra (UTC+0, no daylight saving).
create or replace function public.recheck_due_at(p_at timestamptz)
returns timestamptz language sql immutable set search_path = ''
as $$ select ((p_at at time zone 'Africa/Accra')::date + 3)::timestamp at time zone 'Africa/Accra' $$;

create or replace function public.decide_mastery(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v record;
  v_percent integer;
  v_waiting integer;
  v_moved_on text[];
  v_row public.mastery;
  v_now timestamptz := now();
begin
  select a.id, a.pupil_id, a.status, a.score, a.max_score, p.topic_id
    into v
  from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
  where a.id = p_attempt_id;
  if not found or v.status <> 'marked' or v.score is null or coalesce(v.max_score, 0) = 0 then
    return jsonb_build_object('decided', false, 'reason', 'not_final');
  end if;

  -- Rounded down, as scoring.ts: 79.9% is 79.
  v_percent := floor(v.score * 100 / v.max_score)::integer;
  select count(*) into v_waiting from public.exam_answers x
  where x.attempt_id = p_attempt_id and x.borderline and x.approved_at is null;
  select coalesce(array_agg(s.code order by s.sort_order), '{}') into v_moved_on
  from public.segments s join public.segment_status st on st.segment_id = s.id and st.pupil_id = v.pupil_id
  where s.topic_id = v.topic_id and s.code <> 'OV' and st.status = 'moved_on';

  if v_percent < public.mastery_threshold() or v_waiting > 0 or cardinality(v_moved_on) > 0 then
    return jsonb_build_object('decided', true, 'mastered', false, 'percent', v_percent,
      'provisional', v_waiting > 0, 'moved_on', to_jsonb(v_moved_on));
  end if;

  select * into v_row from public.mastery m
  where m.pupil_id = v.pupil_id and m.topic_id = v.topic_id for update;
  if found and v_row.status in ('achieved', 'confirmed') then
    return jsonb_build_object('decided', true, 'mastered', true, 'percent', v_percent, 'changed', false);
  end if;

  insert into public.mastery as m (pupil_id, topic_id, exam_attempt_id, status, exam_score,
      achieved_at, recheck_due_at, recheck_result, recheck_done_at, missed_segment_ids)
    values (v.pupil_id, v.topic_id, v.id, 'achieved', v_percent, v_now, public.recheck_due_at(v_now), null, null, '{}')
  on conflict (pupil_id, topic_id) do update set
    exam_attempt_id = excluded.exam_attempt_id,
    status = 'achieved',
    exam_score = excluded.exam_score,
    achieved_at = excluded.achieved_at,
    recheck_due_at = excluded.recheck_due_at,
    recheck_result = null,
    recheck_done_at = null,
    missed_segment_ids = '{}';
  return jsonb_build_object('decided', true, 'mastered', true, 'percent', v_percent, 'changed', true);
end;
$$;

-- Same body as 20261129170000, plus the mastery decision once final.
create or replace function public.recompute_exam_total(p_attempt_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_max numeric;
  v_total numeric;
  v_unmarked integer;
  v_waiting integer;
  v_state text;
  v_mastery jsonb;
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
  if v_state = 'final' then
    v_mastery := public.decide_mastery(p_attempt_id);
  end if;
  return jsonb_build_object('state', v_state, 'total', v_total, 'max', v_max, 'waiting', v_waiting,
    'unmarked', v_unmarked, 'mastery', v_mastery);
end;
$$;

-- A moved-on part completed later: decide again on the latest final paper.
create or replace function public.segment_status_decide_mastery()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_attempt uuid;
begin
  select a.id into v_attempt
  from public.exam_attempts a
  join public.exam_papers p on p.id = a.paper_id
  join public.segments s on s.topic_id = p.topic_id
  where s.id = new.segment_id and a.pupil_id = new.pupil_id and a.status = 'marked'
  order by a.submitted_at desc
  limit 1;
  if v_attempt is not null then
    perform public.decide_mastery(v_attempt);
  end if;
  return null;
end;
$$;

create trigger segment_status_decide_mastery
  after update of status on public.segment_status
  for each row
  when (old.status = 'moved_on' and new.status = 'complete')
  execute function public.segment_status_decide_mastery();

revoke all on function public.decide_mastery(uuid) from public, anon, authenticated;
revoke all on function public.segment_status_decide_mastery() from public, anon, authenticated;
revoke all on function public.recompute_exam_total(uuid) from public, anon, authenticated;
grant execute on function public.decide_mastery(uuid) to service_role;
grant execute on function public.recompute_exam_total(uuid) to service_role;
grant execute on function public.mastery_threshold() to authenticated, service_role;
grant execute on function public.recheck_due_at(timestamptz) to service_role;
