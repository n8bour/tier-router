# Request

Off-by-one in our list endpoints: the last page returns an empty list. The cause is the boundary check `if (page > totalPages)`, which should be `>=`; it appears once in api/orders.ts and once in api/invoices.ts. Fix both, add a regression test, note it in the changelog and run the suite.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: In api/orders.ts change the one-line condition `if (page > totalPages)` to `if (page >= totalPages)`.
- S2: In api/invoices.ts change the one-line condition `if (page > totalPages)` to `if (page >= totalPages)`.
- S3: Add a regression test covering the last-page boundary for both endpoints.
- S4: Add a one-line bugfix entry to CHANGELOG.md.
- S5: Run the test suite.
