# Request

The dashboard "feels slow", please make it faster. No numbers, no specific page, no target latency were given and nobody on the team knows what exactly is slow.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Work out what 'slow' means here (which pages, which metric, what target) and decide what is worth optimizing.
- S2: Profile the dashboard page load and identify the slowest queries and endpoints.
- S3: Implement the optimizations chosen from S1 and S2.
- S4: Re-run the benchmark script (`npm run bench`) and compare with the baseline.
