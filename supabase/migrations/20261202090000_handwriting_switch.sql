-- S40 (runbook S40; specs/B12.md; D-78): the photo of handwriting is behind an
-- admin switch, off until the B12 check (10 real answers on Phone A) passes.
-- B12 is the first thing to cut (specs/prd.md), so the pilot can run without it.
--
-- 1. app_settings.handwriting_enabled, default off. The admin changes it on the
--    dashboard (AI usage page); the S37 audit trigger logs the change.
-- 2. handwriting_enabled(): the one setting a pupil's phone may read, like
--    public_signup_enabled(). app_settings itself stays admin only.
-- 3. ai-read-handwriting (service role) reads the switch too and refuses when
--    it is off, so a phone that missed the change cannot use it.

alter table public.app_settings add column handwriting_enabled boolean not null default false;

create function public.handwriting_enabled()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select a.handwriting_enabled from public.app_settings a where a.id), false) $$;
revoke all on function public.handwriting_enabled() from public, anon;
grant execute on function public.handwriting_enabled() to authenticated, service_role;

grant select (handwriting_enabled) on public.app_settings to service_role;

-- 4. ai-check keeps its result per attempt in check_results; a photo answer's
--    mode is 'photo' (src/domain/check.ts), so the mode rule takes it.
--    ai-read-handwriting also keeps the words it read there, with the flag,
--    when they raise a safeguarding verdict, so the admin sees them (rule 14).
alter table public.check_results drop constraint check_results_answer_mode_check;
alter table public.check_results drop constraint check_results_reason_mode_check;
alter table public.check_results
  add constraint check_results_answer_mode_check check (answer_mode in ('typing', 'tap', 'photo')),
  add constraint check_results_reason_mode_check check (reason_mode in ('typing', 'tap', 'photo'));
