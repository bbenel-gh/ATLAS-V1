-- S36: progress table, stall counts and pilot measures (runbook S36;
-- specs/prd.md section 9 items 4 and 5, section 12; CLAUDE.md rule 8; D-74).
--
-- Three views, every count in SQL (runbook S36 item 6):
--   admin_progress        one row per pupil and topic
--   admin_stall_counts    one row per class (or no class), topic and segment
--   admin_pilot_measures  one row per class (or no class) and topic
--
-- security_invoker = true: each view reads the tables as the person asking, so
-- the existing RLS decides the rows. An admin sees every pupil, a teacher only
-- their own class (is_teacher_of_pupil), and flags only as D-73 allows. On top,
-- each view needs a staff row (is_staff), so a pupil reads nothing, not even
-- their own row. No view selects a pupil's words: no answer, reason, read-back,
-- summary or note. Display names only.

create function public.is_staff()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff s where s.user_id = auth.uid()) $$;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

-- Handed-in papers with a percentage. Null percent while an answer is still
-- being marked; final once every mark is settled (status marked, S31).
create view public.admin_exam_sittings with (security_invoker = true) as
select ea.id as exam_attempt_id,
       ea.pupil_id,
       pa.topic_id,
       pa.label as paper,
       ea.submitted_at,
       case
         when exists (select 1 from public.exam_answers x where x.attempt_id = ea.id and x.marks_awarded is null) then null
         when ea.score is not null and ea.max_score > 0 then round(ea.score / ea.max_score * 100, 1)
       end as percent,
       ea.status = 'marked' as final
from public.exam_attempts ea
join public.exam_papers pa on pa.id = ea.paper_id
where ea.submitted_at is not null and public.is_staff();

-- 1. Progress -----------------------------------------------------------------------

create view public.admin_progress with (security_invoker = true) as
select p.id as pupil_id,
       p.class_id,
       c.name as class_name,
       t.id as topic_id,
       t.code as topic_code,
       p.display_name,
       pr.onboarded_at is not null as onboarded,
       -- The overview answer was sent or skipped (FR-11 to FR-13).
       exists (select 1 from public.overview_responses o where o.pupil_id = p.id and o.topic_id = t.id) as overview_done,
       coalesce((
         select jsonb_object_agg(s.code, jsonb_build_object('status', ss.status, 'tries', ss.tries_used, 'round', ss.round))
         from public.segment_status ss
         join public.segments s on s.id = ss.segment_id
         where ss.pupil_id = p.id and s.topic_id = t.id and s.code <> 'OV'
       ), '{}'::jsonb) as segments,
       le.paper as latest_paper,
       le.percent as latest_percent,
       le.final as latest_final,
       be.paper as best_paper,
       be.percent as best_percent,
       m.status::text as mastery_status,
       m.recheck_result::text as recheck_result,
       rc.sound as recheck_sound,
       coalesce(rc.answered, 0) as recheck_answered,
       m.recheck_due_at,
       greatest(
         pr.onboarded_at,
         (select max(a.created_at) from public.attempts a where a.pupil_id = p.id),
         (select max(o.created_at) from public.overview_responses o where o.pupil_id = p.id),
         (select max(greatest(e.started_at, e.submitted_at)) from public.exam_attempts e where e.pupil_id = p.id),
         (select max(r.created_at) from public.recheck_answers r where r.pupil_id = p.id)
       ) as last_active
