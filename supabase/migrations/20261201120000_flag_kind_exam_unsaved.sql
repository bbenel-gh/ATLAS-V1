-- S39 (D-77): a flag for an offline exam paper the server refused. Alone in
-- its own migration: a new enum value cannot be used in the transaction that
-- adds it (20261201121000 uses it).
alter type public.flag_kind add value if not exists 'exam_unsaved';
