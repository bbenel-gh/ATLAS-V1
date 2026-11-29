-- S29 (runbook S29; specs/prd.md FR-27 to FR-30; D-28, D-67): the exam is
-- started, answered and handed in through the server, never by writing the
-- tables straight from the phone.
--
-- start_exam(topic_code): the pupil's own exam. Refuses without consent and
-- until every lesson segment is complete or moved on (the rule in
-- src/domain/examUnlock.ts; the overview does not count). Gives back the open
-- exam if there is one (reopening the app resumes it). Otherwise Paper A, or
-- Paper B once a paper for this topic has been handed in. Returns the start
-- time and duration saved by the server, and the server's time now.
-- server_time(): for the phone to measure its clock offset again on reopen.
-- save_exam_answer: one answer, inserted or changed, only while the paper is
-- open; an objective answer is an option, a theory answer is text.
-- Handing in is the submit-exam Edge Function (service role): it marks the
-- objective answers with src/domain/scoring.ts. Pupils may no longer insert
-- exam attempts or answers, or update an attempt, directly.

create or replace function public.start_exam(p_topic_code text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_pupil uuid := public.current_pupil_id();
  v_topic uuid;
  v_open record;
  v_label text;
  v_paper uuid;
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

  select a.id, a.started_at, a.duration_seconds, p.label, p.topic_id into v_open
  from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
  where a.pupil_id = v_pupil and a.submitted_at is null;
  if found then
    if v_open.topic_id <> v_topic then
      raise exception 'another exam is open' using errcode = '55000';
    end if;
    return jsonb_build_object('attempt_id', v_open.id, 'paper', v_open.label, 'started_at', v_open.started_at,
      'duration_seconds', v_open.duration_seconds, 'server_now', clock_timestamp(), 'resumed', true);
  end if;

  v_label := case when exists (
    select 1 from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
    where a.pupil_id = v_pupil and p.topic_id = v_topic and a.submitted_at is not null
  ) then 'B' else 'A' end;
  select p.id into v_paper from public.exam_papers p where p.topic_id = v_topic and p.label = v_label;
  if v_paper is null then
    raise exception 'no paper % for this topic', v_label using errcode = '22023';
  end if;

  insert into public.exam_attempts (pupil_id, paper_id) values (v_pupil, v_paper)
    returning id, started_at, duration_seconds into v_attempt;
  return jsonb_build_object('attempt_id', v_attempt.id, 'paper', v_label, 'started_at', v_attempt.started_at,
    'duration_seconds', v_attempt.duration_seconds, 'server_now', clock_timestamp(), 'resumed', false);
end;
$$;

-- For the rules card before "Start exam": the paper the pupil would sit, its
-- time and how many questions each section has. No question text, no key.
create or replace function public.exam_outline(p_topic_code text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with t as (select id from public.topics where code = p_topic_code),
  label as (
    select case when exists (
      select 1 from public.exam_attempts a join public.exam_papers p on p.id = a.paper_id
      where a.pupil_id = public.current_pupil_id() and p.topic_id = (select id from t) and a.submitted_at is not null
    ) then 'B' else 'A' end as l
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

create or replace function public.server_time()
returns timestamptz language sql volatile security invoker set search_path = ''
as $$ select clock_timestamp() $$;

create or replace function public.save_exam_answer(p_attempt_id uuid, p_item_id uuid, p_answer text, p_option integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_pupil uuid := public.current_pupil_id();
  v_item record;
begin
  if v_pupil is null or not public.can_answer_exam_item(p_attempt_id, p_item_id) then
    raise exception 'this paper is not open for answers' using errcode = '42501';
  end if;
  select i.kind, coalesce(jsonb_array_length(i.options), 0) as n into v_item from public.exam_items i where i.id = p_item_id;
  if v_item.kind = 'objective' then
    if p_answer is not null or (p_option is not null and (p_option < 0 or p_option >= v_item.n)) then
      raise exception 'an objective answer is one of its options' using errcode = '22023';
    end if;
  elsif p_option is not null or char_length(coalesce(p_answer, '')) > 4000 then
    raise exception 'a theory answer is text of 4000 characters at most' using errcode = '22023';
  end if;
  insert into public.exam_answers (attempt_id, item_id, pupil_id, answer, answer_option)
    values (p_attempt_id, p_item_id, v_pupil, p_answer, p_option)
    on conflict (attempt_id, item_id) do update set answer = excluded.answer, answer_option = excluded.answer_option;
  return true;
end;
$$;

revoke all on function public.start_exam(text) from public, anon, authenticated;
revoke all on function public.server_time() from public, anon, authenticated;
revoke all on function public.exam_outline(text) from public, anon, authenticated;
revoke all on function public.save_exam_answer(uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.start_exam(text) to authenticated;
grant execute on function public.server_time() to authenticated;
grant execute on function public.exam_outline(text) to authenticated;
grant execute on function public.save_exam_answer(uuid, uuid, text, integer) to authenticated;

-- Only start_exam opens a paper, only save_exam_answer writes an answer, only
-- submit-exam hands it in.
revoke insert on public.exam_attempts from authenticated;
revoke update on public.exam_attempts from authenticated;
revoke insert on public.exam_answers from authenticated;

-- submit-exam (service role): the paper, its answers and the key, and the
-- columns it writes.
grant select (id, pupil_id, paper_id, started_at, duration_seconds, submitted_at, status) on public.exam_attempts to service_role;
grant update (submitted_at, auto_submitted, status, score, max_score) on public.exam_attempts to service_role;
grant select (id, attempt_id, item_id, answer, answer_option, marks_awarded) on public.exam_answers to service_role;
grant update (marks_awarded) on public.exam_answers to service_role;
grant select (id, paper_id, kind, marks, sort_order) on public.exam_items to service_role;
grant select (item_id, correct_option) on public.exam_item_keys to service_role;
