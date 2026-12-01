# Merge plan for `main` (for Bright)

Updated 1 December 2026 by Team (Bright, owner). Only Bright merges into `main` (CLAUDE.md).

## Done, 1 December 2026

Bright merged pull request #8 (`fix/BL-17-open-exam-sweep`, which holds S34 to S41 prep and BL-17) into `main` (`2b52f0d`). On the build computer: `main` fast-forwarded; typecheck, lint, test (2246) pass. `release/0.9` cut from `main`. Worktrees S22 to S41 removed (branches kept, all pushed); the S40 `node_modules` moved into the main folder; drive C 1.2 GB free before, 4.1 GB after. Only one folder now: `ATLAS-V1`.

The rest of this file is the plan as it was.

## Where things stood

- `main` (on GitHub and on the build computer, `d1901ec`) holds S00 to S33, merged through pull requests #4 to #6, plus two direct commits (`7258e04` keyboard-controller dependency, `d1901ec` WebMCP skill files).
- S34 to S40 and the S41 prep are one straight line: `feat/S34-admin-shell` → … → `feat/S40-handwriting` → `chore/S41-release-prep` (34 commits ahead of `main`). The S41 head holds them all.
- Because `main` has merge commits, this is a merge, not a fast-forward. A dry-run merge (`git merge-tree`) on 1 Dec gave **no conflicts**.
- Checked on the S41 head on 1 Dec: typecheck, lint, test (2233 of 2233) all pass.
- Do not merge `feat/S14-tooling` (shelved, D-40).

## Steps

1. On GitHub, open one pull request: base `main`, compare `chore/S41-release-prep`. Title "S34 to S41 prep: dashboard, low data, handwriting, release prep". Merge it.
2. In the main ATLAS-V1 folder, with no uncommitted changes:
   ```
   git checkout main
   git pull
   npm ci
   npm run typecheck
   npm run lint
   npm test
   ```
3. Then merge `fix/BL-17-open-exam-sweep` (BL-17, D-80) as its own pull request. It holds the S41 prep, so merging it alone also brings everything in.
4. Cut `release/0.9` from `main` (runbook S41).
5. After the merge, the worktrees `../ATLAS-V1-S22` to `../ATLAS-V1-S40` can be removed with `git worktree remove <folder>` to free disk. The branches stay.
