# Request

We are thinking about migrating from server sessions to JWTs for our API. Before deciding, someone needs to understand how our current auth flow works and then make the call.

## Subtasks

Classify each subtask below. Use the ids exactly as written.

- S1: List all files whose path contains `auth` (literal glob over src/).
- S2: Summarize how the current session-auth flow works across those files. The summary will be used to decide between JWT and sessions.
- S3: Choose between JWT and server sessions given the risks, migration cost and security implications.
