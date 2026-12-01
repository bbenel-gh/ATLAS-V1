-- S35: flags and borderline marks on the dashboard (runbook S35; specs/prd.md
-- section 9 items 1 to 3, FR-22, FR-25, FR-26, FR-30, section 10; CLAUDE.md
-- rules 8 and 14; D-73).
--
-- 1. Decisions: flag_action gains handled (safeguarding), agree and disagree
--    (borderline checks). flags.admin_note holds the admin's note, apart from
--    flags.note, which the system writes (round lines, question labels).
-- 2. admin_flag_list: every flag with what the admin needs to act on it,
--    the pupil's exact words included. Admins only.
-- 3. admin_decide_flag: one decision with a note. A stalled flag stays open
--    until the pupil completes the segment (FR-26); the others close.
-- 4. admin_review_theory: marks per scheme point, each 0 or full, checked
--    against the key, kept in exam_answers.approved_points, then the S30 and
--    S32 approve path (approve_exam_mark) recomputes the total and mastery.
-- 5. The S34 audit trigger also covers flags and exam_answers.

alter type public.flag_action add value if not exists 'handled';
alter type public.flag_action add value if not exists 'agree';
alter type public.flag_action add value if not exists 'disagree';

alter table public.flags add column admin_note text check (char_length(admin_note) <= 2000);
alter table public.exam_answers add column approved_points integer[];

create trigger flags_audit after insert or update or delete on public.flags
  for each row execute function public.audit_admin_change();
create trigger exam_answers_audit after insert or update or delete on public.exam_answers
  for each row execute function public.audit_admin_change();

-- The pupil's words from an AI call's input: only the text fields the jobs send.
create function public.ai_input_text(p_input jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'answer', p_input ->> 'answer_text',
    'reason', p_input ->> 'reason_text',
    'summary', p_input ->> 'summary_text',
    'confusing', p_input ->> 'confusing_text',
    'theory', p_input ->> 'answer'
  ))
$$;
revoke all on function public.ai_input_text(jsonb) from public, anon, authenticated;

-- The list ---------------------------------------------------------------------------

create function public.admin_flag_list()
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

-- Decisions --------------------------------------------------------------------------

create function public.admin_decide_flag(p_flag_id uuid, p_action public.flag_action, p_note text)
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
    when f.kind = 'stalled' then 'stalled'
    when f.exam_answer_id is not null then 'theory'
    else 'check' end;
  if not (
    (v_section = 'safeguarding' and p_action = 'handled')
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

create function public.admin_review_theory(p_answer_id uuid, p_points integer[])
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_scheme jsonb;
  v_max integer;
  v_total integer := 0;
  v_count integer;
  i integer;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select k.scheme_points, it.marks into v_scheme, v_max
  from public.exam_answers x
  join public.exam_items it on it.id = x.item_id and it.kind = 'theory'
  left join public.exam_item_keys k on k.item_id = it.id
  where x.id = p_answer_id;
  if not found or v_scheme is null then
    raise exception 'no such theory answer' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(v_scheme);
  if p_points is null or coalesce(array_length(p_points, 1), 0) <> v_count then
    raise exception 'give a mark for every scheme point' using errcode = '22023';
  end if;
  for i in 1 .. v_count loop
    if p_points[i] is null or (p_points[i] <> 0 and p_points[i] <> (v_scheme -> (i - 1) ->> 'marks')::integer) then
      raise exception 'each point is 0 or its full marks' using errcode = '22023';
    end if;
    v_total := v_total + p_points[i];
  end loop;
  update public.exam_answers set approved_points = p_points where id = p_answer_id;
  -- The S30 and S32 path: approves, clears the borderline flag, recomputes the total and mastery.
  return public.approve_exam_mark(p_answer_id, least(v_total, v_max));
end;
$$;

revoke all on function public.admin_flag_list() from public, anon, authenticated;
revoke all on function public.admin_decide_flag(uuid, public.flag_action, text) from public, anon, authenticated;
revoke all on function public.admin_review_theory(uuid, integer[]) from public, anon, authenticated;
grant execute on function public.admin_flag_list() to authenticated;
grant execute on function public.admin_decide_flag(uuid, public.flag_action, text) to authenticated;
grant execute on function public.admin_review_theory(uuid, integer[]) to authenticated;

-- 6. Teachers read flags only when an admin allows it, per teacher (Bright,
--    30 Nov 2026, D-73). Off by default. Then only their own class's flags,
--    as before. Only an admin changes the switch (staff_admin_update, S05).
alter table public.staff add column can_read_flags boolean not null default false;

create function public.teacher_may_read_flags()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((select s.can_read_flags from public.staff s where s.user_id = auth.uid() and s.role = 'teacher'), false)
$$;
revoke all on function public.teacher_may_read_flags() from public, anon, authenticated;
grant execute on function public.teacher_may_read_flags() to authenticated;

drop policy flags_select on public.flags;
create policy flags_select on public.flags for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.teacher_may_read_flags()) and public.is_teacher_of_pupil(pupil_id))
  );
