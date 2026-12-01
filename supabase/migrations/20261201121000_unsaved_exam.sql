-- S39 (runbook S39: nothing a pupil does offline is ever lost; D-77): an
-- offline exam paper the server refused to open (its reservation was used or
-- voided elsewhere, or another paper was open; D-76 (2)) is kept for the
-- admin instead of staying on one phone.
--
-- 1. exam_unsaved_papers: the paper as the phone had it (start, hand-in, every
--    answer), keyed by the phone's attempt id. Admins read it; nobody writes
--    it except report_unsaved_exam.
-- 2. report_unsaved_exam: the pupil's own phone sends it once; a second call
--    changes nothing. It raises one exam_unsaved flag. Shape as
--    unsavedPaperSchema in src/domain/unsavedExam.ts (KEEP IN STEP).
-- 3. admin_flag_list shows the paper with each question and answer;
--    admin_decide_flag lets the admin mark it handled with a note.
-- The flag kind itself is added in 20261201120000 (a new enum value cannot be
-- used in the transaction that adds it).

create table public.exam_unsaved_papers (
  id uuid primary key,
  pupil_id uuid not null references public.pupils (id) on delete cascade,
  reservation_id uuid references public.exam_reservations (id) on delete set null,
  topic_id uuid references public.topics (id) on delete set null,
  paper_id uuid references public.exam_papers (id) on delete set null,
  started_at timestamptz not null,
  handed_in_at timestamptz,
  answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) <= 200),
  flag_id uuid references public.flags (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.exam_unsaved_papers enable row level security;
create policy exam_unsaved_papers_admin_select on public.exam_unsaved_papers for select to authenticated
  using ((select public.is_admin()));
grant select on public.exam_unsaved_papers to authenticated;
revoke insert, update, delete on public.exam_unsaved_papers from authenticated, anon;

create or replace function public.report_unsaved_exam(
  p_client_id uuid, p_reservation_id uuid, p_started_at timestamptz, p_handed_in_at timestamptz, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_pupil uuid := public.current_pupil_id();
  v_owner uuid;
  v_res record;
  v_flag uuid;
  v_n integer;
begin
  if v_pupil is null or not public.has_consent(v_pupil) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select u.pupil_id into v_owner from public.exam_unsaved_papers u where u.id = p_client_id;
  if found then
    if v_owner <> v_pupil then
      raise exception 'not this pupil''s paper' using errcode = '42501';
    end if;
    return jsonb_build_object('outcome', 'kept');
  end if;
  if p_started_at is null or jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) > 200
     or exists (
       select 1 from jsonb_array_elements(p_answers) a
       where jsonb_typeof(a) <> 'object' or char_length(coalesce(a ->> 'text', '')) > 4000
          or (a ->> 'item_id') !~ '^[0-9a-fA-F-]{36}$'
     ) then
    raise exception 'that is not an exam paper' using errcode = '22023';
  end if;
  select r.topic_id, r.paper_id into v_res from public.exam_reservations r
  where r.id = p_reservation_id and r.pupil_id = v_pupil;
  v_n := jsonb_array_length(p_answers);
  insert into public.flags (pupil_id, kind, note)
  values (v_pupil, 'exam_unsaved', format('Offline exam paper could not be saved: %s answers kept', v_n))
  returning id into v_flag;
  insert into public.exam_unsaved_papers (id, pupil_id, reservation_id, topic_id, paper_id, started_at, handed_in_at, answers, flag_id)
  values (p_client_id, v_pupil,
    case when v_res.topic_id is null then null else p_reservation_id end,
    v_res.topic_id, v_res.paper_id, p_started_at, p_handed_in_at, p_answers, v_flag);
  return jsonb_build_object('outcome', 'kept');
end;
$$;
revoke all on function public.report_unsaved_exam(uuid, uuid, timestamptz, timestamptz, jsonb) from public, anon;
grant execute on function public.report_unsaved_exam(uuid, uuid, timestamptz, timestamptz, jsonb) to authenticated;

-- The admin's list and decisions, as in 20261130120000, plus exam_unsaved. ------

create or replace function public.admin_flag_list()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_data order by (row_data ->> 'created_at') desc), '[]'::jsonb) into v
  from (
    select jsonb_build_object(
      'id', f.id,
      'kind', f.kind,
      'exam_answer_id', f.exam_answer_id,
      'created_at', f.created_at,
      'cleared_at', f.cleared_at,
      'decided_at', f.decided_at,
      'admin_action', f.admin_action,
      'admin_note', f.admin_note,
      'note', f.note,
      'decided_by', (select s.display_name from public.staff s where s.id = f.decided_by),
      'class_id', p.class_id,
      'class_name', (select c.name from public.classes c where c.id = p.class_id),
      'pupil_name', p.display_name,
      'segment_code', seg.code,
      -- Which job raised it, and the pupil's exact words (safeguarding and borderline).
      'job', case
        when f.kind = 'exam_unsaved' then 'offline exam'
        when f.exam_answer_id is not null then 'theory marking'
        when f.kind = 'stalled' then 'segment tries'
        when f.note like 'Overview response %' then 'overview'
        when f.note like 'Re-check answer%' then 're-check'
        else 'answer check' end,
      'pupil_text', coalesce(
        (select jsonb_build_object('theory', x.answer) from public.exam_answers x where x.id = f.exam_answer_id),
        (select jsonb_build_object('answer', r.answer_text, 'reason', r.reason_text)
           from public.check_results r where r.flag_id = f.id order by r.created_at desc limit 1),
        (select jsonb_build_object('answer', r.answer_text, 'reason', r.reason_text)
           from public.check_results r where r.attempt_id = f.attempt_id order by r.created_at desc limit 1),
        (select jsonb_strip_nulls(jsonb_build_object('summary', o.summary_text, 'confusing', o.confusing_text))
           from public.overview_responses o
           where f.note like 'Overview response %' and o.id::text = split_part(split_part(f.note, ' ', 3), ' ', 1)),
        -- Re-checks and checks recorded for later keep no check result: the logged call holds the words.
        (select public.ai_input_text(a.input) from public.ai_calls a
           where f.kind = 'safeguarding' and a.pupil_id = f.pupil_id
             and a.created_at between f.created_at - interval '2 minutes' and f.created_at + interval '1 minute'
             and coalesce((a.output ->> 'safeguarding')::boolean, false)
           order by abs(extract(epoch from a.created_at - f.created_at)) limit 1)
      ),
      -- Stalled: tries, versions seen, the last reasons given.
      'stalled', case when f.kind = 'stalled' then jsonb_build_object(
        'tries', (select ss.tries_used from public.segment_status ss where ss.pupil_id = f.pupil_id and ss.segment_id = f.segment_id),
        'round', (select ss.round from public.segment_status ss where ss.pupil_id = f.pupil_id and ss.segment_id = f.segment_id),
        'versions_seen', (
          select coalesce(jsonb_agg(vv.label order by vv.label), '[]'::jsonb)
          from public.segment_status ss
          join public.video_versions vv on vv.id = any (ss.versions_seen)
          where ss.pupil_id = f.pupil_id and ss.segment_id = f.segment_id),
        'last_reasons', (
          select coalesce(jsonb_agg(t.reason order by t.created_at desc), '[]'::jsonb)
          from (select coalesce(at.reason, at.tap_reason) as reason, at.created_at
                  from public.attempts at
                 where at.pupil_id = f.pupil_id and at.segment_id = f.segment_id
                 order by at.created_at desc limit 3) t)
      ) end,
      -- Borderline check: the question, the AI output and what the tie-break decided.
      'check', case when f.kind = 'borderline' and f.exam_answer_id is null then (
        select jsonb_build_object(
          'question', ci.question,
          'answer', coalesce(at.answer, at.tap_answer),
          'reason', coalesce(at.reason, at.tap_reason),
          'tap_answer', at.tap_answer,
          'tap_reason', at.tap_reason,
          'ai', (select r.result from public.check_results r where r.attempt_id = at.id order by r.created_at desc limit 1),
          'answer_verdict', at.answer_verdict,
          'reasoning_verdict', at.reasoning_verdict,
          'read_back', at.read_back,
          'try_number', at.try_number)
        from public.attempts at left join public.check_items ci on ci.id = at.check_item_id
        where at.id = f.attempt_id) end,
      -- S39 (D-77): an offline paper the server refused, with every answer the pupil wrote.
      'unsaved', case when f.kind = 'exam_unsaved' then (
        select jsonb_build_object(
          'paper', pa.label,
          'started_at', u.started_at,
          'handed_in_at', u.handed_in_at,
          'answers', coalesce((
            select jsonb_agg(jsonb_build_object(
              'question', i.question,
              'kind', i.kind,
              'answer', coalesce(a ->> 'text', i.options ->> ((a ->> 'option')::int)))
              order by i.kind = 'theory', i.sort_order)
            from jsonb_array_elements(u.answers) a
            left join public.exam_items i on i.id = (a ->> 'item_id')::uuid
          ), '[]'::jsonb))
        from public.exam_unsaved_papers u
        left join public.exam_papers pa on pa.id = u.paper_id
        where u.flag_id = f.id) end,
      -- Borderline theory: question, scheme, answer, the AI points with evidence.
      'theory', case when f.kind = 'borderline' and f.exam_answer_id is not null then (
        select jsonb_build_object(
          'paper', pa.label,
          'question', i.question,
          'max', i.marks,
          'scheme', k.scheme_points,
          'answer', x.answer,
          'ai', x.ai_notes,
          'marks', x.marks_awarded,
          'approved_points', to_jsonb(x.approved_points),
          'approved_at', x.approved_at)
        from public.exam_answers x
        join public.exam_items i on i.id = x.item_id
        join public.exam_papers pa on pa.id = i.paper_id
        left join public.exam_item_keys k on k.item_id = i.id
        where x.id = f.exam_answer_id) end
    ) as row_data
    from public.flags f
    join public.pupils p on p.id = f.pupil_id
    left join public.segments seg on seg.id = f.segment_id
  ) rows;
  return v;
