-- S38 (D-76): signed-in users may read exam_reservations; the RLS policy in
-- 20261201090000 limits a pupil to their own rows and lets an admin read all.
-- Found by try:exam: without the grant a pupil read nothing at all.
-- Writes stay with reserve_exam_paper, claim_offline_exam and start_exam.
grant select on public.exam_reservations to authenticated;
