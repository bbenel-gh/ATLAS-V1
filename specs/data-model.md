# Data model

Source: ATLAS V1 Build Guide, Claude Code pack tab, section 3. Exported 24 November 2026 in session S00.

One row per table. Every table has Row Level Security.

Amended 24 November 2026 by Bright (D-24): V1 is public, with self sign-up behind an admin switch. Added `schools`, `consents` and `app_settings`; the teacher of a class is stored only on `classes`; pupils gained school, class level, PIN lockout, sign-up source and status.

Amended 24 November 2026 by Bright (D-27, D-28, S06): added `overview_responses`, `recheck_items` and `exam_item_keys`. The exam answer key and scheme points moved out of `exam_items` into `exam_item_keys`, which no pupil can read. A pupil gets their exam questions through a safe function, and gets the key for their own attempt only after it is submitted. Objective items are scored on the server at submission.

Amended 25 November 2026 by Bright with the team (D-34, S09): `topics` gained prerequisites and content version; `segments` gained the misconception list that ai-check sends to the model.

Amended 25 November 2026 by Bright with the team (D-36, S10): added `signin_rate`. A pupil's auth user is created at first sign-in with an internal email `pupil-<pupil id>@pupils.atlas.invalid` that the pupil never sees; `pin_hash` is bcrypt (cost 10) made inside Postgres.

Amended 26 November 2026 by Bright with the team (D-41, S14, BL-16): `profiles` gained the time spent on each onboarding screen and the date onboarding was finished; onboarding counts as done only when that date is set. A pupil may change their own display name (letters, spaces and hyphens, at most 20) and class level (Basic 7 to 9), and nothing else on their `pupils` row except the AI notice date.

Amended 26 November 2026 by Bright with the team (D-44, S15): added `class_topics`, the topics a class teacher has set, shown under "Recommended for you" on Home.

Amended 27 November 2026 by Bright with the team (D-49, S17): `profiles` gained `overview_interests`, the everyday things a pupil mentioned after an overview video, kept apart from the onboarding interest tags. The three overview columns are written only by the ai-overview function, never by the pupil.

Amended 29 November 2026 by Bright with the team (D-69, S31): `exam_items` gained the segment each question tests (for "Watch part 1B again" and Recommended); `exam_item_keys.suggested_answer` holds a good answer for theory items too; `exam_attempts` gained `repeat_paper` and `item_order` (a third sitting reuses Paper A in a new question order).

Amended 29 November 2026 by Bright with the team (D-71, S33): `recheck_items` gained reason options and the sound reasoning, and pupils read re-check items only through `get_recheck_items` (no answer key). Added `recheck_answers`. `check_results` can hold a re-check item instead of a check item.

Amended 1 December 2026 by Bright with the team (D-76, S38): added `exam_reservations` (the next paper a pupil will sit in a topic, reserved while online so the exam can start offline; pupils read their own, only the exam functions write). `exam_attempts` gained `started_offline` and `reservation_id`.

Amended 1 December 2026 by Bright with the team (D-78, S40): `app_settings.handwriting_enabled` (the photo of handwriting switch, off by default); `check_results` modes include `photo`. Photos of handwriting are stored nowhere: not in Storage, not in a table, not in `ai_calls` (size and hash only).

Amended 1 December 2026 by Bright with the team (D-77, S39): flag kind `exam_unsaved` and table `exam_unsaved_papers` (an offline exam paper the server refused, kept for the admin with every answer; admins read it, only `report_unsaved_exam` writes it).

