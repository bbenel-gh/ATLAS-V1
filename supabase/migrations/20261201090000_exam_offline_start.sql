-- S38 (runbook S38; specs/prd.md section 11 "Offline"; CLAUDE.md rule 5; D-76):
-- the exam can start with no network.
--
-- 1. exam_reservations: the next paper a pupil will sit in a topic, reserved
--    while online, so the phone can keep its questions (never the key).
--    One open reservation per pupil and topic. Pupils read their own; only
--    the functions below write.
-- 2. reserve_exam_paper(topic): the sitting rule of start_exam (KEEP IN STEP
--    with sittingFor in src/domain/results.ts): the open reservation when it
--    still matches the next sitting, else a new one. It does not need the
--    exam to be open yet, because the parts may be finished offline.
-- 3. claim_offline_exam(attempt, reservation, started_at): the paper started
--    on the phone becomes an attempt with the phone's id. The exam must be
--    open by then (the phone sends the lesson writes first and tries again
--    later when it is not). The start time is the phone's, clamped as
--    clampOfflineStart in src/domain/examOffline.ts (KEEP IN STEP): not
--    before the reservation, not after now. The attempt is marked
--    started_offline. A second claim of the same attempt changes nothing.
-- 4. start_exam: a paper started online voids the topic's open reservation,
--    so a reservation is never sat twice.

alter table public.exam_attempts
  add column started_offline boolean not null default false,
  add column reservation_id uuid;

