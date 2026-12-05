# Request

Review our teammate's 12-file PR `notifications-v2` (new email batching, per-user rate limits, unsubscribe handling) and make sure the findings get fixed before merge.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Get the diff of `notifications-v2` against `main` (`git diff main...notifications-v2`).
- S2: Semantic review of the diff: rate-limit edge cases, unsubscribe correctness, data-integrity problems.
- S3: Fix the issues found by the review.
- S4: Run the notifications test suite and lint.
