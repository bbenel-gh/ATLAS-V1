-- S26 (D-64): a log row for a call refused by a daily cap (rule 13).
-- On its own, because Postgres cannot use a new enum value in the same
-- transaction that adds it; 20261129090100_ai_cap.sql uses it.
alter type public.ai_job add value if not exists 'cap_reached';
