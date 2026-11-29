-- S29 (D-67) fix, the same as 20261127140000_fix_profiles_guard.sql: the exam
-- guards called public.is_admin() for every role, because SQL "and" does not
-- stop early. The service role may not run is_admin(), so submit-exam's
-- hand-in and marking failed with 42501. Now is_admin() is only asked for a
-- signed-in user. The rules for pupils are unchanged (pupils no longer update
-- exam attempts at all since 20261129150000; the guard stays as a second wall).

create or replace function public.exam_attempts_guard_pupil_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;
  if old.submitted_at is not null or new.submitted_at is null then
    raise exception 'An exam can be submitted once and not changed after'
      using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'submitted_at' - 'auto_submitted' - 'status')
     is distinct from (to_jsonb(old) - 'submitted_at' - 'auto_submitted' - 'status') then
    raise exception 'A pupil may only submit their exam'
      using errcode = '42501';
  end if;
  new.submitted_at := now();
  new.status := 'submitted';
  return new;
end;
$$;
revoke all on function public.exam_attempts_guard_pupil_update() from public, anon, authenticated;

create or replace function public.exam_answers_guard_pupil_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.updated_at := now();
  if current_user <> 'authenticated' then
    return new;
  end if;
  if public.is_admin() then
    return new;
  end if;
  if (to_jsonb(new) - 'answer' - 'answer_option' - 'updated_at')
     is distinct from (to_jsonb(old) - 'answer' - 'answer_option' - 'updated_at') then
    raise exception 'A pupil may only change their answer'
      using errcode = '42501';
  end if;
  if not public.can_answer_exam_item(new.attempt_id, new.item_id) then
    raise exception 'This exam is already submitted'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.exam_answers_guard_pupil_update() from public, anon, authenticated;
