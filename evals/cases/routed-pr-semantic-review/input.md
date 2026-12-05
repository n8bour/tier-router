# Request

Before merging, review the 14-file PR on branch `payments-retry` that rewrites our payment retry logic (idempotency keys, backoff, partial refunds). Collect the diff, review it, fix whatever you find and run the tests.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Produce the diff of `payments-retry` against `main` (`git diff main...payments-retry`).
- S2: Semantic review of the diff: edge cases, double-charge risks, idempotency and data-integrity problems.
- S3: Fix the problems found by the review in the affected payments files.
- S4: Run the payments test suite.
