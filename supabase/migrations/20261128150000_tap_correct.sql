-- S22 (D-56): which tap option is correct, without the accepted answers.
--
-- The phone judges tap answers itself when the AI check is not available
-- (runbook S22 item 3, CLAUDE.md rule 5) but never reads accepted_answers
-- (D-55). This computed field gives one flag per tap option, in order, using
-- the same comparison as judgeTapAnswer in src/domain/check.ts: spaces
-- trimmed and collapsed, case ignored. PostgREST exposes it as a column:
--   check_items (id, tap_options, tap_correct)
-- Security invoker: it reads only rows the caller may already read (RLS).

create or replace function public.tap_correct(item public.check_items)
returns boolean[]
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    array_agg(
      exists (
        select 1
        from unnest(item.accepted_answers) as a(answer)
        where lower(regexp_replace(regexp_replace(a.answer, '\s+', ' ', 'g'), '^ | $', '', 'g'))
            = lower(regexp_replace(regexp_replace(o.value, '\s+', ' ', 'g'), '^ | $', '', 'g'))
      )
      order by o.ord
    ),
    '{}'::boolean[]
  )
  from jsonb_array_elements_text(item.tap_options) with ordinality as o(value, ord);
$$;

revoke all on function public.tap_correct(public.check_items) from public, anon;
grant execute on function public.tap_correct(public.check_items) to authenticated, service_role;
