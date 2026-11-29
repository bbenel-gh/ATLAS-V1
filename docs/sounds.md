# Sounds in ATLAS

| File | Used for | Source and licence |
| --- | --- | --- |
| `assets/sounds/stop-work.wav` | The exam's stop-work sound when time is up (runbook S29, FR-29) | Made by the ATLAS team with `npm run sound:stop` (`scripts/makeStopSound.ts`): two sine tones, 1.4 seconds. Our own work, no outside licence. |

Rules for any new sound: under 2 seconds, calm, no ticking or alarm sounds
(CLAUDE.md rule 6). Either made by us or royalty-free with its licence named
in this table.

Audio files never go in the repo (CLAUDE.md, `.gitignore` has `*.wav`). The
stop-work sound is made from code instead: `postinstall` and the EAS hook
`eas-build-post-install` run `npm run sound:stop`, so every install and every
build has it. In a new worktree that shares `node_modules`, run
`npm run sound:stop` once, or the exam screen cannot bundle.