from public.pupils p
cross join public.topics t
left join public.classes c on c.id = p.class_id
left join public.profiles pr on pr.pupil_id = p.id
left join public.mastery m on m.pupil_id = p.id and m.topic_id = t.id
left join lateral (
  select e.paper, e.percent, e.final from public.admin_exam_sittings e
  where e.pupil_id = p.id and e.topic_id = t.id
  order by e.submitted_at desc limit 1
) le on true
left join lateral (
  select e.paper, e.percent from public.admin_exam_sittings e
  where e.pupil_id = p.id and e.topic_id = t.id and e.final and e.percent is not null
  order by e.percent desc, e.submitted_at limit 1
) be on true
-- The current re-check sitting only (the mastery row's due date).
left join lateral (
  select count(*)::integer as answered,
         (count(*) filter (where r.answer_verdict = 'yes' and r.reasoning_verdict = 'yes'))::integer as sound
  from public.recheck_answers r
  where r.mastery_id = m.id and r.due_at = m.recheck_due_at
) rc on m.id is not null
where public.is_staff();

-- 2. Stall counts -------------------------------------------------------------------

-- A wrong-reason retry: try 1 of a round judged with unsound reasoning, then
-- try 2 of the same round (after the second video) judged. It ended sound when
-- try 2's reasoning is sound (prd section 12).
create view public.admin_stall_counts with (security_invoker = true) as
with retries as (
  select a1.pupil_id, a1.segment_id, bool_or(a2.reasoning_verdict = 'yes') as ended_sound
  from public.attempts a1
  join public.attempts a2
    on a2.pupil_id = a1.pupil_id and a2.segment_id = a1.segment_id
   and a2.round = a1.round and a2.try_number = 2 and a2.reasoning_verdict is not null
  where a1.try_number = 1 and a1.reasoning_verdict = 'no'
  group by a1.id, a1.pupil_id, a1.segment_id
)
select p.class_id,
       c.name as class_name,
       s.topic_id,
       s.id as segment_id,
       s.code as segment_code,
       s.sort_order,
       (count(*) filter (where ss.status is not null and ss.status <> 'not_started'))::integer as pupils_started,
       (count(*) filter (where ss.status = 'complete'))::integer as pupils_complete,
       -- Moved on at any time: still moved on, or in a later round (Relearn).
       (count(*) filter (where ss.status = 'moved_on' or ss.round > 1))::integer as pupils_moved_on,
       (count(*) filter (where ss.status = 'moved_on'))::integer as pupils_still_moved_on,
       coalesce(sum((select count(*) from retries r where r.pupil_id = p.id and r.segment_id = s.id)), 0)::integer as wrong_reason_retries,
       coalesce(sum((select count(*) from retries r where r.pupil_id = p.id and r.segment_id = s.id and r.ended_sound)), 0)::integer as ended_sound
from public.pupils p
cross join public.segments s
left join public.classes c on c.id = p.class_id
left join public.segment_status ss on ss.pupil_id = p.id and ss.segment_id = s.id
where s.code <> 'OV' and public.is_staff()
group by p.class_id, c.name, s.topic_id, s.id, s.code, s.sort_order;

-- 3. Pilot measures -----------------------------------------------------------------

create view public.admin_pilot_measures with (security_invoker = true) as
with per_pupil as (
  select p.id as pupil_id, p.class_id, t.id as topic_id,
         pr.onboarded_at is not null as onboarded,
         exists (select 1 from public.admin_exam_sittings e where e.pupil_id = p.id and e.topic_id = t.id) as sat_exam,
         (select count(*) from public.segment_status ss join public.segments s on s.id = ss.segment_id
           where ss.pupil_id = p.id and s.topic_id = t.id and s.code <> 'OV' and ss.status <> 'not_started') as parts_started,
         -- Complete in round 1: within the first 3 tries.
         (select count(*) from public.segment_status ss join public.segments s on s.id = ss.segment_id
           where ss.pupil_id = p.id and s.topic_id = t.id and s.code <> 'OV' and ss.status = 'complete' and ss.round = 1) as parts_within_3,
         -- The first final Paper A (the retake uses Paper B).
         (select e.percent from public.admin_exam_sittings e
           where e.pupil_id = p.id and e.topic_id = t.id and e.paper = 'A' and e.final and e.percent is not null
           order by e.submitted_at limit 1) as paper_a,
         m.recheck_result,
         case when m.recheck_result is not null then (
           select (count(*) filter (where r.answer_verdict = 'yes' and r.reasoning_verdict = 'yes'))::integer
           from public.recheck_answers r where r.mastery_id = m.id and r.due_at = m.recheck_due_at) end as recheck_sound
  from public.pupils p
  cross join public.topics t
  left join public.profiles pr on pr.pupil_id = p.id
  left join public.mastery m on m.pupil_id = p.id and m.topic_id = t.id
),
-- AI agreement: borderline checks the admin agreed with, and borderline theory
-- marks approved at the AI's total. Teachers read no flags (D-73).
checks as (
  select p.class_id, s.topic_id,
         count(*) filter (where f.admin_action in ('agree', 'disagree')) as decided,
         count(*) filter (where f.admin_action = 'agree') as agreed
  from public.flags f
  join public.pupils p on p.id = f.pupil_id
  join public.segments s on s.id = f.segment_id
  where f.kind = 'borderline' and f.exam_answer_id is null
  group by p.class_id, s.topic_id
),
theory as (
  select p.class_id, pa.topic_id,
         count(*) as approved,
         count(*) filter (where x.marks_awarded = least(i.marks, (
           select coalesce(sum((pt ->> 'awarded')::numeric), 0) from jsonb_array_elements(coalesce(x.ai_notes -> 'points', '[]'::jsonb)) pt
         ))) as unchanged
  from public.flags f
  join public.pupils p on p.id = f.pupil_id
  join public.exam_answers x on x.id = f.exam_answer_id
  join public.exam_items i on i.id = x.item_id
  join public.exam_papers pa on pa.id = i.paper_id
  where f.kind = 'borderline' and f.cleared_at is not null and x.approved_at is not null
  group by p.class_id, pa.topic_id
)
select pp.class_id,
       c.name as class_name,
       pp.topic_id,
       count(*)::integer as pupils,
       (count(*) filter (where pp.onboarded))::integer as onboarded,
       (count(*) filter (where pp.onboarded and pp.sat_exam))::integer as onboarding_to_exam,
       coalesce(sum(pp.parts_started), 0)::integer as parts_started,
       coalesce(sum(pp.parts_within_3), 0)::integer as parts_within_3,
       (count(pp.paper_a))::integer as paper_a_pupils,
       round(avg(pp.paper_a), 1) as paper_a_mean,
       (count(pp.recheck_result))::integer as recheck_pupils,
       (count(*) filter (where pp.recheck_result = 'pass'))::integer as recheck_passed,
       round(avg(pp.recheck_sound), 2) as recheck_mean_sound,
       coalesce(max(ck.decided), 0)::integer as checks_decided,
       coalesce(max(ck.agreed), 0)::integer as checks_agreed,
       coalesce(max(th.approved), 0)::integer as theory_approved,
       coalesce(max(th.unchanged), 0)::integer as theory_unchanged
from per_pupil pp
left join public.classes c on c.id = pp.class_id
left join checks ck on ck.class_id is not distinct from pp.class_id and ck.topic_id = pp.topic_id
left join theory th on th.class_id is not distinct from pp.class_id and th.topic_id = pp.topic_id
where public.is_staff()
group by pp.class_id, c.name, pp.topic_id;

-- Access ----------------------------------------------------------------------------

revoke all on public.admin_exam_sittings, public.admin_progress, public.admin_stall_counts, public.admin_pilot_measures from public, anon, authenticated;
grant select on public.admin_exam_sittings, public.admin_progress, public.admin_stall_counts, public.admin_pilot_measures to authenticated;
