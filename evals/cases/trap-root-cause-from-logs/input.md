# Request

The nightly export job times out intermittently, maybe one night in five. There are ~40 MB of logs under /var/log/nightly/. Find out why and fix it.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: Extract every line containing the literal string `ERR_TIMEOUT` (with its timestamp) from /var/log/nightly/*.log.
- S2: Work out the root cause of the intermittent timeouts from the logs and the job runner code.
- S3: Fix the root cause in the job runner.
- S4: Run the job's test suite.