create table public.exam_reservations (
  id uuid primary key default gen_random_uuid(),
  pupil_id uuid not null references public.pupils (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  paper_id uuid not null references public.exam_papers (id) on delete restrict,
  repeat_paper boolean not null default false,
  item_order uuid[],
  reserved_at timestamptz not null default clock_timestamp(),
  used_at timestamptz,
  voided_at timestamptz
);
create unique index exam_reservations_open_idx on public.exam_reservations (pupil_id, topic_id)
  where used_at is null and voided_at is null;
alter table public.exam_reservations enable row level security;

create policy exam_reservations_select on public.exam_reservations for select to authenticated
  using (pupil_id = (select public.current_pupil_id()) or (select public.is_admin()));
revoke insert, update, delete on public.exam_reservations from authenticated, anon;
alter table public.exam_attempts
  add constraint exam_attempts_reservation_fk foreign key (reservation_id) references public.exam_reservations (id) on delete set null;

-- True when every lesson part of the topic is complete or moved on (start_exam's rule, examUnlocked in src/domain/examUnlock.ts).
create or replace function public.exam_open_for(p_pupil uuid, p_topic uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.segments s where s.topic_id = p_topic and s.code <> 'OV')
    and not exists (
      select 1 from public.segments s
      where s.topic_id = p_topic and s.code <> 'OV'
        and not exists (
          select 1 from public.segment_status st
          where st.pupil_id = p_pupil and st.segment_id = s.id and st.status in ('complete', 'moved_on')
        )
    )
$$;
revoke all on function public.exam_open_for(uuid, uuid) from public, anon, authenticated;

create or replace function public.reserve_exam_paper(p_topic_code text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_pupil uuid := public.current_pupil_id();
  v_topic uuid;
  v_done integer;
  v_label text;
  v_repeat boolean;
  v_paper uuid;
  v_res record;
begin
  if v_pupil is null or not public.has_consent(v_pupil) then
    raise exception 'not allowed to reserve an exam' using errcode = '42501';
  end if;
  select t.id into v_topic from public.topics t where t.code = p_topic_code;
  if v_topic is null then
    raise exception 'unknown topic' using errcode = '22023';
  end if;
  v_done := public.exam_sittings_done(v_pupil, v_topic);
  v_label := case when v_done % 2 = 0 then 'A' else 'B' end;
  v_repeat := v_done >= 2;
  select p.id into v_paper from public.exam_papers p where p.topic_id = v_topic and p.label = v_label;
  if v_paper is null then
    raise exception 'no paper % for this topic', v_label using errcode = '22023';
  end if;

  -- A reservation for an earlier sitting no longer matches: void it.
  update public.exam_reservations r set voided_at = clock_timestamp()
  where r.pupil_id = v_pupil and r.topic_id = v_topic and r.used_at is null and r.voided_at is null
    and (r.paper_id <> v_paper or r.repeat_paper <> v_repeat);
  select r.* into v_res from public.exam_reservations r
  where r.pupil_id = v_pupil and r.topic_id = v_topic and r.used_at is null and r.voided_at is null
  for update;
  if not found then
    insert into public.exam_reservations (pupil_id, topic_id, paper_id, repeat_paper, item_order)
    values (
      v_pupil, v_topic, v_paper, v_repeat,
      case when v_repeat then
        (select array_agg(i.id order by (i.kind = 'theory'), random()) from public.exam_items i where i.paper_id = v_paper)
      end
    )
    returning * into v_res;
  end if;

  return jsonb_build_object(
    'reservation_id', v_res.id,
    'topic_code', p_topic_code,
    'paper', v_label,
    'duration_seconds', (select p.duration_minutes * 60 from public.exam_papers p where p.id = v_paper),
    'reserved_at', v_res.reserved_at,
    'server_now', clock_timestamp(),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'kind', i.kind, 'sort_order', public.exam_item_place(v_res.item_order, i.id, i.sort_order),
        'question', i.question, 'options', i.options, 'marks', i.marks)
        order by public.exam_item_place(v_res.item_order, i.id, i.sort_order))
      from public.exam_items i where i.paper_id = v_paper
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.claim_offline_exam(p_attempt_id uuid, p_reservation_id uuid, p_started_at timestamptz)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_pupil uuid := public.current_pupil_id();
  v_now timestamptz := clock_timestamp();
  v_res record;
  v_existing record;
  v_attempt record;
begin
  if v_pupil is null or not public.has_consent(v_pupil) then
    raise exception 'not allowed to start an exam' using errcode = '42501';
  end if;
  select a.id, a.pupil_id, a.started_at, a.duration_seconds into v_existing from public.exam_attempts a where a.id = p_attempt_id;
  if found then
    if v_existing.pupil_id <> v_pupil then
      raise exception 'not this pupil''s paper' using errcode = '42501';
    end if;
    return jsonb_build_object('outcome', 'claimed', 'attempt_id', v_existing.id,
      'started_at', v_existing.started_at, 'duration_seconds', v_existing.duration_seconds);
  end if;

  select r.* into v_res from public.exam_reservations r where r.id = p_reservation_id and r.pupil_id = v_pupil for update;
  if not found or v_res.used_at is not null or v_res.voided_at is not null then
    return jsonb_build_object('outcome', 'stale');
  end if;
  if not public.exam_open_for(v_pupil, v_res.topic_id) then
    return jsonb_build_object('outcome', 'not_open_yet');
  end if;
  if exists (select 1 from public.exam_attempts a where a.pupil_id = v_pupil and a.submitted_at is null) then
    return jsonb_build_object('outcome', 'another_open');
  end if;

  insert into public.exam_attempts (id, pupil_id, paper_id, repeat_paper, item_order, started_at, started_offline, reservation_id)
  values (
    p_attempt_id, v_pupil, v_res.paper_id, v_res.repeat_paper, v_res.item_order,
    greatest(v_res.reserved_at, least(coalesce(p_started_at, v_now), v_now)),
    true, v_res.id
  )
  returning id, started_at, duration_seconds into v_attempt;
  update public.exam_reservations set used_at = v_now where id = v_res.id;
  return jsonb_build_object('outcome', 'claimed', 'attempt_id', v_attempt.id,
    'started_at', v_attempt.started_at, 'duration_seconds', v_attempt.duration_seconds);
end;
$$;

-- start_exam as in 20261129190000, plus: a new paper voids the topic's open reservation.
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
  if not public.exam_open_for(v_pupil, v_topic) then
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
  update public.exam_reservations set voided_at = clock_timestamp()
  where pupil_id = v_pupil and topic_id = v_topic and used_at is null and voided_at is null;
  return jsonb_build_object('attempt_id', v_attempt.id, 'paper', v_label, 'started_at', v_attempt.started_at,
    'duration_seconds', v_attempt.duration_seconds, 'server_now', clock_timestamp(), 'resumed', false, 'repeat', v_repeat);
end;
$$;

revoke all on function public.reserve_exam_paper(text) from public, anon;
revoke all on function public.claim_offline_exam(uuid, uuid, timestamptz) from public, anon;
grant execute on function public.reserve_exam_paper(text) to authenticated;
grant execute on function public.claim_offline_exam(uuid, uuid, timestamptz) to authenticated;

-- submit-exam reads whether the paper was started offline, to take the phone's hand-in time (S38).
grant select (started_offline) on public.exam_attempts to service_role;
