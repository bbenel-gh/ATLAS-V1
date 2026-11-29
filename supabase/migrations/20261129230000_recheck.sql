-- S33 spaced re-check (runbook S33; specs/prd.md FR-35; D-71).
--
-- 1. recheck_items gains reason_options and reference_reasoning (as
--    check_items), and pupils no longer read the table: its accepted answers
--    are the key. Pupils use get_recheck_items(), with a tap_correct flag per
--    option and no accepted answers (as D-56 for check items).
-- 2. recheck_due(): the pupil's re-checks that are due now, by the server's
--    clock (an achieved mastery row, no result yet, recheck_due_at passed).
-- 3. check_results can hold an ai-check result for a re-check item.
-- 4. recheck_answers: one row per re-check item answered, written only by the
--    save-recheck Edge Function. One sitting is one mastery row and its
--    recheck_due_at; the first answer to an item stands (unique).
-- 5. finish_recheck: the outcome on the mastery row, decided in save-recheck
--    by src/domain/recheck.ts. Pass: confirmed. Miss: back to revision, with
--    the parts of the items not passed in missed_segment_ids (Home lists them).
-- 6. dev_make_recheck_due: for the dev-recheck function only, which refuses
--    unless the project allows dev tools (atlas-dev, ATLAS_DEV_FORCE).

-- 1. Re-check items -----------------------------------------------------------------

alter table public.recheck_items
  add column reason_options jsonb not null default '[]'::jsonb check (jsonb_typeof(reason_options) = 'array'),
  add column reference_reasoning text not null default '' check (char_length(reference_reasoning) <= 600);

drop policy recheck_items_select on public.recheck_items;
create policy recheck_items_select on public.recheck_items for select to authenticated
  using ((select public.current_staff_id()) is not null);

-- Same comparison as tap_correct(check_items) and judgeTapAnswer in src/domain/check.ts.
create or replace function public.recheck_tap_correct(p_accepted text[], p_options jsonb)
returns boolean[] language sql immutable set search_path = ''
as $$
  select coalesce(
    array_agg(
      exists (
        select 1 from unnest(p_accepted) as a(answer)
        where lower(regexp_replace(regexp_replace(a.answer, '\s+', ' ', 'g'), '^ | $', '', 'g'))
            = lower(regexp_replace(regexp_replace(o.value, '\s+', ' ', 'g'), '^ | $', '', 'g'))
      )
      order by o.ord
    ),
    '{}'::boolean[]
  )
  from jsonb_array_elements_text(p_options) with ordinality as o(value, ord);
$$;

-- The re-check items of a topic the pupil has mastery in (achieved or confirmed). No key.
create or replace function public.get_recheck_items(p_topic_code text)
returns table (id uuid, sort_order integer, segment_code text, question text, tap_options jsonb,
  tap_correct boolean[], reason_options jsonb, reference_reasoning text)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.sort_order, s.code, r.question, r.tap_options,
    public.recheck_tap_correct(r.accepted_answers, r.tap_options), r.reason_options, r.reference_reasoning
  from public.recheck_items r
  join public.topics t on t.id = r.topic_id
  join public.segments s on s.id = r.segment_id
  where t.code = p_topic_code
    and exists (
      select 1 from public.mastery m
      where m.topic_id = t.id and m.pupil_id = (select public.current_pupil_id())
        and m.status in ('achieved', 'confirmed')
    )
  order by r.sort_order;
$$;

-- 2. Due re-checks ------------------------------------------------------------------

