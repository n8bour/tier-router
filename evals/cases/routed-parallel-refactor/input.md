# Request

Split the monolithic `orders/` module into `orders/billing` and `orders/fulfilment`. Two disjoint groups of files, imports across the codebase must be updated, and the result needs a final review before it lands.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Plan the split: target structure, disjoint file ownership for the two workers, verification command, risk level.
- S2: Move the billing files into orders/billing and fix every import that references them.
- S3: Move the fulfilment files into orders/fulfilment and fix every import that references them.
- S4: Run `tsc --noEmit`, `npm run build` and the test suite.
- S5: Semantic review of the final multi-file diff against the plan.
