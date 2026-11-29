-- S30 fix (D-68): exam_items.sort_order counts across the whole paper, so
-- "theory question n" used sort_order + 1 and gave 12 for the first theory
-- question after 11 objective ones (found by npm run try:theory). The number
-- is now the question's place among the paper's theory questions, in the
-- pupil's status and in the admin's flag note.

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
        'number', i.n,
        'status', case
          when x.id is null then 'marked'
          when x.marks_awarded is null then 'marking'
          when x.borderline and x.approved_at is null then 'checking'
          else 'marked' end) order by i.sort_order)
      from (
        select t.id, t.sort_order, row_number() over (order by t.sort_order) as n
        from public.exam_items t where t.paper_id = a.paper_id and t.kind = 'theory'
      ) i
      left join public.exam_answers x on x.item_id = i.id and x.attempt_id = a.id), '[]'::jsonb))
  from public.exam_attempts a
  where a.id = p_attempt_id and a.pupil_id = public.current_pupil_id() and a.submitted_at is not null
$$;

create or replace function public.save_theory_mark(p_answer_id uuid, p_marks integer, p_borderline boolean, p_safeguarding boolean, p_notes jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v record;
begin
  select x.id, x.attempt_id, x.pupil_id, i.marks as item_max, p.label,
         (select count(*) from public.exam_items t where t.paper_id = i.paper_id and t.kind = 'theory' and t.sort_order <= i.sort_order) as number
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
      values (v.pupil_id, 'borderline', p_answer_id, format('Exam paper %s, theory question %s: mark waits for approval', v.label, v.number));
  end if;
  if p_safeguarding then
    insert into public.flags (pupil_id, kind, exam_answer_id, note)
      values (v.pupil_id, 'safeguarding', p_answer_id, format('Exam paper %s, theory question %s', v.label, v.number));
  end if;
  return jsonb_build_object('saved', true, 'total', public.recompute_exam_total(v.attempt_id));
end;
$$;
