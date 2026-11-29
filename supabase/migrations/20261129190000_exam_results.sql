-- S31 (runbook S31; specs/prd.md FR-31 and FR-32; specs/framework.md stage 7;
-- CLAUDE.md rules 8 and 14; D-69): results, revision and retakes.
--
-- 1. exam_items.segment_id: the part each question tests (content import).
-- 2. Sittings, as sittingFor in src/domain/results.ts (KEEP IN STEP): the
--    first is Paper A, the second Paper B, then A and B again as repeat papers
--    with the questions in a new order (objective still before theory; the
--    options are not moved, so the key is unchanged). The order is kept on the
--    attempt; get_exam_items gives each question's place in it as sort_order,
--    so the phone needs no change.
-- 3. get_exam_results(attempt): the pupil's own handed-in paper with the key,
--    the marks, what was credited and missing, and a good answer. An answer a
--    teacher is checking has no mark here; an answer held for safeguarding has
--    no answer, mark or notes at all (rule 14). Also the earlier paper's
--    percentage and weak parts, and the parts worked on since, for the
--    "did not improve" line.
-- 4. exam_revision_segments(topic): the weak parts of the pupil's latest paper
--    that they have not worked on since (no lesson attempt after it), as
--    stillToRevise. Home shows them under "Recommended for you".

alter table public.exam_items add column segment_id uuid references public.segments (id) on delete set null;
create index exam_items_segment_id_idx on public.exam_items (segment_id);

alter table public.exam_attempts
  add column repeat_paper boolean not null default false,
  add column item_order uuid[];