| Table | Holds |
| --- | --- |
| `schools` | School name, district, region, added by (admin), date added. Managed by admins only |
| `staff` | Admin and teacher accounts, role (admin or teacher). A teacher's classes are found through `classes` |
| `classes` | Class name, school (link to `schools`), teacher, join code |
| `class_topics` | Class, topic, set by (staff), date set. One row per class and topic. A pupil reads their own class's rows; a teacher reads and changes their own classes; an admin all |
| `pupils` | Class (optional), display name, school as the pupil stated it, school (optional link to `schools`, set by an admin), class level, pupil code, hashed PIN, failed PIN count, locked until, signed up by (self or admin), status (active or suspended), AI notice seen date, date created |
| `consents` | Pupil, method (paper or in-app), recorded by (staff, for paper), date given, form reference, withdrawn date |
| `app_settings` | Public sign-up on or off, global daily AI call cap, sign-ups per phone per day, photo of handwriting on or off (D-78, off by default; pupils read it only through `handwriting_enabled()`). One row, admin only |
| `profiles` | Interests, playful-choice behaviour, overview keywords, interests and confusions (written only by ai-overview), onboarding times per screen (`onboarding` jsonb: name, class and interests ms, updated at), onboarding finished date (`onboarded_at` timestamptz) |
| `topics` | Code (like B7-MATERIALS), title, class level, subject, prerequisites (topic codes), content version (import date and short hash of the content file) |
| `segments` | Topic, code (OV for the overview, then 1A, 1B and on, D-33), title, order, objective, reference meaning, misconceptions (list of code and text) |
| `video_versions` | Segment, label (a or b), 360p and 480p URLs, example world, misconception tags, interest tags, poster URL (`poster_url` text), captions URL (`captions_url` text), board colour (`board_colour` text, hex like #F6F0E6), duration in seconds (`duration_seconds` integer) |
| `check_items` | Segment, try number, question, accepted answers, tap options, reason options, reference reasoning, misconception codes, tap only (S27: answered by taps only, no AI call, D-65) |
| `worked_examples` | Segment, text, image URL |
| `attempts` | Pupil, segment, round (Relearn, starts at 1, D-48), try number, version shown, answer, input mode, reason, reason input mode, sure or not sure, time taken, changed answer, AI verdicts, misconception codes, read-back and whether it was confirmed or edited, AI fallback used, the tap that decided an unsure or unchecked side (`tap_answer`, `tap_reason`, D-54). Id made on the phone. Written only by the save-attempt Edge Function (D-54) |
| `segment_status` | Pupil, segment, status (in progress, complete, moved on; never goes down, D-48), tries used in the current round, current round (Relearn, starts at 1, D-48), round done (`round_done`, D-54). A round is opened by `start_segment_round` (D-54) |
| `flags` | Pupil, segment, kind (stalled, safeguarding, borderline), status, admin action, notes |
| `exam_papers` | Topic, label (A or B), duration in minutes |
| `exam_items` | Paper, kind (objective or theory), question, options, marks, segment. No answers |
| `exam_item_keys` | Exam item, correct option (objective), scheme points (theory), suggested answer. Admin and service role only |
| `recheck_items` | Topic, segment, order, question, accepted answers, tap options, reason options, reference reasoning. Staff read; pupils use `get_recheck_items` (tap options with one correct flag each, no accepted answers) (D-71) |
| `recheck_answers` | One re-check answer: pupil, mastery row and its re-check due date (the sitting), item, segment, answer, reason, modes, sure, time taken, verdicts, misconception codes, read-back, taps. The first answer to an item stands. Written only by save-recheck (D-71) |
| `overview_responses` | Pupil, topic, "tell a friend" text, "confusing" text, skipped, AI result, date |
| `exam_attempts` | Pupil, paper, start and submit times, score, status, repeat paper and question order, whether it was started offline and from which reservation |
| `exam_unsaved_papers` | An offline exam paper the server could not open: the phone's attempt id, pupil, reservation, topic, paper, start and hand-in times, every answer as typed, and its `exam_unsaved` flag. Admin read only; written only by `report_unsaved_exam` (D-77) |
| `exam_reservations` | Pupil, topic, paper, repeat paper and question order, reserved, used and voided times. One open reservation per pupil and topic. Written only by `reserve_exam_paper`, `claim_offline_exam` and `start_exam` (D-76) |
| `exam_answers` | Attempt, item, answer, marks awarded, borderline, AI notes |
| `mastery` | Pupil, topic, status, exam score, re-check due date, re-check result |
| `ai_calls` | Job, model, pupil ID, input, output, success, time taken, date. Job `cap_reached` is a call refused by a daily cap (rule 13), not a call. Rows are written only through `reserve_ai_call` and `finish_ai_call` (service role only, D-64) |
| `safeguarding_alerts` | One per safeguarding flag (made by a trigger): status pending, sending, sent or failed, tries, next try, last error, failures (error codes only). No pupil text. Admin reads; written only by alert-admin through service role functions (D-65) |
| `ai_usage_daily` (view) | Per UTC day and job: calls, failures, average latency, pupils at the daily cap. No input or output. Runs as the caller, so only an admin sees rows (D-64) |
| `check_results` | What ai-check judged for an attempt id: pupil, check item, the texts and modes judged, result, safeguarding flag. Read by save-attempt and raise-flag. Modes typing, tap or photo (D-78); ai-read-handwriting also keeps here the words it read when they raised a safeguarding flag, so the admin sees them. Service role only, no policies (D-54) |
| `signin_rate` | Sign-in calls per code per minute: keyed hash of the code (never the code), minute, count. Service role only, no policies (D-36) |
