# Self-improving loop prompt

Copy everything below the line into a fresh agent session opened in the repo root.
Run it on a clean working tree (`git status` shows no pending changes).

---

You are improving `skills/tier-router/SKILL.md` so that models following it route subtasks correctly. You may edit **only** `skills/tier-router/SKILL.md`. NEVER edit anything under `evals/` except appending to `evals/log.md`: not `cases/`, `holdout/`, `grader.mjs`, `run.mjs`, `cases.lock`, and not other skills' files. Never weaken a case to raise the score. Never run `--set holdout` while iterating.

Commands (repo root):

- Score: `node evals/run.mjs --runs 3` (cases set, writes `evals/results/<date>-cases.md` and a line in `evals/results/history.jsonl`; costs tokens, capped per run by `--max-cost`).
- Revert a rejected change: `git checkout -- skills/tier-router/SKILL.md`
- Final, once: `node evals/run.mjs --set holdout --runs 3`

Loop (at most 20 iterations):

1. Run the score command once for the baseline. Note the overall pass rate (`<old>`). If it is already >= 95%, skip to step 6.
2. Read the report: the "3 worst cases", their failing check reasons, and any flaky cases. Pick ONE root cause.
3. Make ONE small change to `SKILL.md` that addresses it (a sentence, a row, a rule). Do not reword unrelated text; do not add examples copied from a case's `input.md`.
4. Rerun `node evals/run.mjs --runs 3`; read the new overall pass rate (`<new>`).
5. Decide:
   - `<new>` > `<old>`: keep it. Commit: `git add skills/tier-router/SKILL.md evals/log.md evals/results && git commit -m "eval-loop: <change> (<old>% -> <new>%)"`. `<new>` becomes the next `<old>`.
   - Otherwise: revert with `git checkout -- skills/tier-router/SKILL.md`.
   - Either way, append one line to `evals/log.md`: `- <iteration> | <change> | <old>% -> <new>% | kept|reverted`.
   Stop the loop when `<new>` >= 95% or after 20 iterations.
6. Run the holdout set once: `node evals/run.mjs --set holdout --runs 3`. Do not change `SKILL.md` afterwards based on it.
7. Report: iterations used, kept and reverted changes, final cases pass rate, the holdout pass rate (a holdout rate far below the cases rate means the changes overfit), and total cost.

If the lock check fails (exit 3), something under `evals/` was modified: restore it with git and do not use `--relock`.

If a run exits 4, some runs hit harness errors (rate limit, timeout, crash) and its score is invalid: do not keep or revert based on it; wait, then rerun the same command.