end;
$$;

create or replace function public.admin_decide_flag(p_flag_id uuid, p_action public.flag_action, p_note text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  f record;
  v_note text := btrim(coalesce(p_note, ''));
  v_section text;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select * into f from public.flags where id = p_flag_id;
  if not found then
    raise exception 'no such flag' using errcode = '22023';
  end if;
  v_section := case
    when f.kind = 'safeguarding' then 'safeguarding'
    when f.kind = 'exam_unsaved' then 'unsaved'
    when f.kind = 'stalled' then 'stalled'
    when f.exam_answer_id is not null then 'theory'
    else 'check' end;
  if not (
    (v_section in ('safeguarding', 'unsaved') and p_action = 'handled')
    or (v_section = 'stalled' and p_action in ('content_fix', 'human_help'))
    or (v_section = 'check' and p_action in ('agree', 'disagree'))
  ) then
    raise exception 'that decision does not apply to this flag' using errcode = '22023';
  end if;
  if char_length(v_note) = 0 or char_length(v_note) > 2000 then
    raise exception 'a decision needs a note of 1 to 2000 characters' using errcode = '22023';
  end if;
  update public.flags
     set admin_action = p_action,
         admin_note = v_note,
         decided_at = now(),
         decided_by = public.current_staff_id(),
         -- FR-26: a stalled flag clears only when the pupil completes the segment.
         cleared_at = case when v_section = 'stalled' then cleared_at else coalesce(cleared_at, now()) end
   where id = p_flag_id;
  return true;
end;
$$;