create or replace function public.recheck_due()
returns table (topic_code text, title text, due_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select t.code, t.title, m.recheck_due_at
  from public.mastery m join public.topics t on t.id = m.topic_id
  where m.pupil_id = (select public.current_pupil_id())
    and m.status = 'achieved' and m.recheck_result is null
    and m.recheck_due_at is not null and m.recheck_due_at <= now()
  order by m.recheck_due_at;
$$;

-- 3. ai-check results for re-check items --------------------------------------------

alter table public.check_results
  alter column check_item_id drop not null,
  add column recheck_item_id uuid references public.recheck_items (id) on delete cascade,
  add constraint check_results_one_item check ((check_item_id is null) <> (recheck_item_id is null));
create index check_results_recheck_item_id_idx on public.check_results (recheck_item_id);

-- 4. Re-check answers ---------------------------------------------------------------

create table public.recheck_answers (
  id uuid primary key,
  pupil_id uuid not null references public.pupils (id) on delete cascade,
  mastery_id uuid not null references public.mastery (id) on delete cascade,
  due_at timestamptz not null,
  recheck_item_id uuid not null references public.recheck_items (id) on delete cascade,
  segment_id uuid not null references public.segments (id) on delete cascade,
  answer text not null check (char_length(answer) <= 600),
  input_mode public.input_mode not null,
  reason text not null check (char_length(reason) <= 600),
  reason_input_mode public.input_mode not null,
  sure boolean not null,
  time_taken_ms integer not null check (time_taken_ms >= 0),
  answer_verdict public.ai_verdict,
  reasoning_verdict public.ai_verdict,
  misconception_codes text[] not null default '{}',
  read_back text check (char_length(read_back) <= 600),
  read_back_confirmed boolean,
  ai_fallback boolean not null default false,
  tap_answer text check (char_length(tap_answer) <= 600),
  tap_reason text check (char_length(tap_reason) <= 600),
  client_created_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (mastery_id, due_at, recheck_item_id)
);
alter table public.recheck_answers enable row level security;
create index recheck_answers_pupil_id_idx on public.recheck_answers (pupil_id);
create index recheck_answers_item_idx on public.recheck_answers (recheck_item_id);
create index recheck_answers_segment_id_idx on public.recheck_answers (segment_id);

revoke all on public.recheck_answers from anon, authenticated;
grant select on public.recheck_answers to authenticated;
create policy recheck_answers_select on public.recheck_answers for select to authenticated
  using (pupil_id = (select public.current_pupil_id()) or (select public.is_admin()) or public.is_teacher_of_pupil(pupil_id));

-- What save-recheck may read and write (the service role bypasses RLS; columns kept to what it needs).
grant select (id, topic_id, segment_id, question, accepted_answers, tap_options, reason_options, reference_reasoning)
  on public.recheck_items to service_role;
grant select (id, pupil_id, topic_id, status, recheck_due_at, recheck_result) on public.mastery to service_role;
grant select, insert on public.recheck_answers to service_role;
grant select (recheck_item_id) on public.check_results to service_role;
grant insert (recheck_item_id) on public.check_results to service_role;

-- 5. The outcome ----------------------------------------------------------------------

-- Only an open sitting changes: still achieved, no result, the same due date. A resend changes nothing.
create or replace function public.finish_recheck(p_mastery_id uuid, p_due_at timestamptz, p_passed boolean, p_missed_segment_codes text[])
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_topic uuid;
begin
  select m.topic_id into v_topic from public.mastery m
  where m.id = p_mastery_id and m.status = 'achieved' and m.recheck_result is null and m.recheck_due_at = p_due_at
  for update;
  if not found then
    return false;
  end if;
  update public.mastery m set
    status = case when p_passed then 'confirmed'::public.mastery_status else 'revision'::public.mastery_status end,
    recheck_result = case when p_passed then 'pass'::public.recheck_result else 'miss'::public.recheck_result end,
    recheck_done_at = now(),
    missed_segment_ids = case when p_passed then '{}'::uuid[] else coalesce((
      select array_agg(s.id order by s.sort_order) from public.segments s
      where s.topic_id = v_topic and s.code = any (p_missed_segment_codes)), '{}'::uuid[]) end
  where m.id = p_mastery_id;
  return true;
end;
$$;

-- 6. Dev only ---------------------------------------------------------------------------

create or replace function public.dev_make_recheck_due(p_pupil_id uuid)
returns integer language sql volatile security definer set search_path = ''
as $$
  with changed as (
    update public.mastery m set recheck_due_at = now() - interval '1 minute'
    where m.pupil_id = p_pupil_id and m.status = 'achieved' and m.recheck_result is null
    returning 1
  )
  select count(*)::integer from changed;
$$;

revoke all on function public.recheck_tap_correct(text[], jsonb) from public, anon, authenticated;
revoke all on function public.get_recheck_items(text) from public, anon;
revoke all on function public.recheck_due() from public, anon;
revoke all on function public.finish_recheck(uuid, timestamptz, boolean, text[]) from public, anon, authenticated;
revoke all on function public.dev_make_recheck_due(uuid) from public, anon, authenticated;
grant execute on function public.get_recheck_items(text) to authenticated;
grant execute on function public.recheck_due() to authenticated;
grant execute on function public.finish_recheck(uuid, timestamptz, boolean, text[]) to service_role;
grant execute on function public.dev_make_recheck_due(uuid) to service_role;