-- Papers handed in for this topic so far, for the sitting rule.
create or replace function public.exam_sittings_done(p_pupil uuid, p_topic uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
  where a.pupil_id = p_pupil and p.topic_id = p_topic and a.submitted_at is not null
$$;

create or replace function public.start_exam(p_topic_code text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_pupil uuid := public.current_pupil_id();
  v_topic uuid;
  v_open record;
  v_done integer;
  v_label text;
  v_repeat boolean;
  v_paper uuid;
  v_order uuid[];
  v_attempt record;
begin
  if v_pupil is null or not public.has_consent(v_pupil) then
    raise exception 'not allowed to start an exam' using errcode = '42501';
  end if;
  select t.id into v_topic from public.topics t where t.code = p_topic_code;
  if v_topic is null then
    raise exception 'unknown topic' using errcode = '22023';
  end if;
  if not exists (select 1 from public.segments s where s.topic_id = v_topic and s.code <> 'OV')
     or exists (
       select 1 from public.segments s
       where s.topic_id = v_topic and s.code <> 'OV'
         and not exists (
           select 1 from public.segment_status st
           where st.pupil_id = v_pupil and st.segment_id = s.id and st.status in ('complete', 'moved_on')
         )
     ) then
    raise exception 'the exam is not open yet' using errcode = '42501';
  end if;
  select a.id, a.started_at, a.duration_seconds, p.label, p.topic_id, a.repeat_paper into v_open
  from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
  where a.pupil_id = v_pupil and a.submitted_at is null;
  if found then
    if v_open.topic_id <> v_topic then
      raise exception 'another exam is open' using errcode = '55000';
    end if;
    return jsonb_build_object('attempt_id', v_open.id, 'paper', v_open.label, 'started_at', v_open.started_at,
      'duration_seconds', v_open.duration_seconds, 'server_now', clock_timestamp(), 'resumed', true, 'repeat', v_open.repeat_paper);
  end if;
  v_done := public.exam_sittings_done(v_pupil, v_topic);
  v_label := case when v_done % 2 = 0 then 'A' else 'B' end;
  v_repeat := v_done >= 2;
  select p.id into v_paper from public.exam_papers p where p.topic_id = v_topic and p.label = v_label;
  if v_paper is null then
    raise exception 'no paper % for this topic', v_label using errcode = '22023';
  end if;
  if v_repeat then
    select array_agg(i.id order by (i.kind = 'theory'), random()) into v_order from public.exam_items i where i.paper_id = v_paper;
  end if;
  insert into public.exam_attempts (pupil_id, paper_id, repeat_paper, item_order) values (v_pupil, v_paper, v_repeat, v_order)
    returning id, started_at, duration_seconds into v_attempt;
  return jsonb_build_object('attempt_id', v_attempt.id, 'paper', v_label, 'started_at', v_attempt.started_at,
    'duration_seconds', v_attempt.duration_seconds, 'server_now', clock_timestamp(), 'resumed', false, 'repeat', v_repeat);
end;
$$;

create or replace function public.exam_outline(p_topic_code text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with t as (select id from public.topics where code = p_topic_code),
  label as (
    select case when public.exam_sittings_done(public.current_pupil_id(), (select id from t)) % 2 = 0 then 'A' else 'B' end as l
  )
  select jsonb_build_object(
    'paper', p.label,
    'duration_minutes', p.duration_minutes,
    'objective', (select count(*) from public.exam_items i where i.paper_id = p.id and i.kind = 'objective'),
    'theory', (select count(*) from public.exam_items i where i.paper_id = p.id and i.kind = 'theory'))
  from public.exam_papers p
  where p.topic_id = (select id from t) and p.label = (select l from label)
    and public.current_pupil_id() is not null
$$;

-- The place of each question in this attempt's own order (a repeat paper), else the paper's order.
create or replace function public.exam_item_place(p_order uuid[], p_item uuid, p_sort integer)
returns integer language sql immutable set search_path = ''
as $$ select coalesce(array_position(p_order, p_item), p_sort) $$;

create or replace function public.get_exam_items(p_attempt_id uuid)
returns table (id uuid, kind public.exam_item_kind, sort_order integer, question text, options jsonb, marks integer)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.kind, public.exam_item_place(a.item_order, i.id, i.sort_order), i.question, i.options, i.marks
  from public.exam_attempts a
  join public.exam_items i on i.paper_id = a.paper_id
  where a.id = p_attempt_id
    and a.pupil_id = public.current_pupil_id()
  order by public.exam_item_place(a.item_order, i.id, i.sort_order)
$$;

-- One handed-in attempt's questions with marks and status (no pupil check: callers check).
create or replace function public.exam_result_items(p_attempt_id uuid)
returns table (item_id uuid, kind public.exam_item_kind, number integer, question text, options jsonb, marks integer,
  segment_code text, answer_option integer, answer text, awarded numeric, status text, notes jsonb, correct_option integer, suggested text)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.kind,
    row_number() over (partition by i.kind order by public.exam_item_place(a.item_order, i.id, i.sort_order))::integer,
    i.question, i.options, i.marks, s.code, x.answer_option, x.answer, x.marks_awarded,
    case
      when x.id is null then 'marked'
      when coalesce((x.ai_notes ->> 'safeguarding')::boolean, false) then 'held'
      when x.marks_awarded is null then 'marking'
      when x.borderline and x.approved_at is null then 'checking'
      else 'marked' end,
    x.ai_notes, k.correct_option, k.suggested_answer
  from public.exam_attempts a
  join public.exam_items i on i.paper_id = a.paper_id
  left join public.exam_item_keys k on k.item_id = i.id
  left join public.segments s on s.id = i.segment_id
  left join public.exam_answers x on x.attempt_id = a.id and x.item_id = i.id
  where a.id = p_attempt_id and a.submitted_at is not null
$$;

-- Weak parts of one handed-in attempt: marked questions that lost marks (unanswered counts), as buildResults.
create or replace function public.exam_weak_segments(p_attempt_id uuid)
returns text[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct r.segment_code order by r.segment_code), '{}')
  from public.exam_result_items(p_attempt_id) r
  where r.status = 'marked' and coalesce(r.awarded, 0) < r.marks and r.segment_code is not null
$$;

-- Parts the pupil made a lesson attempt on in a time window.
create or replace function public.segments_worked_on(p_pupil uuid, p_topic uuid, p_from timestamptz, p_to timestamptz)
returns text[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct s.code order by s.code), '{}')
  from public.attempts t join public.segments s on s.id = t.segment_id
  where t.pupil_id = p_pupil and s.topic_id = p_topic and t.created_at > p_from and t.created_at <= p_to
$$;

create or replace function public.get_exam_results(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_pupil uuid := public.current_pupil_id();
  a record;
  v_prev record;
  v_state text;
  v_items jsonb;
begin
  select x.id, x.pupil_id, x.started_at, x.submitted_at, x.score, x.max_score, x.status, x.repeat_paper, p.label, p.topic_id, t.code as topic_code
    into a
  from public.exam_attempts x join public.exam_papers p on p.id = x.paper_id join public.topics t on t.id = p.topic_id
  where x.id = p_attempt_id;
  if not found or v_pupil is null or a.pupil_id <> v_pupil or a.submitted_at is null then
    return null;
  end if;
  v_state := case
    when exists (select 1 from public.exam_answers x where x.attempt_id = a.id and x.marks_awarded is null) or a.score is null then 'marking'
    when a.status = 'marked' then 'final'
    else 'provisional' end;
  select coalesce(jsonb_agg(jsonb_build_object(
      'number', r.number,
      'kind', r.kind,
      'question', r.question,
      'options', coalesce(r.options, '[]'::jsonb),
      'marks', r.marks,
      -- Rule 14 and "Being checked by a teacher": no mark, no notes, and for a held answer not even the answer.
      'awarded', case when r.status in ('marked') then coalesce(r.awarded, 0) else null end,
      'status', r.status,
      'segment_code', r.segment_code,
      'chosen', case when r.status = 'held' then null else r.answer_option end,
      'correct', case when r.status = 'held' then null else r.correct_option end,
      'answer', case when r.status = 'held' then null else r.answer end,
      'credited', case when r.status = 'marked' then coalesce(r.notes -> 'credited', '[]'::jsonb) else '[]'::jsonb end,
      'missing', case when r.status = 'marked' then coalesce(r.notes -> 'missing', '[]'::jsonb) else '[]'::jsonb end,
      'suggested', case when r.status = 'held' or r.kind = 'objective' then '' else coalesce(r.suggested, '') end
    ) order by r.kind, r.number), '[]'::jsonb)
    into v_items
  from public.exam_result_items(a.id) r;

  select x.id, x.submitted_at, x.score, x.max_score into v_prev
  from public.exam_attempts x join public.exam_papers p on p.id = x.paper_id
  where x.pupil_id = v_pupil and p.topic_id = a.topic_id and x.submitted_at is not null
    and x.submitted_at < a.submitted_at and x.score is not null and x.max_score > 0
  order by x.submitted_at desc limit 1;

  return jsonb_build_object(
    'attempt_id', a.id,
    'topic_code', a.topic_code,
    'paper', a.label,
    'repeat', a.repeat_paper,
    'state', v_state,
    'total', coalesce(a.score, 0),
    'max', coalesce(a.max_score, 0),
    'percent', case when coalesce(a.max_score, 0) > 0 then floor(coalesce(a.score, 0) * 100 / a.max_score) else 0 end,
    'items', v_items,
    'previous', case when v_prev.id is null then null else jsonb_build_object(
      'percent', floor(v_prev.score * 100 / v_prev.max_score),
      'weak_segments', to_jsonb(public.exam_weak_segments(v_prev.id))) end,
    'revised_since', case when v_prev.id is null then '[]'::jsonb
      else to_jsonb(public.segments_worked_on(v_pupil, a.topic_id, v_prev.submitted_at, a.started_at)) end
  );
end;
$$;

-- For Home: the weak parts of the pupil's latest handed-in paper in each topic, not worked on since.
create or replace function public.exam_revision_segments()
returns table (topic_code text, segment_code text)
language sql stable security definer set search_path = ''
as $$
  with latest as (
    select distinct on (p.topic_id) x.id, x.submitted_at, p.topic_id
    from public.exam_attempts x join public.exam_papers p on p.id = x.paper_id
    where x.pupil_id = public.current_pupil_id() and x.submitted_at is not null and x.score is not null
    order by p.topic_id, x.submitted_at desc
  )
  select t.code, w.code
  from latest l
  join public.topics t on t.id = l.topic_id
  cross join lateral unnest(public.exam_weak_segments(l.id)) as w(code)
  where w.code <> all (public.segments_worked_on(public.current_pupil_id(), l.topic_id, l.submitted_at, 'infinity'))
  order by t.code, w.code
$$;

revoke all on function public.exam_sittings_done(uuid, uuid) from public, anon, authenticated;
revoke all on function public.exam_item_place(uuid[], uuid, integer) from public, anon;
revoke all on function public.exam_result_items(uuid) from public, anon, authenticated;
revoke all on function public.exam_weak_segments(uuid) from public, anon, authenticated;
revoke all on function public.segments_worked_on(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.get_exam_results(uuid) from public, anon;
revoke all on function public.exam_revision_segments() from public, anon;
grant execute on function public.exam_item_place(uuid[], uuid, integer) to authenticated, service_role;
grant execute on function public.get_exam_results(uuid) to authenticated;
grant execute on function public.exam_revision_segments() to authenticated;

-- The import writes segment_id (scripts/lib/contentImport.ts runs through the CLI login, as before).

-- For the topic screen's "Your exam results": the pupil's latest handed-in paper in the topic.
create or replace function public.latest_exam_attempt(p_topic_code text)
returns uuid language sql stable security definer set search_path = ''
as $$
  select x.id from public.exam_attempts x
  join public.exam_papers p on p.id = x.paper_id join public.topics t on t.id = p.topic_id
  where x.pupil_id = public.current_pupil_id() and t.code = p_topic_code and x.submitted_at is not null
  order by x.submitted_at desc limit 1
$$;
revoke all on function public.latest_exam_attempt(text) from public, anon;
grant execute on function public.latest_exam_attempt(text) to authenticated;
